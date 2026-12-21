// The sidebar's item editors: opening and closing a panel, the route, stop, zone, label and basemap
// shape editors, and the item actions they offer (edit, delete, duplicate, straighten, lane swaps,
// transfers and layer order).
import {canEdit,minimum,type Feature,type Group} from './features.ts'
import {featureForm} from './baseUI.ts'
import {type Font,type Landmark,lineColor,themeFor,landmarkInk,labelInk,dashArray,modeStyle} from './styles.ts'
import {isLoop,branchOrder,branchName,hasStop,allStops} from './branches.ts'
import {colors,installColorPicker} from './colorPicker.ts'
import {straighten} from './straighten.ts'
import {type Lettering,type Pattern,type Branch,serviceDays,dropEmptyBranches,patterns,swapKey,dropTransfers,runsOn,setServiceDay,type ServiceDay,serves,pt,plus,minus,uid,mean,length,newRoute,removeStop,removeRoute,textColor,codeFrom,type Route,type Note,type Anchor,type Zone,type XY,type Stop,zoneFills} from './model.ts'
import {nearest,snap} from './geometry.ts'
import {esc} from './render.ts'
import {placeSegmentLabels} from './segmentLabels.ts'
import {linePicker,capFields,icon,symbols,typeForm,item,badge,field,nameField,routeForm,zoneForm,inspectorForm,routeSample,codeLink,codeHint} from './ui.ts'
import {routeName,recolorName,remodeName} from './whimsy.ts'
import {lanePartners,transferOptions} from './contextMenu.ts'
import {narrow,phone} from './breakpoints.ts'
import {$,svg,inspector,navigatorPanel,drawn,toast,val} from './dom.ts'
import {nameInline,closeInlineName} from './inlineName.ts'
import {quiet,setDrawer,raise} from './sheet.ts'
import {home} from './camera.ts'
import {checkpoint,changed} from './projects.ts'
import {closeMenu} from './menus.ts'
import {plural} from './bar.ts'
import {gridPoint,preview,cancel} from './drawing.ts'
import {type Editor,type Target,editor,rolling,p,defaultView,v,tool,undo,obj,terrain,route,stop,chosenZone,single,setEditor,setTyping,setPending,setCorner,setV,setSel,setActive,setLastRouteView,typing,pending,corner,d,active} from './state.ts'
import {render,baseSettings,legendSettings,toggleLegend,mirrorCaret} from './hooks.ts'

