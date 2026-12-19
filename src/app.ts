import {presets,prepare,canEdit,minimum,insertFeature,feature,harborScenery,type Kind,type Feature,type Group} from './features.ts'
import {scenery,drawFeature,vertices} from './scenery.ts'
import {basePanel,featureForm} from './baseUI.ts'
import {moving,traffic} from './vehicles.ts'
import {type Font,type Landmark,type ModeStyle,modeStyle,dashArray,gridName,gridNames,gridIndex,gridSizes,lineColor,themeFor,chooseStyle} from './styles.ts'
import {colors,installColorPicker} from './colorPicker.ts'
import {type Lettering,setService,serves,pt,scale,plus,minus,uid,mean,length,unit,clamp,sample,corridorDemo,newRoute,blank,isProject,removeStop,removeRoute,stopAt,palette,anchorFor,textColor,codeFrom,countStops,
  type Project,type Settings,type Route,type Note,type Zone,type XY,type Stop} from './model.ts'
import {layout,rounded,nearest,snap,elbow,coord,badgeWidth,type Drawing} from './geometry.ts'
import {drawNote,artwork,grid,tileLayer,esc,fontFace,badgeOffset,drawZone,type Camera,type Selection} from './render.ts'
import {modePanel,modePreview,vehicleIcon,styleCards,symbols,typeForm,icon,btn,item,sep,badge,header,side,tools,type Tool,toolRow,help,field,routeForm,zoneForm,toggle,inspectorForm,routeSample,action,codeLink,codeHint} from './ui.ts'
import {exportMap,readFeed} from './files.ts'
import {contextMenu,resolve,type Draft,type MenuTarget} from './contextMenu.ts'

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id)! as T
const svg=document.querySelector<SVGSVGElement>('#canvas')!
const dialog=$<HTMLDialogElement>('dialog'),menu=$('menu'),input=$<HTMLInputElement>('file')
const inspector=$<HTMLFormElement>('inspector'),navigatorPanel=$('navigator')
type Editor={
  id?:string, accent?:string, submit?:string, focus?:string,
  apply?:(data:FormData,field:HTMLInputElement)=>void, commit?:(data:FormData)=>void,
  preview?:()=>string, reopen?:()=>void, live?:boolean, back?:()=>void
}
let editor:Editor|undefined,typing:HTMLElement|undefined
document.head.appendChild(document.createElement('style')).textContent=fontFace
const prefix='transit-map-v1:'
const activeKey='transit-current-v1'
let persistent=true
function initial(){
  try{
    const raw=localStorage.getItem(prefix+localStorage.getItem(activeKey))
    if(raw){const saved=JSON.parse(raw);if(isProject(saved))return saved as Project}
  }catch{persistent=false}
  return sample()
}
let p=prepare(initial())
let shape:Feature|undefined,pending:Route|undefined,corner=-1,showVertices=true
let deferredPoints:XY[]=[]
const defaultView=():Settings=>({view:'network',routeId:'',layout:'drawn',sx:1,sy:1})
let v=defaultView(),d:Drawing=layout(p,v)
let tool:Tool='pointer',sel:Selection|undefined,active='',front=false,zoneDraft:Zone|undefined
let bendRoute='',nextBend=false,batching=false
let undo:Project[]=[],redo:Project[]=[]
let camera:Camera={center:pt(504,312),w:0,h:0,scale:1},base=1
let tipTimer=0,toastTimer=0,saveTimer=0,space=false
let modalSave:(data:FormData)=>void
// An open context menu: its target, the map point and the screen point it was opened at.
type Context={t?:Target,q:XY,x:number,y:number}
let ctx:Context|undefined,last:Context|undefined,menuAt=0,pressTimer=0
const mac=/Mac|iPhone|iPad/.test(navigator.platform)
// Alt, or Ctrl (Cmd on Mac, where Ctrl+click opens the context menu), makes the next click a bend.
const bendKey=(e:MouseEvent)=>e.altKey||(mac?e.metaKey:e.ctrlKey)
function toast(message:string){
  $('toast').textContent=message
  clearTimeout(toastTimer)
  toastTimer=window.setTimeout(()=>$('toast').textContent='',2600)
}
function save(){
  clearTimeout(saveTimer)
  try{
    localStorage.setItem(prefix+p.id,JSON.stringify(p))
    localStorage.setItem(activeKey,p.id);persistent=true
  }catch{persistent=false}
  const status=$('status')
  if(status){
    const label=persistent?'Saved on this device':'Not saved'
    status.innerHTML=icon(persistent?'saved':'unsaved',16);status.setAttribute('aria-label',label);status.dataset.tip=label
  }
  return persistent
}
function checkpoint(){
  if(batching)return
  typing=undefined
  undo.push(structuredClone(p));if(undo.length>80)undo.shift()
  redo=[]
}
function changed(flash?:string){
  clearTimeout(saveTimer);saveTimer=window.setTimeout(save,230)
  render(flash)
}
function historyChange(back:boolean){
  const draft=shape||zoneDraft
  if(draft){
    if(back&&draft.points.length)deferredPoints.push(draft.points.pop()!)
    if(!back&&deferredPoints.length)draft.points.push(deferredPoints.pop()!)
    render();return
  }
  if(pending){cancel();render();return}
  const prev=(back?undo:redo).pop()
  if(!prev)return
  const editing=editor?.id,reopen=editor?.reopen,scroll=inspector.querySelector('.panelBody')?.scrollTop
  const details=inspector.querySelector('details')?.open
  const expandedColors=inspector.querySelector('[data-act=palette]')?.getAttribute('aria-expanded')==='true'
  if(editor&&!editor.submit)closeEditor()
  ;(back?redo:undo).push(p)
  p=prev;sel=undefined;closeMenu()
  if(!p.routes.find(r=>r.id===active)&&tool==='line'){tool='pointer';active=''}
  if(v.view==='route'&&!p.routes.some(r=>r.id===v.routeId))v=defaultView()
  if(editing&&obj(editing)&&(!terrain(editing)||p.scenery&&terrain(editing)?.visible&&!terrain(editing)?.locked))edit(editing)
  else reopen?.()
  if(editor){
    const panel=inspector.querySelector('.panelBody')!,section=inspector.querySelector('details')
    if(section&&details)section.open=true
    if(expandedColors)inspector.querySelector<HTMLButtonElement>('[data-act=palette][aria-expanded=false]')?.click()
    panel.scrollTop=scroll||0
  }
  changed()
}
function openProject(next:Project,fit=true){
  cancel();p=prepare(next);v=defaultView();undo=[];redo=[];active='';save()
  render()
  if(fit)fitMap()
  else home()
}
function obj(id:string){
  return terrain(id)||p.routes.find(r=>r.id===id)||p.stops.find(s=>s.id===id)||p.notes.find(n=>n.id===id)||p.zones.find(z=>z.id===id)
}
function terrain(id:string){return p.features.find(f=>f.id===id)}
function route(id=active){return pending?.id===id?pending:p.routes.find(r=>r.id===id)}
function stop(id:string){return p.stops.find(s=>s.id===id)}
function chosenZone(id:string){return p.zones.find(z=>z.id===id)}
const single=()=>v.view==='route'
function resetPanel(){
  if(editor)return
  const scroll=navigatorPanel.querySelector('.scroll')?.scrollTop||0
  navigatorPanel.innerHTML=side(p,v,sel?.id||(tool==='line'?active:''))
  navigatorPanel.querySelector('.scroll')!.scrollTop=scroll
}
// The contextual action bar in the header. Its buttons follow the selection, the active drawing or the view.
type BarState={key:string,label:string,body:string,id?:string,accent?:string}
let barKey=''
const chip=(lead:string,name:string,sub='')=>`<span class="chip">${lead}<strong>${esc(name)}</strong>${sub?`<small>${sub}</small>`:''}</span>`
const dot=(color:string)=>`<span class="chipDot" style="background:${color}"></span>`
const swatch=(color:string)=>`<span class="chipZone" style="--c:${color}"></span>`
const plural=(n:number,word:string)=>`${n} ${word}${n===1?'':'s'}`
const modKey=()=>mac?'⌘Z':'Ctrl Z'
const more=(label:string)=>btn('bar-more','more',label,'','aria-haspopup="menu"',18)
function barState():BarState{
  const done=action('deselect','check','Done',{key:'Esc',cls:'outline'})
  if(single()){
    const r=route(v.routeId)
    return {key:'single',label:'Route view',accent:r&&lineColor(p,r),
      body:(r?chip(badge({...r,color:lineColor(p,r)}),r.name,'Route view')+sep:'')+action('network','network','Back to network')}
  }
  if(shape){
    const n=shape.points.length
    return {key:'shape',label:'Drawing '+shape.kind,body:chip(icon('layers',16),shape.name||shape.kind,plural(n,'point'))+sep+
      action('undo','undo','Undo point',{key:modKey(),extra:n?'':'disabled'})+
      action('terrain-snap','magnet','Snap',{cls:shape.snap?'on':'',extra:`aria-pressed="${shape.snap}"`})+sep+
      action('cancel','close','Discard',{key:'Esc'})+action('finish','check','Finish',{key:'↵',cls:'primary',extra:n<minimum(shape.kind)?'disabled':''})}
  }
  if(tool==='zone'&&zoneDraft?.points.length){
    const n=zoneDraft.points.length
    return {key:'zone-draft',label:'Drawing a zone',accent:zoneDraft.color,body:chip(swatch(zoneDraft.color),zoneDraft.name,plural(n,'corner'))+sep+
      action('undo','undo','Undo corner',{key:modKey(),extra:n?'':'disabled'})+sep+
      action('cancel','close','Discard',{key:'Esc'})+action('finish','check','Finish',{key:'↵',cls:'primary',extra:n<3?'disabled':''})}
  }
  if(tool==='line'&&route()&&!pending){
    const r=route()!,color=lineColor(p,r),n=countStops(p,r)
    const status=front?'Extending start':plural(n,'stop')
    return {key:'draw',label:'Drawing a route',accent:color,body:chip(dot(color),r.name,status)+sep+
      action('undo','undo','Undo point',{key:modKey(),extra:undo.length?'':'disabled'})+
      action('next-bend','bend','Bend next',{key:mac?'⌘ / Alt':'Ctrl / Alt',cls:nextBend?'on':'',extra:`aria-pressed="${nextBend}"`})+sep+
      action('finish','check','Done',{key:'↵',cls:'primary'})}
  }
  if(tool==='bend'){
    const r=bendRoute?route(bendRoute):undefined
    return {key:'bend',label:'Bend route',accent:r&&lineColor(p,r),body:chip(icon('bend',16),'Bend route',r?esc(r.name):'Any line')+sep+action('cancel','check','Done',{key:'Esc',cls:'outline'})}
  }
  const o=sel&&tool==='pointer'?resolve(p,{...sel,i:0}):undefined
  if(o){
    const id=o.obj.id,open=editor?.id===id
    if(o.type==='route'){
      const r=o.obj,color=lineColor(p,r)
      return {key:'route:'+id,id,label:'Route actions',accent:color,body:chip(badge({...r,color}),r.name)+sep+
        (open?'':action('route-edit','edit','Settings'))+
        action('extend','extend',r.stops.length?'Extend':'Draw route')+action('tool-stop','stop','Add stop')+
        action('bend-route','bend','Bend',{extra:r.stops.length<2?'disabled':''})+sep+
        action('isolate','strip','Route view')+more('More route actions')+sep+done}
    }
    if(o.type==='stop'){
      const s=o.obj
      if(s.bend)return {key:'bend:'+id,id,label:'Bend actions',body:chip(icon('bend',16),'Bend','On a route')+sep+
        action('make-stop','stop','Make stop')+action('remove','trash','Delete')+sep+done}
      const serving=p.routes.filter(r=>r.stops.includes(s.id)&&serves(r,s))
      const end=p.routes.find(r=>r.stops[0]===s.id||r.stops.at(-1)===s.id)
      const badges=serving.slice(0,4).map(r=>badge({...r,color:lineColor(p,r)})).join('')
      return {key:'stop:'+id,id,label:'Stop actions',body:chip('<span class="chipStop"></span>',s.name,badges?`<span class="chipBadges">${badges}</span>`:'')+sep+
        (open?'':action('route-edit','edit','Settings'))+
        (end?action('from-stop','extend','Extend from here',{extra:`data-rid="${end.id}"`}):'')+
        action('stop-label',s.hidden?'eye':'hide',s.hidden?'Show label':'Hide label')+
        (serving.length?action('make-bend','bend','Make bend'):'')+sep+more('More stop actions')+sep+done}
    }
    if(o.type==='zone'){
      const z=o.obj
      return {key:'zone:'+id,id,label:'Zone actions',accent:z.color,body:chip(swatch(z.color),z.name,esc(z.type))+sep+
        (open?'':action('zone-edit','edit','Settings'))+action('duplicate','copy','Duplicate')+action('zone-eye','hide','Hide')+sep+more('More zone actions')+sep+done}
    }
    if(o.type==='note'){
      const n=o.obj
      return {key:'note:'+id,id,label:n.symbol?'Landmark actions':'Label actions',accent:n.color,body:chip(icon(n.symbol?'landmark':'text',16),n.text||'Label',n.symbol?'Landmark':'Label')+sep+
        (open?'':action('route-edit','edit','Settings'))+action('duplicate','copy','Duplicate')+
        (n.symbol?action('note-name',n.hidden?'eye':'hide',n.hidden?'Show name':'Hide name'):'')+sep+more('More label actions')+sep+done}
    }
    if(o.type==='feature'){
      const f=o.obj
      return {key:'feature:'+id,id,label:'Basemap actions',body:chip(icon('layers',16),f.name,esc(f.kind))+sep+
        (open?'':action('feature-edit','edit','Settings'))+action('duplicate','copy','Duplicate')+sep+more('More basemap actions')+sep+done}
    }
  }
  return {key:'idle',label:'Map tools',body:toolRow(tool)}
}
function barMenu(el:HTMLElement,id:string){
  const o=resolve(p,{kind:sel?.kind||'route',id,i:0})
  if(!o)return
  const danger='data-danger="true"'
  const body={
    route:()=>item('duplicate','copy','Duplicate')+item('variant','branch','Add variant')+item('route-eye','hide','Hide route')+'<hr>'+item('remove','trash','Delete route',danger),
    stop:()=>item('reset-label','reset','Reset label position')+item('copy-label','copy','Duplicate label')+'<hr>'+item('remove','trash','Delete stop',danger),
    zone:()=>item('copy-label','copy','Duplicate label')+'<hr>'+item('remove','trash','Delete zone',danger),
    note:()=>item('remove','trash','Delete',danger),
    feature:()=>item('feature-eye','hide','Hide')+item('feature-lock','locked','Lock')+'<hr>'+item('remove','trash','Delete',danger),
  }[o.type]()
  popup(`<div data-id="${id}" role="menu" aria-label="More actions">${body}</div>`,el)
  menu.querySelector<HTMLButtonElement>('button')?.focus({preventScroll:true})
}
function renderHeader(undoable:boolean,redoable:boolean){
  const b=barState(),focused=document.activeElement?.closest<HTMLElement>('#header [data-act]')?.dataset.act
  const inBar=!!document.activeElement?.closest('#bar')
  const swap=b.key!==barKey
  barKey=b.key
  $('header').innerHTML=header(p,undoable,redoable,persistent,
    `<div id="bar" class="bar${b.accent?' tinted':''}" role="toolbar" aria-label="${esc(b.label)}" ${b.id?`data-id="${b.id}"`:''} ${b.accent?`style="--accent:${b.accent}"`:''}>${b.body}</div>`)
  const bar=$('bar')
  if(swap){
    ;[...bar.children].forEach((c,i)=>(c as HTMLElement).style.setProperty('--i',String(i)))
    bar.classList.add('swap')
    $('barStatus').textContent=b.key==='idle'?'':b.label
  }
  if(!focused)return
  // When the pressed button left with the old state, keep focus in the bar on its main action.
  const same=$('header').querySelector<HTMLElement>(`[data-act="${focused}"]:not(:disabled)`)
  const fallback=inBar?bar.querySelector<HTMLElement>('.primary:enabled')??bar.querySelector<HTMLElement>('button:enabled'):null
  ;(same??fallback)?.focus({preventScroll:true})
}
// Plus markers past each end of the selected route extend it from that end.
let handlesFor=''
function extendHandles(r:Route,enter:boolean){
  const ids=r.stops
  if(!ids.length)return ''
  return [0,1].map(end=>{
    if(end&&ids.length<2&&r.stops.length)return ''
    const a=d.stops.get(end?ids.at(-1)!:ids[0]),b=d.stops.get(end?ids.at(-2)!:ids[1])
    if(!a)return ''
    const away=b?unit(minus(a,b)):pt(end?1:-1,0)
    const offset=d.offsets.get(r.id)?.[end]
    let at=plus(a,scale(away,28))
    if(offset&&p.codes&&!r.hideCode&&length(offset)){
      const dir=unit(offset)
      at=plus(plus(a,offset),scale(dir,Math.abs(dir.x)*badgeWidth(r)/2+Math.abs(dir.y)*13+17))
    }
    const name=stop(end?ids.at(-1)!:ids[0])?.name||''
    return `<g data-kind="extend" data-id="${r.id}" data-i="${end}" transform="translate(${coord(at)})" role="button" aria-label="Extend from ${esc(name)}"><title>Extend from ${esc(name)}</title>
      <g class="extendHandle${enter?' enter':''}"><circle r="16" fill="transparent"/><circle r="11" fill="#6745eb" stroke="white" stroke-width="2.4"/><path d="M-4.6 0H4.6M0 -4.6V4.6" stroke="white" stroke-width="2.2" stroke-linecap="round"/></g></g>`
  }).join('')
}
function render(flash?:string){
  document.documentElement.classList.toggle('dark',!!p.dark)
  $('workspace').style.background=themeFor(p).paper
  const draft=shape||zoneDraft
  renderHeader(draft?!!draft.points.length:!!undo.length,draft?!!deferredPoints.length:!!redo.length)
  resetPanel()
  syncGrid()
  let guide=''
  if(tool==='line'&&route())guide=nextBend?'Click to place a bend':pending?'Click to place the first stop, or drag to draw':front?'Click or drag to extend the start':'Click to add stops, or drag to draw. Shift flips the bend.'
  if(tool==='zone')guide='Click to add corners. Click the first corner to close.'
  if(shape)guide=presets[shape.kind].area?'Click to add points. Click the first point to close.':'Click to add points. Press Enter to finish.'
  if(tool==='stop')guide='Click a line or the grid to place a stop'
  if(tool==='text')guide='Click to place or edit a label'
  if(tool==='bend')guide='Click or drag a line to add a bend'
  if(tool==='landmark')guide='Click to place a landmark'
  if(tool==='erase')guide='Click an item to erase'
  // Before a route or zone has its first point, the bar shows the tool pressed and the guide offers the exit.
  const drawing=tool==='line'&&!pending||tool==='zone'&&!!zoneDraft?.points.length||!!shape||tool==='bend'
  $('guide').innerHTML=guide&&!drawing?guide+btn('cancel','close','Exit tool  Esc'):guide
  $('attribution').innerHTML=p.street.on&&!single()?'<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>':''
  draw(flash)
}
function updateZoom(){
  $('zoom').innerHTML=btn('out','minus','Zoom out  −')+`<button class="pct" data-act="actual" data-tip="Reset zoom">${Math.round(camera.scale/base*100)}%</button>`+btn('in','add','Zoom in  +')+sep+btn('fit','fit','Fit map  0')
}
function draw(flash?:string){
  d=layout(p,v)
  svg.dataset.tool=space?'pan':tool
  const {center,w,h,scale:z}=camera
  const bg=single()||!p.street.on?'':tileLayer(p,camera)
  const f=sel&&terrain(sel.id)
  svg.innerHTML=`<g transform="translate(${w/2} ${h/2}) scale(${z}) translate(${-center.x} ${-center.y})">
    ${bg}<g id="terrain">${single()?'':scenery(p,true,showVertices?sel?.id:undefined)}</g>${p.dots?grid(p,camera):''}<g id="art">${artwork(p,v,d,sel,flash,true,tool==='bend'||tool==='line')}</g><g id="vehicles" pointer-events="none"></g><g id="draft" pointer-events="none"></g><g id="handles">${f&&showVertices&&f.visible&&!f.locked&&canEdit(p,'base')?vertices(f,z,corner):''}</g></g>`
  traffic(p,d,z)
  if(sel&&!f&&!single()&&tool==='pointer'&&canEdit(p,'labels'))labelHandle(sel.id)
  const picked=sel&&!single()&&tool==='pointer'&&canEdit(p,'transit')?resolve(p,{...sel,i:0}):undefined
  const handleKey=picked?.type==='route'?picked.obj.id:''
  if(picked?.type==='route')$('handles').insertAdjacentHTML('beforeend',extendHandles(picked.obj,handleKey!==handlesFor))
  handlesFor=handleKey
  preview()
  updateZoom()
  if(flash&&tool==='line'&&route()&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
    const line=svg.querySelector<SVGPathElement>(`[data-kind="route"][data-id="${active}"] path:last-child`)
    const stop=d.stops.get(flash)
    if(line&&stop){
      const weight=Number(line.getAttribute('stroke-width'))
      if(line.getAttribute('stroke-dasharray')!=='none'){
        line.animate([{strokeWidth:weight*.75},{strokeWidth:weight*1.2},{strokeWidth:weight}],{duration:310})
        return
      }
      const pathLength=line.getTotalLength()
      const overshoot=Math.min(30,pathLength*.25)
      const stretch=front?-overshoot:overshoot
      line.animate([
        {strokeDasharray:`${pathLength} ${pathLength}`,strokeDashoffset:stretch+'px',strokeWidth:weight*.75},
        {strokeDasharray:`${pathLength} ${pathLength}`,strokeDashoffset:'0px',strokeWidth:weight*1.15,offset:.65},
        {strokeDasharray:`${pathLength} ${pathLength}`,strokeDashoffset:'0px',strokeWidth:weight}
      ],{duration:235,easing:'ease-out'})
    }
  }
}
function home(){camera.center=pt(504,312);camera.scale=base;draw()}
function fitMap(){
  d=layout(p,v)
  draw()
  for(const ends of svg.querySelectorAll('.riverEnds'))ends.remove()
  const boxes=[...svg.querySelectorAll<SVGGElement>('#art,#terrain')].map(g=>g.getBBox()).filter(b=>b.width||b.height)
  if(!boxes.length){home();return}
  const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y))
  const box={x,y,width:Math.max(...boxes.map(b=>b.x+b.width))-x,height:Math.max(...boxes.map(b=>b.y+b.height))-y}
  camera.center=pt(box.x+box.width/2,box.y+box.height/2)
  camera.scale=clamp(Math.min((camera.w-70)/(box.width+38),(camera.h-170)/(box.height+26)),.02,2.1)
  draw()
}
function resize(){
  const old=base
  camera.w=svg.clientWidth;camera.h=svg.clientHeight
  base=Math.max(.1,Math.min((camera.w-46)/1020,(camera.h-145)/625))
  camera.scale*=base/old
  closeMenu();draw()
}
function place(e:{clientX:number,clientY:number}){
  const r=svg.getBoundingClientRect()
  return plus(camera.center,scale(pt(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2),1/camera.scale))
}
function zoom(factor:number,center=camera.center){
  const z=clamp(camera.scale*factor,Math.min(.04,base*.2),base*6)
  camera.center=plus(center,scale(minus(camera.center,center),camera.scale/z))
  camera.scale=z;draw()
}
function gridPoint(q:XY){return snap(q,p.snap?p.grid:0)}
function nearStop(q:XY){
  return [...d.stops.values()].filter(s=>!s.bend).find(s=>length(minus(s,q))*camera.scale<13||length(minus(s,gridPoint(q)))<.01)
}
function endStop(){
  const r=route()
  return r?stop(front?r.stops[0]:r.stops.at(-1)!):undefined
}
function preview(q?:XY,flip=false,alt=false){
  const g=$('draft')
  if(!g)return
  let body=editor?.preview?.()||''
  if(shape){
    const points=[...shape.points,...q?[shape.snap?snap(q,p.grid):q]:[]]
    const draft={...shape,points}
    body=drawFeature(draft,themeFor(p))+vertices(draft,camera.scale,-1,true)
  }
  if(tool==='zone'&&zoneDraft){
    const points=[...zoneDraft.points,...q?[gridPoint(q)]:[]]
    body=drawZone(points,zoneDraft.color)+points.map(point=>`<circle cx="${point.x}" cy="${point.y}" r="6" fill="white" stroke="${zoneDraft!.color}" stroke-width="3"/>`).join('')
  }
  if(q&&(tool==='line'||tool==='stop')){
    const bend=tool==='line'&&(nextBend||alt)
    const a=endStop(),b=(!bend&&nearStop(q))||gridPoint(q),color=tool==='line'&&route()?lineColor(p,route()!):'#6944ed'
    if(a&&tool==='line'){
      const style=modeStyle(p,route()!.mode),theme=themeFor(p),width=theme.width*style.width/100
      body+=`<path d="${rounded([a,...elbow(a,b,flip!==front),b],theme.radius)}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dashArray(style.pattern,width)}" fill="none" stroke-linecap="round" opacity=".55"/>`
    }
    body+=`<g transform="translate(${coord(b)})"><circle r="15" fill="${color}" opacity=".22"/>${bend?'<rect x="-5" y="-5" width="10" height="10" transform="rotate(45)" fill="white" stroke="#6745eb" stroke-width="2.5"/>':`<circle r="7" fill="white" stroke="${color}" stroke-width="3"/>`}</g>`
  }
  if(tool==='bend'&&q&&!drag){
    const segment=segmentAt(q,bendRoute)
    if(segment&&length(minus(q,segment.pos))*camera.scale<18)body+=`<g transform="translate(${coord(gridPoint(segment.pos))})"><rect x="-5" y="-5" width="10" height="10" transform="rotate(45)" fill="white" stroke="#6745eb" stroke-width="2.5"/></g>`
  }
  g.innerHTML=body
}
function cancel(){
  closeEditor()
  shape=undefined;corner=-1;showVertices=true;pending=undefined;deferredPoints=[]
  zoneDraft=undefined;sel=undefined;nextBend=false;bendRoute='';tool='pointer';front=false;closeMenu()
  document.body.classList.remove('opened')
}
function finish(){
  if(shape){
    if(shape.points.length<minimum(shape.kind)){toast('Add more points to finish');return}
    const f=shape;cancel();checkpoint();p.scenery=true;insertFeature(p,f)
    editFeature(f);changed();return
  }
  if(tool==='zone'&&zoneDraft){
    if(zoneDraft.points.length<3){toast('Place at least three corners');return}
    const z=zoneDraft;cancel();checkpoint();p.zones.push(z);sel={id:z.id,kind:'zone'};changed();return
  }
  cancel();render()
}
function extend(r:Route,start=false){
  if(!editable('transit'))return
  cancel();active=r.id;front=start;tool='line'
  if(!r.visible){checkpoint();r.visible=true;changed()}
  else render()
}
function use(t:Tool){
  if(single()&&t!=='pointer')return
  if(['line','bend','stop'].includes(t)&&!editable('transit')||t==='zone'&&!editable('zones')||['text','landmark'].includes(t)&&!editable('labels'))return
  if(editor&&t==='pointer'&&!pending){
    tool=t;render();return
  }
  cancel()
  if(t==='line'){
    editRoute()
    tool='line';document.body.classList.remove('opened')
    svg.focus({preventScroll:true});render();return
  }
  if(t==='zone')zoneDraft={id:uid(),color:palette[(4+p.zones.length)%palette.length],name:'Zone '+(p.zones.length+1),type:'Microtransit',points:[],visible:true,label:pt()}
  tool=t;render()
}
function segmentAt(q:XY,id?:string){
  let best=Infinity,match:{r:Route,index:number,pos:XY}|undefined
  for(const [rid,edges] of d.segments){
    if(id&&id!==rid)continue
    for(const s of edges){
      const pos=nearest(q,s.a,s.b),dist=length(minus(pos,q))
      if(dist<best&&(id||dist*camera.scale<13)){best=dist;match={r:s.r,index:s.index,pos}}
    }
  }
  return match
}
// Every route whose line runs through a point, so a stop placed on a shared
// corridor is served by each route there rather than only the nearest one.
function segmentsThrough(q:XY,at:XY,first:{r:Route,index:number,pos:XY}){
  const list=[first]
  for(const [rid,edges] of d.segments){
    if(rid===first.r.id)continue
    let best=Infinity,match:{r:Route,index:number,pos:XY}|undefined
    for(const s of edges){
      const pos=nearest(at,s.a,s.b),dist=Math.min(length(minus(pos,at)),length(minus(nearest(q,s.a,s.b),q)))
      if(dist<best){best=dist;match={r:s.r,index:s.index,pos}}
    }
    if(match&&best<1)list.push(match)
  }
  return list
}
function insertOnRoutes(s:Stop,q:XY,first:{r:Route,index:number,pos:XY}){
  for(const seg of segmentsThrough(q,s,first)){
    if(seg.r.stops.includes(s.id))continue
    if(seg.r.stops.some(k=>length(minus(stop(k)!,s))<.01))continue
    seg.r.stops.splice(seg.index,0,s.id)
  }
}
function placeStop(q:XY,target:Selection|undefined,bend:boolean,reverse:boolean){
  const old=bend&&tool==='line'?undefined:nearStop(q)
  if(tool==='stop'&&old){editStop(stop(old.id)!);return}
  const r=route()
  const segment=tool==='stop'?segmentAt(q,target?.kind==='route'?target.id:undefined):undefined
  const point=old||gridPoint(segment?.pos||q)
  const s=old||stopAt(point,'Stop '+(1+p.stops.filter(s=>!s.bend).length))
  if(!old&&bend&&tool==='line'){s.bend=true;s.name='Bend'}
  if(tool==='line'&&r){
    const a=endStop()
    if(a&&(a.id===s.id||length(minus(s,a))<.01))return
    nextBend=false
    checkpoint()
    if(pending){p.routes.push(pending);pending=undefined;closeEditor()}
    if(a&&reverse){
      const b=elbow(a,s,!front)[0]
      if(b){const via=stopAt(b,'Bend');via.bend=true;p.stops.push(via);front?r.stops.unshift(via.id):r.stops.push(via.id)}
    }
    if(front)r.badges[0]=pt();else r.badges[1]=pt()
    front?r.stops.unshift(s.id):r.stops.push(s.id)
  }else{
    checkpoint()
    if(segment)insertOnRoutes(s,segment.pos,segment)
  }
  if(!old)p.stops.push(s)
  changed(s.id)
}
// Drag to draw: the stroke is a guide while held, then simplified into bends with a stop where it ends.
function previewStroke(points:XY[]){
  const g=$('draft'),r=route()
  if(!g||!r)return
  const a=endStop(),line=[...a?[a]:[],...points]
  g.innerHTML=`<path d="M${line.map(coord).join('L')}" stroke="${lineColor(p,r)}" stroke-width="${3/camera.scale}" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".7"/>`
}
function simplify(points:XY[],tolerance:number):XY[]{
  if(points.length<3)return points
  const a=points[0],b=points.at(-1)!
  let worst=0,at=0
  for(let i=1;i<points.length-1;i++){
    const dist=length(minus(points[i],nearest(points[i],a,b)))
    if(dist>worst){worst=dist;at=i}
  }
  if(worst<=tolerance)return [a,b]
  return [...simplify(points.slice(0,at+1),tolerance).slice(0,-1),...simplify(points.slice(at),tolerance)]
}
function commitStroke(stroke:XY[]){
  const r=route()
  if(!r)return
  // A stroke that starts at the first stop extends the start of the route.
  const first=stop(r.stops[0]),last=stop(r.stops.at(-1)!),near=(s:Stop|undefined)=>!!s&&length(minus(s,stroke[0]))*camera.scale<16
  if(r.stops.length>1&&near(first)&&!near(last))front=true
  else if(near(last))front=false
  const tolerance=Math.max(10/camera.scale,p.snap?p.grid/2:0)
  const points=simplify(stroke,tolerance)
  // Without a route to extend, where the stroke begins is the first stop.
  const corners=endStop()?points.slice(1):points
  checkpoint();batching=true
  try{
    corners.forEach((q,i)=>{
      const end=i===corners.length-1||!endStop()&&i===0
      placeStop(q,undefined,!end&&!nearStop(q),false)
    })
  }finally{batching=false}
  nextBend=false
}
function modal(title:string,body:string,submit:string,fn:(fd:FormData)=>void){
  closeMenu()
  modalSave=fn
  dialog.innerHTML=`<form><div class="modalhead"><h2>${esc(title)}</h2>${btn('dismiss','close','Close','','type="button"',20)}</div>${body}
    <div class="actions">
    ${submit?'<button type="button" class="button outline" data-act="dismiss">Cancel</button>':''}
    <button type="submit" class="button primary">${esc(submit||'Done')}</button></div></form>`
  dialog.showModal()
  const box=dialog.querySelector<HTMLInputElement>('input[name="name"]')
  if(box){box.focus();box.select()}
}
dialog.addEventListener('submit',e=>{
  e.preventDefault()
  const form=e.target as HTMLFormElement
  for(const el of form.querySelectorAll<HTMLInputElement>('input[required]')){
    if(!el.value.trim()){el.value='';el.reportValidity();return}
  }
  const fd=new FormData(form)
  dialog.close();modalSave(fd)
})
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()})
const val=(f:FormData,key:string)=>String(f.get(key)||'').trim()
function closeEditor(){
  if(!editor)return
  typing=undefined;editor=undefined
  inspector.hidden=true;inspector.replaceChildren();delete inspector.dataset.id
  navigatorPanel.hidden=false;sel=undefined
}
function backToList(){
  const back=editor?.back
  if(pending)cancel()
  else closeEditor()
  if(back){back();return}
  render()
  if(!matchMedia('(max-width:930px)').matches)svg.focus({preventScroll:true})
}
function inspect(title:string,body:string,options:Editor){
  if(options.id||options.apply)cancel()
  else{closeEditor();closeMenu()}
  editor=options
  const {id,submit,focus,accent}=options
  if(id){
    inspector.dataset.id=id
    sel={id,kind:route(id)?'route':stop(id)?'stop':chosenZone(id)?'zone':terrain(id)?'feature':'note'}
    if(route(id))active=id
  }
  navigatorPanel.hidden=true;inspector.hidden=false
  inspector.innerHTML=inspectorForm(title,body,submit||'Done',id,accent)
  if(matchMedia('(max-width:930px)').matches)document.body.classList.add('opened')
  render()
  if(focus){
    const field=inspector.querySelector<HTMLInputElement>(`input[name="${focus}"]`)!
    field.focus({preventScroll:true});field.select()
  }
}
inspector.addEventListener('submit',e=>{
  e.preventDefault()
  if(!editor)return
  if(pending){svg.focus({preventScroll:true});return}
  const data=new FormData(inspector),commit=editor.commit
  backToList()
  commit?.(data)
})
installColorPicker(inspector)
inspector.addEventListener('focusout',()=>{typing=undefined})
inspector.addEventListener('input',e=>{
  const t=e.target as HTMLInputElement
  if(!editor?.apply||!t.name)return
  if(t.required)t.setCustomValidity(t.value.trim()?'':'Enter a value')
  if(!inspector.checkValidity())return
  // Coalesce keystrokes while a field has focus.
  if((editor.id||editor.live)&&typing!==t)checkpoint()
  typing=['text','number','range','color'].includes(t.type)?t:undefined
  if(t.dataset.unit!==undefined)t.parentElement!.querySelector('output')!.textContent=t.value+t.dataset.unit
  editor.apply(new FormData(inspector),t)
  if(editor.id||editor.live)changed()
  else if(pending)render()
  else preview()
})
function editRoute(exists?:Route){
  let n=p.routes.length
  while(p.routes.some(r=>r.code===newRoute(n).code))n++
  const r=exists||newRoute(n)
  const display={...r,color:lineColor(p,r)}
  const body=(exists?'':routeSample(p,display))+routeForm(display,themeFor(p))+(exists?serviceList(r):'')
  inspect(exists?'Route settings':'New route',body,{
    id:exists?.id,accent:exists?btn('bar-more','more','More route actions','','type="button" aria-haspopup="menu"',18):'',
    apply:(fd,t)=>{
      const color=val(fd,'color')
      if(color!==lineColor(p,r)){r.customColor=true;r.color=color}
      if(t.name==='code')r.autoCode=false
      const name=val(fd,'name'),code=t.name==='name'&&r.autoCode?codeFrom(name)||r.code:val(fd,'code')
      if(code!==val(fd,'code'))inspector.querySelector<HTMLInputElement>('input[name=code]')!.value=code
      Object.assign(r,{name,code,mode:val(fd,'mode'),frequency:val(fd,'frequency'),days:fd.getAll('days'),hideCode:!fd.has('show')})
      syncCodeLink(r)
      inspector.querySelector('.mode-label .vehicle-icon')!.outerHTML=vehicleIcon(r.mode,color)
      if(!exists)inspector.querySelector('.sample')!.outerHTML=routeSample(p,{...r,color})
      const tag=inspector.querySelector<HTMLElement>('.sample .badge')
      if(tag){
        tag.textContent=r.code;tag.style.background=color;tag.style.color=textColor(color)
        tag.style.visibility=r.hideCode?'hidden':'visible'
      }
    }
  })
  if(!exists){
    pending=r;active=r.id
    inspector.querySelector('.panelFoot')!.innerHTML='<button type="button" class="button outline" data-act="back">Cancel</button>'
  }
}
function syncCodeLink(r:Route){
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
  const actions=`<div class="quick">${item('vertices','zone','Reshape')}${item('duplicate','copy','Duplicate')}</div><hr>`
  const extra='<hr>'+typeForm(z,14)+item('copy-label','copy','Duplicate label')
  inspect('Zone settings',actions+zoneForm(z,themeFor(p))+extra,{
    id:z.id,
    apply:fd=>{z.name=val(fd,'name');z.color=val(fd,'color');z.type=val(fd,'type');applyType(z,fd)}
  })
}
function serviceRow(r:Route,s:Stop,showRoute:boolean){
  const on=r.stops.includes(s.id)&&serves(r,s)
  return `<label class="service">${showRoute?badge({...r,color:lineColor(p,r)}):''}<span>${esc(showRoute?r.name:s.name)}</span>
  <input type="checkbox" data-service="${r.id}" data-stop="${s.id}" ${on?'checked':''}><b>Stops</b><b>Passes</b></label>`
}
function serviceList(r:Route){
  const stops=[...new Set(r.stops)].map(id=>stop(id)!).filter(s=>!s.bend)
  if(!stops.length)return ''
  return `<details class="serviceList"><summary>Stop service</summary>${stops.map(s=>serviceRow(r,s,false)).join('')}</details>`
}
function editStop(s:Stop){
  if(s.bend){
    inspect('Route bend','<p>Drag the diamond to reshape this route.</p>'+item('make-stop','stop','Convert to stop'),{id:s.id})
    return
  }
  const links=p.routes.filter(r=>r.stops[0]===s.id||r.stops.at(-1)===s.id)
  const actions=links.length?'<hr>'+links.map(k=>item('from-stop','line','Extend '+k.name,`data-rid="${k.id}"`)).join(''):''
  const nearby=p.routes.filter(r=>r.stops.includes(s.id)||d.segments.get(r.id)?.some(seg=>length(minus(nearest(s,seg.a,seg.b),s))<.01))
  const service=nearby.length?'<label>Route service</label>'+nearby.map(r=>serviceRow(r,s,true)).join(''):''
  inspect('Stop settings',field('Stop name','name',s.name)+service+`<hr><label class="checkline"><input type="checkbox" name="show" ${s.hidden?'':'checked'}>Show stop label</label>
  ${typeForm(s,(d.counts.get(s.id)||0)>1?15:14)}
  ${item('reset-label','reset','Reset label position')}${item('copy-label','copy','Duplicate label')}${actions}
  ${nearby.length?item('make-bend','bend','Convert to bend'):''}`,{id:s.id,apply:fd=>{
    if(s.hidden&&fd.has('show'))p.labels=true
    s.name=val(fd,'name');s.hidden=!fd.has('show');applyType(s,fd)
  }})
}
function editNote(pos:XY,n?:Note,landmark=false){
  const note:Note=n||{id:uid(),x:pos.x,y:pos.y,text:landmark?'Airport':'Label',color:landmark?'#164d94':'#273249',size:landmark?15:18,symbol:landmark?'Airport':undefined}
  const name=note.symbol?'landmark':'label'
  const signs=note.symbol?symbols(note.symbol):''
  const visible=note.symbol?`<label class="checkline"><input type="checkbox" name="show" ${note.hidden?'':'checked'}>Show name</label>`:''
  const body=signs+field(note.symbol?'Name':'Text','name',note.text,120)+visible+typeForm(note,note.size)+colors('Color',note.color,themeFor(p))
  inspect(n?(note.symbol?'Landmark settings':'Label settings'):'Add '+name,body+(n?'<hr>'+item('duplicate','copy','Duplicate'):''),{
    id:n?.id,submit:n?undefined:'Add '+name,focus:n?undefined:'name',
    apply:fd=>{
      note.text=val(fd,'name');note.color=val(fd,'color');applyType(note,fd)
      if(note.symbol){
        const symbol=val(fd,'symbol') as Landmark
        if(note.text===note.symbol&&symbol!==note.symbol){
          note.text=symbol
          inspector.querySelector<HTMLInputElement>('input[name=name]')!.value=symbol
        }
        note.symbol=symbol;note.hidden=!fd.has('show')
      }
    },
    preview:n?undefined:()=>drawNote(note,themeFor(p)),
    commit:n?undefined:()=>{checkpoint();p.notes.push(note);cancel();sel={kind:'note',id:note.id};changed()}
  })
}
function copyLabel(id:string){
  const s=d.stops.get(id),z=chosenZone(id),source=s||z
  if(!source)return
  const origin=s||mean(z!.points),position=plus(plus(origin,source.label),pt(0,(source.size||14)+12))
  const copy:Note={...position,id:uid(),text:source.name,size:source.size||14,color:z?.color||themeFor(p).ink,font:source.font,bold:source.bold}
  checkpoint();p.notes.push(copy);editNote(copy,copy);changed()
}
function closeMenu(){menu.innerHTML='';menu.className='';menu.removeAttribute('role');ctx=undefined;hideTip()}
// Escape returns focus to the popup's button, or to the map after a map menu.
function dismissMenu(){
  // The header redraws on each change, so look the button up again by its action.
  const act=popFrom?.dataset.act
  const from=ctx||!popFrom?undefined:popFrom.isConnected?popFrom:act?document.querySelector<HTMLElement>(`header [data-act="${act}"]`)??undefined:undefined
  closeMenu();popFrom=undefined
  ;(from??svg).focus({preventScroll:true})
}
// The button that opened a popup menu takes focus back when it closes.
let popFrom:HTMLElement|undefined
function popup(body:string,target:HTMLElement){
  popFrom=target
  const rect=target.getBoundingClientRect()
  const x=rect.left,y=rect.bottom+6
  menu.className='';menu.removeAttribute('role')
  menu.innerHTML=body
  const mw=menu.offsetWidth,mh=menu.offsetHeight
  menu.style.left=clamp(x,8,innerWidth-mw-8)+'px'
  menu.style.top=clamp(y+mh>innerHeight-8?rect.top-mh-6:y,8,innerHeight-mh-8)+'px'
}
function projectMenu(el:HTMLElement){
  popup(item('rename','edit','Rename project')+item('save-copy','copy','Save a copy')+'<hr>'+item('new','new','New project')+item('open','folder','Open project')+item('sample','reset','Open demo copy')+item('corridor','branch','Shared routes demo')+'<hr>'+
    item('json','json','Download project')+item('import','upload','Import project')+item('gtfs','map','Import GTFS ZIP')+'<hr>'+item('clear','trash','Clear map','data-danger="true"'),el)
}
function editable(group:Group){
  if(canEdit(p,group))return true
  toast('Show and unlock the layer in Layers')
  return false
}
function owner(id:string):Group{
  return terrain(id)?'base':route(id)||stop(id)?'transit':chosenZone(id)?'zones':'labels'
}
function edit(id:string){
  if(!editable(owner(id)))return
  const f=terrain(id)
  if(f&&!f.locked){editFeature(f);return}
  const r=route(id),z=chosenZone(id),s=stop(id),n=p.notes.find(k=>k.id===id)
  if(r)editRoute(r)
  if(z)editZone(z)
  if(s)editStop(s)
  if(n)editNote(n,n)
}
function remove(id:string){
  const r=route(id)
  if(!obj(id)||!editable(owner(id))||terrain(id)?.locked)return
  closeEditor()
  checkpoint()
  if(terrain(id)){p.features=p.features.filter(f=>f.id!==id);baseSettings()}
  else if(r)removeRoute(p,r)
  else if(stop(id))removeStop(p,id)
  else{p.notes=p.notes.filter(n=>n.id!==id);p.zones=p.zones.filter(z=>z.id!==id)}
  sel=undefined
  if(r&&r.id===active&&tool==='line')cancel()
  if(r&&single()){cancel();v=defaultView();home()}
  changed()
}
function duplicate(id:string,variant=false){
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
      if(variant&&!s.bend){stops.set(key,key);continue}
      const clone={...structuredClone(s),id:uid(),...plus(s,variant?pt():delta)}
      p.stops.push(clone);stops.set(key,clone.id)
    }
    const baseName=r.name.slice(0,48)+(variant?' limited':' copy')
    let name=baseName
    for(let i=2;p.routes.some(k=>k.name===name);i++)name=baseName+' '+i
    // A copy keeps its distinct numeric badge even when renamed later.
    const added={...structuredClone(r),id:copy.id,code:copy.code,autoCode:false,color:copy.color,customColor:false,
      name,visible:true,stops:r.stops.map(key=>stops.get(key)!),
      skipped:r.skipped?.map(key=>stops.get(key)!)}
    p.routes.push(added)
    active=copy.id;sel={kind:'route',id:active}
    if(variant){
      editRoute(added)
      const section=inspector.querySelector('details')
      if(section){section.open=true;section.scrollIntoView({block:'nearest'})}
    }
  }else if(z){
    const copy={...structuredClone(z),id:uid(),name:z.name+' copy',points:z.points.map(q=>plus(q,delta)),visible:true}
    p.zones.push(copy);sel={kind:'zone',id:copy.id}
  }else if(note){
    const copy={...note,id:uid(),...plus(note,delta)}
    p.notes.push(copy);editNote(copy,copy)
  }
  changed()
}
function changeView(id?:string){
  if(id&&!route(id))return
  if(!id&&single()){v=defaultView();cancel();render();fitMap();return}
  const r=route(id||active)||p.routes[0]
  if(!r){toast('Add a route first');return}
  cancel();active=r.id
  v={...v,view:'route',routeId:r.id}
  render();fitMap()
}
function setting(act:string,ic:string,name:string,enabled:boolean){
  return `<div class="setting">${icon(ic)}${name}${toggle(act,name,enabled)}</div>`
}
function swapPanel(open:()=>void){
  const panel=inspector.querySelector('.panelBody')
  const scroll=panel?.scrollTop||0,expanded=panel?.querySelector('details')?.open
  open()
  const details=inspector.querySelector('details')
  if(details)details.open=!!expanded
  inspector.querySelector('.panelBody')!.scrollTop=scroll
}
let selectedMode='Bus'
function modeSettings(){
  inspect('Style by mode',modePanel(p,selectedMode),{back:styleSettings,reopen:modeSettings,live:true,apply:fd=>{
    const styles=p.modeStyles??={}
    styles[selectedMode]={width:Number(fd.get('modeWidth')),stop:Number(fd.get('modeStop')),pattern:val(fd,'pattern') as ModeStyle['pattern']}
    inspector.querySelector('.mode-card [aria-expanded=true] .mode-preview')!.outerHTML=modePreview(p,selectedMode)
  }})
}
function styleSettings(){
  inspect('Map style',styleCards(p),{reopen:styleSettings,live:true,apply:(fd,t)=>{
    const m=p.mods??={}
    if(p.dark&&t.name==='paper')m.nightPaper=t.value
    else if(p.dark&&t.name==='ink')m.nightInk=t.value
    else if(t.name.startsWith('swatch'))m.palette=themeFor(p).palette.map((_,i)=>val(fd,'swatch'+i))
    else if(t.name==='width'||t.name==='radius')m[t.name]=Number(t.value)
    else Object.assign(m,{[t.name]:t.value})
    const preview=document.createElement('div')
    preview.innerHTML=styleCards(p)
    inspector.querySelector('.styles')!.replaceChildren(...preview.querySelector('.styles')!.children)
  }})
}
function baseSettings(){
  cancel()
  inspect('Layers',basePanel(p),{reopen:baseSettings,live:true,apply:(fd,t)=>{
    if(['lat','lon','z','opacity'].includes(t.name))p.street[t.name as 'lat']=Number(fd.get(t.name))
  }})
}
function newFeature(kind:Kind){
  if(p.locked?.includes('base'))return
  cancel();shape=feature(kind,1+p.features.filter(f=>f.kind===kind).length)
  tool='terrain';svg.focus({preventScroll:true});render()
}
function editFeature(f:Feature){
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
function setRange(key:string,value:number){
  const input=inspector.querySelector<HTMLInputElement>('input[name='+key+']')
  if(input){input.value=String(value);input.parentElement!.querySelector('output')!.textContent=input.value+input.dataset.unit}
}
function dropVertex(f:Feature){
  if(corner<0){toast('Select a vertex first');return}
  if(f.points.length<=minimum(f.kind)){toast('Too few points');return}
  checkpoint();f.points.splice(corner,1);corner=-1;syncCorner(f);changed()
}
function syncCorner(f:Feature){
  const button=inspector.querySelector<HTMLButtonElement>('[data-act=drop-point]')
  if(button)button.disabled=f.points.length<=minimum(f.kind)
}
function changeGroup(g:Group,lock:boolean){
  checkpoint()
  if(!lock&&g==='base')p.scenery=!p.scenery
  else{
    const list=lock?p.locked??=[]:p.hidden??=[]
    const i=list.indexOf(g)
    if(i<0)list.push(g)
    else list.splice(i,1)
  }
  swapPanel(baseSettings);changed()
}
function viewControls(id:string){
  return `<div class="view-head"><strong>View</strong><span>Not part of exports</span></div>
    <label for="${id}">Grid size <output for="${id}" data-grid-name></output></label>
    <input id="${id}" data-grid-size type="range" min="0" max="${gridSizes.length-1}" step="1">
    <div class="ticks" aria-hidden="true">${gridNames.map(()=>'<i></i>').join('')}</div>
    <div class="grid-ends" aria-hidden="true"><span>${gridNames[0]}</span><span>${gridNames.at(-1)}</span></div>`+
    setting('dots','grid','Show grid',p.dots)+setting('snap','magnet','Snap to grid',p.snap)+'<hr>'+
    setting('vehicles','Bus','Animated vehicles',moving(p))
}
// Keep the lower-right controls mounted during redraws so a drag keeps its pointer and focus.
$('bottom').innerHTML=`<div id="viewDock" class="float">
    ${btn('snap','magnet','Snap to grid','','id="snapButton"')}${sep}
    <button id="viewButton" class="view-btn" data-act="view" aria-label="View settings" aria-describedby="gridValue" aria-controls="viewPanel" aria-expanded="false">
      ${icon('sliders',17)}<span>View</span><span id="gridValue" data-grid-name></span>${icon('up',15)}
    </button>
    <div id="viewPanel" class="float" role="group" aria-label="View settings" hidden>
      <div class="view-body">${viewControls('gridSize')}</div>
    </div>
  </div>${btn('help','help','Keyboard shortcuts  ?','float help','',20)}`
const viewDock=$('viewDock'),viewButton=$('viewButton'),viewPanel=$('viewPanel')
function syncGrid(){
  const name=gridName(p.grid),snapButton=$('snapButton')
  snapButton.classList.toggle('chosen',p.snap)
  snapButton.setAttribute('aria-pressed',String(p.snap))
  snapButton.dataset.tip=p.snap?'Disable snapping':'Enable snapping'
  for(const field of document.querySelectorAll<HTMLInputElement>('[data-grid-size]')){
    field.value=String(gridIndex(p.grid))
    field.setAttribute('aria-valuetext',name)
  }
  for(const label of document.querySelectorAll('[data-grid-name]'))if(label.textContent!==name)label.textContent=name
  const states={dots:p.dots,snap:p.snap,labels:p.labels,codes:p.codes,vehicles:moving(p),street:p.street.on}
  for(const [key,on] of Object.entries(states)){
    for(const button of document.querySelectorAll(`.switch[data-act="${key}"]`))button.setAttribute('aria-checked',String(on))
  }
}
function showViewPanel(open:boolean){
  viewPanel.hidden=!open
  viewButton.setAttribute('aria-expanded',String(open))
  if(open){
    document.body.classList.remove('opened')
    $('gridSize').focus({preventScroll:true})
  }
}
function downloadProject(){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}))
  a.download=p.name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function saveCopy(){
  modal('Save a copy',field('Copy name','name',p.name.slice(0,54)+' copy')+'<p class="hint">The copy opens here. The original stays in Open project.</p>','Save copy',fd=>{
    save();p.id=uid();undo=[];redo=[]
    p.name=val(fd,'name')
    const ok=save()
    if(!ok)downloadProject()
    render();toast(ok?'Saved a copy':'Storage is full. Copy downloaded.')
  })
}
function openList(){
  const projects:Project[]=[]
  try{
    save()
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i)!
      if(!key.startsWith(prefix))continue
      const record=JSON.parse(localStorage.getItem(key)!)
      if(isProject(record))projects.push(record)
    }
  }catch{toast('Browser storage unavailable')}
  modal('Open project','<div class="projectList">'+projects.map(q=>item('load','folder',q.name,`data-id="${q.id}"`)).join('')+'<hr>'+item('import','upload','Open a JSON file')+'</div>','',()=>{})
}
function filePrompt(gtfs:boolean){
  input.value='';input.accept=gtfs?'.zip':'.json'
  input.onchange=async()=>{
    const f=input.files?.[0];if(!f)return
    try{
      let next:Project
      if(gtfs){
        toast('Reading transit feed…')
        next=await readFeed(f)
      }else{
        next=JSON.parse(await f.text())
        if(!isProject(next))throw Error()
        next.id=uid()
      }
      save();openProject(next)
      toast(gtfs?'Imported '+next.routes.length+' routes · one trip pattern per route':'Project imported')
    }catch(e){toast(gtfs&&e instanceof Error?e.message:'Could not open the project file')}
  }
  input.click()
}
function exportDialog(){
  modal('Export map',`<label>File format<select name="format"><option value="svg">SVG · Vector</option><option value="png">PNG · Image</option><option value="jpeg">JPEG · Image</option></select></label>
    <label>Area<select name="area"><option value="full">Entire ${single()?'route':'network'}</option><option value="screen">Current view</option></select></label>
    <label>Image resolution<select name="resolution"><option value="1">1×</option><option value="2" selected>2×</option><option value="4">4×</option></select></label>
    <label class="checkline"><input type="checkbox" name="transparent">Transparent background (SVG, PNG)</label>
    ${p.scenery&&p.features.length&&!single()?'<label class="checkline"><input type="checkbox" name="scenery" checked>Include basemap</label>':''}`,'Export',async fd=>{
      try{await exportMap(p,v,d,camera,fd);toast('Map exported')}catch{toast('Export failed. Try a lower resolution.')}
    })
}
function hideTip(){clearTimeout(tipTimer);$('tip').textContent=''}
document.addEventListener('pointerover',e=>{
  hideTip()
  const b=(e.target as HTMLElement).closest<HTMLElement>('[data-tip]')
  if(!b||dialog.open||e.pointerType==='touch'||b.hasAttribute('disabled'))return
  tipTimer=window.setTimeout(()=>{
    if(!b.isConnected)return
    const xy=b.getBoundingClientRect(),tip=$('tip')
    tip.textContent=b.dataset.tip!
    tip.style.left=clamp(xy.left+(xy.width-tip.offsetWidth)/2,5,innerWidth-tip.offsetWidth-5)+'px'
    tip.style.top=(xy.bottom+45<innerHeight?xy.bottom+7:xy.top-37)+'px'
  },520)
})
document.addEventListener('pointerdown',e=>{
  hideTip()
  if(!menu.contains(e.target as Node))closeMenu()
  if(!viewDock.contains(e.target as Node)&&!viewPanel.hidden)showViewPanel(false)
})
document.addEventListener('focusin',e=>{
  if(!viewDock.contains(e.target as Node)&&!viewPanel.hidden)showViewPanel(false)
})
document.addEventListener('click',e=>{
  const el=(e.target as HTMLElement).closest<HTMLElement>('[data-act]')
  if(!el)return
  const act=el.dataset.act!,id=el.closest<HTMLElement>('[data-id]')?.dataset.id||''
  const r=route(id),z=chosenZone(id)
  last=ctx
  closeMenu()
  if(act.startsWith('tool-')){use(act.slice(5) as Tool);return}
  if(act.startsWith('ctx-')){contextAction(act,el,e.detail===0);return}
  if(['load','import'].includes(act))dialog.close()
  switch(act){
    case 'back':backToList();break
    case 'dismiss':dialog.close();break
    case 'sidebar':document.body.classList.toggle('opened');break
    case 'project':projectMenu(el);break
    case 'save-copy':saveCopy();break
    case 'bar-more':barMenu(el,id);break
    case 'deselect':
      if(editor)backToList()
      else{sel=undefined;corner=-1;render()}
      break
    case 'code-link':{
      const k=route(id)||pending
      if(!k)break
      if(!pending)checkpoint()
      k.autoCode=!k.autoCode
      if(k.autoCode){
        k.code=codeFrom(k.name)||k.code
        inspector.querySelector<HTMLInputElement>('input[name=code]')!.value=k.code
      }
      syncCodeLink(k)
      inspector.querySelector<HTMLElement>('.codeLink')?.focus({preventScroll:true})
      if(pending)render();else changed()
      break
    }
    case 'stop-label':{
      const s=stop(id)
      if(s){checkpoint();s.hidden=!s.hidden;if(!s.hidden)p.labels=true;refresh(id);changed()}
      break
    }
    case 'note-name':{
      const n=p.notes.find(k=>k.id===id)
      if(n){checkpoint();n.hidden=!n.hidden;refresh(id);changed()}
      break
    }
    case 'json':downloadProject();break
    case 'export':exportDialog();break
    case 'open':openList();break
    case 'load':openProject(JSON.parse(localStorage.getItem(prefix+id)!));break
    case 'sample':save();openProject(sample(),false);break
    case 'corridor':save();openProject(corridorDemo());break
    case 'new':modal('New project',field('Project name','name','Untitled map'),'Create project',fd=>{save();openProject(blank(val(fd,'name')))});break
    case 'rename':modal('Rename project',field('Project name','name',p.name),'Rename',fd=>{p.name=val(fd,'name');changed()});break
    case 'gtfs':case 'import':filePrompt(act==='gtfs');break
    case 'clear':modal('Clear map?','<p>Remove all routes, stops, zones, labels and basemap features from this project?</p>','Clear map',()=>{
      checkpoint();cancel();v=defaultView();p={...blank(p.name),id:p.id,grid:p.grid,snap:p.snap,dots:p.dots,style:p.style,dark:p.dark,mods:p.mods,savedMods:p.savedMods,modeHierarchy:p.modeHierarchy,modeStyles:p.modeStyles,vehicles:p.vehicles};changed();home()
    });break
    case 'undo':historyChange(true);break
    case 'redo':historyChange(false);break
    case 'network':if(single())changeView();break
    case 'single':if(!single())changeView();break
    case 'isolate':changeView(id);break
    case 'reset-scale':v.sx=v.sy=1;render();fitMap();break
    case 'show-stop':sel={kind:'stop',id};camera.center=d.stops.get(id)!;camera.scale=Math.max(base,camera.scale);draw(id);document.body.classList.remove('opened');break
    case 'route-edit':case 'zone-edit':case 'route-more':case 'zone-more':edit(id);break
    case 'route-eye':case 'zone-eye':{
      const q=r||z
      if(q){checkpoint();q.visible=!q.visible;changed()}break
    }
    case 'reset-label':{
      const s=stop(id)
      if(s){checkpoint();s.label=pt(0,-23);s.auto=true;delete s.anchor;changed()}
      break
    }
    case 'from-stop':{const k=route(el.dataset.rid)!;extend(k,k.stops[0]===id&&k.stops.length>1);break}
    case 'extend':case 'prepend':if(r)extend(r,act==='prepend');break
    case 'vertices':cancel();sel={id,kind:'zone'};render();break
    case 'duplicate':duplicate(id);break
    case 'variant':duplicate(id,true);break
    case 'copy-label':copyLabel(id);break
    case 'next-bend':nextBend=!nextBend;render();break
    case 'bend-route':use('bend');bendRoute=id;sel={id,kind:'route'};render();break
    case 'make-bend':case 'make-stop':{
      const s=stop(id)!
      checkpoint();s.bend=act==='make-bend'
      if(!s.bend&&['Bend','_bend'].includes(s.name))s.name='Stop '+p.stops.filter(s=>!s.bend).length
      editStop(s);changed();break
    }
    case 'basemap':baseSettings();break
    case 'terrain-snap':shape!.snap=!shape!.snap;render();break
    case 'terrain':newFeature(el.dataset.kind as Kind);break
    case 'layer-eye':case 'layer-lock':
      changeGroup(el.closest<HTMLElement>('[data-layer]')!.dataset.layer as Group,act==='layer-lock');break
    case 'feature-edit':editFeature(terrain(id)!);break
    case 'feature-lock':case 'feature-eye':{
      const f=terrain(id)!
      checkpoint()
      if(act==='feature-lock')f.locked=!f.locked
      else{f.visible=!f.visible;if(f.visible)p.scenery=true}
      swapPanel(baseSettings);changed();break
    }
    case 'raise':case 'lower':case 'reverse':{
      const f=terrain(id)!
      checkpoint()
      if(act==='reverse'){
        f.points.reverse()
        f.position=100-f.position
      }else{
        const i=p.features.indexOf(f)
        p.features.splice(i,1);p.features.splice(i+(act==='raise'?-1:1),0,f)
      }
      editFeature(f);break
    }
    case 'show-vertices':
      showVertices=!showVertices;corner=-1;el.setAttribute('aria-checked',String(showVertices));draw();break
    case 'drop-point':dropVertex(terrain(id)!);break
    case 'add-harbor':checkpoint();p.features=harborScenery();p.scenery=true;swapPanel(baseSettings);changed();break
    case 'vehicles':checkpoint();p.vehicles=!moving(p);changed();break
    case 'dark':case 'reset-style':
      checkpoint()
      // An older project could set the editor theme separately.
      if(act==='dark'){p.dark=!p.dark;delete (p as {darkUI?:boolean}).darkUI}
      else delete p.mods
      swapPanel(styleSettings);changed();break
    case 'styles':styleSettings();break
    case 'mode-styles':selectedMode='Bus';modeSettings();break
    case 'edit-mode':{
      const mode=el.closest<HTMLElement>('[data-mode]')!.dataset.mode!
      selectedMode=mode===selectedMode?'':mode
      swapPanel(modeSettings)
      const card=inspector.querySelector<HTMLElement>(`[data-mode="${mode}"]`)!
      card.querySelector('button')!.focus({preventScroll:true})
      card.scrollIntoView({block:'nearest'})
      break
    }
    case 'hierarchy':
      checkpoint();p.modeHierarchy=p.modeHierarchy===false
      swapPanel(modeSettings);changed();break
    case 'reset-mode':
      if(p.modeStyles?.[selectedMode]){
        checkpoint();delete p.modeStyles[selectedMode];swapPanel(modeSettings);changed()
      }
      break
    case 'style':{
      const key=el.dataset.style!
      if((p.style||'harbor')!==key){
        checkpoint();chooseStyle(p,key)
        swapPanel(styleSettings)
        changed()
      }
      break
    }
    case 'remove':remove(id);break
    case 'cancel':cancel();render();break
    case 'finish':finish();break
    case 'in':zoom(1.2);break
    case 'out':zoom(1/1.2);break
    case 'fit':fitMap();break
    case 'actual':zoom(base/camera.scale);break
    case 'view':showViewPanel(viewPanel.hidden);break
    case 'snap':case 'dots':case 'labels':case 'scenery':case 'codes':
      checkpoint();p[act]=!p[act];changed();break
    case 'street':
      checkpoint();p.street.on=!p.street.on
      if(editor?.reopen===baseSettings){
        swapPanel(baseSettings)
        inspector.querySelector('.streetFields')?.scrollIntoView({block:'nearest'})
      }
      changed();break
    case 'street-home':home();break
    case 'help':modal('Keyboard shortcuts',help,'',()=>{});break
  }
})
document.addEventListener('input',e=>{
  const t=e.target as HTMLInputElement
  if(t.dataset.service){
    const r=route(t.dataset.service)!,s=stop(t.dataset.stop!)!
    const insert=!r.stops.includes(s.id)?segmentAt(s,r.id):undefined
    if(!insert&&!r.stops.includes(s.id))return
    checkpoint()
    if(insert)r.stops.splice(insert.index,0,s.id)
    setService(r,s.id,t.checked)
    changed(s.id)
  }
  if(t.hasAttribute('data-grid-size')){
    if(!t.dataset.adjusting){checkpoint();t.dataset.adjusting='true'}
    p.grid=gridSizes[Number(t.value)];changed()
  }
  if(t.id==='pickRoute')changeView(t.value)
  if(t.name==='layout'&&t.type==='radio'){
    v.layout=t.value as Settings['layout']
    t.closest('.segmented')!.querySelectorAll('label').forEach(l=>l.classList.toggle('on',l.contains(t)))
    fitMap()
  }
  if(t.id==='sx'||t.id==='sy'){
    const prev=v[t.id]
    v[t.id]=Number(t.value)/100
    camera.center[t.id==='sx'?'x':'y']*=v[t.id]/prev
    $(t.id+'Out').textContent=t.value+'%';draw()
  }
})
document.addEventListener('change',e=>{delete (e.target as HTMLElement).dataset.adjusting;typing=undefined})
function labelObject(id:string){
  return stop(id)||chosenZone(id)||p.notes.find(n=>n.id===id)
}
function labelHandle(id:string){
  const label=svg.querySelector<SVGGraphicsElement>(`#art :is([data-kind=label],[data-kind=zoneLabel],[data-kind=note])[data-id="${id}"]`)
  if(!label)return
  const box=label.getBBox(),unit=1/camera.scale
  const pad=4*unit,left=box.x-pad,top=box.y-pad,w=box.width+2*pad,h=box.height+2*pad
  const x=box.x+box.width/2< -1?left:left+w,y=top+h
  const size=Number((label.getAttribute('font-size')||labelObject(id)?.size||14))
  $('handles').innerHTML=`<g transform="${label.getAttribute('transform')}">
    <rect x="${left}" y="${top}" width="${w}" height="${h}" rx="${3*unit}" fill="none" stroke="#7550ef" stroke-width="${unit}" pointer-events="none"/>
    <g data-kind="size" data-id="${id}" data-i="${size}" transform="translate(${x} ${y})">
    <circle r="${11*unit}" fill="transparent"/><rect x="${-5*unit}" y="${-5*unit}" width="${10*unit}" height="${10*unit}" rx="${2*unit}" stroke="#6944ed" stroke-width="${2*unit}" fill="white"/></g></g>`
}
function resizeLabel(t:Target,delta:XY){
  const item=labelObject(t.id)!
  const s=d.stops.get(t.id),z=chosenZone(t.id)
  const origin=s?plus(s,s.label):z?plus(mean(z.points),z.label):item as Note
  const radial=minus(drag!.start,origin)
  const size=Math.round(clamp(t.i*length(plus(radial,delta))/Math.max(1,length(radial)),8,96))
  if(s&&s.auto)Object.assign(item,{auto:false,label:s.label})
  item.size=size
  const field=inspector.querySelector<HTMLInputElement>('input[name=size]')
  if(field)field.value=String(size)
}
function insertBend(q:XY,t?:Target,dest?:XY){
  const seg=segmentAt(q,bendRoute||(t?.kind==='route'?t.id:undefined))
  if(!seg||length(minus(seg.pos,q))*camera.scale>Math.max(17,14*camera.scale))return
  const pos=gridPoint(dest||seg.pos)
  if(!dest&&[seg.index-1,seg.index].some(i=>length(minus(stop(seg.r.stops[i])!,pos))<.01)){
    toast('Choose a point between stops or drag the line');return
  }
  checkpoint()
  const s=stopAt(pos,'Bend')
  s.bend=true
  p.stops.push(s);seg.r.stops.splice(seg.index,0,s.id)
  sel={kind:'stop',id:s.id}
  return s
}
type Target=Selection & {i:number}
type Drag={start:XY,client:XY,center:XY,moving:boolean,pan:boolean,target?:Target,original?:XY,stroke?:XY[]}
let drag:Drag|undefined
const fingers=new Map<number,XY>()
let pinch=0
function pick(e:MouseEvent){return pickAt(e.target as Element)}
function pickAt(target:Element):Target|undefined{
  const el=target.closest<SVGElement>('[data-kind],[data-hit]')
  if(el?.dataset.hit)return {kind:'route',id:el.dataset.hit,i:0}
  if(el){
    const id=el.dataset.id!
    if(!single()&&!canEdit(p,owner(id)))return
    return {kind:el.dataset.kind!,id,i:Number(el.dataset.i)}
  }
}
function dragPoint(t:Target):XY|undefined{
  const {kind,id,i}=t
  if(kind==='feature')return terrain(id)?.points[0]
  if(kind==='corner')return terrain(id)?.points[i]
  if(kind==='midpoint')return pt()
  if(kind==='geoLabel')return terrain(id)?.label
  if(kind==='stop')return stop(id)
  if(kind==='size')return pt(i,0)
  if(kind==='label')return d.stops.get(id)?.label
  if(kind==='note')return p.notes.find(n=>n.id===id)
  if(kind==='vertex')return chosenZone(id)?.points[i]
  if(kind==='zoneLabel')return chosenZone(id)?.label
  if(kind==='badge')return badgeOffset(route(id)!,i,d)
}
function addVertex(t:Target,q:XY){
  const f=terrain(t.id)!
  const pos=f.snap?snap(q,p.grid):q
  f.points.splice(t.i,0,pos);t.kind='corner';corner=t.i;syncCorner(f)
  return pos
}
function moveAlong(f:Feature,q:XY){
  const path=document.querySelector<SVGPathElement>('#terrain-'+f.id)!
  const l=path.getTotalLength()
  if(!l)return
  let best=Infinity,at=0
  for(let step=l/64;step>.02;step/=8){
    const left=Math.max(0,at-step*8),right=best===Infinity?l:Math.min(l,at+step*8)
    for(let i=left;i<=right;i+=step){
      const dist=length(minus(path.getPointAtLength(i),q))
      if(dist<best){best=dist;at=i}
    }
  }
  const axis=minus(path.getPointAtLength(at+1),path.getPointAtLength(at-1)),delta=minus(q,path.getPointAtLength(at))
  f.position=clamp(at/l*100,0,100)
  f.label.y=clamp((delta.y*axis.x-delta.x*axis.y)/(length(axis)||1),-100,100)
  setRange('position',f.position);setRange('offset',f.label.y)
}
function fingerGap(){const [a,b]=[...fingers.values()];return length(minus(a,b))}

