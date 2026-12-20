import {presets,prepare,canEdit,minimum,insertFeature,feature,harborScenery,type Kind,type Feature,type Group} from './features.ts'
import {scenery,drawFeature,vertices} from './scenery.ts'
import {basePanel,featureForm,slider} from './baseUI.ts'
import {SimplifyRun,presets as simplifyPresets,presetOf,runsOff,type SimplifySettings,type RunStats,type Lines} from './pipeline.ts'
import {moving,traffic,poke,rescale} from './vehicles.ts'
import {flourish} from './flourish.ts'
import {type Font,type Landmark,type ModeStyle,themes,fonts,modeStyle,dashArray,gridName,gridNames,gridIndex,gridSizes,lineColor,themeFor,chooseStyle,landmarkInk,labelInk} from './styles.ts'
import {paperArt,ornament,furniture,furnitureInfo} from './bespoke.ts'
import {ambient,styleTransition,typeOut} from './ambient.ts'
import {colors,installColorPicker} from './colorPicker.ts'
import {straighten,rayPoint} from './straighten.ts'
import {type Lettering,swapKey,dropTransfers,bounds,modes,runsOn,setServiceDay,type ServiceDay,setService,serves,pt,scale,plus,minus,uid,mean,length,unit,clamp,sample,corridorDemo,newRoute,blank,isProject,removeStop,removeRoute,stopAt,palette,anchorFor,textColor,codeFrom,countStops,
  type Project,type Settings,type Street,type Route,type Note,type Zone,type XY,type Stop,type Inset,insetStyles,insetVisibility} from './model.ts'
