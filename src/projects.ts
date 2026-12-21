// Saving on this device, undo and redo, and opening, copying, downloading and importing projects.
import {prepare} from './features.ts'
import {uid,isProject,type Project} from './model.ts'
import {esc} from './render.ts'
import {icon,item,field} from './ui.ts'
import {delay} from './whimsy.ts'
import {readFeed} from './gtfs.ts'
import {$,dialog,input,inspector,toast,val,drawn} from './dom.ts'
import {hushed} from './sheet.ts'
import {editor,prefix,activeKey,persistent,p,shape,pending,deferredPoints,defaultView,v,tool,active,zoneDraft,batching,multi,undo,redo,saveTimer,obj,terrain,
  setTyping,setPersistent,setP,setV,setTool,setSel,setActive,setUndo,setRedo,setLastRouteView,setSaveTimer} from './state.ts'
import {home,fitMap} from './camera.ts'
import {modal} from './modal.ts'
import {closeMenu} from './menus.ts'
import {render,cancel,closeEditor,edit} from './hooks.ts'

export function save(){
  clearTimeout(saveTimer)
  try{
    localStorage.setItem(prefix+p.id,JSON.stringify(p))
    localStorage.setItem(activeKey,p.id);setPersistent(true)
  }catch{setPersistent(false)}
  const status=$('status')
  if(status){
    const label=persistent?'Saved on this device':'Not saved'
    status.innerHTML=icon(persistent?'saved':'unsaved',16);status.setAttribute('aria-label',label);status.dataset.tip=label
  }
  return persistent
}
export function checkpoint(){
  if(batching)return
  setTyping(undefined)
  undo.push(structuredClone(p));if(undo.length>80)undo.shift()
  setRedo([])
}
export function changed(flash?:string){
  clearTimeout(saveTimer);setSaveTimer(window.setTimeout(save,230))
  render(flash)
}
export function historyChange(back:boolean){
  const draft=shape||zoneDraft
  if(draft){
    if(back&&draft.points.length)deferredPoints.push(draft.points.pop()!)
    if(!back&&deferredPoints.length)draft.points.push(deferredPoints.pop()!)
    render();return
  }
  if(pending){cancel();render();return}
  // Undo while previewing a simplification closes the preview.
  if(editor?.discard){closeEditor();render();return}
  const prev=(back?undo:redo).pop()
  if(!prev)return
  const editing=editor?.id,reopen=editor?.reopen,sub=editor?.sub,scroll=inspector.querySelector('.panelBody')?.scrollTop
  const details=[...inspector.querySelectorAll('details')].map(section=>section.open)
  const expandedColors=inspector.querySelector('[data-act=palette]')?.getAttribute('aria-expanded')==='true'
  if(editor&&!editor.submit)closeEditor()
  ;(back?redo:undo).push(p)
  setP(prev);setSel(undefined);closeMenu();multi.clear()
  if(!p.routes.find(r=>r.id===active)&&tool==='line'){setTool('pointer');setActive('')}
  if(v.view==='route'&&!p.routes.some(r=>r.id===v.routeId))setV(defaultView())
  // The panel reopens as it was: a drawer or sheet that was down stays down.
  const restore=()=>{
    if(editing&&obj(editing)&&(!terrain(editing)||p.scenery&&terrain(editing)?.visible&&!terrain(editing)?.locked)){if(sub&&reopen)reopen();else edit(editing)}
    else reopen?.()
  }
  if(drawn())restore();else hushed(restore)
  if(editor){
    const panel=inspector.querySelector('.panelBody')!
    inspector.querySelectorAll('details').forEach((section,i)=>section.open=!!details[i])
    if(expandedColors)inspector.querySelector<HTMLButtonElement>('[data-act=palette][aria-expanded=false]')?.click()
    panel.scrollTop=scroll||0
  }
  changed()
}
export function openProject(next:Project,fit=true){
  cancel();setP(prepare(next));setV(defaultView());setLastRouteView(undefined);setUndo([]);setRedo([]);setActive('');save()
  render()
  if(fit)fitMap(false,true)
  else home()
}
export function downloadProject(){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}))
  a.download=p.name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function saveCopy(){
  modal('Save a copy',field('Copy name','name',p.name.slice(0,54)+' copy')+'<p class="hint">The copy opens here. The original stays in Open project.</p>','Save copy',fd=>{
    save();p.id=uid();setUndo([]);setRedo([])
    p.name=val(fd,'name')
    const ok=save()
    if(!ok)downloadProject()
    render();toast(ok?'Saved a copy':delay('the depot is full, so a copy was downloaded instead.'))
  })
}
export function openList(){
  const projects:Project[]=[]
  try{
    save()
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i)!
      if(!key.startsWith(prefix))continue
      const record=JSON.parse(localStorage.getItem(key)!)
      if(isProject(record))projects.push(record)
    }
  }catch{toast(delay('browser storage is out of service.'))}
  modal('Open project','<div class="projectList">'+projects.map(q=>item('load','folder',q.name,`data-id="${q.id}"`)).join('')+'<hr>'+item('import','upload','Open a project file')+'</div>','',()=>{})
}
export function filePrompt(gtfs:boolean){
  input.value='';input.accept=gtfs?'.zip':'.json'
  input.onchange=async()=>{
    const f=input.files?.[0];if(!f)return
    try{
      let next:Project
      if(gtfs){
        toast('Reading transit feed…')
        next=await readFeed(f,rows=>new Promise(resolve=>{
          modal('Select routes',`<input type="search" placeholder="Search routes" aria-label="Search routes">
            <div class="row"><button type="button" class="link" id="allRoutes">Select only visible</button><button type="button" class="link" id="clearRoutes">Clear all</button><output></output></div>
            <div class="feedList">${rows.map((r,i)=>`<label><input type="checkbox" name="route" value="${i}" ${rows.length<=200?'checked':''}>${esc([r.route_short_name,r.route_long_name].filter(Boolean).join(' · ')||r.route_id)}</label>`).join('')}</div>`, 'Import',fd=>resolve(new Set(fd.getAll('route').map(i=>rows[Number(i)].route_id))))
          dialog.addEventListener('close',()=>resolve(undefined),{once:true})
          const boxes=[...dialog.querySelectorAll<HTMLInputElement>('[name=route]')]
          const update=()=>{
            const count=boxes.filter(b=>b.checked).length
            dialog.querySelector('output')!.textContent=count+' / 200'
            dialog.querySelector<HTMLButtonElement>('[type=submit]')!.disabled=!count||count>200
          }
          const search=dialog.querySelector<HTMLInputElement>('[type=search]')!
          search.oninput=()=>{for(const b of boxes)b.parentElement!.hidden=!b.parentElement!.textContent!.toLowerCase().includes(search.value.toLowerCase())}
          $('allRoutes').onclick=()=>{for(const b of boxes)b.checked=!b.parentElement!.hidden;update()}
          $('clearRoutes').onclick=()=>{for(const b of boxes)b.checked=false;update()}
          dialog.querySelector('form')!.onchange=update
          update()
        }))
      }else{
        next=JSON.parse(await f.text())
        if(!isProject(next))throw Error()
        next.id=uid()
      }
      save();openProject(next)
      toast(gtfs?'Imported '+[next.routes.length?next.routes.length+' routes · representative patterns':'',next.zones.length?next.zones.length+' Flex zone'+(next.zones.length>1?'s':''):''].filter(Boolean).join(' and '):'Project imported')
    }catch(e){if(e instanceof DOMException&&e.name==='AbortError')return;toast(delay(gtfs&&e instanceof Error?e.message:'that project file could not be opened.'))}
  }
  input.click()
}