// Context menus
function drafting():Draft|undefined{
  if(shape)return {kind:'shape',obj:shape,ready:shape.points.length>=minimum(shape.kind),undo:shape.points.length>0}
  if(tool==='zone'&&zoneDraft)return {kind:'zone',obj:zoneDraft,ready:zoneDraft.points.length>=3,undo:zoneDraft.points.length>0}
  const r=tool==='line'?route():undefined
  if(r)return {kind:'route',obj:r,ready:!pending,undo:!pending&&undo.length>0,bend:nextBend}
}
// Everything editable under the pointer, so stacked routes and shapes stay reachable.
function underPointer(x:number,y:number,skip=''):MenuTarget[]{
  const seen=new Set([skip]),list:MenuTarget[]=[]
  for(const el of document.elementsFromPoint(x,y)){
    if(!svg.contains(el))continue
    const t=pickAt(el),o=t&&resolve(p,t)
    if(!o||seen.has(o.obj.id))continue
    seen.add(o.obj.id);list.push({kind:o.type,id:o.obj.id,i:0})
  }
  return list.slice(0,4)
}
function openContext(t:Target|undefined,x:number,y:number,keyboard=false){
  clearTimeout(pressTimer);drag=undefined;hideTip()
  const draft=drafting()
  const o=t&&!single()&&!draft?resolve(p,t):undefined
  if(!o)t=undefined
  // Select the item, as a click would, but keep the sidebar on the list until an action needs it.
  if(t&&!editor?.submit){
    if(editor?.id&&editor.id!==o!.obj.id)closeEditor()
    sel=t;corner=t.kind==='corner'?t.i:-1
    render()
  }
  const others=keyboard||draft||single()?[]:underPointer(x,y,o?.obj.id)
  const body=contextMenu(p,d,t,{single:single(),tool,draft,others})
  menu.className='ctx';menu.setAttribute('role','menu');menu.setAttribute('aria-label',o?'Item actions':'Map actions')
  menu.tabIndex=-1;menu.innerHTML=body
  const mw=menu.offsetWidth,mh=menu.offsetHeight
  const left=clamp(x+mw>innerWidth-8?x-mw:x,8,innerWidth-mw-8),top=clamp(y+mh>innerHeight-8?y-mh:y,8,innerHeight-mh-8)
  menu.style.left=left+'px';menu.style.top=top+'px'
  menu.style.transformOrigin=`${x>left+mw/2?'right':'left'} ${y>top+mh/2?'bottom':'top'}`
  ctx={t,q:place({clientX:x,clientY:y}),x,y}
  const first=menu.querySelector<HTMLButtonElement>('button:enabled')
  if(keyboard&&first)first.focus({preventScroll:true})
  else menu.focus({preventScroll:true})
}
function screenPoint(q:XY){
  const r=svg.getBoundingClientRect()
  return pt(clamp(r.left+r.width/2+(q.x-camera.center.x)*camera.scale,r.left+8,r.right-8),clamp(r.top+r.height/2+(q.y-camera.center.y)*camera.scale,r.top+8,r.bottom-8))
}
// Shift F10 or the Menu key opens the menu for the selection, or for the middle of the map.
function keyboardMenu(){
  const t=sel&&!single()?{i:0,...sel} as Target:undefined
  const o=t&&resolve(p,t)
  let q=camera.center
  if(o?.type==='stop')q=o.obj
  if(o?.type==='note')q=o.obj
  if(o?.type==='zone')q=mean(o.obj.points)
  if(o?.type==='feature')q=t!.kind==='corner'?o.obj.points[t!.i]:mean(o.obj.points)
  if(o?.type==='route'){const s=d.segments.get(o.obj.id)?.[0];if(s)q=mean([s.a,s.b])}
  const at=screenPoint(q)
  openContext(o?t:undefined,at.x,at.y,true)
}
// Rebuild an open editor or layer list after a menu action changes what it shows.
function refresh(id:string){
  if(editor?.id===id)swapPanel(()=>edit(id))
  else if(editor?.reopen===baseSettings)swapPanel(baseSettings)
}
function addStopOnRoute(q:XY,id:string){
  if(!editable('transit'))return
  const seg=segmentAt(q,id)
  if(!seg)return
  const pos=gridPoint(seg.pos)
  if(seg.r.stops.some(k=>length(minus(stop(k)!,pos))<.01)){toast('Choose a point between stops');return}
  const old=p.stops.find(s=>!s.bend&&length(minus(s,pos))<.01)
  checkpoint()
  const s=old||stopAt(pos,'Stop '+(1+p.stops.filter(s=>!s.bend).length))
  if(!old)p.stops.push(s)
  insertOnRoutes(s,seg.pos,seg)
  editStop(s);changed(s.id)
}
function reorder(f:Feature,to:string){
  const i=p.features.indexOf(f),j={front:0,forward:i-1,backward:i+1,back:p.features.length-1}[to]
  if(j===undefined||j<0||j>=p.features.length||j===i)return
  checkpoint();p.features.splice(i,1);p.features.splice(j,0,f);refresh(f.id);changed()
}
function contextAction(act:string,el:HTMLElement,keyboard:boolean){
  const c=last
  if(!c)return
  const id=el.closest<HTMLElement>('[data-id]')?.dataset.id||'',i=Number(el.dataset.i)
  const f=terrain(id),s=stop(id),r=route(id),z=chosenZone(id),n=p.notes.find(k=>k.id===id)
  switch(act){
    case 'ctx-pick':openContext({kind:el.dataset.target!,id,i:0},c.x,c.y,keyboard);break
    case 'ctx-route':
      use('line')
      if(tool==='line'&&pending)placeStop(c.q,undefined,false,false)
      break
    case 'ctx-zone':
      use('zone')
      if(zoneDraft){zoneDraft.points.push(gridPoint(c.q));render()}
      break
    case 'ctx-stop':
      // Place one stop as the Add stop tool would, on a nearby line or the grid, then return to selecting.
      if(!editable('transit'))break
      use('pointer');tool='stop'
      placeStop(c.q,undefined,false,false)
      tool='pointer';render()
      break
    case 'ctx-label':case 'ctx-landmark':
      if(editable('labels'))editNote(gridPoint(c.q),undefined,act==='ctx-landmark')
      break
    case 'ctx-center':camera.center=c.q;draw();break
    case 'ctx-zoom-in':zoom(1.5,c.q);break
    case 'ctx-zoom-out':zoom(1/1.5,c.q);break
    case 'ctx-add-stop':addStopOnRoute(c.q,id);break
    case 'ctx-add-bend':
      if(editable('transit')&&insertBend(c.q,{kind:'route',id,i:0}))changed()
      break
    case 'ctx-hide-badge':if(r){checkpoint();r.hideCode=true;refresh(id);changed()}break
    case 'ctx-reset-badge':if(r){checkpoint();r.badges[i]=pt();changed()}break
    case 'ctx-stop-label':
      if(s){checkpoint();s.hidden=!s.hidden;if(!s.hidden)p.labels=true;refresh(id);changed()}
      break
    case 'ctx-zone-vertex':
      if(z&&z.points.length>3){checkpoint();z.points.splice(i,1);changed()}
      break
    case 'ctx-note-name':if(n){checkpoint();n.hidden=!n.hidden;refresh(id);changed()}break
    case 'ctx-order':if(f)reorder(f,el.dataset.to!);break
    case 'ctx-reverse':
      if(f){checkpoint();f.points.reverse();f.position=100-f.position;refresh(id);changed()}
      break
    case 'ctx-add-vertex':if(f){checkpoint();addVertex({kind:'midpoint',id,i},c.q);changed()}break
    case 'ctx-drop-vertex':if(f){corner=i;dropVertex(f)}break
    case 'ctx-export':if(f){checkpoint();f.exported=!f.exported;refresh(id);changed()}break
    case 'ctx-feature-lock':case 'ctx-feature-hide':{
      if(!f)break
      const lock=act==='ctx-feature-lock'
      checkpoint()
      if(lock)f.locked=true
      else f.visible=false
      if(editor?.id===id)closeEditor()
      sel=undefined;corner=-1;refresh(id)
      toast(`${f.name} ${lock?'locked':'hidden'}. Find it in Layers.`)
      changed();break
    }
  }
}
// Arrow keys move through the menu. Other keys close it and keep their usual meaning.
menu.addEventListener('keydown',e=>{
  if(!menu.childElementCount)return
  const items=[...menu.querySelectorAll<HTMLButtonElement>('button:enabled')]
  const at=items.indexOf(document.activeElement as HTMLButtonElement)
  const move=(to:number)=>{e.preventDefault();e.stopPropagation();items[(to+items.length)%items.length]?.focus()}
  if(e.key==='ArrowDown')move(at+1)
  else if(e.key==='ArrowUp')move(at<0?-1:at-1)
  else if(e.key==='Home')move(0)
  else if(e.key==='End')move(-1)
  else if(e.key==='Escape'||e.key==='Tab'){e.preventDefault();e.stopPropagation();dismissMenu()}
  else if(e.key==='Enter'||e.key===' ')e.stopPropagation()
  else if(!['Shift','Control','Alt','Meta'].includes(e.key)){closeMenu();svg.focus({preventScroll:true})}
})
menu.addEventListener('contextmenu',e=>e.preventDefault())
svg.addEventListener('pointerdown',e=>{
  document.body.classList.remove('opened')
  if(inspector.contains(document.activeElement)||viewDock.contains(document.activeElement))svg.focus({preventScroll:true})
  clearTimeout(pressTimer)
  // Control-click opens the context menu on a Mac.
  if(e.button===2||mac&&e.ctrlKey&&e.pointerType==='mouse')return
  e.preventDefault()
  svg.setPointerCapture(e.pointerId)
  const client=pt(e.clientX,e.clientY)
  fingers.set(e.pointerId,client)
  if(fingers.size>=2){pinch=fingerGap();drag=undefined;return}
  const target=pick(e)
  const original=target&&dragPoint(target)
  const pan=e.button===1||space||single()||tool==='pointer'&&(!original||!!editor?.submit)
  drag={start:place(e),client,center:camera.center,moving:false,pan,target,original:original&&pt(original.x,original.y)}
  // Press and hold stands in for a right-click on touch screens.
  if(e.pointerType!=='mouse')pressTimer=window.setTimeout(()=>{
    if(!drag||drag.moving||fingers.size!==1)return
    fingers.clear();menuAt=performance.now();openContext(target,client.x,client.y)
  },550)
})
svg.addEventListener('pointermove',e=>{
  const client=pt(e.clientX,e.clientY)
  if(fingers.has(e.pointerId))fingers.set(e.pointerId,client)
  if(fingers.size>=2){
    const dist=fingerGap(),mid=mean([...fingers.values()])
    if(dist&&pinch)zoom(dist/pinch,place({clientX:mid.x,clientY:mid.y}))
    pinch=dist;return
  }
  const q=place(e)
  if(!drag){preview(q,e.shiftKey,bendKey(e));return}
  const delta=minus(client,drag.client)
  if(!drag.moving&&length(delta)<4)return
  const t=drag.target
  clearTimeout(pressTimer)
  if(!drag.moving){
    if(!drag.pan&&tool==='pointer'&&t&&drag.original){
      if(editor?.id&&editor.id!==t.id)closeEditor()
      checkpoint();sel=t
      if(t.kind==='midpoint')drag.original=addVertex(t,drag.start)
      if(t.kind==='corner')corner=t.i
      else corner=-1
    }
    if(!drag.pan&&tool==='bend'){
      if(t?.kind==='stop'&&stop(t.id)?.bend){
        checkpoint();sel=t
      }else{
        const s=insertBend(drag.start,t,q)
        if(!s){drag.pan=true}
        else drag.target={kind:'stop',id:s.id,i:0}
        draw()
      }
    }
    if(!drag.pan&&tool==='line'&&route())drag.stroke=[drag.start]
    drag.moving=true
  }
  if(drag.stroke){
    if(length(minus(q,drag.stroke.at(-1)!))*camera.scale>=3)drag.stroke.push(q)
    previewStroke(drag.stroke);return
  }
  if(drag.pan){
    camera.center=minus(drag.center,scale(delta,1/camera.scale));draw();svg.dataset.tool='drag'
  }else if(tool==='bend'&&drag.target){
    Object.assign(stop(drag.target.id)!,gridPoint(q));draw()
  }else if(tool==='pointer'&&t&&drag.original){
    const dest=plus(drag.original,minus(q,drag.start))
    const loc=['stop','vertex','note'].includes(t.kind)?gridPoint(dest):dest
    const f=terrain(t.id)
    if(f&&t.kind==='feature'){
      const delta=minus(f.snap?snap(dest,p.grid):dest,f.points[0])
      f.points=f.points.map(point=>plus(point,delta))
    }
    else if(f&&t.kind==='corner')f.points[t.i]=f.snap?snap(dest,p.grid):dest
    else if(f&&t.kind==='geoLabel'&&f.follow)moveAlong(f,q)
    else if(t.kind==='size')resizeLabel(t,minus(q,drag.start))
    else if(t.kind==='badge')route(t.id)!.badges[t.i]=loc
    else if(t.kind==='label'){
      const s=stop(t.id)!
      s.anchor??=anchorFor(drag.original)
      s.auto=false;s.label=loc
    }
    else Object.assign(dragPoint(t)!,loc)
    draw()
  }else preview(q,e.shiftKey,bendKey(e))
})
svg.addEventListener('pointercancel',e=>{clearTimeout(pressTimer);fingers.delete(e.pointerId);drag=undefined})
svg.addEventListener('pointerleave',()=>{if(!drag)preview()})
svg.addEventListener('pointerup',e=>{
  clearTimeout(pressTimer)
  fingers.delete(e.pointerId)
  const prev=drag;drag=undefined
  if(!prev)return
  const t=prev.target
  svg.dataset.tool=space?'pan':tool
  if(prev.moving&&prev.pan)return
  if(prev.stroke){prev.stroke.push(place(e));commitStroke(prev.stroke);return}
  if(prev.moving&&(tool==='pointer'||tool==='bend')){changed(t?.kind==='stop'?t.id:undefined);return}
  if(space||e.button===1)return
  const q=place(e)
  if(single()){
    sel=t;draw(t?.id);return
  }
  switch(tool){
    case 'pointer':
      if(editor?.submit)break
      if(t?.kind==='extend'){const k=route(t.id);if(k)extend(k,t.i===0);break}
      if(t?.kind==='corner'||t?.kind==='midpoint'){
        if(t.kind==='midpoint'){checkpoint();addVertex(t,q);changed()}
        else {corner=t.i;draw()}
      }
      else if(t&&editor?.id===t.id)document.body.classList.add('opened')
      else if(t)edit(t.id)
      else if(editor?.id)backToList()
      else{sel=undefined;draw();resetPanel()}
      break
    case 'landmark':editNote(gridPoint(q),undefined,true);break
    case 'bend':{
      if(t?.kind==='stop'&&stop(t.id)?.bend)editStop(stop(t.id)!)
      else if(insertBend(q,t))changed()
      break
    }
    case 'text':
      if(t&&['label','stop','note','badge','zoneLabel'].includes(t.kind))edit(t.id)
      else editNote(gridPoint(q))
      break
    case 'erase':
      if(t?.kind==='label'){checkpoint();stop(t.id)!.hidden=true;changed()}
      else if(t?.kind==='badge'){checkpoint();route(t.id)!.hideCode=true;changed()}
      else if(t)remove(t.id)
      break
    case 'line':case 'stop':placeStop(q,t,nextBend||bendKey(e),e.shiftKey);break
    case 'terrain':{
      if(!shape)return
      const pts=shape.points,point=shape.snap?snap(q,p.grid):q
      if(presets[shape.kind].area&&pts.length>=3&&length(minus(pts[0],q))*camera.scale<15)finish()
      else if(!pts.length||length(minus(pts.at(-1)!,point))>1){pts.push(point);deferredPoints=[];render()}
      break
    }
    case 'zone':{
      if(!zoneDraft)return
      const pts=zoneDraft.points,point=gridPoint(q)
      if(pts.length>=3&&length(minus(pts[0],q))*camera.scale<15)finish()
      else if(!pts.length||length(minus(pts.at(-1)!,point))>1){pts.push(point);deferredPoints=[];render()}
      break
    }
  }
})
svg.addEventListener('dblclick',e=>{
  if(tool==='line'||tool==='zone'||tool==='terrain')finish()
  else if(editor?.id&&tool==='pointer'&&!single())inspector.querySelector<HTMLInputElement>('[name=name]')?.select()
  e.preventDefault()
})
svg.addEventListener('contextmenu',e=>{
  e.preventDefault()
  // A key press or a long touch already opened the menu.
  if(performance.now()-menuAt<600||drag?.moving)return
  openContext(pick(e),e.clientX,e.clientY)
})
svg.addEventListener('wheel',e=>{
  e.preventDefault();closeMenu();zoom(Math.exp(-clamp(e.deltaY,-150,150)*.0019),place(e))
},{passive:false})
window.addEventListener('keydown',e=>{
  if(menu.childElementCount&&e.key==='Escape'){e.preventDefault();dismissMenu();return}
  if(!viewPanel.hidden&&e.key==='Escape'){
    e.preventDefault();showViewPanel(false);viewButton.focus({preventScroll:true});return
  }
  if(viewDock.contains(e.target as Node)&&(e.key===' '||e.key==='Enter'))return
  if(!dialog.open&&editor&&e.key==='Escape'){e.preventDefault();backToList();return}
  if(dialog.open||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return
  const key=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey
  if((key==='contextmenu'||e.shiftKey&&key==='f10')&&(e.target===svg||e.target===document.body)){
    e.preventDefault();menuAt=performance.now();keyboardMenu();return
  }
  if(inspector.contains(e.target as Node)&&(key===' '||key==='enter'))return
  if(ctrl){
    if(['s','z','y','d'].includes(key))e.preventDefault()
    if(key==='s')toast(save()?'Saved on this device':'Storage is full. Download the project instead.')
    if(key==='z'||key==='y')historyChange(key==='z'&&!e.shiftKey)
    if(key==='d'&&sel&&!single()){
      if((stop(sel.id)&&!stop(sel.id)?.bend)||sel.kind==='zoneLabel')copyLabel(sel.id)
      else duplicate(sel.id)
    }
    return
  }
  if(key===' '){e.preventDefault();space=true;svg.dataset.tool='pan';return}
  if(key==='escape'){cancel();render();return}
  if(key==='enter'&&['terrain','zone','line'].includes(tool)){e.preventDefault();finish();return}
  if(key==='delete'||key==='backspace'){
    e.preventDefault()
    if(tool==='line'||tool==='zone'||tool==='terrain')historyChange(true)
    else if(sel&&terrain(sel.id)&&corner>=0)dropVertex(terrain(sel.id)!) 
    else if(sel&&!single()){closeMenu();remove(sel.id)}
    return
  }
  if(key==='0')fitMap()
  if(key==='+'||key==='=')zoom(1.2)
  if(key==='-')zoom(1/1.2)
  if(key==='?')modal('Keyboard shortcuts',help,'',()=>{})
  const selected=(Object.keys(tools) as (keyof typeof tools)[]).find(t=>tools[t][1].toLowerCase()===key)
  if(selected&&!e.repeat)use(selected)
})
function release(){space=false;svg.dataset.tool=tool}
window.addEventListener('keyup',e=>{if(e.key===' ')release()})
window.addEventListener('blur',release)
window.addEventListener('pagehide',save)
let tileFailed=false
svg.addEventListener('error',e=>{
  if(e.target instanceof SVGImageElement&&!tileFailed){
    tileFailed=true;toast('Street tiles unavailable. Check internet access.')
  }
},true)
resize();save();render()
if(p.features.length||p.routes.length||p.notes.length||p.zones.length)document.fonts.ready.then(fitMap)
new ResizeObserver(resize).observe(svg)