import {layout,rounded,nearest,snap,elbow,coord,badgeWidth,isLoop,world,unworld,type Drawing} from './geometry.ts'
import {resizeInset,resizeInsetSource,zoomInset} from './insets.ts'
import {insetSourceHits,insetArt,artwork,grid,tileLayer,esc,fontFaces,badgeOffset,drawZone,type Camera,type Selection} from './render.ts'
import {serviceControls,modePanel,modePreview,styleCards,symbols,typeForm,icon,btn,item,sep,badge,header,side,tools,type Tool,toolRow,help,gestures,field,nameField,routeForm,zoneForm,toggle,inspectorForm,routeSample,action,codeLink,codeHint,options} from './ui.ts'
import {exportMap} from './files.ts'
import {stopName,routeName,rerollRoute,recolorName,remodeName,delay} from './whimsy.ts'
import {readFeed} from './gtfs.ts'
import {contextMenu,resolve,lanePartners,transferOptions,type Draft,type MenuTarget} from './contextMenu.ts'
import {narrow,phone,coarse,reducedMotion,phoneQuery} from './breakpoints.ts'
import {accent} from './tokens.ts'
import {getPref,setPref} from './storage.ts'

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id)! as T
const svg=document.querySelector<SVGSVGElement>('#canvas')!
const dialog=$<HTMLDialogElement>('dialog'),menu=$('menu'),input=$<HTMLInputElement>('file')
const inspector=$<HTMLFormElement>('inspector'),navigatorPanel=$('navigator')
// Below 930px the sidebar is a drawer over the map, and below 740px a sheet at the bottom that
// rests as a slim peek bar. There a tap on the map only selects: the bar shows the item's actions
// and the map stays in view. Settings open from the bar's Settings button, the item's name in the
// bar, a second tap, or the sheet itself. "opened" means the drawer is out, or the sheet is raised.
const sheet=$('sidebar'),grab=$('grab'),peekLabel=$('peekTitle')
const drawn=()=>document.body.classList.contains('opened')
let quiet=false,barStale=false
function hushed(f:()=>void){quiet=narrow();try{f()}finally{quiet=false}}
// The sheet reopens at the height last chosen, half or full.
let tall=false
tall=getPref('sheetHeight')==='full'
function setDrawer(open:boolean){
  if(drawn()===open)return
  document.body.classList.toggle('opened',open)
  document.body.classList.toggle('sheetFull',open&&tall)
  syncSheet()
  if(open)queueMicrotask(reveal)
  // The bar offers Settings only while they are out of sight; redraw it once the state settles.
  if(barStale)return
  barStale=true
  queueMicrotask(()=>{barStale=false;refreshBar()})
}
type Editor={
  id?:string, inset?:number|null, source?:boolean, accent?:string, submit?:string, focus?:string,
  apply?:(data:FormData,field:HTMLInputElement)=>void, commit?:(data:FormData)=>void,
  preview?:()=>string, reopen?:()=>void, live?:boolean, back?:()=>void,
  // A panel that previews on the map puts the map back here when it closes without its submit.
  discard?:()=>void, guide?:()=>string,
  // A long panel that opens the phone sheet at full height.
  tall?:boolean
}
let editor:Editor|undefined,typing:HTMLElement|undefined
// Set while the dice change a name, so a badge that follows the name keeps its number.
let rolling=false
document.head.appendChild(document.createElement("style")).textContent=fontFaces()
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
// Several selected items, by object id. One item uses sel instead.
let multi=new Set<string>()
let undo:Project[]=[],redo:Project[]=[]
let camera:Camera={center:pt(504,312),w:0,h:0,scale:1},base=1
let tipTimer=0,toastTimer=0,saveTimer=0,space=false
let streetAdjust:StreetAdjust|undefined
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
  // Undo while previewing a simplification closes the preview.
  if(editor?.discard){closeEditor();render();return}
  const prev=(back?undo:redo).pop()
  if(!prev)return
  const editing=editor?.id,reopen=editor?.reopen,scroll=inspector.querySelector('.panelBody')?.scrollTop
  const details=[...inspector.querySelectorAll('details')].map(section=>section.open)
  const expandedColors=inspector.querySelector('[data-act=palette]')?.getAttribute('aria-expanded')==='true'
  if(editor&&!editor.submit)closeEditor()
  ;(back?redo:undo).push(p)
  p=prev;sel=undefined;closeMenu();multi.clear()
  if(!p.routes.find(r=>r.id===active)&&tool==='line'){tool='pointer';active=''}
  if(v.view==='route'&&!p.routes.some(r=>r.id===v.routeId))v=defaultView()
  if(editing&&obj(editing)&&(!terrain(editing)||p.scenery&&terrain(editing)?.visible&&!terrain(editing)?.locked))edit(editing)
  else reopen?.()
  if(editor){
    const panel=inspector.querySelector('.panelBody')!
    inspector.querySelectorAll('details').forEach((section,i)=>section.open=!!details[i])
    if(expandedColors)inspector.querySelector<HTMLButtonElement>('[data-act=palette][aria-expanded=false]')?.click()
    panel.scrollTop=scroll||0
  }
  changed()
}
function openProject(next:Project,fit=true){
  cancel();p=prepare(next);v=defaultView();lastRouteView=undefined;undo=[];redo=[];active='';save()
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
const availableConnections=new Set<string>()
function resetPanel(){
  if(editor)return
  const scroll=navigatorPanel.querySelector('.scroll')?.scrollTop||0
  navigatorPanel.innerHTML=side(p,v,sel?.id||(tool==='line'?active:''),availableConnections)
  navigatorPanel.querySelector('.scroll')!.scrollTop=scroll
}
// The contextual action bar in the header. Its buttons follow the selection, the active drawing or the view.
type BarState={key:string,label:string,body:string,id?:string,accent?:string}
let barKey=''
// With settings tucked away in a drawer, the selection's name opens them.
const chip=(lead:string,name:string,sub='',settings=false,cls='')=>{
  const inner=`${lead}<strong>${esc(name)}</strong>${sub?`<small>${sub}</small>`:''}`,c='chip'+(cls?' '+cls:'')
  return settings?`<button type="button" class="${c}" data-act="open-settings" aria-label="${esc(name)} settings">${inner}</button>`:`<span class="${c}" aria-label="${esc(name)}">${inner}</span>`
}
const dot=(color:string)=>`<span class="chipDot" style="background:${color}"></span>`
const swatch=(color:string)=>`<span class="chipZone" style="--c:${color}"></span>`
const plural=(n:number,word:string)=>`${n} ${word}${n===1?'':'s'}`
const modKey=()=>mac?'⌘Z':'Ctrl Z'
const more=(label:string)=>btn('bar-more','more',label,'','aria-haspopup="menu"',18)
function barState():BarState{

  if(single()){
    const r=route(v.routeId)
    return {key:'single',label:'Route view',accent:r&&lineColor(p,r),
      body:(r?chip(badge({...r,color:lineColor(p,r)}),r.name,'Route view')+sep:'')+action('network','network','Back to network')}
  }
  if(streetAdjust)return {key:'street',label:'Adjusting street map',body:chip(icon('map',16),'Street map','Adjusting')+sep+
    action('street-revert','reset','Revert')+action('street-done','check','Done',{key:'Esc',cls:'outline'})}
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
      action('next-bend','bend','Bend next',{key:mac?'⌘ / Alt':'Ctrl / Alt',cls:nextBend?'on':'',extra:`aria-pressed="${nextBend}"`})+
      action('angles','angles','45° lines',{cls:p.angles?'on':'',extra:`aria-pressed="${!!p.angles}"`})+sep+
      action('finish','check','Done',{key:'↵',cls:'primary'})}
  }
  if(tool==='bend'){
    const r=bendRoute?route(bendRoute):undefined
    return {key:'bend',label:'Bend route',accent:r&&lineColor(p,r),body:chip(icon('bend',16),'Bend route',r?esc(r.name):'Any line')+sep+action('cancel','check','Done',{key:'Esc',cls:'outline'})}
  }
  if(multi.size>1&&tool==='pointer'){
    return {key:'multi',label:'Selection actions',body:chip(icon('select',16),plural(multi.size,'item')+' selected',selectionSummary())+sep+
      action('multi-delete','trash','Delete')}
  }
  const o=sel&&tool==='pointer'?resolve(p,{...sel,i:0}):undefined
  if(o){
    const id=o.obj.id,open=editor?.id===id&&(!narrow()||drawn()),tap=!open&&narrow()
    if(o.type==='route'){
      const r=o.obj,color=lineColor(p,r)
      return {key:'route:'+id,id,label:'Route actions',accent:color,body:chip(badge({...r,color}),r.name,'',tap,'routeChip')+sep+
        (open||tap?'':action('route-edit','edit','Settings'))+
        action('extend','extend',r.stops.length?'Extend':'Draw route')+action('tool-stop','stop','Add stop')+
        action('bend-route','bend','Bend',{extra:r.stops.length<2?'disabled':''})+sep+
        action('isolate','strip','Route view')+more('More route actions')}
    }
    if(o.type==='stop'){
      const s=o.obj
      if(s.bend)return {key:'bend:'+id,id,label:'Bend actions',body:chip(icon('bend',16),'Bend','On a route')+sep+
        action('make-stop','stop','Make stop')+action('remove','trash','Delete')}
      const serving=p.routes.filter(r=>runsOn(r,v.serviceDay)&&r.stops.includes(s.id)&&serves(r,s))
      const ends=p.routes.filter(r=>runsOn(r,v.serviceDay)&&(r.stops[0]===s.id||r.stops.at(-1)===s.id))
      const badges=serving.slice(0,4).map(r=>badge({...r,color:lineColor(p,r)})).join('')
      return {key:'stop:'+id,id,label:'Stop actions',body:chip('<span class="chipStop"></span>',s.name,badges?`<span class="chipBadges">${badges}</span>`:'',tap)+sep+
        (open||tap?'':action('route-edit','edit','Settings'))+
        (ends.length&&(!open||ends.length===1)?action('from-stop','extend','Extend from here',{extra:`data-rid="${ends[0].id}"`}):'')+
        (open?'':action('stop-label',s.hidden?'eye':'hide',s.hidden?'Show label':'Hide label'))+
        (serving.length?action('make-bend','bend','Make bend'):'')+sep+more('More stop actions')}
    }
    if(o.type==='zone'){
      const z=o.obj
      return {key:'zone:'+id,id,label:'Zone actions',accent:z.color,body:chip(swatch(z.color),z.name,esc(z.type),tap)+sep+
        (open||tap?'':action('zone-edit','edit','Settings'))+action('duplicate','copy','Duplicate')+action('zone-eye','hide','Hide')+sep+more('More zone actions')}
    }
    if(o.type==='note'){
      const n=o.obj
      return {key:'note:'+id,id,label:n.symbol?'Landmark actions':'Label actions',accent:n.color,body:chip(icon(n.symbol?'landmark':'text',16),n.text||'Label',n.symbol?'Landmark':'Label',tap)+sep+
        (open||tap?'':action('route-edit','edit','Settings'))+action('duplicate','copy','Duplicate')+
        (n.symbol&&!open?action('note-name',n.hidden?'eye':'hide',n.hidden?'Show name':'Hide name'):'')+sep+more('More label actions')}
    }
    if(o.type==='feature'){
      const f=o.obj
      return {key:'feature:'+id,id,label:'Basemap actions',body:chip(icon('layers',16),f.name,esc(f.kind),tap&&!f.locked)+sep+
        (open||tap?'':action('feature-edit','edit','Settings'))+action('duplicate','copy','Duplicate')+sep+more('More basemap actions')}
    }
  }
  return {key:'idle',label:'Map tools',body:toolRow(tool)}
}
function barMenu(el:HTMLElement,id:string){
  const o=resolve(p,{kind:sel?.kind||'route',id,i:0})
  if(!o)return
  const danger='data-danger="true"'
  const body={
    route:()=>item('duplicate','copy','Duplicate')+item('route-eye','hide','Hide route')+'<hr>'+item('remove','trash','Delete route',danger),
    stop:()=>item('reset-label','reset','Reset label position')+item('copy-label','copy','Duplicate label')+'<hr>'+item('remove','trash','Delete stop',danger),
    zone:()=>item('copy-label','copy','Duplicate label')+'<hr>'+item('remove','trash','Delete zone',danger),
    note:()=>item('remove','trash','Delete',danger),
    feature:()=>item('feature-eye','hide','Hide')+item('feature-lock','locked','Lock')+'<hr>'+item('remove','trash','Delete',danger),
  }[o.type]()
  popup(`<div data-id="${id}" role="menu" aria-label="More actions">${body}</div>`,el,o.type==='note'?o.obj.text||'Label':o.obj.name)
  menu.querySelector<HTMLButtonElement>('button')?.focus({preventScroll:true})
}
function renderHeader(undoable:boolean,redoable:boolean){
  const b=barState(),focused=document.activeElement?.closest<HTMLElement>('#header [data-act]')?.dataset.act
  const inBar=!!document.activeElement?.closest('#bar')
  const swap=b.key!==barKey
  barKey=b.key
  $('header').innerHTML=header(p,undoable,redoable,persistent,
    `<div id="bar" class="bar${b.accent?' tinted':''}${b.key==='idle'?' tools':b.key.startsWith('route:')?' route':''}" role="toolbar" aria-label="${esc(b.label)}" ${b.id?`data-id="${b.id}"`:''} ${b.accent?`style="--accent:${b.accent}"`:''}>${b.body}</div>`)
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
  if(!ids.length||isLoop(r))return ''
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
      <g class="extendHandle${enter?' enter':''}"><circle r="16" fill="transparent"/><circle r="11" fill="${accent}" stroke="white" stroke-width="2.4"/><path d="M-4.6 0H4.6M0 -4.6V4.6" stroke="white" stroke-width="2.2" stroke-linecap="round"/></g></g>`
  }).join('')
}
function refreshBar(){
  const draft=shape||zoneDraft
  renderHeader(draft?!!draft.points.length:!!undo.length,draft?!!deferredPoints.length:!!redo.length)
  peekTitle()
}
// The browser chrome on phones (theme-color) matches the header, light or dark.
let themed:boolean|undefined
function syncThemeColor(){
  if(themed===!!p.dark)return
  themed=!!p.dark
  const meta=document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if(meta)meta.content=getComputedStyle($('header')).backgroundColor
}
function render(flash?:string){
  document.documentElement.classList.toggle('dark',!!p.dark)
  syncThemeColor()
  $('workspace').style.background=themeFor(p).paper
  refreshBar()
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
  if(streetAdjust)guide='Drag to move the street map. Scroll or pinch to zoom it. Hold Space to move your view.'
  // Touch screens tap rather than click and have no Shift or Enter. The guide names the tool, as the bar shows icons alone.
  if(guide&&coarse())guide=forTouch(guide)
  if(guide&&tool!=='pointer'&&tool!=='terrain'&&!streetAdjust)guide=`<span><b>${tools[tool][0]}</b> ${guide}</span>`
  // Before a route or zone has its first point, the bar shows the tool pressed and the guide offers the exit.
  const drawing=tool==='line'&&!pending||tool==='zone'&&!!zoneDraft?.points.length||!!shape||tool==='bend'
  const custom=editor?.guide?.()
  $('guide').innerHTML=custom!==undefined?custom:guide&&!drawing?guide+btn('cancel','close','Exit tool  Esc'):guide
  $('attribution').innerHTML=p.street.on&&!single()?'<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>':''
  draw(flash)
  resetPanel()
}
const forTouch=(s:string)=>s.replace(' Shift flips the bend.','').replace(' Press Enter to finish.',' Tap Finish when done.')
  .replace('Scroll or pinch','Pinch').replace(' Hold Space to move your view.','').replace(/\bClick/g,'Tap').replace(/\bclick/g,'tap')
// Zoom out, zoom in and fit, as map apps offer them; on a phone pinching replaces the first two.
$('zoom').innerHTML=btn('out','minus','Zoom out  −')+btn('in','add','Zoom in  +')+sep+btn('fit','fit','Fit map  0')
// The part of the map a fixed style can decorate, in screen units: room is clear of the floating toolbar
// (which overlays the map on a phone) and of the controls at the bottom; frame also takes in the strip
// beside those controls, down to the foot of the map or, on a phone, to the collapsed sheet.
// How far the toolbar reaches down over the top of the map, as it does on a phone, plus a little room.
function barCover(){
  const box=svg.getBoundingClientRect(),bar=document.getElementById('bar')?.getBoundingClientRect()
  return bar?.height&&bar.bottom>box.top&&bar.top<box.top+box.height/3?Math.round(bar.bottom-box.top+6):0
}
function clearRoom(w:number,h:number){
  const box=svg.getBoundingClientRect(),top=barCover()
  const floats=[$('zoom'),$('bottom')].map(e=>e.getBoundingClientRect()).filter(r=>r.height>0)
  const above=floats.length?Math.round(Math.min(...floats.map(r=>r.top))-box.top-6):h-66
  // On a phone the controls float 10px above the collapsed sheet.
  const foot=phone()&&floats.length?Math.min(h,Math.round(Math.max(...floats.map(r=>r.bottom))-box.top+10)):h
  return {room:{x:0,y:top,w,h:Math.max(160,above-top)},frame:{x:0,y:top,w,h:Math.max(160,foot-top)}}
}
// On a phone Fit shows only once it would help: when part of the network is out of view, or the map has
// been zoomed well out from its fitted size. extent is the network's stops in map units.
let extent:{x:number,y:number,w:number,h:number}|undefined,fitScale=0
function syncFit(){
  let away=false
  if(extent){
    const {center,w,h,scale:s}=camera,at=(x:number,y:number)=>pt((x-center.x)*s+w/2,(y-center.y)*s+h/2)
    const a=at(extent.x,extent.y),b=at(extent.x+extent.w,extent.y+extent.h)
    // Clear of the toolbar over the top of the map and the controls at its foot.
    away=a.x<-4||b.x>w+4||a.y<barCover()||b.y>h-86||!!fitScale&&s<fitScale*.6
  }
  $('zoom').classList.toggle('away',away)
}
function draw(flash?:string){
  availableConnections.clear()
  d=layout(p,v)
  const spots=[...d.stops.values()]
  extent=spots.length&&!single()?{x:Math.min(...spots.map(q=>q.x)),y:Math.min(...spots.map(q=>q.y)),w:0,h:0}:undefined
  if(extent){extent.w=Math.max(...spots.map(q=>q.x))-extent.x;extent.h=Math.max(...spots.map(q=>q.y))-extent.y}
  syncFit()
  if(streetAdjust&&(!p.street.on||single()))streetAdjust=undefined
  svg.classList.toggle('adjustStreet',!!streetAdjust)
  svg.dataset.tool=space?'pan':tool
  const {center,w,h,scale:z}=camera
  const bg=single()||!p.street.on?'':tileLayer(p,camera)
  const f=sel&&terrain(sel.id),theme=themeFor(p)
  // A fixed style's paper and frame ornament: the paper fills the view, the ornament keeps to the screen corner.
  const paperLayer=theme.bespoke?paperArt(theme,{x:center.x-w/2/z,y:center.y-h/2/z,w:w/z,h:h/z},'paper',z):''
  // Furniture keeps to the screen and clear of the floating controls; on a small screen it is drawn smaller.
  const info=furnitureInfo(p,false),{room,frame}=theme.bespoke?clearRoom(w,h):{room:{x:0,y:0,w,h},frame:{x:0,y:0,w,h}}
  const u=Math.max(8,Math.min(11,Math.min(w,h*1.3)/52))
  const under=theme.bespoke&&!single()?`<g transform="translate(${center.x-w/2/z} ${center.y-h/2/z}) scale(${1/z})" pointer-events="none">${furniture(theme,room,u,info,'under')}</g>`:''
  const over=theme.bespoke&&!single()?furniture(theme,room,u,info,'over'):''
  svg.dataset.style=theme.bespoke?p.style||'':''
  if(theme.bespoke?.hover)svg.style.setProperty('--hover',theme.bespoke.hover);else svg.style.removeProperty('--hover')
  clearTimeout(restTimer)
  svg.innerHTML=`<g id="cam" transform="${camTransform()}">
    ${paperLayer}${bg}${under}${!single()&&tool==='pointer'&&!simplifying?insetSourceHits(p):''}<g id="terrain">${single()?'':scenery(p,true,showVertices?sel?.id:undefined)}</g>${p.dots?grid(p,camera):''}<g id="art">${artwork(p,v,d,sel,flash,true,tool==='bend'||tool==='line',availableConnections)}</g><g id="multi" pointer-events="none">${single()?'':multiOverlay()}</g><g id="vehicles" pointer-events="none"></g><g id="insets">${!single()&&p.insets?.length?insetArt(p,v,d,scenery(p),true,z,editor?.inset??undefined,editor?.source):''}</g><g id="draft" pointer-events="none"></g><g id="handles">${f&&showVertices&&f.visible&&!f.locked&&canEdit(p,'base')?vertices(f,z,corner):''}</g></g>${theme.bespoke?ornament(theme,frame,u,p.name):''}${over}`
  if(tool==='pointer'&&!single()){
    const selected=editor?.reopen===legendSettings?'legend':sel?.id
    if(selected||multi.size)for(const el of svg.querySelectorAll<SVGElement>('[data-kind][data-id],[data-hit]')){
      const id=el.dataset.id||el.dataset.hit!
      if(id===selected||multi.has(id))el.classList.add('movable')
    }
  }
  flourish(p,d)
  traffic(p,d,z)
  ambient(moving(p)&&!single()?theme.bespoke?.ambient:undefined,room.y)
  if(sel&&!f&&!single()&&tool==='pointer'&&canEdit(p,'labels'))labelHandle(sel.id)
  const picked=sel&&!single()&&tool==='pointer'&&canEdit(p,'transit')?resolve(p,{...sel,i:0}):undefined
  const handleKey=picked?.type==='route'?picked.obj.id:''
  if(picked?.type==='route')$('handles').insertAdjacentHTML('beforeend',extendHandles(picked.obj,handleKey!==handlesFor))
  handlesFor=handleKey
  if(simplifying)$('handles').insertAdjacentHTML('beforeend',centreHandle())
  preview()
  mirrorCaret()
  if(flash&&tool==='line'&&route()&&!reducedMotion()){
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
function home(){stopMotion();camera.center=pt(504,312);camera.scale=base;draw()}
// Fits the whole map in view; smooth when the person asked for it, instant when a map opens.
function fitMap(smooth=false){
  d=layout(p,v)
  draw()
  for(const ends of svg.querySelectorAll('.riverEnds'))ends.remove()
  const boxes=[...svg.querySelectorAll<SVGGraphicsElement>('#art,#terrain,#insets .insetFrame,#insets .insetSource')].map(g=>g.getBBox()).filter(b=>b.width||b.height)
  if(!boxes.length){home();return}
  const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y))
  const box={x,y,width:Math.max(...boxes.map(b=>b.x+b.width))-x,height:Math.max(...boxes.map(b=>b.y+b.height))-y}
  const center=pt(box.x+box.width/2,box.y+box.height/2)
  const fit=clamp(Math.min((camera.w-70)/(box.width+38),(camera.h-170)/(box.height+26)),.02,2.1)
  fitScale=fit
  if(smooth){flyTo(center,fit,380);return}
  stopMotion();camera.center=center;camera.scale=fit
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
// Camera motion. While the view moves only the map's transform changes, which costs nothing;
// the full redraw (street tiles, the grid, handles sized to the zoom) follows once it rests.
let restTimer=0,motion=0
let tween:{c0:XY,z0:number,c1:XY,z1:number,at?:XY,t0:number,dur:number}|undefined
const minScale=()=>Math.min(.04,base*.2),maxScale=()=>base*6
const still=reducedMotion
function camTransform(){
  const {center,w,h,scale:z}=camera
  return `translate(${w/2} ${h/2}) scale(${z}) translate(${-center.x} ${-center.y})`
}
function moved(){
  $('cam')?.setAttribute('transform',camTransform())
  rescale(camera.scale)
  syncFit()
  clearTimeout(restTimer);restTimer=window.setTimeout(()=>draw(),160)
}
function stopMotion(){cancelAnimationFrame(motion);motion=0;tween=undefined}
// Zooms by a factor about a point at once, keeping that point under the cursor or fingers.
function zoomAt(factor:number,at:XY){
  const z=clamp(camera.scale*factor,minScale(),maxScale())
  camera.center=plus(at,scale(minus(camera.center,at),camera.scale/z))
  camera.scale=z
}
function zoom(factor:number,at=camera.center){stopMotion();zoomAt(factor,at);moved()}
// Eases the view to a center and scale. With a fixed point, that point stays put on screen throughout.
function flyTo(c1:XY,z1:number,dur=300,at?:XY){
  z1=clamp(z1,minScale(),maxScale())
  if(still()){stopMotion();camera.center=c1;camera.scale=z1;draw();return}
  cancelAnimationFrame(motion)
  const t:NonNullable<typeof tween>={c0:camera.center,z0:camera.scale,c1,z1,at,t0:performance.now(),dur}
  tween=t
  const step=(now:number)=>{
    const k=Math.min(1,(now-t.t0)/t.dur),e=1-(1-k)**3
    camera.scale=t.z0*(t.z1/t.z0)**e
    camera.center=t.at?plus(t.at,scale(minus(t.c0,t.at),t.z0/camera.scale)):plus(t.c0,scale(minus(t.c1,t.c0),e))
    if(k<1){motion=requestAnimationFrame(step);moved()}
    else{motion=0;tween=undefined;draw()}
  }
  motion=requestAnimationFrame(step)
}
// A smooth zoom step about a point. Steps in quick succession, such as wheel clicks or presses of +, add up.
function zoomBy(factor:number,at=camera.center){
  const z=clamp((tween?tween.z1:camera.scale)*factor,minScale(),maxScale())
  flyTo(plus(at,scale(minus(camera.center,at),camera.scale/z)),z,240,at)
}
// A flicked pan keeps gliding and slows down, as a scrolled page does.
function fling(speed:XY){
  if(still()||length(speed)<.25)return
  stopMotion()
  let last=performance.now(),v=speed
  const step=(now:number)=>{
    const dt=Math.min(32,now-last);last=now
    camera.center=minus(camera.center,scale(v,dt/camera.scale))
    v=scale(v,Math.exp(-dt/325));moved()
    motion=length(v)>.02?requestAnimationFrame(step):0
  }
  motion=requestAnimationFrame(step)
}
function gridPoint(q:XY){return snap(q,p.snap?p.grid:0)}
function nearStop(q:XY){
  return [...d.stops.values()].filter(s=>!s.bend).find(s=>length(minus(s,q))*camera.scale<reach(13)||length(minus(s,gridPoint(q)))<.01)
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
    const a=endStop(),near=!bend&&nearStop(q)
    const b=near||(tool==='line'&&p.angles&&a?rayPoint(a,q,p.snap?p.grid:0):gridPoint(q)),color=tool==='line'&&route()?lineColor(p,route()!):accent
    if(a&&tool==='line'){
      const style=modeStyle(p,route()!.mode),theme=themeFor(p),width=theme.width*style.width/100
      body+=`<path d="${rounded([a,...elbow(a,b,flip!==front),b],theme.radius)}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dashArray(style.pattern,width)}" fill="none" stroke-linecap="round" opacity=".55"/>`
    }
    body+=`<g transform="translate(${coord(b)})"><circle r="15" fill="${color}" opacity=".22"/>${bend?`<rect x="-5" y="-5" width="10" height="10" transform="rotate(45)" fill="white" stroke="${accent}" stroke-width="2.5"/>`:`<circle r="7" fill="white" stroke="${color}" stroke-width="3"/>`}</g>`
  }
  if(tool==='bend'&&q&&!drag){
    const segment=segmentAt(q,bendRoute)
    if(segment&&length(minus(q,segment.pos))*camera.scale<reach(18))body+=`<g transform="translate(${coord(gridPoint(segment.pos))})"><rect x="-5" y="-5" width="10" height="10" transform="rotate(45)" fill="white" stroke="${accent}" stroke-width="2.5"/></g>`
  }
  g.innerHTML=body
}
function cancel(){
  closeEditor()
  shape=undefined;corner=-1;showVertices=true;pending=undefined;deferredPoints=[]
  streetAdjust=undefined
  zoneDraft=undefined;sel=undefined;nextBend=false;bendRoute='';tool='pointer';front=false;closeMenu();multi.clear()
  setDrawer(false)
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
  if(!runsOn(r,v.serviceDay))v.serviceDay=undefined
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
    tool='line';setDrawer(false)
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
      if(dist<best&&(id||dist*camera.scale<reach(13))){best=dist;match={r:s.r,index:s.index,pos}}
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
  // Clicking the far end of the route closes it into a loop.
  if(tool==='line'&&r&&old&&!pending&&r.stops.length>2&&!r.loop&&old.id===(front?r.stops.at(-1):r.stops[0])){
    checkpoint();r.loop=true;cancel();sel={kind:'route',id:r.id};toast('Loop closed');changed();return
  }
  const anchor=tool==='line'&&r&&p.angles?endStop():undefined
  const point=old||(anchor?rayPoint(anchor,q,p.snap?p.grid:0):gridPoint(segment?.pos||q))
  const s=old||stopAt(point,stopName(p))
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
  const first=stop(r.stops[0]),last=stop(r.stops.at(-1)!),near=(s:Stop|undefined)=>!!s&&length(minus(s,stroke[0]))*camera.scale<reach(16)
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
  const discard=editor.discard
  typing=undefined;editor=undefined
  inspector.hidden=true;inspector.replaceChildren();delete inspector.dataset.id
  navigatorPanel.hidden=false;sel=undefined
  discard?.()
}
// A long panel raises the phone sheet to full height once, when it first opens; a height dragged to
// while it is open stays, and leaving it returns the sheet to the height last chosen.
let raisedFor:string|undefined
function raise(title:string|undefined){
  if(title===raisedFor)return
  raisedFor=title
  document.body.classList.toggle('sheetFull',drawn()&&(!!title||tall))
  syncSheet()
}
function backToList(){
  const back=editor?.back
  if(!back)raise(undefined)
  if(pending)cancel()
  else closeEditor()
  if(back){back();return}
  render()
  if(!narrow())svg.focus({preventScroll:true})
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
  inspector.innerHTML=inspectorForm(title,body,submit,accent)
  if(narrow()&&!quiet)setDrawer(true)
  raise(phone()&&!!options.tall&&drawn()?title:undefined)
  render()
  if(focus){
    const field=inspector.querySelector<HTMLInputElement>(`input[name="${focus}"]`)!
    field.focus({preventScroll:true});field.select();mirrorCaret()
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
  if(!exists)r.name=routeName(p,lineColor(p,r))
  const display={...r,color:lineColor(p,r)}
  const body=(exists?'':routeSample(p,display))+routeForm(display,themeFor(p))+(exists?routeTools(r)+serviceList(r):'')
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
    pending=r;active=r.id
    inspector.insertAdjacentHTML('beforeend','<div class="panelFoot"><button type="button" class="button outline" data-act="back">Cancel</button></div>')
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
  const actions=`<div class="quick">${item('vertices','zone','Reshape')}</div><hr>`
  const extra='<hr>'+typeForm(z,14)
  inspect('Zone settings',actions+zoneForm(z,themeFor(p))+extra,{
    id:z.id,
    apply:(fd,t)=>{
      z.name=val(fd,'name');z.color=val(fd,'color');z.type=val(fd,'type');applyType(z,fd)
      $('zoneDays').hidden=z.type!=='Microtransit'
      if(t.name==='days')setServiceDay(z,t.value as ServiceDay,t.checked)
    }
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
    inspect('Route bend','<p>Drag the diamond to reshape this route.</p>',{id:s.id})
    return
  }
  const links=p.routes.filter(r=>r.stops[0]===s.id||r.stops.at(-1)===s.id)
  const actions=links.length>1?'<hr>'+links.map(k=>item('from-stop','line','Extend '+k.name,`data-rid="${k.id}"`)).join(''):''
  const nearby=p.routes.filter(r=>r.stops.includes(s.id)||d.segments.get(r.id)?.some(seg=>length(minus(nearest(s,seg.a,seg.b),s))<.01))
  const service=nearby.length?'<label>Route service</label>'+nearby.map(r=>serviceRow(r,s,true)).join(''):''
  inspect('Stop settings',nameField('Stop name',s.name)+service+`<hr><label class="checkline"><input type="checkbox" name="show" ${s.hidden?'':'checked'}>Show stop label</label>
  ${typeForm(s,(d.counts.get(s.id)||0)>1?15:14)}
  ${actions}
  ${p.routes.some(r=>r.stops.includes(s.id))?stopTransfers(s):''}`,{id:s.id,apply:fd=>{
    if(s.hidden&&fd.has('show'))p.labels=true
    s.name=val(fd,'name');s.hidden=!fd.has('show');applyType(s,fd)
  }})
}
function editNote(pos:XY,n?:Note,landmark=false){
  const note:Note=n||{id:uid(),x:pos.x,y:pos.y,text:landmark?'Landmark':'Label',color:landmark?landmarkInk:labelInk,size:landmark?15:18,symbol:landmark?'Landmark':undefined}
  if(!n){checkpoint();p.notes.push(note);cancel();changed()}
  const signs=note.symbol?symbols(note.symbol):''
  const visible=note.symbol?`<label class="checkline"><input type="checkbox" name="show" ${note.hidden?'':'checked'}>Show name</label>`:''
  const body=signs+field(note.symbol?'Name':'Text','name',note.text,120)+visible+typeForm(note,note.size)+colors('Color',note.color,themeFor(p))
  inspect(note.symbol?'Landmark settings':'Label settings',body,{
    id:note.id,focus:n?undefined:'name',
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
// On a phone every menu is an action sheet: it rises from the bottom at full width, names what it
// acts on, dims the map and closes with a tap outside or a swipe down.
function asSheet(title=''){
  if(!phone())return false
  menu.classList.add('sheetMenu')
  if(title&&!menu.querySelector('.menu-title'))menu.insertAdjacentHTML('afterbegin',`<div class="menu-title sheetTitle" role="presentation"><strong>${esc(title)}</strong></div>`)
  menu.style.left=menu.style.top=menu.style.transformOrigin=''
  return true
}
// The finger that held a long press is still down when the sheet appears beneath it; lifting it
// must not choose the row it lands on.
let heldOpen=false
document.addEventListener('pointerdown',()=>{heldOpen=false},{capture:true})
menu.addEventListener('click',e=>{if(heldOpen){heldOpen=false;e.stopPropagation();e.preventDefault()}},{capture:true})
let menuSwipe:{y:number,dy:number,t:number}|undefined
menu.addEventListener('touchstart',e=>{
  menuSwipe=menu.classList.contains('sheetMenu')&&menu.scrollTop<=0?{y:e.touches[0].clientY,dy:0,t:performance.now()}:undefined
},{passive:true})
menu.addEventListener('touchmove',e=>{
  if(!menuSwipe)return
  menuSwipe.dy=Math.max(0,e.touches[0].clientY-menuSwipe.y)
  menu.style.transform=menuSwipe.dy?`translateY(${menuSwipe.dy}px)`:''
},{passive:true})
menu.addEventListener('touchend',()=>{
  const swipe=menuSwipe;menuSwipe=undefined
  if(!swipe)return
  menu.style.transform=''
  if(swipe.dy>70||swipe.dy>24&&swipe.dy/(performance.now()-swipe.t)>.5)dismissMenu()
})
function popup(body:string,target:HTMLElement,title=''){
  popFrom=target
  const rect=target.getBoundingClientRect()
  const x=rect.left,y=rect.bottom+6
  menu.className='';menu.removeAttribute('role')
  menu.innerHTML=body
  if(asSheet(title))return
  const mw=menu.offsetWidth,mh=menu.offsetHeight
  menu.style.left=clamp(x,8,innerWidth-mw-8)+'px'
  menu.style.top=clamp(y+mh>innerHeight-8?rect.top-mh-6:y,8,innerHeight-mh-8)+'px'
}
function projectMenu(el:HTMLElement){
  popup(item('rename','edit','Rename project')+item('save-copy','copy','Save a copy')+'<hr>'+item('new','new','New project')+item('open','folder','Open project')+item('sample','reset','Open demo copy')+item('corridor','branch','Shared routes demo')+'<hr>'+
    item('json','json','Download project')+item('gtfs','map','Import GTFS')+'<hr>'+
    // On a phone the help button gives way to this.
    (phone()?item('help','help','Gestures & tips')+'<hr>':'')+item('clear','trash','Clear map','data-danger="true"'),el,p.name)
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
  if(id==='legend'){legendSettings();return}
  const f=terrain(id)
  if(f&&!f.locked){editFeature(f);return}
  const r=route(id),z=chosenZone(id),s=stop(id),n=p.notes.find(k=>k.id===id)
  if(r)editRoute(r)
  if(z)editZone(z)
  if(s)editStop(s)
  if(n)editNote(n,n)
}
function remove(id:string){
  if(id==='legend'){if(p.legend?.on)toggleLegend();return}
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
  if(r&&single()){cancel();lastRouteView=v;v=defaultView();home()}
  changed()
}
function duplicate(id:string){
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
    active=copy.id;sel={kind:'route',id:active}
    editRoute(added)
    const section=inspector.querySelector<HTMLDetailsElement>('details.serviceList')
    if(section){section.open=true;section.scrollIntoView({block:'nearest'})}
  }else if(z){
    const copy={...structuredClone(z),id:uid(),name:z.name+' copy',points:z.points.map(q=>plus(q,delta)),visible:true}
    p.zones.push(copy);sel={kind:'zone',id:copy.id}
  }else if(note){
    const copy={...note,id:uid(),...plus(note,delta)}
    p.notes.push(copy);editNote(copy,copy)
  }
  changed()
}
// The last route view, so the Route view tab returns to the same route and layout.
let lastRouteView:Settings|undefined
function changeView(id?:string){
  if(id&&!route(id))return
  if(!id&&single()){lastRouteView=v;v={...defaultView(),serviceDay:v.serviceDay};cancel();render();fitMap();return}
  const routes=p.routes.filter(r=>runsOn(r,v.serviceDay))
  const r=routes.find(r=>r.id===(id||lastRouteView?.routeId||active))||routes.find(r=>r.id===active)||routes[0]
  if(!r){toast(v.serviceDay?'No routes scheduled for this day.':'Add a route first');return}
  cancel();active=r.id
  const last=lastRouteView&&{layout:lastRouteView.layout,sx:lastRouteView.sx,sy:lastRouteView.sy,flipped:lastRouteView.flipped,connections:lastRouteView.connections,connectionOptions:lastRouteView.connectionOptions}
  v={...v,...last,view:'route',routeId:r.id}
  render();fitMap()
}
function setting(act:string,ic:string,name:string,enabled:boolean){
  return `<div class="setting">${icon(ic)}${name}${toggle(act,name,enabled)}</div>`
}
function swapPanel(open:()=>void){
  const panel=inspector.querySelector('.panelBody')
  const scroll=panel?.scrollTop||0
  const expanded=Array.from(panel?.querySelectorAll('details')??[],section=>section.open)
  open()
  inspector.querySelectorAll('details').forEach((section,i)=>{
    if(i<expanded.length)section.open=expanded[i]
  })
  inspector.querySelector('.panelBody')!.scrollTop=scroll
}
let selectedMode='Bus'
function modeSettings(){
  inspect('Style by mode',modePanel(p,selectedMode),{back:styleSettings,reopen:modeSettings,live:true,tall:true,apply:fd=>{
    const styles=p.modeStyles??={}
    styles[selectedMode]={width:Number(fd.get('modeWidth')),stop:Number(fd.get('modeStop')),pattern:val(fd,'pattern') as ModeStyle['pattern']}
    inspector.querySelector('.mode-card [aria-expanded=true] .mode-preview')!.outerHTML=modePreview(p,selectedMode)
  }})
}
function styleSettings(){
  inspect('Map options',styleCards(p,!single(),moving(p)),{reopen:styleSettings,live:true,tall:true,apply:(fd,t)=>{
    if(t.name==='stamp'){
      if(t.value==='draft'||t.value==='approved')p.stamp=t.value;else delete p.stamp
      return
    }
    const m=p.mods??={}
    if(p.dark&&t.name==='paper')m.nightPaper=t.value
    else if(p.dark&&t.name==='ink')m.nightInk=t.value
    else if(t.name==='palettePreset'){
      if(t.value)m.palette=[...themes[t.value].palette]
      else delete m.palette
    }else if(t.name==='badgeScale'||t.name==='badgeDensity')p[t.name]=Number(t.value)
    else if(t.name==='width'||t.name==='radius')m[t.name]=Number(t.value)
    else Object.assign(m,{[t.name]:t.value})
    const preview=document.createElement('div')
    preview.innerHTML=styleCards(p)
    const strip=inspector.querySelector('.paletteStrip'),fresh=preview.querySelector('.paletteStrip')
    if(strip&&fresh)strip.innerHTML=fresh.innerHTML
    inspector.querySelector('.styles')!.replaceChildren(...preview.querySelector('.styles')!.children)
  }})
}
function baseSettings(){
  // Opening the panel cancels any tool, but an adjustment of the street map carries on.
  const adjusting=streetAdjust
  inspect('Layers',basePanel(p,!!adjusting),{reopen:baseSettings,live:true,tall:true,apply:(fd,t)=>{
    if(['lat','lon','z','opacity'].includes(t.name))p.street[t.name as 'lat']=Number(fd.get(t.name))
  }})
  if(adjusting){streetAdjust=adjusting;render()}
}
function insetSettings(index:number,source=false){
  const inset=p.insets?.[index]
  if(!inset){baseSettings();return}
  source=source&&!!inset.showSource&&inset.visible
  const attr='data-index="'+index+'"'
  inspect('Inset '+(index+1),`<p>Drag an edge or corner to resize. Drag inside to move the frame. Middle-drag or Shift-drag to pan inside. Scroll to zoom.</p>
    <div class="fieldlabel" id="frameStyle">Frame style</div>
    <div class="insetStyles" role="radiogroup" aria-labelledby="frameStyle">
      ${insetStyles.map(style=>`<label><input type="radio" name="frameStyle" value="${style}" ${(inset.style??'Classic')===style?'checked':''}>
        <span class="frameSample ${style}" aria-hidden="true"></span>${style}</label>`).join('')}
    </div>
    <label class="checkline"><input type="checkbox" name="showSource" ${inset.showSource?'checked':''}>Show source area on map</label>
    <p class="hint" id="sourceHint" ${inset.showSource?'':'hidden'}>Click the dashed box. Drag inside to pan or drag a corner to zoom.</p>
    <table class="insetDetails"><thead><tr><th>Hide details</th><th>Inset</th><th>Main map</th></tr></thead>
      <tbody>${(['Stop labels','Route badges'] as const).map((name,row)=>`<tr><th scope="row">${name}</th>${['in inset','in source area on main map'].map((where,col)=>{
        const key=insetVisibility[row+col*2]
        return `<td><input type="checkbox" name="${key}" aria-label="Hide ${name.toLowerCase()} ${where}" ${inset[key]?'checked':''}></td>`
      }).join('')}</tr>`).join('')}</tbody>
    </table>
    <p class="hint">Main map changes apply only inside this inset’s source area.</p>
    ${item('center-inset','locate','Use current map center',attr)}
    <label class="checkline"><input type="checkbox" name="visible" ${inset.visible?'checked':''}>Show inset</label>
    ${item('drop-inset','trash','Delete inset',attr+' data-danger="true"')}`,{
    inset:index,source,live:true,back:baseSettings,reopen:()=>insetSettings(index,source),apply:fd=>{
      inset.visible=fd.has('visible')
      inset.showSource=fd.has('showSource')
      for(const key of insetVisibility)inset[key]=fd.has(key)
      $('sourceHint').hidden=!inset.showSource
      if(editor?.source&&(!inset.showSource||!inset.visible))editor.inset=null
      inset.style=insetStyles.find(style=>style===fd.get('frameStyle'))
    }
  })
  // Keep the panel open for comparisons. Clicking the current radio also clears selection.
  inspector.querySelector('.insetStyles')!.addEventListener('click',e=>{
    if(!(e.target instanceof HTMLInputElement)||editor?.inset!==index)return
    editor.inset=null
    if(e.target.value===(inset.style??'Classic'))draw()
  })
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
  return `<div class="view-head"><strong>Grid &amp; drawing</strong></div>
    <label for="${id}">Grid size <output for="${id}" data-grid-name></output></label>
    <input id="${id}" data-grid-size type="range" min="0" max="${gridSizes.length-1}" step="1">
    <div class="ticks" aria-hidden="true">${gridNames.map(()=>'<i></i>').join('')}</div>
    <div class="grid-ends" aria-hidden="true"><span>${gridNames[0]}</span><span>${gridNames.at(-1)}</span></div>`+
    setting('dots','grid','Show grid',p.dots)+setting('snap','magnet','Snap to grid',p.snap)+setting('angles','angles','Draw lines at 45°',!!p.angles)
}
// Keep the lower-right controls mounted during redraws so a drag keeps its pointer and focus.
$('bottom').innerHTML=`<div id="viewDock" class="float">
    <button id="viewButton" class="view-btn" data-act="view" aria-label="Grid &amp; drawing" aria-controls="viewPanel" aria-expanded="false">
      ${icon('sliders',17)}<span>Grid &amp; drawing</span>${icon('up',15)}
    </button>
    <div id="viewPanel" class="float" role="group" aria-label="Grid &amp; drawing" hidden>
      <div class="view-body">${viewControls('gridSize')}</div>
    </div>
  </div>${btn('help','help',coarse()?'Gestures':'Keyboard shortcuts  ?','float help','',20)}`
const viewDock=$('viewDock'),viewButton=$('viewButton'),viewPanel=$('viewPanel')
function syncGrid(){
  const name=gridName(p.grid)
  for(const field of document.querySelectorAll<HTMLInputElement>('[data-grid-size]')){
    field.value=String(gridIndex(p.grid))
    field.setAttribute('aria-valuetext',name)
  }
  for(const label of document.querySelectorAll('[data-grid-name]'))if(label.textContent!==name)label.textContent=name
  const states={dots:p.dots,snap:p.snap,labels:p.labels,codes:p.codes,vehicles:moving(p),street:p.street.on,legend:!!p.legend?.on,angles:!!p.angles}
  for(const [key,on] of Object.entries(states)){
    for(const button of document.querySelectorAll(`.switch[data-act="${key}"]`))button.setAttribute('aria-checked',String(on))
  }
}
function showViewPanel(open:boolean){
  viewPanel.hidden=!open
  viewButton.setAttribute('aria-expanded',String(open))
  if(open){
    setDrawer(false)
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
    render();toast(ok?'Saved a copy':delay('the depot is full, so a copy was downloaded instead.'))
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
  }catch{toast(delay('browser storage is out of service.'))}
  modal('Open project','<div class="projectList">'+projects.map(q=>item('load','folder',q.name,`data-id="${q.id}"`)).join('')+'<hr>'+item('import','upload','Open a project file')+'</div>','',()=>{})
}
function filePrompt(gtfs:boolean){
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
// Whole-network simplification in the sidebar. Every change reruns the steps
// from the map as it was when the panel opened and shows the result on the map.
// Apply keeps the result as one undo step; closing any other way puts the
// original back.
type Simplifying={source:Project,run:SimplifyRun,settings:SimplifySettings,camera:Camera,
  stats?:RunStats,handle?:{at:XY,ring:XY[]},timer:number,frame:number,slow:boolean,busy:boolean,
  comparing?:Camera,drag?:{at:XY,carry:(q:XY)=>XY},dragged?:boolean}
let simplifying:Simplifying|undefined
const sliderKeys=['detail','outskirts','core','gaps','runs'] as const
function simplifyPanel(){
  // Reopening starts again from the original map, not from the preview.
  if(simplifying)closeEditor()
  if(!editable('transit')||!p.routes.length)return
  const state:Simplifying={source:p,run:new SimplifyRun(p),settings:{...simplifyPresets.geographic,detail:100,thin:false,close:false},camera:{...camera},timer:0,frame:0,slow:true,busy:false}
  inspect('Simplify network',simplifyBody(state.settings),{submit:'Apply',back:styleSettings,
    apply:(_,t)=>{
      if(t.name==='preset'){Object.assign(state.settings,simplifyPresets[t.value]);state.slow=true}
      else readSimplify(state)
      if(t.name==='lines')state.slow=true
      syncSimplify(state)
      refreshSimplify(state,t.type!=='range',t.name==='preset'||t.name==='lines')
    },
    commit:()=>applySimplify(state),
    discard:()=>{
      clearTimeout(state.timer);cancelAnimationFrame(state.frame)
      if(simplifying===state)simplifying=undefined
      p=state.source;Object.assign(camera,state.camera)
    },
    guide:()=>simplifyGuide(state)})
  simplifying=state
  syncSimplify(state)
}
function simplifyBody(s:SimplifySettings){
  const choices=(name:string,list:[string,string][])=>`<div class="segmented" role="radiogroup" aria-label="${name==='preset'?'Start from':'Lines'}">${list.map(([value,label])=>
    `<label><input type="radio" name="${name}" value="${value}">${label}</label>`).join('')}</div>`
  const head=(n:number,title:string,id:string)=>`<div class="stepHead"><span>${n}</span><h3>${title}</h3><em id="${id}"></em></div>`
  return `<p class="caption">Start from</p>${choices('preset',[['geographic','Geographic'],['tidy','Tidy'],['diagram','Diagram'],['poster','Poster']])}
    <hr>${head(1,'Stops','simplifyStops')}
    ${slider('Stop detail','detail',s.detail)}
    <label class="checkline"><input type="checkbox" name="thin">Remove shape points that barely change the line</label>
    <hr>${head(2,'Compress space','simplifyArea')}
    ${slider('Compress outskirts','outskirts',s.outskirts)}
    ${slider('Core size','core',s.core)}
    <p class="hint">The core keeps its size and space shrinks further out. Drag ◎ on the map to move the center.</p>
    <button type="button" class="link" data-act="simplify-centre">${icon('locate',15)}Center on the busiest stops</button>
    ${slider('Even out empty gaps','gaps',s.gaps)}
    <p class="hint">Shrinks empty bands between corridors and keeps horizontal and vertical lines straight.</p>
    ${slider('Longest run','runs',s.runs,runsOff,2,'×')}
    <p class="hint">Shortens runs out to outlying places to this many typical stop gaps. Runs inside loops stay.</p>
    <hr>${head(3,'Lines','simplifyLines')}
    ${choices('lines',[['geo','Geographic'],['straight','45° lines'],['grid','Grid']])}
    <label class="checkline"><input type="checkbox" name="close">Close empty rows and columns</label>
    <p class="hint">45° lines keep each stop near its place; Grid routes every line through a coarse grid for a diagram look. Compressed or straightened maps turn the street map off, as it no longer lines up.</p>
    <button type="button" class="button outline compare" data-compare>${icon('eye',16)}Hold to compare with the original</button>`
}
function readSimplify(state:Simplifying){
  const s=state.settings,field=(name:string)=>inspector.querySelector<HTMLInputElement>(`[name="${name}"]`)!
  for(const k of sliderKeys)s[k]=Number(field(k).value)
  s.thin=field('thin').checked;s.close=field('close').checked
  s.lines=(inspector.querySelector<HTMLInputElement>('[name="lines"]:checked')?.value||'straight') as Lines
}
// Put the settings into the form: sliders, outputs, checks and both choice rows.
function originalMap(s:SimplifySettings){
  return s.detail===100&&!s.thin&&!s.outskirts&&!s.gaps&&s.runs>=runsOff&&s.lines==='geo'
}
function syncSimplify(state:Simplifying){
  const s=state.settings,preset=presetOf(s)||''
  const original=originalMap(s)
  for(const button of inspector.querySelectorAll<HTMLButtonElement>('[data-compare],button[type=submit]'))button.disabled=original
  for(const k of sliderKeys){
    const input=inspector.querySelector<HTMLInputElement>(`[name="${k}"]`)!
    input.value=String(s[k])
    input.parentElement!.querySelector('output')!.textContent=k==='runs'?(s.runs>=runsOff?'Off':s.runs+'×'):s[k]+'%'
  }
  inspector.querySelector<HTMLInputElement>('[name="thin"]')!.checked=s.thin
  const close=inspector.querySelector<HTMLInputElement>('[name="close"]')!
  close.checked=s.close;close.disabled=s.lines==='geo'
  close.parentElement!.classList.toggle('off',s.lines==='geo')
  inspector.querySelector<HTMLInputElement>('[name="core"]')!.disabled=!s.outskirts
  inspector.querySelector<HTMLButtonElement>('[data-act="simplify-centre"]')!.disabled=!s.outskirts
  for(const input of inspector.querySelectorAll<HTMLInputElement>('.segmented input')){
    input.checked=input.value===(input.name==='preset'?preset:s.lines)
    input.parentElement!.classList.toggle('on',input.checked)
  }
}
// Show the result for the current settings. A layout that took long last time
// waits until the slider is let go; until then the stops show where the
// compression puts them, at the scale the layout will use.
function refreshSimplify(state:Simplifying,full:boolean,refit=false){
  // Slider and handle moves wait for the next frame, so a slow redraw shows only the latest value.
  cancelAnimationFrame(state.frame)
  if(originalMap(state.settings)){
    clearTimeout(state.timer)
    state.busy=false;state.stats=undefined;state.handle=undefined;state.comparing=undefined
    p=state.source;Object.assign(camera,state.camera)
    for(const id of ['simplifyStops','simplifyArea','simplifyLines'])$(id).textContent=''
    render()
    return
  }
  if(!full){state.frame=requestAnimationFrame(()=>updateSimplify(state,false,false));return}
  updateSimplify(state,true,refit)
}
function updateSimplify(state:Simplifying,full:boolean,refit:boolean){
  clearTimeout(state.timer)
  if(simplifying&&simplifying!==state)return
  const ready=state.run.ready(state.settings)
  if(ready||!state.slow){showSimplify(state,full||!state.slow||ready,refit);return}
  showSimplify(state,false,refit)
  if(!full)return
  state.busy=true;render()
  state.timer=window.setTimeout(()=>{state.busy=false;showSimplify(state,true,refit)},30)
}
function showSimplify(state:Simplifying,lines:boolean,refit:boolean){
  if(simplifying!==state)return
  const {project,stats}=state.run.run(state.settings,lines)
  if(lines&&state.settings.lines!=='geo')state.slow=stats.ms>120
  state.stats=stats
  state.handle={at:state.run.centreOnMap(),ring:state.run.coreOnMap()}
  if(state.comparing)return
  p=project
  render()
  if(refit)fitMap()
  simplifyStats(state)
}
function simplifyStats(state:Simplifying){
  const st=state.stats,set=(id:string,text:string)=>{const el=document.getElementById(id);if(el)el.textContent=text}
  if(!st)return
  set('simplifyStops',`${st.kept} of ${st.total} kept`)
  set('simplifyArea',st.area<-.005?`area −${Math.round(-st.area*100)}%`:'')
  set('simplifyLines',state.busy||st.partial&&state.settings.lines!=='geo'?'laying out…':state.settings.lines==='geo'?'':
    `${Math.round(st.ms)} ms`+(st.failed?` · ${st.failed} not on grid`:''))
}
function simplifyGuide(state:Simplifying){
  if(state.comparing)return '<b>Showing the original map</b><span class="muted">Release to return to the preview</span>'
  const st=state.stats
  if(!st)return ''
  const area=st.area<-.005?` · space −${Math.round(-st.area*100)}%`:''
  return `<b>Preview</b><span class="muted">${st.kept} of ${st.total} stops${area}</span>${state.busy?'<span>Laying out lines…</span>':''}<span class="muted">Hold C to compare</span>`
}
// The compression center on the map, with the edge of the core drawn around it.
function centreHandle(){
  const st=simplifying
  if(!st?.handle||st.comparing||st.settings.outskirts<=0)return ''
  const at=st.drag?.at||st.handle.at,z=camera.scale
  return `<path d="M${st.handle.ring.map(coord).join('L')}Z" fill="none" stroke="${accent}" stroke-width="${1.6/z}" stroke-dasharray="${6/z} ${6/z}" opacity=".65" pointer-events="none"/>
    <g data-kind="simplifyCentre" transform="translate(${coord(at)}) scale(${1/z})" style="cursor:move" role="button" aria-label="Compression center"><title>Drag to move the compression center</title>
    <circle r="18" fill="transparent"/><circle r="11" fill="white" stroke="${accent}" stroke-width="3"/><circle r="3.5" fill="${accent}"/></g>`
}
function compare(on:boolean){
  const st=simplifying
  if(!st||originalMap(st.settings)||!!st.comparing===on)return
  if(on){st.comparing={...camera};p=st.source;render();fitMap();return}
  Object.assign(camera,st.comparing);st.comparing=undefined
  p=st.run.run(st.settings,!st.stats?.partial).project
  render()
}
function applySimplify(state:Simplifying){
  if(originalMap(state.settings))return
  const {project,stats}=state.run.run(state.settings,true)
  p=state.source;checkpoint();p=project
  changed();fitMap()
  const s=state.settings,squeezed=s.outskirts||s.gaps||s.runs<runsOff
  toast(`Kept ${stats.kept} of ${stats.total} stops`+(squeezed?' · space compressed':'')+(s.lines==='straight'?' · lines straightened':s.lines==='grid'?' · schematic layout':''))
}
inspector.addEventListener('change',e=>{
  const t=e.target as HTMLInputElement
  if(simplifying&&t.type==='range')refreshSimplify(simplifying,true)
})
inspector.addEventListener('pointerdown',e=>{if((e.target as HTMLElement).closest('[data-compare]'))compare(true)})
for(const type of ['pointerup','pointerleave','pointercancel'])inspector.addEventListener(type,e=>{if((e.target as HTMLElement).closest?.('[data-compare]'))compare(false)})
// Dragging the compression center. These run before the map's own handlers.
// Adjust street map: dragging and pinching move and zoom the street map instead of the view.
// Space or the middle button still move the view.
type StreetAdjust={from:Street,wheel:number,history:number,fingers:Map<number,XY>,drag?:{client:XY,world:XY,moved:boolean},pinch?:number}
function startStreetAdjust(){
  if(!p.street.on||single())return
  if(tool!=='pointer'){const adjusting=editor?.reopen===baseSettings;cancel();if(adjusting)baseSettings()}
  sel=undefined;multi.clear()
  streetAdjust={from:{...p.street},wheel:0,history:-1,fingers:new Map()}
  refreshStreetPanel();render()
}
function endStreetAdjust(){
  if(!streetAdjust)return
  streetAdjust=undefined
  refreshStreetPanel();render()
}
function refreshStreetPanel(){
  if(editor?.reopen===baseSettings)swapPanel(baseSettings)
}
function syncStreetFields(){
  const round=(n:number,d:number)=>String(Math.round(n*10**d)/10**d)
  for(const [name,digits] of [['lat',5],['lon',5],['z',2]] as const){
    const field=inspector.querySelector<HTMLInputElement>(`.streetFields [name=${name}]`)
    if(field&&document.activeElement!==field)field.value=round(p.street[name],digits)
  }
}
function setStreet(q:XY,z:number){
  Object.assign(p.street,unworld(q,z),{z})
  syncStreetFields();draw()
}
function zoomStreet(factor:number,q:XY){
  const {lat,lon,z}=p.street
  const next=clamp(z+Math.log2(factor),1,19),f=2**(next-z)
  const origin=minus(pt(504,312),world(lat,lon,z))
  const moved=minus(q,scale(minus(q,origin),f))
  setStreet(minus(pt(504,312),moved),next)
  clearTimeout(saveTimer);saveTimer=window.setTimeout(save,230)
}
const streetFingerGap=(a:StreetAdjust)=>{const [m,n]=[...a.fingers.values()];return m&&n?length(minus(m,n)):0}
svg.addEventListener('pointerdown',e=>{
  const a=streetAdjust
  if(!a||space||e.button!==0)return
  e.stopImmediatePropagation();e.preventDefault()
  closeMenu()
  if(inspector.contains(document.activeElement))svg.focus({preventScroll:true})
  svg.setPointerCapture(e.pointerId)
  const client=pt(e.clientX,e.clientY)
  a.fingers.set(e.pointerId,client)
  if(a.fingers.size>=2){a.pinch=streetFingerGap(a);a.drag=undefined;checkpoint();return}
  a.drag={client,world:world(p.street.lat,p.street.lon,p.street.z),moved:false}
},{capture:true})
svg.addEventListener('pointermove',e=>{
  const a=streetAdjust
  if(!a||!a.fingers.has(e.pointerId))return
  e.stopImmediatePropagation()
  const client=pt(e.clientX,e.clientY)
  a.fingers.set(e.pointerId,client)
  if(a.fingers.size>=2){
    const gap=streetFingerGap(a),mid=mean([...a.fingers.values()])
    if(gap&&a.pinch)zoomStreet(gap/a.pinch,place({clientX:mid.x,clientY:mid.y}))
    a.pinch=gap;return
  }
  const drag=a.drag
  if(!drag)return
  const delta=minus(client,drag.client)
  if(!drag.moved&&length(delta)<3)return
  if(!drag.moved){checkpoint();drag.moved=true;svg.dataset.tool='drag'}
  setStreet(minus(drag.world,scale(delta,1/camera.scale)),p.street.z)
},{capture:true})
function releaseStreet(e:PointerEvent){
  const a=streetAdjust
  if(!a||!a.fingers.has(e.pointerId))return
  e.stopImmediatePropagation()
  a.fingers.delete(e.pointerId)
  const moved=a.drag?.moved||a.pinch!==undefined
  if(a.fingers.size)return
  a.drag=undefined;a.pinch=undefined
  svg.dataset.tool=tool
  if(moved)changed()
}
svg.addEventListener('pointerup',releaseStreet,{capture:true})
svg.addEventListener('pointercancel',releaseStreet,{capture:true})
svg.addEventListener('pointerdown',e=>{
  const st=simplifying
  if(!st||e.button!==0||!(e.target as Element).closest?.('[data-kind="simplifyCentre"]'))return
  e.stopImmediatePropagation();e.preventDefault()
  svg.setPointerCapture(e.pointerId)
  st.drag={at:place(e),carry:st.run.fromMap()}
},{capture:true})
svg.addEventListener('pointermove',e=>{
  const st=simplifying
  if(!st?.drag)return
  e.stopImmediatePropagation()
  st.drag.at=place(e);st.dragged=true
  st.run.centre=st.drag.carry(st.drag.at)
  refreshSimplify(st,false)
},{capture:true})
svg.addEventListener('pointerup',e=>{
  const st=simplifying
  if(!st?.drag)return
  e.stopImmediatePropagation()
  st.drag=undefined
  if(st.dragged){st.dragged=false;refreshSimplify(st,true)}
},{capture:true})
// Export opens with the choices made last time on this device. The first export starts with
// PNG on a touch screen, which phones can share, and SVG elsewhere.
type ExportChoice={format:string,area:string,resolution:string,transparent:boolean,scenery:boolean}
function lastExport():ExportChoice{
  const first={format:coarse()?'png':'svg',area:'full',resolution:'2',transparent:false,scenery:true}
  try{return {...first,...JSON.parse(getPref('exportChoice')||'{}')}}catch{return first}
}
function exportDialog(){
  const c=lastExport(),basemap=!!(p.scenery&&p.features.length&&!single())
  const opt=(value:string,label:string,now:string)=>`<option value="${value}" ${now===value?'selected':''}>${label}</option>`
  modal('Export map',`<label>File format<select name="format">${opt('svg','SVG · Vector',c.format)}${opt('png','PNG · Image',c.format)}${opt('jpeg','JPEG · Image',c.format)}</select></label>
    <label>Area<select name="area">${opt('full','Entire '+(single()?'route':'network'),c.area)}${opt('screen','Current view',c.area)}</select></label>
    <label>Image resolution<select name="resolution">${['1','2','4'].map(n=>opt(n,n+'×',c.resolution)).join('')}</select></label>
    <label class="checkline"><input type="checkbox" name="transparent" ${c.transparent?'checked':''}>Transparent background (SVG, PNG)</label>
    ${basemap?`<label class="checkline"><input type="checkbox" name="scenery" ${c.scenery?'checked':''}>Include basemap</label>`:''}`,'Export',async fd=>{
      const choice:ExportChoice={format:String(fd.get('format')),area:String(fd.get('area')),resolution:String(fd.get('resolution')),transparent:fd.has('transparent'),scenery:basemap?fd.has('scenery'):c.scenery}
      setPref('exportChoice',JSON.stringify(choice))
      try{const done=await exportMap(p,v,d,camera,fd);if(done!=='cancelled')toast(done==='shared'?'Map shared':'Map exported')}catch{toast(delay('the export never arrived. Try a lower resolution.'))}
    })
}
// A setting's whole row flips its switch, as in system settings, not only the small switch itself.
document.addEventListener('click',e=>{
  const at=e.target as HTMLElement
  if(at.closest('button,a,input,select,textarea,label,summary'))return
  const row=at.closest('.setting,.layerRow'),toggles=row?.querySelectorAll<HTMLButtonElement>('.switch')
  if(toggles?.length===1)toggles[0].click()
})
// Touch screens get their gestures instead of keyboard shortcuts.
function showHelp(){
  if(coarse())modal('Gestures',gestures,'',()=>{})
  else modal('Keyboard shortcuts',help,'',()=>{})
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
  // Choosing the tool in use again puts it down and goes back to Select, as a phone has no Select button.
  if(act.startsWith('tool-')){const t=act.slice(5) as Tool;use(t===tool&&t!=='pointer'?'pointer':t);return}
  if(act.startsWith('ctx-')){contextAction(act,el,e.detail===0);return}
  if(['load','import'].includes(act))dialog.close()
  switch(act){
    case 'back':backToList();break
    case 'dismiss':dialog.close();break
    case 'sidebar':setDrawer(!drawn());break
    case 'open-settings':if(editor?.id===id)setDrawer(true);else edit(id);break
    case 'project':
      if(el.id==='projectTitle'&&e.detail===2)focusProjectName()
      else projectMenu(el)
      break
    case 'save-copy':saveCopy();break
    case 'bar-more':barMenu(el,id);break
    case 'deselect':
      if(editor)backToList()
      else{sel=undefined;corner=-1;multi.clear();render()}
      break
    case 'reroll':{
      const field=inspector.querySelector<HTMLInputElement>('input[name=name]')
      if(!field)break
      const fd=new FormData(inspector),k=editor?.id?route(editor.id):pending
      field.value=k?rerollRoute(p,val(fd,'color'),val(fd,'mode'),field.value,k.id):stopName(p)
      rolling=true;field.dispatchEvent(new Event('input',{bubbles:true}));rolling=false
      typing=undefined
      break
    }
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
    // A phone starts new maps on the Large grid, whose points are far enough apart to place with a finger.
    case 'new':save();openProject({...blank('Untitled map'),grid:phone()?36:24});focusProjectName();break
    case 'rename':focusProjectName();break
    case 'gtfs':case 'import':filePrompt(act==='gtfs');break
    case 'simplify':simplifyPanel();break
    case 'simplify-centre':if(simplifying){simplifying.run.resetCentre();refreshSimplify(simplifying,true)}break
    case 'clear':modal('Clear map?','<p>Remove all routes, stops, zones, labels and basemap features from this project?</p>','Clear map',()=>{
      checkpoint();cancel();v=defaultView();lastRouteView=undefined;p={...blank(p.name),id:p.id,grid:p.grid,snap:p.snap,dots:p.dots,style:p.style,dark:p.dark,mods:p.mods,savedMods:p.savedMods,modeHierarchy:p.modeHierarchy,modeStyles:p.modeStyles,vehicles:p.vehicles};changed();home()
    });break
    case 'undo':historyChange(true);break
    case 'redo':historyChange(false);break
    case 'network':if(single())changeView();break
    case 'single':if(!single())changeView();break
    case 'isolate':changeView(id);break
    case 'flip-direction':
      v.flipped=!v.flipped
      render();fitMap()
      navigatorPanel.querySelector<HTMLButtonElement>('[data-act="flip-direction"]')?.focus({preventScroll:true})
      break
    case 'connections':v.connections=!v.connections;render();fitMap();break
    case 'reset-scale':v.sx=v.sy=1;render();fitMap();break
    case 'show-stop':sel={kind:'stop',id};draw(id);flyTo(d.stops.get(id)!,Math.max(base,camera.scale),360);setDrawer(false);break
    case 'route-edit':case 'zone-edit':case 'route-more':case 'zone-more':
      if(act==='route-edit'&&multi.size>1){multi.clear()}
      edit(id);break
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
    case 'copy-label':copyLabel(id);break
    case 'next-bend':nextBend=!nextBend;render();break
    case 'bend-route':use('bend');bendRoute=id;sel={id,kind:'route'};render();break
    case 'make-bend':case 'make-stop':{
      const s=stop(id)!
      checkpoint();s.bend=act==='make-bend'
      if(!s.bend&&['Bend','_bend'].includes(s.name))s.name=stopName(p)
      editStop(s);changed();break
    }
    case 'add-inset':{
      checkpoint()
      const list=p.insets??=[]
      list.push({center:{...camera.center},frame:plus(camera.center,pt(75,-92)),width:260,height:184,zoom:2,visible:true})
      insetSettings(list.length-1);changed();break
    }
    case 'edit-inset':insetSettings(Number(el.dataset.index));break
    case 'drop-inset':checkpoint();p.insets!.splice(Number(el.dataset.index),1);baseSettings();changed();break
    case 'center-inset':checkpoint();p.insets![Number(el.dataset.index)].center={...camera.center};changed();break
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
      else {delete p.mods;delete p.badgeScale;delete p.badgeDensity}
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
        const b=themeFor(p).bespoke
        styleTransition(svg,b?.transition||'fade')
        if(b?.texture==='pixels')typeOut(svg)
      }
      break
    }
    case 'remove':remove(id);break
    case 'cancel':cancel();render();break
    case 'finish':finish();break
    case 'in':zoomBy(1.4);break
    case 'out':zoomBy(1/1.4);break
    case 'fit':fitMap(true);break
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
    case 'street-adjust':startStreetAdjust();break
    case 'street-done':endStreetAdjust();break
    case 'street-revert':
      if(streetAdjust){checkpoint();Object.assign(p.street,streetAdjust.from);syncStreetFields();changed()}
      break
    case 'help':showHelp();break
    case 'legend':toggleLegend();break
    case 'legend-home':if(p.legend){checkpoint();Object.assign(p.legend,legendHome());changed()}break
    case 'angles':checkpoint();p.angles=!p.angles;if(!p.angles)delete p.angles;changed();break
    case 'straighten':if(r)runStraighten(r);break
    case 'link-transfer':case 'unlink-transfer':if(stop(id)&&el.dataset.to)toggleTransfer(id,el.dataset.to);break
    case 'multi-align-h':case 'multi-align-v':case 'multi-distribute':arrange(act);break
    case 'multi-merge':mergeStops(picked().stops.filter(s=>!s.bend));break
    case 'multi-delete':deleteSelection();break
    case 'multi-show':case 'multi-hide':{
      const g=picked();checkpoint();g.routes.forEach(k=>k.visible=act==='multi-show');changed();break
    }
    case 'multi-lock':case 'multi-hide-shapes':{
      const g=picked();checkpoint()
      g.features.forEach(f=>act==='multi-lock'?f.locked=true:f.visible=false)
      for(const f of g.features)multi.delete(f.id)
      changed();if(multi.size>1)swapPanel(openMulti);else afterMulti()
      break
    }
  }
})
document.addEventListener('input',e=>{
  const t=e.target as HTMLInputElement
  if(t.dataset.connection){
    const options=v.connectionOptions??=new Map()
    const prefs=options.get(v.routeId)??{hidden:new Set<string>(),labels:new Set<string>()}
    options.set(v.routeId,prefs)
    const id=t.dataset.connection
    if(t.name==='showConnection'){
      if(t.checked)prefs.hidden.delete(id)
      else prefs.hidden.add(id)
      t.closest('.connectionRow')!.querySelector<HTMLInputElement>('[name="labelConnection"]')!.disabled=!t.checked
    }else if(t.checked)prefs.labels.add(id)
    else prefs.labels.delete(id)
    fitMap()
    return
  }
  if(t.dataset.service){
    const r=route(t.dataset.service)!,s=stop(t.dataset.stop!)!
    const insert=!r.stops.includes(s.id)?segmentAt(s,r.id):undefined
    if(!insert&&!r.stops.includes(s.id))return
    checkpoint()
    if(insert)r.stops.splice(insert.index,0,s.id)
    setService(r,s.id,t.checked)
    changed(s.id)
  }
  if(t.dataset.swap&&inspector.dataset.id){toggleSwap(inspector.dataset.id,t.dataset.swap);return}
  if(t.hasAttribute('data-grid-size')){
    if(!t.dataset.adjusting){checkpoint();t.dataset.adjusting='true'}
    p.grid=gridSizes[Number(t.value)];changed()
  }
  if(t.id==='serviceDay'){
    v.serviceDay=(t.value||undefined) as ServiceDay|undefined
    const matches=p.routes.filter(r=>runsOn(r,v.serviceDay))
    if(single()&&!matches.some(r=>r.id===v.routeId)){
      if(matches.length)changeView(matches[0].id)
      else changeView()
    }else{
      const selected=sel&&(route(sel.id)||chosenZone(sel.id))
      if(selected&&!runsOn(selected,v.serviceDay))sel=undefined
      for(const id of multi){
        const item=route(id)||chosenZone(id)
        if(item&&!runsOn(item,v.serviceDay))multi.delete(id)
      }
      render()
    }
    $('serviceDay')?.focus({preventScroll:true})
  }
  if(t.id==='pickRoute')changeView(t.value)
  if(t.name==='layout'&&t.type==='radio'){
    v.layout=t.value as Settings['layout']
    fitMap();resetPanel()
    navigatorPanel.querySelector<HTMLInputElement>('input[name="layout"]:checked')?.focus({preventScroll:true})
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
    <rect x="${left}" y="${top}" width="${w}" height="${h}" rx="${3*unit}" fill="none" stroke="${accent}" stroke-width="${unit}" pointer-events="none"/>
    <g data-kind="size" data-id="${id}" data-i="${size}" transform="translate(${x} ${y})">
    <circle r="${11*unit}" fill="transparent"/><rect x="${-5*unit}" y="${-5*unit}" width="${10*unit}" height="${10*unit}" rx="${2*unit}" stroke="${accent}" stroke-width="${2*unit}" fill="white"/></g></g>`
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
  if(!seg||length(minus(seg.pos,q))*camera.scale>Math.max(reach(17),14*camera.scale))return
  const pos=gridPoint(dest||seg.pos)
  if(!dest&&[seg.index-1,seg.index%seg.r.stops.length].some(i=>length(minus(stop(seg.r.stops[i])!,pos))<.01)){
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
type Drag={inset?:number,source?:boolean,start:XY,client:XY,center:XY,moving:boolean,pan:boolean,target?:Target,original?:XY,stroke?:XY[],finishStroke?:boolean,marquee?:boolean,group?:[XY,XY][],dismiss?:boolean}
let lastLabelClick:{id:string,time:number}|undefined
let drag:Drag|undefined
const fingers=new Map<number,XY>()
let pinch=0,pinchMid=pt(0,0)
// A two-finger tap zooms out; it is a tap while both fingers go down and up quickly, barely moving.
let twoTap:{t:number,gap:number,mid:XY,moved:boolean}|undefined
// The last moments of a pan, for the speed of a flick; and the last tap on empty map, for a double tap.
let panTrail:{x:number,y:number,t:number}[]=[]
let emptyTap:{x:number,y:number,t:number}|undefined
// A press that misses (or lands only on a zone or basemap area) takes the nearest item within
// 8 px for a mouse or 22 px for a fingertip, so a line stays easy to hit however far out the view
// is zoomed. On touch the snapping and closing distances grow too.
let touchInput=false
for(const type of ['pointerdown','pointermove'] as const)svg.addEventListener(type,e=>{if(type==='pointerdown'||e.pointerType==='mouse')touchInput=e.pointerType!=='mouse'},{capture:true})
const reach=(px:number)=>touchInput?Math.round(px*1.7):px
const broad=new Set(['feature','zone'])
function pick(e:MouseEvent){
  const direct=pickAt(e.target as Element)
  if(direct&&!broad.has(direct.kind))return direct
  for(const r of touchInput?[8,15,22]:[4,8])for(let a=0;a<8;a++){
    const el=document.elementFromPoint(e.clientX+r*Math.cos(a*Math.PI/4),e.clientY+r*Math.sin(a*Math.PI/4))
    const t=el&&svg.contains(el)?pickAt(el):undefined
    if(t&&!broad.has(t.kind))return t
  }
  return direct
}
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
  if(kind==='midpoint'||kind==='zoneMid')return pt()
  if(kind==='geoLabel')return terrain(id)?.label
  if(kind==='stop')return stop(id)
  if(kind==='size')return pt(i,0)
  if(kind==='label')return d.stops.get(id)?.label
  if(kind==='note')return p.notes.find(n=>n.id===id)
  if(kind==='vertex')return chosenZone(id)?.points[i]
  if(kind==='zoneLabel')return chosenZone(id)?.label
  if(kind==='badge')return badgeOffset(route(id)!,i,d)
  if(kind==='legend')return p.legend
}
function addVertex(t:Target,q:XY){
  const f=terrain(t.id)!
  const pos=f.snap?snap(q,p.grid):q
  f.points.splice(t.i,0,pos);t.kind='corner';corner=t.i;syncCorner(f)
  return pos
}
// Insert a zone corner at a + handle; the target becomes that corner so a drag keeps moving it.
function addZoneVertex(t:Target,q:XY){
  const z=chosenZone(t.id)!,pos=gridPoint(q)
  z.points.splice(t.i,0,pt(pos.x,pos.y));t.kind='vertex'
  return pt(pos.x,pos.y)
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
  const legendHit=t?.kind==='legend'&&!single()&&!draft
  if(!o&&!legendHit)t=undefined
  // Select the item, as a click would, but keep the sidebar on the list until an action needs it.
  if(o&&t&&!editor?.submit&&!multi.has(o.obj.id)){
    if(editor?.id&&editor.id!==o!.obj.id)closeEditor()
    sel=t;corner=t.kind==='corner'?t.i:-1
    render()
  }
  const others=keyboard||draft||single()||legendHit?[]:underPointer(x,y,o?.obj.id)
  const body=contextMenu(p,d,t,{single:single(),tool,draft,others})
  menu.className='ctx';menu.setAttribute('role','menu');menu.setAttribute('aria-label',o?'Item actions':'Map actions')
  menu.tabIndex=-1;menu.innerHTML=body
  ctx={t,q:place({clientX:x,clientY:y}),x,y}
  if(asSheet(o||legendHit?'':'Map')){menu.focus({preventScroll:true});return}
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
  const s=old||stopAt(pos,stopName(p))
  if(!old)p.stops.push(s)
  insertOnRoutes(s,seg.pos,seg)
  editStop(s);changed(s.id)
}
// Multi-select: shift+click toggles an item, shift+drag selects an area.
const groupKinds=new Set(['stop','label','route','badge','note','zone','zoneLabel','feature','geoLabel'])
function selectable(t:Target){
  if(!groupKinds.has(t.kind))return
  const o=resolve(p,t)
  if(!o||o.type==='feature'&&o.obj.locked)return
  return o.obj.id
}
function picked(){
  const ids=[...multi]
  return {
    stops:ids.map(stop).filter((s):s is Stop=>!!s),
    routes:ids.map(id=>p.routes.find(r=>r.id===id)).filter((r):r is Route=>!!r),
    notes:ids.map(id=>p.notes.find(n=>n.id===id)).filter((n):n is Note=>!!n),
    zones:ids.map(chosenZone).filter((z):z is Zone=>!!z),
    features:ids.map(terrain).filter((f):f is Feature=>!!f&&!f.locked)
  }
}
function selectionSummary(){
  const g=picked(),bends=g.stops.filter(s=>s.bend).length
  return [[g.stops.length-bends,'stop'],[bends,'bend'],[g.routes.length,'route'],[g.notes.length,'label'],[g.zones.length,'zone'],[g.features.length,'shape']]
    .filter(([n])=>n).map(([n,w])=>plural(n as number,w as string)).join(' · ')
}
function toggleMulti(id:string){
  const current=sel&&selectable({...sel,i:0})
  if(!multi.size&&current&&current!==id)multi.add(current)
  if(multi.has(id))multi.delete(id);else multi.add(id)
  afterMulti()
}
function afterMulti(){
  if(multi.size>1){openMulti();return}
  const only=[...multi][0]
  multi.clear()
  if(only)edit(only)
  else if(editor)backToList()
  else render()
}
function multiBody(){
  const g=picked(),points=g.stops.length+g.notes.length,stations=g.stops.filter(s=>!s.bend).length
  const same=<T,>(list:T[],f:(k:T)=>unknown)=>list.every(k=>f(k)===f(list[0]))?f(list[0]):undefined
  let body=`<p class="hint">${esc(selectionSummary())}. Drag any of them to move them together.</p>`
  if(points>1)body+=`<label>Arrange</label><div class="quick">${item('multi-align-h','align-h','Align horizontally')}${item('multi-align-v','align-v','Align vertically')}${points>2?item('multi-distribute','distribute','Distribute evenly'):''}</div>${stations>1?item('multi-merge','merge','Merge into one station'):''}`
  if(g.routes.length){
    const mode=same(g.routes,r=>r.mode) as string|undefined,freq=same(g.routes,r=>r.frequency) as string|undefined
    body+=`<hr><label>Mode<select name="mmode">${mode?'':'<option value="" selected>Mixed</option>'}${options(modes,mode||'')}</select></label>
      <label>Frequency (min)<input name="mfreq" type="number" min="1" max="1440" value="${esc(freq??'')}" placeholder="Mixed"></label>
      <div class="quick">${item('multi-show','eye','Show routes')}${item('multi-hide','hide','Hide routes')}</div>`
  }
  const scheduled=[...g.routes,...g.zones.filter(z=>z.type==='Microtransit')]
  if(scheduled.length)body+=serviceControls(scheduled)
  if(g.notes.length){
    const size=same(g.notes,n=>n.size) as number|undefined
    body+=`<hr><div class="row typeRow"><label>Size<input name="msize" type="number" min="8" max="96" value="${size??''}" placeholder="Mixed"></label>
      <label>Font<select name="mfont"><option value="" selected>Unchanged</option>${options(['Map default',...Object.keys(fonts)],'')}</select></label></div>`
  }
  if(g.features.length)body+=`<hr><div class="quick">${item('multi-lock','locked','Lock shapes')}${item('multi-hide-shapes','hide','Hide shapes')}</div>`
  return body
}
function openMulti(){
  if(multi.size<2){multi.clear();return}
  const keep=new Set(multi)
  inspect(plural(keep.size,'item')+' selected','',{live:true,reopen:openMulti,back:()=>{multi.clear();render()},apply:(fd,t)=>{
    const g=picked()
    if(t.name==='mmode'&&t.value)g.routes.forEach(r=>r.mode=t.value)
    if(t.name==='mfreq'&&t.value)g.routes.forEach(r=>r.frequency=t.value)
    if(t.name==='days')[...g.routes,...g.zones.filter(z=>z.type==='Microtransit')].forEach(r=>setServiceDay(r,t.value as ServiceDay,t.checked))
    if(t.name==='msize'&&Number(t.value)>=8&&Number(t.value)<=96)g.notes.forEach(n=>n.size=Number(t.value))
    if(t.name==='mfont'&&t.value)g.notes.forEach(n=>n.font=t.value==='Map default'?undefined:t.value as Font)
  }})
  multi=keep
  inspector.querySelector('.panelBody')!.innerHTML=multiBody()
  inspector.querySelectorAll<HTMLInputElement>('[data-mixed]').forEach(input=>input.indeterminate=true)
  render()
}
function arrange(act:string){
  const g=picked(),points:XY[]=[...g.stops,...g.notes]
  if(points.length<2)return
  checkpoint()
  if(act==='multi-align-h'||act==='multi-align-v'){
    const axis=act==='multi-align-h'?'y':'x',at=gridPoint(mean(points))[axis]
    for(const q of points)q[axis]=at
  }else{
    const b=bounds(points),axis=b.w>=b.h?'x':'y'
    const list=[...points].sort((u,w)=>u[axis]-w[axis]),a=pt(list[0].x,list[0].y),z=list.at(-1)!
    list.forEach((q,i)=>Object.assign(q,plus(a,scale(minus(z,a),i/(list.length-1)))))
  }
  changed();swapPanel(openMulti)
}
// Merged stops become one station at their average position, served by every route that served any of them.
function mergeStops(list:Stop[]){
  const routesAt=(s:Stop)=>p.routes.filter(r=>r.stops.includes(s.id)).length
  const keep=list.reduce((best,s)=>routesAt(s)>routesAt(best)?s:best)
  const gone=new Set(list.filter(s=>s!==keep).map(s=>s.id))
  checkpoint()
  Object.assign(keep,gridPoint(mean(list)))
  const swap=(id:string)=>gone.has(id)?keep.id:id
  for(const r of p.routes){
    r.stops=r.stops.map(swap).filter((id,i,a)=>!i||id!==a[i-1])
    if(r.loop&&r.stops.length>1&&r.stops[0]===r.stops.at(-1))r.stops.pop()
    if(r.skipped)r.skipped=[...new Set(r.skipped.map(swap))].filter(id=>r.stops.includes(id))
  }
  if(p.transfers){
    p.transfers=p.transfers.map(([a,b])=>[swap(a),swap(b)] as [string,string])
    p.transfers=p.transfers.filter(([a,b],i,all)=>a!==b&&all.findIndex(t=>swapKey(...t)===swapKey(a,b))===i)
  }
  p.stops=p.stops.filter(s=>!gone.has(s.id))
  for(const id of gone)multi.delete(id)
  changed(keep.id)
  if(multi.size>1)swapPanel(openMulti);else{multi.clear();editStop(keep)}
}
function deleteSelection(){
  const g=picked()
  if(!multi.size)return
  checkpoint()
  for(const r of g.routes)removeRoute(p,r)
  for(const s of g.stops)removeStop(p,s.id)
  const ids=new Set(multi)
  p.notes=p.notes.filter(n=>!ids.has(n.id));p.zones=p.zones.filter(z=>!ids.has(z.id))
  p.features=p.features.filter(f=>f.locked||!ids.has(f.id))
  multi.clear();sel=undefined
  if(editor)closeEditor()
  changed()
}
function collectGroup(ids:Iterable<string>){
  const refs=new Set<XY>()
  for(const id of ids){
    const s=stop(id),r=p.routes.find(k=>k.id===id),n=p.notes.find(k=>k.id===id),z=chosenZone(id),f=terrain(id)
    if(s)refs.add(s)
    if(r)for(const k of r.stops)refs.add(stop(k)!)
    if(n)refs.add(n)
    if(z)z.points.forEach(q=>refs.add(q))
    if(f&&!f.locked)f.points.forEach(q=>refs.add(q))
  }
  return [...refs].map(ref=>[ref,pt(ref.x,ref.y)] as [XY,XY])
}
function selectArea(a:XY,b:XY,add:boolean){
  const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),y0=Math.min(a.y,b.y),y1=Math.max(a.y,b.y)
  const inside=(q:XY)=>q.x>=x0&&q.x<=x1&&q.y>=y0&&q.y<=y1
  if(!add)multi.clear()
  if(canEdit(p,'transit'))for(const s of d.stops.values())if(inside(s)&&(s.bend||(d.counts.get(s.id)||0)>0))multi.add(s.id)
  if(canEdit(p,'labels'))for(const n of p.notes)if(inside(n))multi.add(n.id)
  if(canEdit(p,'zones'))for(const z of p.zones)if(z.visible&&runsOn(z,v.serviceDay)&&z.points.every(inside))multi.add(z.id)
  if(canEdit(p,'base'))for(const f of p.features)if(f.visible&&!f.locked&&f.points.every(inside))multi.add(f.id)
  afterMulti()
}
function multiOverlay(){
  if(multi.size<2)return ''
  const c=accent,u=1/camera.scale
  let body=''
  for(const id of multi){
    const s=d.stops.get(id),track=d.tracks.get(id),n=p.notes.find(k=>k.id===id),z=chosenZone(id),f=terrain(id)
    if(s)body+=`<circle cx="${s.x}" cy="${s.y}" r="16" fill="${c}" fill-opacity=".12" stroke="${c}" stroke-width="1.5" stroke-dasharray="4 3"/>`
    else if(track)body+=`<path d="M${track.map(coord).join('L')}" fill="none" stroke="${c}" stroke-opacity=".24" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>`
    else if(n){
      const w=n.symbol?n.size*2.6:n.text.length*n.size*.56+12,h=n.symbol?n.size*2.6:n.size+10,cy=n.symbol?n.y:n.y-n.size*.35
      body+=`<rect x="${n.x-w/2}" y="${cy-h/2}" width="${w}" height="${h}" rx="6" fill="${c}" fill-opacity=".1" stroke="${c}" stroke-width="${1.5*u}" stroke-dasharray="${4*u} ${3*u}"/>`
    }
    else if(z||f){
      const pts=(z||f)!.points.map(coord).join(' '),area=z||f&&presets[f.kind].area
      body+=`<${area?'polygon':'polyline'} points="${pts}" fill="none" stroke="${c}" stroke-width="${3*u}" stroke-dasharray="${6*u} ${4*u}"/>`
    }
  }
  return body
}
// Legend: drawn on the map and in exports, moved by dragging.
function legendHome(){
  const pts=[...d.stops.values()].filter(s=>!s.bend)
  if(!pts.length)return pt(camera.center.x-120,camera.center.y)
  const b=bounds(pts)
  return pt(b.x,b.y+b.h+70)
}
function toggleLegend(){
  checkpoint()
  if(!p.legend)p.legend={on:true,...legendHome()}
  else p.legend.on=!p.legend.on
  if(!p.legend.on&&editor?.reopen===legendSettings)backToList()
  changed()
}
function legendSettings(){
  const l=p.legend
  if(!l)return
  const check=(name:string,label:string,on:boolean)=>`<label class="checkline"><input type="checkbox" name="${name}" ${on?'checked':''}>${label}</label>`
  inspect('Legend',`<label>Title<input name="title" value="${esc(l.title??'Legend')}" maxlength="60" autocomplete="off" placeholder="No title"></label>
    ${check('byMode','Group routes by mode',l.byMode!==false)}${check('symbols','Show station symbols',l.symbols!==false)}${check('zones','Show service zones',l.zones!==false)}
    <p class="hint">Drag the legend on the map to move it. It is included in exports.</p><hr>
    ${item('legend-home','reset','Move below the map')}${item('legend','hide','Hide legend')}`,{live:true,reopen:legendSettings,apply:fd=>{
    l.title=val(fd,'title');l.byMode=fd.has('byMode');l.symbols=fd.has('symbols');l.zones=fd.has('zones')
  }})
}
// Route tools: straighten and lane order.
function runStraighten(r:Route){
  if(!editable('transit'))return
  checkpoint()
  const n=straighten(p,r,p.snap?p.grid:0)
  if(!n){undo.pop();toast('Already straight');return}
  toast('Straightened '+plural(n,'point'));refresh(r.id);changed()
}
function toggleSwap(a:string,b:string){
  checkpoint()
  const key=swapKey(a,b),list=p.laneSwaps??=[]
  const i=list.indexOf(key)
  if(i<0)list.push(key);else list.splice(i,1)
  if(!list.length)delete p.laneSwaps
  changed()
}
function toggleTransfer(a:string,b:string){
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
    case 'ctx-center':flyTo(c.q,camera.scale,300);break
    case 'ctx-zoom-in':zoomBy(1.5,c.q);break
    case 'ctx-zoom-out':zoomBy(1/1.5,c.q);break
    case 'ctx-add-stop':addStopOnRoute(c.q,id);break
    case 'ctx-add-bend':
      if(editable('transit')&&insertBend(c.q,{kind:'route',id,i:0}))changed()
      break
    case 'ctx-straighten':if(r)runStraighten(r);break
    case 'ctx-swap':if(r&&el.dataset.with)toggleSwap(r.id,el.dataset.with);break
    case 'ctx-legend-reset':if(p.legend){checkpoint();Object.assign(p.legend,legendHome());changed()}break
    case 'ctx-badges':
      if(r){checkpoint();const show=r.hideCode||!p.codes;r.hideCode=!show;if(show)p.codes=true;refresh(id);changed()}
      break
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
    case 'ctx-zone-add':if(z){checkpoint();addZoneVertex({kind:'zoneMid',id,i},c.q);changed()}break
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
// On a phone the sidebar is a sheet with three heights: a peek bar naming what it holds, half the
// screen and nearly all of it. It moves by its handle, by the settings title, and by the content
// when that is scrolled to the top (down) or the sheet is not yet full (up). On release it coasts:
// it settles at the height nearest where its speed would carry it, and a clear flick always moves
// at least one height its way. Tapping the handle steps up.
function setSheet(full:boolean){
  tall=full
  setPref('sheetHeight',full?'full':'half')
  document.body.classList.toggle('sheetFull',full)
  syncSheet()
  if(!full)queueMicrotask(reveal)
}
// While the sheet peeks its content can be neither focused nor read aloud.
function syncSheet(){
  const peeking=phone()&&!drawn()
  navigatorPanel.inert=peeking;inspector.inert=peeking
  grab.setAttribute('aria-label',peeking?'Open panel: '+peekLabel.textContent:document.body.classList.contains('sheetFull')?'Shrink panel':'Expand panel')
}
phoneQuery.addEventListener('change',syncSheet)
function peekTitle(){
  let text='Routes · '+p.routes.length
  if(editor){
    const head=inspector.querySelector('#editorTitle')?.textContent||''
    const o=sel?resolve(p,{...sel,i:0}):undefined
    const name=o?o.type==='note'?o.obj.text||'Label':o.obj.name:''
    text=name&&name!==head?name+' · '+head:head
  }
  if(peekLabel.textContent!==text){peekLabel.textContent=text;syncSheet()}
}
function heights(){
  const peek=grab.offsetHeight||42
  return [peek,Math.min(innerHeight*.5,440),innerHeight-$('header').offsetHeight-64]
}
let settling=0
function settle(h:number,speed:number){
  const stops=heights(),[peek,,full]=stops
  // Where the sheet would coast to, decelerating as iOS scroll views do (rate .998 per millisecond).
  const aim=h+speed*.998/(1-.998)
  let target=stops.reduce((a,b)=>Math.abs(b-aim)<Math.abs(a-aim)?b:a)
  if(speed>.3&&target<=h+8)target=stops.find(s=>s>h+8)??full
  if(speed<-.3&&target>=h-8)target=[...stops].reverse().find(s=>s<h-8)??peek
  // A fast release carries its speed into the landing, with a slight overshoot.
  const fast=Math.abs(speed)>.6
  sheet.style.setProperty('--settle',fast
    ?`${Math.round(clamp(4*Math.abs(target-h)/Math.abs(speed),200,460))}ms cubic-bezier(.25,1.15,.4,1)`
    :'.3s cubic-bezier(.2,.9,.25,1)')
  clearTimeout(settling);settling=window.setTimeout(()=>sheet.style.removeProperty('--settle'),500)
  if(target===peek)setDrawer(false)
  else{setDrawer(true);setSheet(target===full)}
  sheet.classList.remove('dragging');sheet.style.height=''
}
function stepUp(){
  if(!drawn())setDrawer(true)
  else setSheet(!document.body.classList.contains('sheetFull'))
}
// One drag of the sheet: follows the finger and remembers its last moments for the flick speed.
function sheetDrag(y0:number){
  const h0=sheet.offsetHeight,[peek,,full]=heights(),trail=[{y:y0,t:performance.now()}]
  sheet.classList.add('dragging')
  return {
    move(y:number){
      sheet.style.height=Math.max(peek,Math.min(full+24,h0-(y-y0)))+'px'
      trail.push({y,t:performance.now()});while(trail.length>3&&trail[0].t<performance.now()-120)trail.shift()
    },
    end(){
      const a=trail[0],b=trail.at(-1)!
      settle(sheet.offsetHeight,b.t-a.t>0?(a.y-b.y)/(b.t-a.t):0)
    }
  }
}
// Touch: decide on the first clear movement whether the gesture moves the sheet or scrolls.
let swallowClick=0
function scroller(el:Element|null){
  for(;el&&el!==sheet;el=el.parentElement){
    const o=getComputedStyle(el).overflowY
    if((o==='auto'||o==='scroll')&&el.scrollHeight>el.clientHeight+1)return el
  }
  return undefined
}
sheet.addEventListener('touchstart',e=>{
  if(!phone()||e.touches.length!==1)return
  const target=e.target as Element
  if(target.closest('input[type=range],select,textarea,input[type=color]'))return
  const t0=e.touches[0],handle=!!target.closest('#grab,.panelHead')
  let drag:ReturnType<typeof sheetDrag>|undefined,decided=false
  const move=(m:TouchEvent)=>{
    const t=m.touches[0],dx=t.clientX-t0.clientX,dy=t.clientY-t0.clientY
    if(!decided){
      if(Math.hypot(dx,dy)<7)return
      decided=true
      if(Math.abs(dx)>Math.abs(dy))return stop()
      const box=scroller(target),full=document.body.classList.contains('sheetFull')&&drawn()
      const sheetMoves=handle||(dy>0?!box||box.scrollTop<=0:!full)
      if(!sheetMoves)return stop()
      drag=sheetDrag(t0.clientY)
    }
    if(drag){m.preventDefault();drag.move(t.clientY)}
  }
  const stop=()=>{sheet.removeEventListener('touchmove',move);sheet.removeEventListener('touchend',end);sheet.removeEventListener('touchcancel',end)}
  const end=()=>{
    stop()
    if(drag){drag.end();swallowClick=performance.now()}
  }
  sheet.addEventListener('touchmove',move,{passive:false})
  sheet.addEventListener('touchend',end);sheet.addEventListener('touchcancel',end)
},{passive:true})
// A drag that ends over a button is not a press of it.
sheet.addEventListener('click',e=>{
  if(performance.now()-swallowClick<350){e.stopPropagation();e.preventDefault()}
},true)
// A mouse or pen drags by the handle and the settings title.
sheet.addEventListener('pointerdown',e=>{
  if(!phone()||e.pointerType==='touch'||e.button!==0)return
  const target=e.target as Element
  if(!target.closest('#grab,.panelHead')||target.closest('.panelHead button'))return
  e.preventDefault()
  const y0=e.clientY
  let drag:ReturnType<typeof sheetDrag>|undefined
  const move=(m:PointerEvent)=>{
    if(!drag&&Math.abs(m.clientY-y0)<6)return
    drag??=sheetDrag(y0)
    drag.move(m.clientY)
  }
  const up=()=>{
    removeEventListener('pointermove',move);removeEventListener('pointerup',up)
    if(drag){drag.end();swallowClick=performance.now()}
  }
  addEventListener('pointermove',move);addEventListener('pointerup',up)
})
grab.addEventListener('click',()=>{if(phone())stepUp()})
// The on-screen keyboard covers the bottom of the screen without resizing the page. On a phone the
// sheet rides on top of it, shortened to the space left, with the field being edited kept in view.
const viewport=window.visualViewport
function fitKeyboard(){
  if(!viewport)return
  const covered=phone()?Math.max(0,innerHeight-viewport.height-viewport.offsetTop):0,typing=covered>80
  const root=document.documentElement.style
  root.setProperty('--keyboard',typing?covered+'px':'0px');root.setProperty('--visible',viewport.height+'px')
  document.body.classList.toggle('typing',typing)
  const field=document.activeElement
  if(typing&&field instanceof HTMLElement&&sheet.contains(field))field.scrollIntoView({block:'nearest'})
}
viewport?.addEventListener('resize',fitKeyboard);viewport?.addEventListener('scroll',fitKeyboard)
sheet.addEventListener('focusin',()=>requestAnimationFrame(fitKeyboard))
// Keeps the selected stop or label in sight between the bar and the sheet.
function reveal(){
  if(!phone()||!drawn()||!sel)return
  const id=sel.id
  const q=sel.kind==='stop'?d.stops.get(id):sel.kind==='note'?p.notes.find(n=>n.id===id):undefined
  if(!q)return
  const r=svg.getBoundingClientRect(),top=$('bar').getBoundingClientRect().bottom+16,bottom=innerHeight-sheet.offsetHeight-24
  if(bottom-top<48)return
  const x=r.left+r.width/2+(q.x-camera.center.x)*camera.scale,y=r.top+r.height/2+(q.y-camera.center.y)*camera.scale
  const dx=x<r.left+24||x>r.right-24?x-(r.left+r.width/2):0
  const dy=y<top||y>bottom?y-(top+bottom)/2:0
  if(!dx&&!dy)return
  flyTo(plus(camera.center,scale(pt(dx,dy),1/camera.scale)),camera.scale,280)
}
// On a narrow screen the sidebar, a menu or the view panel covers part of the map, and a tap
// meant to put it away often lands on another object. The first press on the map only closes
// what is open; it can still pan or pinch, but it selects, edits and places nothing.
function drawerOpen(){
  return narrow()&&
    (document.body.classList.contains('opened')||!!menu.childElementCount||!viewPanel.hidden)
}
let dismissedAt=-1e9
svg.addEventListener('pointerdown',e=>{
  const dismiss=!fingers.size&&drawerOpen()
  // A tap on a moving vehicle makes it jump; the tap still does whatever it would have done.
  if(!fingers.size&&e.button===0)poke(place(e))
  stopMotion()
  setDrawer(false)
  if(inspector.contains(document.activeElement)||viewDock.contains(document.activeElement))svg.focus({preventScroll:true})
  clearTimeout(pressTimer)
  // Control-click opens the context menu on a Mac.
  if(e.button===2||mac&&e.ctrlKey&&e.pointerType==='mouse')return
  e.preventDefault()
  svg.setPointerCapture(e.pointerId)
  const client=pt(e.clientX,e.clientY)
  fingers.set(e.pointerId,client)
  if(fingers.size>=2){
    pinch=fingerGap();pinchMid=mean([...fingers.values()]);drag=undefined;emptyTap=undefined
    twoTap=fingers.size===2?{t:performance.now(),gap:pinch,mid:pinchMid,moved:false}:undefined
    return
  }
  panTrail=[]
  if(dismiss){
    closeMenu();showViewPanel(false);dismissedAt=performance.now()
    drag={start:place(e),client,center:camera.center,moving:false,pan:true,dismiss:true}
    return
  }
  const target=pick(e)
  // Decide at pointerdown. Only a completed click can select a new drag target.
  const frame=tool==='pointer'&&!editor?.submit&&(e.target as Element).closest<SVGElement>('[data-inset]')
  const inset=frame?Number(frame.dataset.inset):undefined
  const selected=target&&(target.kind==='legend'?editor?.reopen===legendSettings:target.id===sel?.id)
  const movable=tool==='pointer'&&e.button===0&&!space&&!e.shiftKey&&!single()&&!editor?.submit
  const member=movable&&target&&multi.size>1?selectable(target):undefined
  const moveRoute=target?.kind==='route'&&canEdit(p,'transit')
  const moveZone=target?.kind==='zone'||(target?.kind==='zoneLabel'&&!e.altKey)
  const group=member&&multi.has(member)?collectGroup(multi):
    movable&&selected&&target&&(moveRoute||moveZone)?collectGroup([target.id]):undefined
  const original=group?place(e):selected&&target?dragPoint(target):undefined
  const marquee=e.shiftKey&&e.button===0&&tool==='pointer'&&!target&&inset===undefined&&!space&&!single()
  const unselectedBend=tool==='bend'&&target?.kind==='stop'&&!!stop(target.id)?.bend&&!selected
  const pan=!marquee&&(e.button===1||space||single()||unselectedBend||tool==='pointer'&&(!original||!!editor?.submit))
  drag={inset,source:!!frame&&frame.hasAttribute('data-source'),finishStroke:e.shiftKey,start:place(e),client,center:camera.center,moving:false,pan,target,original:original&&pt(original.x,original.y),marquee,group}
  // Press and hold stands in for a right-click on touch screens.
  if(e.pointerType!=='mouse')pressTimer=window.setTimeout(()=>{
    if(!drag||drag.moving||fingers.size!==1)return
    fingers.clear();menuAt=performance.now();heldOpen=true;openContext(target,client.x,client.y)
  },550)
})
svg.addEventListener('pointermove',e=>{
  const client=pt(e.clientX,e.clientY)
  if(fingers.has(e.pointerId))fingers.set(e.pointerId,client)
  if(fingers.size>=2){
    // The map follows the fingers: it zooms about their midpoint and pans as that point moves.
    const dist=fingerGap(),mid=mean([...fingers.values()])
    if(dist&&pinch){
      stopMotion()
      zoomAt(dist/pinch,place({clientX:pinchMid.x,clientY:pinchMid.y}))
      camera.center=minus(camera.center,scale(minus(mid,pinchMid),1/camera.scale))
      moved()
    }
    if(twoTap&&(Math.abs(dist-twoTap.gap)>12||length(minus(mid,twoTap.mid))>12))twoTap.moved=true
    pinch=dist;pinchMid=mid;return
  }
  const q=place(e)
  if(!drag){preview(q,e.shiftKey,bendKey(e));return}
  const delta=minus(client,drag.client)
  if(!drag.moving&&length(delta)<4)return
  const t=drag.target
  clearTimeout(pressTimer)
  if(!drag.moving){
    if(drag.group)checkpoint()
    else if(!drag.pan&&tool==='pointer'&&t&&drag.original){
      if(editor?.id&&editor.id!==t.id)closeEditor()
      checkpoint();sel=t
      if(t.kind==='midpoint')drag.original=addVertex(t,drag.start)
      if(t.kind==='zoneMid')drag.original=addZoneVertex(t,drag.start)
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
  if(drag.marquee){
    const a=drag.start,u=1/camera.scale
    $('draft').innerHTML=`<rect x="${Math.min(a.x,q.x)}" y="${Math.min(a.y,q.y)}" width="${Math.abs(q.x-a.x)}" height="${Math.abs(q.y-a.y)}" fill="${accent}" fill-opacity=".08" stroke="${accent}" stroke-width="${1.5*u}" stroke-dasharray="${5*u} ${4*u}"/>`
    return
  }
  if(drag.pan){
    camera.center=minus(drag.center,scale(delta,1/camera.scale));moved();svg.dataset.tool='drag'
    const now=performance.now()
    panTrail.push({x:client.x,y:client.y,t:now});while(panTrail.length>3&&panTrail[0].t<now-100)panTrail.shift()
  }else if(drag.group){
    const step=snap(minus(q,drag.start),p.snap?p.grid:0)
    for(const [ref,from] of drag.group)Object.assign(ref,plus(from,step))
    draw()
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
  const two=fingers.size===2
  fingers.delete(e.pointerId)
  if(two&&twoTap){
    const tap=twoTap;twoTap=undefined
    if(!tap.moved&&performance.now()-tap.t<300)zoomBy(.5,place({clientX:tap.mid.x,clientY:tap.mid.y}))
  }
  const prev=drag;drag=undefined
  if(!prev)return
  const t=prev.target
  svg.dataset.tool=space?'pan':tool
  if(prev.moving&&prev.pan&&e.pointerType!=='mouse'){
    const a=panTrail[0],b=panTrail.at(-1),now=performance.now()
    if(a&&b&&b.t>a.t&&now-b.t<60)fling(pt((b.x-a.x)/(b.t-a.t),(b.y-a.y)/(b.t-a.t)))
  }
  if(prev.dismiss)return
  // A double tap or double click on empty map zooms in there.
  if(!t&&!prev.moving&&(tool==='pointer'||single())&&!space&&e.button===0){
    const now=performance.now(),last=emptyTap
    emptyTap={x:e.clientX,y:e.clientY,t:now}
    if(last&&now-last.t<320&&Math.hypot(e.clientX-last.x,e.clientY-last.y)<30){emptyTap=undefined;$('draft').innerHTML='';zoomBy(2,place(e));return}
  }else emptyTap=undefined
  if(prev.marquee){
    $('draft').innerHTML=''
    if(prev.moving)selectArea(prev.start,place(e),e.ctrlKey||e.metaKey)
    return
  }
  if(prev.moving&&prev.pan)return
  if(prev.stroke){prev.stroke.push(place(e));commitStroke(prev.stroke);if(prev.finishStroke||e.shiftKey)finish();return}
  if(prev.moving&&(tool==='pointer'||tool==='bend')){changed(t?.kind==='stop'?t.id:undefined);return}
  if(space||e.button===1)return
  if(prev.inset!==undefined){insetSettings(prev.inset,prev.source);return}
  const q=place(e)
  if(single()){
    sel=t;draw(t?.id);return
  }
  switch(tool){
    case 'pointer':{
      if(editor?.submit)break
      if(t&&['label','note','zoneLabel','geoLabel'].includes(t.kind)&&!e.shiftKey){
        const now=performance.now()
        const again=lastLabelClick?.id===t.id&&now-lastLabelClick.time<550
        lastLabelClick={id:t.id,time:now}
        if(again&&editor?.id===t.id){
          setDrawer(true)
          const field=inspector.querySelector<HTMLInputElement>(t.kind==='geoLabel'?'[name=text]':'[name=name]')
          field?.focus({preventScroll:true});field?.select();mirrorCaret()
          lastLabelClick=undefined
          break
        }
      }else lastLabelClick=undefined
      const member=e.shiftKey&&t?selectable(t):undefined
      if(member){toggleMulti(member);break}
      if(t?.kind==='extend'){const k=route(t.id);if(k)extend(k,t.i===0);break}
      if(t?.kind==='zoneMid'){checkpoint();addZoneVertex(t,q);changed()}
      else if(t?.kind==='corner'||t?.kind==='midpoint'){
        if(t.kind==='midpoint'){checkpoint();addVertex(t,q);changed()}
        else {corner=t.i;draw()}
      }
      else if(t&&editor?.id===t.id)setDrawer(true)
      else if(t){multi.clear();hushed(()=>edit(t.id))}
      else if(multi.size){multi.clear();if(editor)backToList();else render()}
      else if(editor?.id||editor?.inset!==undefined)backToList()
      else{sel=undefined;draw();resetPanel()}
      break
    }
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
    case 'line':case 'stop':hushed(()=>placeStop(q,t,nextBend||bendKey(e),e.shiftKey));break
    case 'terrain':{
      if(!shape)return
      const pts=shape.points,point=shape.snap?snap(q,p.grid):q
      if(presets[shape.kind].area&&pts.length>=3&&length(minus(pts[0],q))*camera.scale<reach(15))finish()
      else if(!pts.length||length(minus(pts.at(-1)!,point))>1){pts.push(point);deferredPoints=[];render()}
      break
    }
    case 'zone':{
      if(!zoneDraft)return
      const pts=zoneDraft.points,point=gridPoint(q)
      if(pts.length>=3&&length(minus(pts[0],q))*camera.scale<reach(15))finish()
      else if(!pts.length||length(minus(pts.at(-1)!,point))>1){pts.push(point);deferredPoints=[];render()}
      break
    }
  }
})
svg.addEventListener('dblclick',e=>{
  // A tap that only closed a drawer is not half of a double tap.
  if(performance.now()-dismissedAt<800){e.preventDefault();return}
  const t=pick(e)
  if(tool==='line'||tool==='zone'||tool==='terrain')finish()
  else if((tool==='pointer'||tool==='bend')&&t?.kind==='route'&&!single()&&!space&&editable('transit')){
    // Double-clicking a route adds a bend where it was clicked.
    if(insertBend(place(e),t))changed()
  }
  else if(editor?.id&&tool==='pointer'&&!single()){
    const field=inspector.querySelector<HTMLInputElement>(terrain(editor.id)?'[name=text]':'[name=name]')
    field?.focus({preventScroll:true});field?.select();mirrorCaret()
  }
  e.preventDefault()
})
svg.addEventListener('contextmenu',e=>{
  e.preventDefault()
  // A key press or a long touch already opened the menu.
  if(performance.now()-menuAt<600||drag?.moving||drag?.dismiss)return
  openContext(pick(e),e.clientX,e.clientY)
})
let lastInsetZoom:{inset:Inset,time:number,history:number}|undefined
svg.addEventListener('wheel',e=>{
  e.preventDefault();closeMenu()
  if(insetDrag)return
  // Lines and pages become pixels. A mouse wheel click glides; a trackpad follows the fingers.
  const dy=e.deltaY*(e.deltaMode===1?40:e.deltaMode===2?800:1)
  const factor=Math.exp(-clamp(dy,-150,150)*(e.ctrlKey?.01:.0019))
  const click=!e.ctrlKey&&(e.deltaMode!==0||Math.abs(dy)>=60)
  if(streetAdjust&&!space){
    if(streetAdjust.history!==undo.length||e.timeStamp-streetAdjust.wheel>400)checkpoint()
    streetAdjust.wheel=e.timeStamp;streetAdjust.history=undo.length
    zoomStreet(factor,place(e));return
  }
  const frame=(e.target as Element).closest<SVGElement>('[data-inset]')
  if(!frame||frame.hasAttribute('data-source')||editor?.source||editor?.inset!==Number(frame.dataset.inset)||space||simplifying){if(click)zoomBy(factor,place(e));else zoom(factor,place(e));return}
  const inset=p.insets![Number(frame.dataset.inset)]
  const next=zoomInset(inset,place(e),factor)
  if(next.zoom===inset.zoom)return
  if(lastInsetZoom?.inset!==inset||lastInsetZoom.history!==undo.length||e.timeStamp-lastInsetZoom.time>400)checkpoint()
  lastInsetZoom={inset,time:e.timeStamp,history:undo.length}
  Object.assign(inset,next);changed()
},{passive:false})
window.addEventListener('keydown',e=>{
  if(menu.childElementCount&&e.key==='Escape'){e.preventDefault();dismissMenu();return}
  if(streetAdjust&&e.key==='Escape'&&!dialog.open){e.preventDefault();endStreetAdjust();return}
  if(!viewPanel.hidden&&e.key==='Escape'){
    e.preventDefault();showViewPanel(false);viewButton.focus({preventScroll:true});return
  }
  if(viewDock.contains(e.target as Node)&&(e.key===' '||e.key==='Enter'))return
  if(!dialog.open&&editor&&e.key==='Escape'){e.preventDefault();backToList();return}
  if(simplifying&&!dialog.open&&e.key.toLowerCase()==='c'&&!e.ctrlKey&&!e.metaKey){e.preventDefault();if(!e.repeat)compare(true);return}
  if(dialog.open||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return
  const key=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey
  if((key==='contextmenu'||e.shiftKey&&key==='f10')&&(e.target===svg||e.target===document.body)){
    e.preventDefault();menuAt=performance.now();keyboardMenu();return
  }
  if(inspector.contains(e.target as Node)&&(key===' '||key==='enter'))return
  if(ctrl){
    if(['s','z','y','d'].includes(key))e.preventDefault()
    if(key==='s')toast(save()?'Saved on this device':delay('the depot is full. Download the project instead.'))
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
    else if(multi.size>1&&!single())deleteSelection()
    else if(sel&&terrain(sel.id)&&corner>=0)dropVertex(terrain(sel.id)!) 
    else if(sel&&!single()){closeMenu();remove(sel.id)}
    return
  }
  if(key==='0')fitMap(true)
  if(key==='+'||key==='=')zoomBy(1.4)
  if(key==='-')zoomBy(1/1.4)
  if(key==='?')showHelp()
  const selected=(Object.keys(tools) as (keyof typeof tools)[]).find(t=>tools[t][1].toLowerCase()===key)
  if(selected&&!e.repeat)use(selected)
})
function release(){space=false;svg.dataset.tool=tool}
window.addEventListener('keyup',e=>{if(e.key===' ')release();if(e.key.toLowerCase()==='c')compare(false)})
window.addEventListener('blur',release)
window.addEventListener('pagehide',save)
let tileFailed=false
svg.addEventListener('error',e=>{
  if(e.target instanceof SVGImageElement&&!tileFailed){
    tileFailed=true;toast(delay('the street map is not running. Check internet access.'))
  }
},true)
resize();save();render()
if(p.features.length||p.routes.length||p.notes.length||p.zones.length)document.fonts.ready.then(()=>fitMap())
new ResizeObserver(resize).observe(svg)
// iOS Safari ignores maximum-scale, so a pinch on the header, toolbar or sheet would zoom the page itself.
// Its gesture events are stopped everywhere; the map's own pinch reads touch events, which still arrive.
for(const type of ['gesturestart','gesturechange'])document.addEventListener(type,e=>e.preventDefault(),{passive:false})
coachGestures()
// The first time the editor opens on a touch screen, a card names the map gestures once.
function coachGestures(){
  if(!coarse()||getPref('gestureHint'))return;setPref('gestureHint','seen')
  const card=document.createElement('div')
  card.id='coach';card.setAttribute('role','status')
  card.innerHTML=`<div><b>Pinch</b> to zoom and move · <b>double-tap</b> to zoom in · <b>two-finger tap</b> to zoom out${phone()?'<small>More in the project menu, under Gestures &amp; tips</small>':''}</div><button type="button" class="button">Got it</button>`
  document.body.appendChild(card)
  let timer=0
  const close=()=>{clearTimeout(timer);svg.removeEventListener('pointerdown',close);card.classList.add('leaving');setTimeout(()=>card.remove(),200)}
  card.querySelector('button')!.addEventListener('click',close)
  // Using the map is as good as saying Got it, once there has been time to read the card.
  setTimeout(()=>svg.addEventListener('pointerdown',close),1500)
  timer=window.setTimeout(close,12000)
}

function focusProjectName(){
  const field=$<HTMLInputElement>('projectName')
  $('projectTitle').hidden=true
  field.hidden=false
  field.focus();field.select()
}
$('header').addEventListener('focusout',e=>{
  const field=e.target
  if(!(field instanceof HTMLInputElement)||field.id!=='projectName')return
  const name=field.value.trim()
  if(name&&name!==p.name){checkpoint();p.name=name;save()}
  field.value=p.name
  field.hidden=true
  const title=$('projectTitle')
  title.querySelector('span')!.textContent=p.name
  title.hidden=false
  $('header').querySelector<HTMLButtonElement>('.hRight [data-act=undo]')!.disabled=!undo.length
  $('header').querySelector<HTMLButtonElement>('.hRight [data-act=redo]')!.disabled=!redo.length
})
$('header').addEventListener('keydown',e=>{
  const field=e.target
  if(!(field instanceof HTMLInputElement)||field.id!=='projectName')return
  e.stopPropagation()
  if(e.key==='Escape')field.value=p.name
  if(e.key==='Escape'||e.key==='Enter')field.blur()
})

function mirrorCaret(){
  svg.querySelector('#textCaret')?.remove()
  const field=document.activeElement
  if(!(field instanceof HTMLInputElement)||!['name','text'].includes(field.name)||!inspector.contains(field)||!editor?.id)return
  const text=svg.querySelector<SVGTextElement>(`#art [data-kind=note][data-id="${editor.id}"] text,#art text:is([data-kind=label],[data-kind=zoneLabel])[data-id="${editor.id}"]`)
  if(!text||!text.getNumberOfChars())return
  const end=Math.min(field.selectionEnd??0,text.getNumberOfChars()),start=Math.min(field.selectionStart??end,end)
  const point=(i:number)=>i?text.getEndPositionOfChar(i-1):text.getStartPositionOfChar(0)
  const a=point(start),b=point(end),box=text.getBBox()
  text.insertAdjacentHTML('afterend',`<rect id="textCaret" pointer-events="none" transform="${text.getAttribute('transform')||''}" x="${a.x}" y="${box.y}" width="${Math.max(1.6,b.x-a.x)}" height="${box.height}" fill="${accent}" opacity="${start===end?1:.32}"/>`)
}
document.addEventListener('selectionchange',mirrorCaret)
inspector.addEventListener('focusout',()=>svg.querySelector('#textCaret')?.remove())

let insetDrag:{index:number,origin:Inset,start:XY,source:boolean,pan:boolean,edge?:string,moved:boolean,pointer:number}|undefined
svg.addEventListener('pointerdown',e=>{
  const frame=(e.target as Element).closest<SVGElement>('[data-inset]')
  if(!frame||!(e.button===1||tool==='pointer'&&e.button===0&&!space)||simplifying)return
  const index=Number(frame.dataset.inset)
  const source=frame.hasAttribute('data-source')
  if(editor?.inset!==index||!!editor.source!==source||source&&(e.button!==0||e.shiftKey))return
  const inset=p.insets![index]
  e.preventDefault();e.stopImmediatePropagation();svg.setPointerCapture(e.pointerId)
  insetDrag={index,source,start:place(e),origin:{...inset},edge:(e.target as SVGElement).dataset.edge,pan:e.button===1||e.shiftKey,moved:false,pointer:e.pointerId}
  svg.style.cursor=insetDrag.pan?'grabbing':insetDrag.edge?insetDrag.edge+'-resize':'move'
},true)
svg.addEventListener('pointermove',e=>{
  const drag=insetDrag
  if(!drag||drag.pointer!==e.pointerId)return
  e.stopImmediatePropagation()
  const delta=minus(place(e),drag.start)
  if(!drag.moved&&length(delta)*camera.scale<3)return
  if(!drag.moved){checkpoint();drag.moved=true}
  const inset=p.insets![drag.index]
  if(drag.source&&drag.edge)Object.assign(inset,resizeInsetSource(drag.origin,drag.edge,delta))
  else if(drag.source)inset.center=plus(drag.origin.center,delta)
  else if(drag.pan)inset.center=minus(drag.origin.center,scale(delta,1/inset.zoom))
  else if(drag.edge)Object.assign(inset,resizeInset(drag.origin,drag.edge,delta))
  else inset.frame=plus(drag.origin.frame,delta)
  draw()
},true)
function releaseInset(e:PointerEvent){
  if(!insetDrag||insetDrag.pointer!==e.pointerId)return
  e.stopImmediatePropagation()
  const {moved}=insetDrag
  insetDrag=undefined
  svg.style.removeProperty('cursor')
  if(moved)changed()
}
svg.addEventListener('pointerup',releaseInset,true)
svg.addEventListener('pointercancel',releaseInset,true)
// Offline use of the published site. Local development (plain http) and the single-file copy,
// which has no manifest, skip it.
if('serviceWorker' in navigator&&location.protocol==='https:'&&document.querySelector('link[rel="manifest"]'))navigator.serviceWorker.register('sw.js').catch(()=>{})