export function closeEditor(){
  closeInlineName()
  if(!editor)return
  const discard=editor.discard
  setTyping(undefined);setEditor(undefined)
  inspector.hidden=true;inspector.replaceChildren();delete inspector.dataset.id
  navigatorPanel.hidden=false;setSel(undefined)
  discard?.()
  syncHistory()
}
// An open panel holds one entry in the browser's history, so the browser's Back (Android's Back
// button or gesture, Safari's edge swipe, a mouse's back button) steps back from it instead of
// leaving the page. A panel opened from another replaces it there; the entry goes when the panel
// closes by any other means.
let held=false,leaving=false,queued=false
function syncHistory(){
  if(queued)return
  queued=true
  queueMicrotask(()=>{
    queued=false
    if(leaving)return
    try{
      if(editor&&!held){history.pushState({panel:true},'');held=true}
      else if(!editor&&held){leaving=true;held=false;history.back()}
    }catch{/* A sandboxed frame may refuse history changes. */}
  })
}
addEventListener('popstate',()=>{
  if(leaving){leaving=false;syncHistory();return}
  if(!held)return
  held=false
  if(editor)backToList()
})
export function backToList(){
  const back=editor?.back
  if(!back)raise(undefined)
  if(pending)cancel()
  else closeEditor()
  if(back){back();return}
  render()
  if(!narrow())svg.focus({preventScroll:true})
}
export function inspect(title:string,body:string,options:Editor){
  if(options.id||options.apply)cancel()
  else{closeEditor();closeMenu()}
  setEditor(options)
  const {id,submit,focus,accent}=options
  if(id){
    inspector.dataset.id=id
    setSel({id,kind:route(id)?'route':stop(id)?'stop':chosenZone(id)?'zone':terrain(id)?'feature':'note'})
    if(route(id))setActive(id)
  }
  navigatorPanel.hidden=true;inspector.hidden=false
  inspector.innerHTML=inspectorForm(title,body,submit,accent)
  if(narrow()&&!quiet)setDrawer(true)
  raise(phone()&&!!options.tall&&drawn()?title:undefined)
  syncHistory()
  render()
  if(focus){
    const field=inspector.querySelector<HTMLInputElement>(`input[name="${focus}"]`)!
    // A phone's sheet stayed down for a tap on the map, so the name is typed over the map instead.
    if(phone()&&!drawn())nameInline(field,title.replace(/ settings$/,'')+' name')
    else{field.focus({preventScroll:true});field.select();mirrorCaret()}
  }
}
export function editRoute(exists?:Route){
  let n=p.routes.length
  while(p.routes.some(r=>r.code===newRoute(n).code))n++
  const r=exists||newRoute(n)
  if(!exists)r.name=routeName(p,lineColor(p,r))
  const display={...r,color:lineColor(p,r)}
  const body=(exists?'':routeSample(p,display))+routeForm(display,themeFor(p))+(exists?branchList(r)+routeTools(r)+serviceLink(r):'')
  inspect(exists?'Route settings':'New route',body,{
    id:exists?.id,
    apply:(fd,t)=>{
      const color=val(fd,'color'),mode=val(fd,'mode')
      if(color!==lineColor(p,r)){r.customColor=true;r.color=color}
      if(t.name==='code')r.autoCode=false
      let name=val(fd,'name')
      const code=t.name==='name'&&r.autoCode&&!rolling?codeFrom(name)||r.code:val(fd,'code')
      if(code!==val(fd,'code'))inspector.querySelector<HTMLInputElement>('input[name=code]')!.value=code
      // A name given by color follows a new color or mode; a name the user wrote stays.
      if(t.name==='color')name=recolorName(p,name,color,mode,r.id)
      if(t.name==='mode')name=remodeName(name,r.mode,mode)
      if(name!==val(fd,'name'))inspector.querySelector<HTMLInputElement>('input[name=name]')!.value=name
      Object.assign(r,{name,code,mode,frequency:val(fd,'frequency'),hideCode:!fd.has('show')})
      applyLine(r,fd)
      const ends={start:fd.get('capStart')==='arrow'?'arrow' as const:undefined,end:fd.get('capEnd')==='arrow'?'arrow' as const:undefined}
      if(ends.start||ends.end)r.ends=JSON.parse(JSON.stringify(ends));else delete r.ends
      if(t.name==='pattern')t.closest('.segmented')?.querySelectorAll('label').forEach(l=>l.classList.toggle('on',l.contains(t)))
      // Showing a route's badges also turns badges on for the map, or they would stay hidden.
      if(t.name==='show'&&!r.hideCode)p.codes=true
      if(t.name==='days'){
        setServiceDay(r,t.value as ServiceDay,t.checked)
        if(!exists&&!runsOn(r,v.serviceDay))v.serviceDay=undefined
      }
      syncCodeLink(r)
      if(!exists)inspector.querySelector('.sample')!.outerHTML=routeSample(p,{...r,color})
      const tag=inspector.querySelector<HTMLElement>('.sample .badge')
      if(tag){
        tag.textContent=r.code;tag.style.background=color;tag.style.color=textColor(color)
        tag.style.visibility=r.hideCode?'hidden':'visible'
      }
    }
  })
  if(!exists){
    setPending(r);setActive(r.id)
    inspector.insertAdjacentHTML('beforeend','<div class="panelFoot"><button type="button" class="button outline" data-act="back">Cancel</button></div>')
  }
}
// The Line control: empty follows the mode (or, on a branch, the route).
function applyLine(o:{pattern?:Pattern},fd:FormData){
  const pattern=val(fd,'pattern') as Pattern
  if(patterns.includes(pattern))o.pattern=pattern;else delete o.pattern
}
// The route's branches: the main line, then each branch, which opens its own editor.
function branchList(r:Route){
  if(!r.branches?.length)return isLoop(r)?'':'<hr><p class="hint">To add a branch, open a stop’s menu and choose Add branch.</p>'
  const color=lineColor(p,r)
  const row=(name:string,detail:string,pattern:Pattern|undefined,extra='')=>`<button type="button" class="item branchRow" ${extra}><svg width="30" height="12" aria-hidden="true"><path d="M3 6H27" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${dashArray(pattern??modeStyle(p,r.mode).pattern,4)}"/></svg><span class="itemText">${esc(name)}<small>${esc(detail)}</small></span>${extra?icon('right',15):''}</button>`
  return `<hr><label>Branches</label><div class="branchList">${row('Main line',r.frequency?'Every '+r.frequency+' min':'',r.pattern,'disabled')}${branchOrder(r).map(b=>row(branchName(p,b),[b.frequency||r.frequency?'Every '+(b.frequency||r.frequency)+' min':'',b.end==='arrow'?'Arrow':''].filter(Boolean).join(' · '),b.pattern??r.pattern,`data-act="edit-branch" data-branch="${b.id}"`)).join('')}</div>`
}
// Where a branch leaves: the line it leaves, faint, with the junction stop on it, and the branch
// turning off below in its own line style to its end, each named, in one strip.
function branchMap(r:Route,b:Branch){
  const color=lineColor(p,r),fallback=modeStyle(p,r.mode).pattern
  const parent=b.parent?r.branches?.find(k=>k.id===b.parent):undefined
  const parentName=parent?branchName(p,parent):r.name,junction=stop(b.from)?.name||'A stop'
  const dash=(pattern:Pattern|undefined)=>dashArray(pattern??fallback,4)
  const short=(text:string)=>text.length>22?text.slice(0,21)+'…':text
  const end=b.end==='arrow'?`<path d="M0 -5 7 0 0 5Z" fill="${color}" transform="translate(0 44)" class="branchEnd"/>`:
    `<circle r="4.5" cy="44" class="branchStop" style="stroke:${color}"/>`
  return `<div class="branchMap" role="img" aria-label="${esc(`Leaves ${parentName} at ${junction}`)}"><svg width="100%" height="56" aria-hidden="true">
    <line x1="6" y1="20" x2="50%" y2="20" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${dash(parent?.pattern??r.pattern)}" opacity=".4"/>
    <path d="M52 20 76 44" stroke="${color}" stroke-width="4" stroke-linecap="round" fill="none" stroke-dasharray="${dash(b.pattern??parent?.pattern??r.pattern)}"/>
    <line x1="76" y1="44" x2="50%" y2="44" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${dash(b.pattern??parent?.pattern??r.pattern)}"/>
    <svg x="50%" overflow="visible">${end}</svg>
    <circle cx="52" cy="20" r="5" class="branchStop"/>
    <text x="44" y="9" class="junction">${esc(short(junction))}</text>
    <text x="50%" dx="12" y="24">${esc(short(parentName))}</text>
    <text x="50%" dx="12" y="48" class="leg">${esc(short(branchName(p,b)))}</text>
  </svg></div>`
}
export function editBranch(r:Route,b:Branch){
  const color=lineColor(p,r),days=serviceDays.filter(day=>runsOn(r,day))
  const runs=(day:ServiceDay)=>runsOn({...r,days:b.days??r.days},day)
  const body=`${branchMap(r,b)}
    <label>Name<input name="bname" value="${esc(b.name||'')}" placeholder="${esc(branchName(p,{...b,name:undefined}))}" maxlength="60" autocomplete="off"></label>
    ${linePicker('pattern',b.pattern,color,'Route default')}
    <label>Frequency (min)<input name="bfreq" type="number" min="1" max="1440" value="${esc(b.frequency||'')}" placeholder="${esc(r.frequency)}"></label>
    ${days.length>1?`<label>Days of service</label><div class="days">${days.map(day=>`<label><input type="checkbox" name="bdays" value="${day}" ${runs(day)?'checked':''}><span>${day}</span></label>`).join('')}</div>`:''}
    ${capFields(undefined,b.end,false)}
    <hr>${item('drop-branch','trash','Delete branch',`data-branch="${b.id}" data-danger="true"`)}`
  inspect('Branch settings',body,{id:r.id,sub:true,branch:b.id,back:()=>backToRoute(r.id),reopen:()=>reopenBranch(r.id,b.id),apply:(fd,t)=>{
    const name=val(fd,'bname');if(name)b.name=name;else delete b.name
    applyLine(b,fd)
    const freq=val(fd,'bfreq');if(freq&&freq!==r.frequency)b.frequency=freq;else delete b.frequency
    if(fd.get('capEnd')==='arrow')b.end='arrow';else delete b.end
    if(t.name==='bdays'){
      const temp={...r,days:[...(b.days??r.days)]}
      setServiceDay(temp,t.value as ServiceDay,t.checked)
      const list=r.days.filter(d=>temp.days.includes(d))
      if(!list.length){t.checked=true;toast('A branch runs on at least one day');return}
      if(list.length===r.days.length)delete b.days;else b.days=list
    }
    if(t.name==='pattern')t.closest('.segmented')?.querySelectorAll('label').forEach(l=>l.classList.toggle('on',l.contains(t)))
  }})
}
// Pages within a route's settings look the route up again, as undo replaces the project.
function backToRoute(id:string){const r=route(id);if(r)editRoute(r)}
function reopenBranch(id:string,branch:string){
  const r=route(id),b=r?.branches?.find(k=>k.id===branch)
  if(r&&b)editBranch(r,b);else if(r)editRoute(r)
}
// A click on a route whose settings are open opens the branch under the pointer, or from a branch's
// settings goes back to the route's. Returns false when the click changes nothing.
export function openLeg(r:Route,b:Branch|undefined){
  if(b?editor?.branch===b.id:!editor?.branch)return false
  if(b)editBranch(r,b);else editRoute(r)
  return true
}
export function dropBranch(r:Route,id:string){
  checkpoint()
  r.branches=r.branches?.filter(b=>b.id!==id)
  dropEmptyBranches(p,r)
  editRoute(r);changed()
}
export function syncCodeLink(r:Route){
  const link=inspector.querySelector('.codeLink'),hint=inspector.querySelector('#codeHint')
  if(link&&link.getAttribute('aria-pressed')!==String(!!r.autoCode))link.outerHTML=codeLink(!!r.autoCode)
  if(hint)hint.textContent=codeHint(!!r.autoCode)
}
function applyType(obj:Lettering,fd:FormData){
  obj.size=Number(fd.get('size'))
  const font=val(fd,'font'),bold=val(fd,'weight')
  obj.font=font==='Map default'?undefined:font as Font
  obj.bold=bold==='Map default'?undefined:bold==='Bold'
}
function editZone(z:Zone){
  const actions=`<div class="quick">${item('vertices','zone','Reshape')}</div><hr>`
  const extra='<hr>'+typeForm(z,14)
  inspect('Zone settings',actions+zoneForm(z,themeFor(p))+extra,{
    id:z.id,
    apply:(fd,t)=>{
      z.name=val(fd,'name');z.color=val(fd,'color');z.type=val(fd,'type');applyType(z,fd)
      const fill=zoneFills[Number(fd.get('zoneFill'))]??zoneFills[0]
      if(fill===zoneFills[0])delete z.opacity;else z.opacity=fill
      if(t.name==='zoneFill'){$('zoneFillOut').textContent=fill+'%';t.setAttribute('aria-valuetext',fill+'%')}
      $('zoneDays').hidden=z.type!=='Microtransit'
      if(t.name==='days')setServiceDay(z,t.value as ServiceDay,t.checked)
    }
  })
}
function serviceRow(r:Route,s:Stop,showRoute:boolean){
  const on=hasStop(r,s.id)&&serves(r,s)
  return `<label class="service">${showRoute?badge({...r,color:lineColor(p,r)}):''}<span>${esc(showRoute?r.name:s.name)}</span>
  <input type="checkbox" data-service="${r.id}" data-stop="${s.id}" ${on?'checked':''}><b>Stops</b><b>Passes</b></label>`
}
const realStops=(r:Route)=>allStops(r).map(id=>stop(id)!).filter(s=>!s.bend)
// Route settings link to the Stop service page, with how many stops the route serves.
function serviceLink(r:Route){
  const stops=realStops(r)
  if(!stops.length)return ''
  const served=stops.filter(s=>serves(r,s)).length
  return `<hr><button type="button" class="mode-nav" data-act="stop-service">${icon('stop')}Stop service<span class="styleName">${served} of ${stops.length}</span>${icon('right',16)}</button>`
}
// Which stops on the route it stops at and which it passes, one row each.
export function editService(r:Route){
  const stops=realStops(r)
  inspect('Stop service',`<p class="hint">${esc(r.name)} stops at the checked stops and passes the others.</p><div class="serviceList">${stops.map(s=>serviceRow(r,s,false)).join('')}</div>`,
    {id:r.id,sub:true,tall:true,back:()=>backToRoute(r.id),reopen:()=>{const k=route(r.id);if(k)editService(k)}})
}
export function editStop(s:Stop){
  if(s.bend){
    inspect('Route bend','<p>Drag the diamond to reshape this route.</p>',{id:s.id})
    return
  }
  const links=p.routes.filter(r=>r.stops[0]===s.id||r.stops.at(-1)===s.id)
  const actions=links.length>1?'<hr>'+links.map(k=>item('from-stop','line','Extend '+k.name,`data-rid="${k.id}"`)).join(''):''
  const nearby=p.routes.filter(r=>hasStop(r,s.id)||d.segments.get(r.id)?.some(seg=>length(minus(nearest(s,seg.a,seg.b),s))<.01))
  const service=nearby.length?'<label>Route service</label>'+nearby.map(r=>serviceRow(r,s,true)).join(''):''
  inspect('Stop settings',nameField('Stop name',s.name)+service+`<hr><label class="checkline"><input type="checkbox" name="show" ${s.hidden?'':'checked'}>Show stop label</label>
  ${typeForm(s,(d.counts.get(s.id)||0)>1?15:14)}
  ${actions}
  ${p.routes.some(r=>hasStop(r,s.id))?stopTransfers(s):''}`,{id:s.id,apply:fd=>{
    if(s.hidden&&fd.has('show'))p.labels=true
    s.name=val(fd,'name');s.hidden=!fd.has('show');applyType(s,fd)
  }})
}
// A label anchored to a stretch of route starts italic and small, in the label color.
export function editNote(pos:XY,n?:Note,landmark=false,on?:Anchor){
  const note:Note=n||(on?{id:uid(),x:pos.x,y:pos.y,text:'Label',color:labelInk,size:13,italic:true,on}:
    {id:uid(),x:pos.x,y:pos.y,text:landmark?'Landmark':'Label',color:landmark?landmarkInk:labelInk,size:landmark?15:18,symbol:landmark?'Landmark':undefined})
  if(!n){checkpoint();p.notes.push(note);cancel();changed()}
  const signs=note.symbol?symbols(note.symbol):''
  const visible=note.symbol?`<label class="checkline"><input type="checkbox" name="show" ${note.hidden?'':'checked'}>Show name</label>`:''
  const italic=note.symbol?'':`<label class="checkline"><input type="checkbox" name="italic" ${note.italic?'checked':''}>Italic</label>`
  const body=signs+field(note.symbol?'Name':'Text','name',note.text,120)+visible+anchorForm(note)+typeForm(note,note.size)+italic+colors('Color',note.color,themeFor(p))
  inspect(note.symbol?'Landmark settings':'Label settings',body,{
    id:note.id,focus:n?undefined:'name',
    apply:fd=>{
      note.text=val(fd,'name');note.color=val(fd,'color');applyType(note,fd)
      if(!note.symbol)note.italic=fd.has('italic')||undefined
      if(note.on){
        const side=val(fd,'side')
        note.on.side=side==='left'||side==='right'?side:undefined
        note.on.mark=fd.has('mark')||undefined
      }
      if(note.symbol){
        const symbol=val(fd,'symbol') as Landmark
        if(note.text===note.symbol&&symbol!==note.symbol){
          note.text=symbol
          inspector.querySelector<HTMLInputElement>('input[name=name]')!.value=symbol
        }
        note.symbol=symbol;note.hidden=!fd.has('show')
      }
    },

  })
}
// "On Crosstown, Museum to Central", with the side, the mark and Detach.
function anchorForm(n:Note){
  const on=n.on
  if(!on)return ''
  const name=(id:string)=>stop(id)?.name||'a stop'
  const side=on.side||'auto'
  const choice=(value:string,label:string)=>`<label class="${side===value?'on':''}"><input type="radio" name="side" value="${value}" ${side===value?'checked':''}>${label}</label>`
  return `<p class="hint onLine">On ${esc(route(on.route)?.name||'a route')}, ${esc(name(on.from))} to ${esc(name(on.to))}</p>
    <span class="fieldlabel" id="sideLabel">Side</span><div class="segmented" role="radiogroup" aria-labelledby="sideLabel">${choice('auto','Auto')}${choice('left','Left')}${choice('right','Right')}</div>
    <label class="checkline"><input type="checkbox" name="mark" ${on.mark?'checked':''}>Mark across the line</label>
    <div class="quick">${item('detach-note','unlink','Detach')}</div>`
}
// A detached label stays where it was drawn on the network map.
export function detachNote(n:Note){
  if(!n.on)return
  checkpoint()
  if(!single()){const at=placeSegmentLabels(p,v,d).find(l=>l.note===n);if(at)Object.assign(n,{x:at.pos.x,y:at.pos.y})}
  delete n.on
  changed();editNote(n,n)
}
export function copyLabel(id:string){
  const s=d.stops.get(id),z=chosenZone(id),source=s||z
  if(!source)return
  const origin=s||mean(z!.points),position=plus(plus(origin,source.label),pt(0,(source.size||14)+12))
  const copy:Note={...position,id:uid(),text:source.name,size:source.size||14,color:z?.color||themeFor(p).ink,font:source.font,bold:source.bold}
  checkpoint();p.notes.push(copy);editNote(copy,copy);changed()
}
export function editable(group:Group){
  if(canEdit(p,group))return true
  toast('Show and unlock the layer in Layers')
  return false
}
export function owner(id:string):Group{
  return terrain(id)?'base':route(id)||stop(id)?'transit':chosenZone(id)?'zones':'labels'
}
export function edit(id:string){
  if(!editable(owner(id)))return
  if(id==='legend'){legendSettings();return}
  const f=terrain(id)
  if(f&&!f.locked){editFeature(f);return}
  const r=route(id),z=chosenZone(id),s=stop(id),n=p.notes.find(k=>k.id===id)
  if(r)editRoute(r)
  if(z)editZone(z)
  if(s)editStop(s)
  if(n)editNote(n,n)
}
export function remove(id:string){
  if(id==='legend'){if(p.legend?.on)toggleLegend();return}
  const r=route(id)
  if(!obj(id)||!editable(owner(id))||terrain(id)?.locked)return
  closeEditor()
  checkpoint()
  if(terrain(id)){p.features=p.features.filter(f=>f.id!==id);baseSettings()}
  else if(r)removeRoute(p,r)
  else if(stop(id))removeStop(p,id)
  else{p.notes=p.notes.filter(n=>n.id!==id);p.zones=p.zones.filter(z=>z.id!==id)}
  setSel(undefined)
  if(r&&r.id===active&&tool==='line')cancel()
  if(r&&single()){cancel();setLastRouteView(v);setV(defaultView());home()}
  changed()
}
export function duplicate(id:string){
  const r=route(id),z=chosenZone(id),note=p.notes.find(n=>n.id===id)
  if(!editable(owner(id)))return
  const f=terrain(id)
  if(f&&!f.locked){
    checkpoint()
    const copy={...structuredClone(f),id:uid(),name:f.name.slice(0,74)+' copy',points:f.points.map(q=>plus(q,pt(p.grid,p.grid)))}
    p.features.splice(p.features.indexOf(f),0,copy)
    editFeature(copy);changed();return
  }
  if(!r&&!z&&!note)return
  closeEditor()
  checkpoint()
  const delta=pt(p.grid,p.grid)
  if(r){
    let n=0
    while(p.routes.some(k=>k.code===newRoute(n).code))n++
    const copy=newRoute(n)
    const stops=new Map<string,string>()
    for(const key of r.stops){
      if(stops.has(key))continue
      const s=stop(key)!
      if(!s.bend){stops.set(key,key);continue}
      const clone={...structuredClone(s),id:uid()}
      p.stops.push(clone);stops.set(key,clone.id)
    }
    const baseName=r.name.slice(0,48)+' copy'
    let name=recolorName(p,r.name,lineColor(p,copy),r.mode)
    if(name===r.name){name=baseName;for(let i=2;p.routes.some(k=>k.name===name);i++)name=baseName+' '+i}
    // A copy keeps its distinct numeric badge even when renamed later.
    const added={...structuredClone(r),id:copy.id,code:copy.code,autoCode:false,color:copy.color,customColor:false,
      name,visible:true,stops:r.stops.map(key=>stops.get(key)!),
      skipped:r.skipped?.map(key=>stops.get(key)!)}
    p.routes.push(added)
    setActive(copy.id);setSel({kind:'route',id:active})
    // A copy usually differs in the stops it serves, so it opens on Stop service.
    if(realStops(added).length)editService(added);else editRoute(added)
  }else if(z){
    const copy={...structuredClone(z),id:uid(),name:z.name+' copy',points:z.points.map(q=>plus(q,delta)),visible:true}
    p.zones.push(copy);setSel({kind:'zone',id:copy.id})
  }else if(note){
    const copy={...note,id:uid(),...plus(note,delta)}
    p.notes.push(copy);editNote(copy,copy)
  }
  changed()
}
export function swapPanel(open:()=>void){
  const panel=inspector.querySelector('.panelBody')
  const scroll=panel?.scrollTop||0
  const expanded=Array.from(panel?.querySelectorAll('details')??[],section=>section.open)
  open()
  inspector.querySelectorAll('details').forEach((section,i)=>{
    if(i<expanded.length)section.open=expanded[i]
  })
  inspector.querySelector('.panelBody')!.scrollTop=scroll
}
export function editFeature(f:Feature){
  if(f.locked||p.locked?.includes('base'))return
  if(!p.scenery||!f.visible){checkpoint();p.scenery=true;f.visible=true}
  inspect(f.kind+' settings',featureForm(f,p),{
    id:f.id,back:baseSettings,
    apply:(fd,t)=>{
      f.name=val(fd,'name');f.color=val(fd,'color');f.text=val(fd,'text')
      f.labelColor=val(fd,'labelColor')
      if(fd.has('outline')){f.outline=val(fd,'outline');f.filled=fd.has('filled')}
      f.width=Number(fd.get('width'));f.curve=Number(fd.get('curve'));f.opacity=Number(fd.get('opacity'))
      f.snap=fd.has('geoSnap');f.extend=fd.has('extend');f.exported=fd.has('exported');f.dashed=fd.has('dashed');f.decoration=fd.has('decoration')
      f.position=Number(fd.get('position'))
      if(t.name==='follow'){
        f.label=pt();f.follow=fd.has('follow');$('followFields').hidden=!f.follow
        setRange('offset',0)
      }
      if(t.name==='offset')f.label.y=Number(t.value)
      applyType(f,fd)
    }
  })
  changed()
}
export function setRange(key:string,value:number){
  const input=inspector.querySelector<HTMLInputElement>('input[name='+key+']')
  if(input){input.value=String(value);input.parentElement!.querySelector('output')!.textContent=input.value+input.dataset.unit}
}
export function dropVertex(f:Feature){
  if(corner<0){toast('Select a vertex first');return}
  if(f.points.length<=minimum(f.kind)){toast('Too few points');return}
  checkpoint();f.points.splice(corner,1);setCorner(-1);syncCorner(f);changed()
}
function syncCorner(f:Feature){
  const button=inspector.querySelector<HTMLButtonElement>('[data-act=drop-point]')
  if(button)button.disabled=f.points.length<=minimum(f.kind)
}
// Rebuild an open editor or layer list after a menu action changes what it shows.
export function refresh(id:string){
  if(editor?.id===id)swapPanel(editor.sub&&editor.reopen||(()=>edit(id)))
  else if(editor?.reopen===baseSettings)swapPanel(baseSettings)
}
// Route tools: straighten and lane order.
export function runStraighten(r:Route){
  if(!editable('transit'))return
  checkpoint()
  const n=straighten(p,r,p.snap?p.grid:0)
  if(!n){undo.pop();toast('Already straight');return}
  toast('Straightened '+plural(n,'point'));refresh(r.id);changed()
}
export function toggleSwap(a:string,b:string){
  checkpoint()
  const key=swapKey(a,b),list=p.laneSwaps??=[]
  const i=list.indexOf(key)
  if(i<0)list.push(key);else list.splice(i,1)
  if(!list.length)delete p.laneSwaps
  changed()
}
export function toggleTransfer(a:string,b:string){
  if(!editable('transit'))return
  checkpoint()
  const list=p.transfers??=[]
  const i=list.findIndex(t=>swapKey(...t)===swapKey(a,b))
  if(i<0)list.push([a,b]);else list.splice(i,1)
  if(!list.length)delete p.transfers
  dropTransfers(p);refresh(a);changed(a)
}
function routeTools(r:Route){
  const partners=lanePartners(p,d,r)
  const lanes=partners.length?`<label>Lane order</label>`+
    partners.map(k=>`<label class="checkline"><input type="checkbox" data-swap="${k.id}" ${p.laneSwaps?.includes(swapKey(r.id,k.id))?'checked':''}>Swap lanes with ${esc(k.name)}</label>`).join(''):''
  return `<hr><div class="quick">${item('straighten','straighten','Straighten route',r.stops.length<2?'disabled':'')}</div>${lanes}`
}
function stopTransfers(s:Stop){
  const {linked,near}=transferOptions(p,s)
  if(!linked.length&&!near.length)return ''
  return '<hr><label>Walking transfers</label>'+linked.map(k=>item('unlink-transfer','unlink','Remove transfer to '+k.name,`data-to="${k.id}"`)).join('')+
    near.map(k=>item('link-transfer','transfer','Add transfer to '+k.name,`data-to="${k.id}"`)).join('')
}
export function reorder(f:Feature,to:string){
  const i=p.features.indexOf(f),j={front:0,forward:i-1,backward:i+1,back:p.features.length-1}[to]
  if(j===undefined||j<0||j>=p.features.length||j===i)return
  checkpoint();p.features.splice(i,1);p.features.splice(j,0,f);refresh(f.id);changed()
}
// The sidebar form's own listeners, installed by app.ts in their place among the others.
export function installEditors(){
  inspector.addEventListener('submit',e=>{
    e.preventDefault()
    if(!editor)return
    if(pending){svg.focus({preventScroll:true});return}
    const data=new FormData(inspector),commit=editor.commit
    backToList()
    commit?.(data)
  })
  installColorPicker(inspector)
  inspector.addEventListener('focusout',()=>{setTyping(undefined)})
  inspector.addEventListener('input',e=>{
    const t=e.target as HTMLInputElement
    if(!editor?.apply||!t.name)return
    if(t.required)t.setCustomValidity(t.value.trim()?'':'Enter a value')
    if(!inspector.checkValidity())return
    // Coalesce keystrokes while a field has focus.
    if((editor.id||editor.live)&&typing!==t)checkpoint()
    setTyping(['text','number','range','color'].includes(t.type)?t:undefined)
    if(t.dataset.unit!==undefined)t.parentElement!.querySelector('output')!.textContent=t.value+t.dataset.unit
    editor.apply(new FormData(inspector),t)
    if(editor.id||editor.live)changed()
    else if(pending)render()
    else preview()
  })
}
export function addVertex(t:Target,q:XY){
  const f=terrain(t.id)!
  const pos=f.snap?snap(q,p.grid):q
  f.points.splice(t.i,0,pos);t.kind='corner';setCorner(t.i);syncCorner(f)
  return pos
}
// Insert a zone corner at a + handle; the target becomes that corner so a drag keeps moving it.
export function addZoneVertex(t:Target,q:XY){
  const z=chosenZone(t.id)!,pos=gridPoint(q)
  z.points.splice(t.i,0,pt(pos.x,pos.y));t.kind='vertex'
  return pt(pos.x,pos.y)
}
