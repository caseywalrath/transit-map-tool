import {
  Box,Plane,TrainFront,Pause,Play,Orbit,View,
  Lock,LockOpen,Anchor,ChevronUp,ArrowLeftRight,Moon,MousePointer2,Palette,Route as Line,Type,Pentagon,Eraser,Undo2,Redo2,Cloud as CloudCheck,CloudOff,
  Save,Download,ChevronDown,ChevronRight,Plus,Minus,Maximize,Eye,EyeOff,Ellipsis,BusFront,
  Map,Magnet,Settings2,HelpCircle,X,Check,Trash2,Copy,Pencil,
  FilePlus2,FolderOpen,Upload,FileJson,Keyboard,PanelLeft,Waypoints,MoveRight,MoveLeft,
  ArrowRight,Layers,RotateCcw,Grip,SquareDashed,Network,ArrowLeft,Focus,LocateFixed,
  Circle,MousePointerClick,FileImage,GitFork,MapPin,CornerDownLeft,Grid2X2,Pipette,
  ZoomIn,ZoomOut,BringToFront,SendToBack,SlidersHorizontal,Link2,Unlink2,MoveHorizontal,
  Ruler,TriangleRight,ArrowUpDown,Footprints,LayoutList,BoxSelect,AlignCenterHorizontal,AlignCenterVertical,
  AlignHorizontalDistributeCenter,Merge,Move,Dices,CornerUpLeft,CornerUpRight,Scissors
} from 'lucide'
import {esc,sign,stopSymbol,routeBadge} from './render.ts'
import {badgeWidth} from './geometry.ts'
import {slider,colorField} from './baseUI.ts'
import {routeInk,paperArt,shapedInterchange} from './bespoke.ts'
import {fonts,landmarks,themes,themeFor,lineColor,modeStyle,fillOf,dashArray,inSeason,badgeKind,badgeKinds,type BadgeKind,type Landmark,type ModeStyle,type MapTheme} from './styles.ts'
import {colors} from './colorPicker.ts'
import {viewSettings,type Project,type Route,type Settings,type Zone,type Lettering,type Cap,type Pattern,patterns,serves,textColor,modes,serviceDays,runsOn,pt,zoneFills,laneGaps,laneGapNames} from './model.ts'
import {transfersAt,showConnections,type Transfer} from './connections.ts'
import {branchOrder,branchName} from './branches.ts'
import {arrowCandidates} from './diagram.ts'
const icons={locked:Lock,unlocked:LockOpen,up:ChevronUp,reverse:ArrowLeftRight,moon:Moon,pointer:MousePointer2,styles:Palette,landmark:MapPin,line:Line,stop:Circle,text:Type,zone:Pentagon,erase:Eraser,undo:Undo2,redo:Redo2,
  saved:CloudCheck,unsaved:CloudOff,save:Save,download:Download,down:ChevronDown,right:ChevronRight,add:Plus,minus:Minus,fit:Maximize,eye:Eye,hide:EyeOff,more:Ellipsis,
  Bus:BusFront,box:Box,fly:Plane,train:TrainFront,pause:Pause,play:Play,orbit:Orbit,cab:View,
  map:Map,magnet:Magnet,settings:Settings2,help:HelpCircle,close:X,check:Check,trash:Trash2,copy:Copy,edit:Pencil,new:FilePlus2,
  folder:FolderOpen,upload:Upload,json:FileJson,keyboard:Keyboard,sidebar:PanelLeft,waypoints:Waypoints,forward:MoveRight,
  backward:MoveLeft,arrow:ArrowRight,layers:Layers,reset:RotateCcw,harbor:Anchor,grid:Grip,dashed:SquareDashed,network:Network,
  back:ArrowLeft,focus:Focus,locate:LocateFixed,ring:Circle,click:MousePointerClick,image:FileImage,branch:GitFork,
  pin:MapPin,enter:CornerDownLeft,squares:Grid2X2,pipette:Pipette,
  'zoom-in':ZoomIn,'zoom-out':ZoomOut,'to-front':BringToFront,'to-back':SendToBack,sliders:SlidersHorizontal,
  link:Link2,unlink:Unlink2,extend:MoveHorizontal,straighten:Ruler,angles:TriangleRight,swap:ArrowUpDown,
  transfer:Footprints,legend:LayoutList,select:BoxSelect,'align-h':AlignCenterHorizontal,'align-v':AlignCenterVertical,
  distribute:AlignHorizontalDistributeCenter,'turn-left':CornerUpLeft,'turn-right':CornerUpRight,merge:Merge,move:Move,dice:Dices,cut:Scissors}
export function icon(name:string,size=18){
  if(name==='saved')return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 19a7 7 0 1 1 7.8-10.1A5.1 5.1 0 1 1 17 19H7.5Z"/><path d="m8.5 12.7 2.3 2.3 4.5-4.6"/></svg>`
  // Route view: one line through two ring stops, framed in a panel, so it never reads as the More menu's three dots.
  if(name==='strip')return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M6 12h.4M9.6 12h4.8M17.6 12h.4"/><circle cx="8" cy="12" r="1.6"/><circle cx="16" cy="12" r="1.6"/></svg>`
  // Bend: a straight route, faint and dashed, lifted into a 45° corner marked by a dot, so it reads as bending a line.
  if(name==='bend')return `<svg class="icon i-bend" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 20h20" stroke-dasharray="1.5 3.5" stroke-opacity=".55"/><path d="M2 20 8.5 9H22"/><circle cx="8.5" cy="9" r="3" fill="currentColor" stroke="none"/></svg>`
  const node=icons[name as keyof typeof icons]||Line
  const children=node[2]!.map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([key,v])=>key+'="'+v+'"').join(' ')+'/>').join('')
  return `<svg class="icon i-${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${children}</svg>`
}
export type Tool='terrain'|'pointer'|'bend'|'landmark'|'line'|'stop'|'text'|'zone'|'erase'
export const tools:{[key in Exclude<Tool,'terrain'>]:[string,string]}={pointer:['Select & pan','V'],line:['Draw route','L'],stop:['Add stop','S'],bend:['Bend route','B'],text:['Add label','T'],landmark:['Add landmark','M'],zone:['Draw zone','P'],erase:['Eraser','E']}
export const btn=(act:string,ic:string,label:string,cls='',extra='',sz=18)=>`<button class="ib ${cls}" data-act="${act}" aria-label="${esc(label)}" data-tip="${esc(label)}" ${extra}>${icon(ic,sz)}</button>`
export const item=(act:string,ic:string,label:string,extra='')=>`<button type="button" class="item" data-act="${act}" ${extra}>${icon(ic,17)}${esc(label)}</button>`
export const sep='<span class="sep"></span>'
// The header: project on the left, the contextual action bar in the middle, history and export on the right.
export const header=(p:Project,undo:boolean,redo:boolean,saved:boolean,bar:string)=>`
 <div class="hLeft">${btn('sidebar','sidebar','Toggle sidebar','smallScreen')}
 <button class="brand" data-act="project" aria-label="Project menu" data-tip="Project menu"><img src="mark.svg" width="28" height="28" alt=""></button>
 <button class="project" id="projectTitle" data-act="project" aria-haspopup="menu" title="Double-click to rename"><span>${esc(p.name)}</span></button>
 <input hidden class="project" id="projectName" aria-label="Project name" maxlength="60" value="${esc(p.name)}"><button class="ib" data-act="project" aria-label="Project menu" aria-haspopup="menu">${icon('down',15)}</button>
 <span class="status" id="status" role="img" aria-label="${saved?'Saved on this device':'Not saved'}" data-tip="${saved?'Saved on this device':'Not saved. Download a copy from the project menu.'}">${icon(saved?'saved':'unsaved',16)}</span></div>
 ${bar}
 <div class="hRight">${btn('undo','undo','Undo  Ctrl Z','',undo?'':'disabled',18)}${btn('redo','redo','Redo  Ctrl Shift Z','',redo?'':'disabled',18)}
 ${sep}<button data-act="export" class="button primary" aria-label="Export">${icon('download',17)}<span>Export</span></button></div>`
// Map tools shown in the bar when nothing is selected: select, then lines and areas, then points, then the eraser.
export const barTools:Exclude<Tool,'terrain'>[]=['pointer','line','zone','stop','text','landmark','erase']
const groupStarts=new Set<Tool>(['line','stop','erase'])
// One labeled bar action. The label hides on narrow screens, where the tooltip carries it.
export const action=(act:string,ic:string,label:string,o:{key?:string,cls?:string,extra?:string}={})=>
  `<button type="button" class="tb ${o.cls||''}" data-act="${act}" data-tip="${esc(label+(o.key?'  '+o.key:''))}" aria-label="${esc(label)}" ${o.extra||''}>${icon(ic,17)}<span class="lbl">${esc(label)}</span>${o.key?`<kbd>${esc(o.key)}</kbd>`:''}</button>`
export const badge=(r:Route)=>`<span class="badge" style="background:${r.color};color:${textColor(r.color)};font-size:${r.code.length>2?12:17}px">${esc(r.code)}</span>`
export const toggle=(act:string,label:string,checked:boolean)=>`<button type="button" class="switch" role="switch" aria-label="${esc(label)}" aria-checked="${checked}" data-act="${act}"></button>`
export const options=(choices:string[],current:string)=>choices.map(c=>`<option ${c===current?'selected':''}>${esc(c)}</option>`).join('')
export const toolRow=(t:Tool)=>barTools.map(key=>{const [name,k]=tools[key];return (groupStarts.has(key)?sep:'')+btn('tool-'+key,key,name+'  '+k,t===key?'chosen':'',`aria-pressed="${t===key}"`,19)}).join('')
// Route view layout as a segmented control: each option is a tiny drawing of the route in that shape.
const layoutShapes:[Settings['layout'],string,string][]=[
  ['drawn','Drawn','<path d="M3 17H10Q13 17 13 14V9Q13 6 16 6H25"/><circle cx="3" cy="17" r="2"/><circle cx="13" cy="11.5" r="2"/><circle cx="25" cy="6" r="2"/>'],
  ['horizontal','Horizontal','<path d="M3 11.5H25"/><circle cx="3" cy="11.5" r="2"/><circle cx="14" cy="11.5" r="2"/><circle cx="25" cy="11.5" r="2"/>'],
  ['vertical','Vertical','<path d="M14 2V21"/><circle cx="14" cy="2.5" r="2"/><circle cx="14" cy="11.5" r="2"/><circle cx="14" cy="20.5" r="2"/>']]
const layoutPicker=(layout:Settings['layout'],color:string)=>`<div class="segmented" role="radiogroup" aria-labelledby="layoutLabel">${layoutShapes.map(([value,name,art])=>
  `<label class="${layout===value?'on':''}"><input type="radio" name="layout" value="${value}" ${layout===value?'checked':''}><svg width="28" height="23" viewBox="0 0 28 23" aria-hidden="true" fill="white" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${art}</svg>${name}</label>`).join('')}</div>`
export function side(p:Project,v:Settings,selected:string,fallback=''){
  const single=v.view==='route'
  function row(source:Route|Zone){
    const r='code' in source?{...source,color:lineColor(p,source)}:source
    const route='code' in r
    const type=route?'route':'zone'
    return `<div class="entry ${r.visible?'':'muted'} ${selected===r.id?'active':''}" data-id="${r.id}">
      <button data-act="${type}-edit" class="entryMain" aria-label="Edit ${esc(r.name)}">
      ${route?badge(r):`<span class="swatch" style="background:${r.color}20;border-color:${r.color}"></span>`}
      <span class="entryText"><strong>${esc(r.name)}</strong><small>${route?esc(r.mode)+(r.branches?.length?' · '+r.branches.length+(r.branches.length===1?' branch':' branches'):'')+(r.hideCode?' · Badges hidden':''):esc(r.type)}</small></span></button>
      ${btn(type+'-eye',r.visible?'eye':'hide',(r.visible?'Hide ':'Show ')+r.name,'tiny')}
      ${btn(type+'-more','right',r.name+' options','tiny','',17)}
    </div>`
  }
  const routes=p.routes.filter(r=>runsOn(r,v.serviceDay))
  // The service filter is a row of day buttons, like Days of service in route settings, with All first.
  const filter=`<div class="days dayFilter" role="radiogroup" aria-label="Filter routes and zones by day of service">${([['','All'],...serviceDays.map(day=>[day,day])] as const).map(([value,name])=>
    `<label><input type="radio" name="serviceDay" value="${value}" ${(v.serviceDay??'')===value?'checked':''}><span>${name}</span></label>`).join('')}</div>`
  const original=p.routes.find(r=>r.id===v.routeId)
  const r=original&&{...original,color:lineColor(p,original)}
  // Routes and zones are drawn from the bar's tools. An empty list starts the same tool.
  const net=`<div class="section"><h2>Routes</h2>${filter}
  ${routes.map(row).join('')||(p.routes.length?'<p class="hint">No routes scheduled for this day.</p>':`<button class="empty" data-act="tool-line">${icon('line',17)}Draw your first route</button>`)}</div>
  <div class="section"><h2>Service zones</h2>
  ${p.zones.filter(z=>runsOn(z,v.serviceDay)).map(row).join('')||(p.zones.length?'<p class="hint">No zones scheduled for this day.</p>':`<button class="empty" data-act="tool-zone">${icon('zone',17)}Draw your first zone</button>`) }</div>`
  // Each stop in Route view lists the routes a rider can change to there, as on the map.
  const view=single?viewSettings(p,v):v
  const transfers=single&&original&&showConnections(view)?transfersAt(p,view,original,true):new globalThis.Map<string,Transfer[]>()
  const arrowed=new Set(view.arrows||[])
  // Tapping a chip switches that route between a chip and an arrow.
  const chip=({r:k,walk}:Transfer)=>{const color=lineColor(p,k),arrow=arrowed.has(k.id);return `<span class="chip${walk?' walk':''}${arrow?' asArrow':''}" role="button" tabindex="-1" data-act="chip-arrow" data-route="${k.id}" style="${walk?`border-color:${color};color:${color}`:`background:${color};color:${textColor(color)}`}" title="${esc((walk?'Walk to ':'Change to ')+k.code+' · '+k.name+(arrow?' · drawn as an arrow':''))}">${arrow?'→':''}${esc(k.code)}</span>`}
  const chipsFor=(id:string)=>{
    const list=transfers.get(id)
    if(!list)return ''
    const walk=list.filter(t=>t.walk)
    return `<span class="stopChips">${list.filter(t=>!t.walk).map(chip).join('')}${walk.length?`<span class="walkChips" aria-label="Walking transfer">${icon('transfer',13)}${walk.map(chip).join('')}</span>`:''}</span>`
  }
  const set=original?[original,...(view.routeIds||[]).map(id=>p.routes.find(k=>k.id===id)).filter((k):k is Route=>!!k)]:[]
  const listed=new Set<string>()
  const stopRows=(k:Route,ids:string[])=>ids.map(id=>p.stops.find(s=>s.id===id)!).filter(s=>s&&serves(k,s)&&!listed.has(s.id)).map(s=>{
    listed.add(s.id)
    const off=!!view.hiddenStops?.includes(s.id),color=lineColor(p,k)
    return `<div class="stoprow${off?' off':''}" style="--line:${color}"><button class="liststop" data-id="${s.id}" data-act="show-stop" ${off?'disabled':''}><i></i><span class="stopName">${esc(s.name)}</span>${off?'':chipsFor(s.id)}</button>${btn('view-stop-eye',off?'hide':'eye',(off?'Show ':'Hide ')+s.name+' in Route view','tiny',`data-id="${s.id}"`)}</div>`}).join('')
  // Stops by route: each route's main line, then each branch under its name.
  const stopList=set.map((k,n)=>{
    const flip=view.flipped&&view.layout!=='drawn'&&!n
    const main=stopRows(k,flip?[...k.stops].reverse():k.stops)
    const branches=branchOrder(k).map(b=>{const rows=stopRows(k,b.stops);return rows?`<h3 class="stopGroup">${esc(branchName(p,b))}</h3>${rows}`:''}).join('')
    return (n&&main?`<h3 class="stopGroup">${esc(k.name)}</h3>`:'')+main+branches
  }).join('')
  const others=routes.filter(k=>!set.includes(k))
  const candidates=original?arrowCandidates(p,view,set):[]
  const connecting=showConnections(view)&&candidates.length?`<div class="connList">${candidates.map(k=>{const color=lineColor(p,k),arrow=arrowed.has(k.id);return `<div class="connRow">${badge({...k,color})}<span>${esc(k.name)}</span><div class="mini segmented" role="radiogroup" aria-label="Show ${esc(k.name)} as">
    <label class="${arrow?'':'on'}"><input type="radio" name="conn-${k.id}" value="chip" data-conn="${k.id}" ${arrow?'':'checked'}>Chip</label><label class="${arrow?'on':''}"><input type="radio" name="conn-${k.id}" value="arrow" data-conn="${k.id}" ${arrow?'checked':''}>Arrow</label></div></div>`}).join('')}
    <div class="quick">${item('all-chips','ring','All chips')}${item('all-arrows','arrow','All arrows')}</div></div>`:''
  const route=r?`<div class="section single"><h2>Route</h2>${filter}<div class="routeSet"><label class="pick">${badge(r)}<strong>${esc(r.name)}</strong>${icon('down')}<select aria-label="Choose route" id="pickRoute">${routes.map(k=>`<option value="${k.id}" ${k.id===r.id?'selected':''}>${esc(k.code)} · ${esc(k.name)}</option>`).join('')}</select></label>
  ${set.slice(1).map(k=>`<span class="viewRoute">${badge({...k,color:lineColor(p,k)})}<span>${esc(k.name)}</span>${btn('drop-view-route','close','Remove '+k.name+' from Route view','tiny',`data-id="${k.id}"`)}</span>`).join('')}</div>
  ${others.length?`<label class="addRoute">${icon('add',16)}<span>Add route</span><select aria-label="Add a route to Route view" id="addRoute"><option value="" selected>Add route</option>${others.filter(k=>!set.includes(k)).map(k=>`<option value="${k.id}">${esc(k.code)} · ${esc(k.name)}</option>`).join('')}</select></label>`:''}
  ${fallback?`<p class="hint">${esc(fallback)}.</p>`:''}
  <div class="layout"><span class="fieldlabel" id="layoutLabel">Layout</span>${layoutPicker(view.layout,r.color)}
  ${(['sx','sy'] as const).map((axis,i)=>`<label>${i?'Height':'Width'}<output id="${axis}Out">${Math.round(v[axis]*100)}%</output></label><input type="range" min="20" max="200" step="5" value="${v[axis]*100}" id="${axis}">`).join('')}
  ${view.layout==='drawn'?`<button data-act="reset-distances" class="link">${icon('reset',15)} Reset distances</button>`:
    `<button data-act="reset-menu" class="link" aria-haspopup="menu">${icon('reset',15)} Reset${icon('down',14)}</button>`}</div>
  ${view.layout==='drawn'?'':`<div class="setting">Flip direction${toggle('flip-direction','Flip direction',!!view.flipped)}</div>`}
  <div class="setting">${set.length>1?'Route badges':'Route badge'}${toggle('view-badges',set.length>1?'Route badges':'Route badge',set.some(k=>!view.badges?.[k.id]?.hidden))}</div>
  <div class="setting">Connecting routes${toggle('connections','Connecting routes',showConnections(view))}</div>
  ${showConnections(view)&&!transfers.size&&!candidates.length?'<p class="hint">No visible routes connect on this day.</p>':''}${connecting}</div>
  <div class="section"><h2>Stops</h2>${stopList}</div>`:''
  return `<div class="tabs"><button data-act="network" class="${single?'':'on'}">${icon('branch',17)}Network</button><button data-act="single" class="${single?'on':''}">${icon('strip',18)}Route view</button></div>
  <div class="scroll">${single?route:net}</div>
  <div class="foot">
  ${!single?`<button class="footrow" data-act="basemap">${icon('layers',19)}Layers${p.street.on?`<span class="styleName">Street map</span>`:''}${icon('right',16)}</button>`:''}
  <button class="footrow" data-act="styles">${icon('styles',19)}Map options${icon('right',16)}</button>
  </div>`
}
export const field=(title:string,name:string,value:string,max=60,attr='')=>`<label>${title}<input name="${name}" value="${esc(value)}" ${name==='frequency'?'':'required'} maxlength="${max}" autocomplete="off" ${attr}></label>`
// A name field with dice that suggest another name.
export const nameField=(title:string,value:string)=>`<label>${title}<span class="codeBox"><input name="name" value="${esc(value)}" required maxlength="60" autocomplete="off"><button type="button" class="ib diceBtn" data-act="reroll" aria-label="Suggest another name" data-tip="Suggest another name">${icon('dice',15)}</button></span></label>`
export function serviceControls(routes:(Route|Zone)[]){
  return `<label>Days of service</label><div class="days">${serviceDays.map(day=>{
    const count=routes.filter(r=>runsOn(r,day)).length
    return `<label><input type="checkbox" name="days" value="${day}" ${count===routes.length?'checked':count?'data-mixed':''}><span>${day}</span></label>`
  }).join('')}</div>`
}
export function routeForm(r:Route,theme:MapTheme){
  return `<div class="row badgeRow"><label class="codeField">Badge<span class="codeBox"><input name="code" value="${esc(r.code)}" required maxlength="5" autocomplete="off" aria-describedby="codeHint">${codeLink(!!r.autoCode)}</span></label>${nameField('Name',r.name)}</div>
    <p class="hint" id="codeHint">${codeHint(!!r.autoCode)}</p>
    <label class="setting badgeSwitch">${icon('eye')}Show badges on map<input type="checkbox" class="switch" role="switch" name="show" ${r.hideCode?'':'checked'}></label>
    ${colors('Line color',r.color,theme)}
    <hr>
    <div class="row equal"><label>Mode<select name="mode">${options(modes,r.mode)}</select></label>${field('Frequency (min)','frequency',r.frequency,9,'type="number" min="1" max="1440"')}</div>
    ${linePicker('pattern',r.pattern,r.color)}
    ${capFields(r.ends?.start,r.ends?.end,!r.loop)}
    ${serviceControls([r])}`
}
// Line pattern as a segmented control: Mode default, then each pattern with a short sample. On a phone
// only the samples show; each option keeps its name as its accessible label.
export function linePicker(name:string,current:Pattern|undefined,color:string,inherit='Mode default'){
  const choice=(value:string,label:string,art:string)=>`<label class="${(current??'')===value?'on':''}" aria-label="${esc(label)}"><input type="radio" name="${name}" value="${value}" ${(current??'')===value?'checked':''}>${art}<span class="lpName">${esc(label)}</span></label>`
  const sample=(pattern:Pattern)=>`<svg width="34" height="12" viewBox="0 0 34 12" aria-hidden="true"><path d="M3 6H31" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${dashArray(pattern,4)}"/></svg>`
  const auto=`<svg width="34" height="12" viewBox="0 0 34 12" aria-hidden="true"><path d="M3 6H31" stroke="currentColor" stroke-opacity=".45" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 6"/></svg>`
  return `<span class="fieldlabel" id="${name}Label">Line</span><div class="segmented linePicker" role="radiogroup" aria-labelledby="${name}Label">${choice('',inherit,auto)}${patterns.map(k=>choice(k,k,sample(k))).join('')}</div>`
}
// Start and End caps: Terminus, or Arrow when the line carries on beyond the map. A branch has only an end.
export function capFields(start:Cap|undefined,end:Cap|undefined,withStart=true){
  const select=(name:string,label:string,value:Cap|undefined)=>`<label>${label}<select name="${name}">${(['Terminus','Arrow'] as const).map(c=>`<option value="${c.toLowerCase()}" ${(value??'terminus')===c.toLowerCase()?'selected':''}>${c}</option>`).join('')}</select></label>`
  return `<div class="row equal">${withStart?select('capStart','Start',start):''}${select('capEnd','End',end)}</div>`
}
export const codeLink=(on:boolean)=>`<button type="button" class="ib codeLink ${on?'chosen':''}" data-act="code-link" aria-pressed="${on}" aria-label="Badge follows the name" data-tip="${on?'Badge follows the name':'Match the badge to the name'}">${icon(on?'link':'unlink',15)}</button>`
export const codeHint=(on:boolean)=>on?'Badge follows the name until you edit it.':'Custom badge. The link button matches it to the name again.'
export function routeSample(p:Project,r:Route){
  const style=modeStyle(p,r.mode),theme=themeFor(p),w=theme.width*style.width/135
  return `<div class="sample" style="--color:${r.color}" aria-hidden="true">
    <span class="badge" style="color:${textColor(r.color)}">${esc(r.code)}</span>
    <svg viewBox="0 0 170 46" fill="none" style="background:${theme.paper}">
      <path d="M8 35H62Q69 35 74 30L88 16Q93 11 100 11H162" stroke="var(--color)" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${dashArray(style.pattern,w)}"/>
      ${[[8,35],[47,35],[121,11],[162,11]].map(([x,y])=>`<g transform="translate(${x} ${y})">${stopSymbol(theme,r.color,style.stop*.75)}</g>`).join('')}
    </svg></div>`
}
export function inspectorForm(title:string,body:string,submit?:string,accent=''){
  return `<div class="panelHead">
      ${btn('back','back','Back to map controls','','type="button"')}
      <h2 id="editorTitle">${esc(title)}</h2>${accent}
    </div>
    <div class="panelBody">${body}</div>
    ${submit?`<div class="panelFoot">
      <button type="button" class="button outline" data-act="back">Cancel</button>
      <button type="submit" class="button primary">${icon('check',17)}${esc(submit)}</button>
    </div>`:''}`
}
export const zoneForm=(z:Zone,theme:MapTheme)=>field('Zone name','name',z.name)+`<label>Service type<select name="type">${options(['Microtransit','Paratransit','Fare zone','Other'],z.type)}</select></label><div id="zoneDays" ${z.type==='Microtransit'?'':'hidden'}>${serviceControls([z])}</div>`+colors('Zone color',z.color,theme)+zoneOpacity(z)
// Five steps of fill strength; the lowest is the faint default tint, never fully clear.
const zoneOpacity=(z:Zone)=>{const n=Math.max(0,zoneFills.indexOf(z.opacity??zoneFills[0]))
  return `<label>Fill opacity<output id="zoneFillOut">${zoneFills[n]}%</output><input type="range" name="zoneFill" min="0" max="${zoneFills.length-1}" step="1" value="${n}" aria-valuetext="${zoneFills[n]}%"></label>`}
export function typeForm(n:Lettering,size:number){
  return `<div class="row typeRow">${field('Size','size',String(n.size||size),3,'type="number" min="8" max="96"')}
  <label>Font<select name="font">${options(['Map default',...Object.keys(fonts)],n.font||'Map default')}</select></label></div>
  <label>Weight<select name="weight">${options(['Map default','Regular','Bold'],n.bold===undefined?'Map default':n.bold?'Bold':'Regular')}</select></label>`
}
export const symbols=(current:Landmark)=>`<div class="symbols">${landmarks.filter(name=>name!=='Star'||current==='Star').map(name=>`<label title="${name}"><input type="radio" name="symbol" value="${name}" aria-label="${name}" ${name===current?'checked':''}><span>${sign(name,21)}</span></label>`).join('')}</div>`
function modeColor(p:Project,mode:string){
  const route=p.routes.find(r=>r.mode===mode)
  return route?lineColor(p,route):themeFor(p).palette[modes.indexOf(mode)]
}
export function modePreview(p:Project,mode:string){
  const theme=themeFor(p),style=modeStyle(p,mode),color=modeColor(p,mode),w=theme.width*style.width/100
  const r:Route={...(p.routes.find(r=>r.mode===mode)??{id:'',name:mode,code:'1',color,frequency:'',stops:[]} as unknown as Route),mode}
  return `<svg class="mode-preview" viewBox="0 0 130 36" style="background:${theme.paper}" aria-hidden="true">
    <path d="M8 18H122" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${dashArray(style.pattern,w)}"/>
    <g transform="translate(28 18)">${stopSymbol(theme,color,style.stop)}</g>
    <g transform="translate(82 18) scale(.85)">${routeBadge(theme,r,p,color,badgeWidth(p,r),26,15,theme.paper)}</g>
    </svg>`
}
const badgeSample=(kind:BadgeKind)=>`<svg width="42" height="18" aria-hidden="true" fill="${kind==='Outlined'?'none':'currentColor'}" stroke="currentColor" stroke-width="2"><rect x="7" y="2" width="28" height="14" rx="4"/>${kind==='Lined'?'<rect x="9.5" y="4.5" width="23" height="9" rx="2" fill="none" stroke="var(--panel)" stroke-width="1.5"/>':''}</svg>`
export function modePanel(p:Project,active:string){
  const on=p.modeHierarchy!==false
  return `<div class="setting">${icon('layers')}Use mode styles${toggle('hierarchy','Use mode styles',on)}</div>
    <div class="mode-list">${modes.map(mode=>{
      const open=active===mode&&on,m=modeStyle(p,mode)
      const patterns:ModeStyle['pattern'][]=['Solid','Dashed','Dotted']
      return `<div class="mode-card" data-mode="${mode}">
        <button type="button" data-act="edit-mode" aria-expanded="${open}" ${on?'':'disabled'}>
          <strong>${mode}</strong>${modePreview(p,mode)}${icon(open?'up':'down',15)}
        </button>${open?`<div class="mode-options">
          ${slider('Line width','modeWidth',m.width,140,40)}${slider('Stop size','modeStop',m.stop,135,60)}
          <div class="fieldlabel" id="modePatternLabel">Line pattern</div>
          <div class="patterns" role="radiogroup" aria-labelledby="modePatternLabel">${patterns.map(pattern=>`<label>
            <input type="radio" name="pattern" value="${pattern}" ${pattern===m.pattern?'checked':''}>
            <span><svg width="42" height="12" aria-hidden="true"><path d="M2 6H40" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="${dashArray(pattern,4)}"/></svg>${pattern}</span>
          </label>`).join('')}</div>
          <div class="fieldlabel" id="modeBadgeLabel">Badge</div>
          <div class="patterns" role="radiogroup" aria-labelledby="modeBadgeLabel">${badgeKinds.map(kind=>`<label>
            <input type="radio" name="badge" value="${kind}" ${kind===badgeKind(p,mode)?'checked':''}>
            <span>${badgeSample(kind)}${kind}</span>
          </label>`).join('')}</div>
          <button type="button" class="link" data-act="reset-mode">${icon('reset',14)}Reset ${mode}</button>
        </div>`:''}</div>`
    }).join('')}</div>`
}
// A style card's preview: three routes, two stops, an interchange and a label, drawn by the style itself.
function stylePreview(key:string,t:ReturnType<typeof themeFor>){
  const [a,b,c]=t.palette,w=t.width*.78,mark=(x:number,y:number,color:string)=>`<g transform="translate(${x} ${y}) scale(.78)">${stopSymbol(t,color)}</g>`
  const lines=routeInk(t,[pt(122,80),pt(122,-4)],b,w,'none',1)+routeInk(t,[pt(151,82),pt(151,67),pt(221,-3)],c,w,'none',2)+routeInk(t,[pt(-4,53),pt(57,53),pt(87,23),pt(224,23)],a,w,'none',0)
  const interchange=shapedInterchange(t)
  const caps=t.bespoke?.caps?' style="text-transform:uppercase"':'',tracking=t.bespoke?.tracking?` letter-spacing="${t.bespoke.tracking}"`:''
  return `<svg style="background:${t.paper}" viewBox="0 0 220 78" aria-hidden="true">${paperArt(t,{x:0,y:0,w:220,h:78},'card-'+key)}
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">${lines}</g>${mark(36,53,a)}${mark(195,23,a)}
    <g transform="translate(122 23) scale(.75)">${interchange||`<circle r="10.5" fill="${fillOf(t)}" stroke="${t.ink}" stroke-width="3.4"/>`}</g>
    <text x="13" y="30" font-size="${14*(t.bespoke?.textScale||1)}" font-family="${fonts[t.font]}" font-weight="${t.weight}" fill="${t.ink}"${caps}${tracking}>Park St</text></svg>`
}
// The style gallery: presets, then fixed styles, with the style in use marked.
export function stylePicker(p:Project){
  const now=p.style||'harbor'
  return [false,true].map(bespoke=>{
    const keys=Object.keys(themes).filter(key=>!!themes[key].bespoke===bespoke)
    if(!keys.length)return ''
    return `${bespoke?'<div class="fieldlabel styleGroup">Fixed styles</div>':''}<div class="styles">${keys.map(key=>{
      const t=themeFor(p,key)
      return `<button type="button" data-act="style" data-style="${key}" aria-pressed="${key===now}">${stylePreview(key,t)}
      <span>${t.name}${!t.bespoke&&p.savedMods?.[key]?' · Custom':''}${inSeason(t)?'<em class="season">In season</em>':''}${icon('check',17)}</span></button>`
    }).join('')}</div>`
  }).join('')+'<p class="hint">Custom route colors are preserved. Fixed styles show them in the nearest color from their own palette.</p>'
}
const badgeSlider=(p:Project)=>slider('Badge size','badgeScale',p.badgeScale??100,150,60)+
  `<label>Badge frequency<select name="badgeEvery">${[['','Normal'],['fewer','Fewer'],['one','One per route']].map(([v,n])=>`<option value="${v}" ${(p.badgeEvery||'')===v?'selected':''}>${n}</option>`).join('')}</select></label>
  <label class="setting badgeSwitch">Combine badges<input type="checkbox" class="switch" role="switch" name="badgeMerge" ${p.badgeMerge?'checked':''}></label>`+laneGapSlider(p)
// Three steps; the readout names the step rather than a number.
const laneGapSlider=(p:Project)=>{const n=p.laneGap??0
  return `<label>Space between routes<output id="laneGapOut">${laneGapNames[n]}</output><input type="range" name="laneGap" min="0" max="${laneGaps.length-1}" step="1" value="${n}" aria-valuetext="${laneGapNames[n]}"></label>`}
// A preset's own settings: paper, text, palette, badge size, line width, bends, stops and font.
export function customizeFields(p:Project){
  const style=themeFor(p)
  return `<div class="row">${colorField('Paper','paper',style.paper)}${colorField('Text','ink',style.ink)}</div>
     <label>Route palette<select name="palettePreset"><option value="">Match map style</option>${p.mods?.palette&&!Object.values(themes).some(t=>t.palette.join()===style.palette.join())?'<option selected disabled>Custom</option>':''}${Object.entries(themes).filter(([,t])=>!t.bespoke).map(([key,t])=>`<option value="${key}" ${p.mods?.palette&&t.palette.join()===style.palette.join()?'selected':''}>${t.name}</option>`).join('')}</select></label>
     <div class="paletteStrip">${style.palette.map(c=>`<i style="background:${c}"></i>`).join('')}</div>
     ${badgeSlider(p)}
     ${slider('Line width','width',style.width,16,4,'')}${slider('Bend radius','radius',style.radius,80,0,'')}
     <div class="row equal"><label>Stop markers<select name="stop">${options(['ring','tick','disc','square'],style.stop)}</select></label><label>Font<select name="font">${options(Object.keys(fonts),style.font)}</select></label></div>
     ${item('reset-style','reset','Reset style')}`
}
// Map options. With asPanels, as on a phone, Map style and Customize style lead to panels of their
// own instead of opening in place, so neither has to be scrolled to below the rest.
export function styleCards(p:Project,network=false,vehicles=false,asPanels=false){
  const style=themeFor(p),fixed=!!style.bespoke
  const display=`<div class="fieldlabel">Display</div>
   <div class="setting${fixed?' muted':''}">${icon('moon')}Dark mode${fixed?'<small>Set by style</small>':''}${toggle('dark','Dark mode',fixed?style.dark:!!p.dark).replace('<button',fixed?'<button disabled':'<button')}</div>
   <div class="setting">${icon('text')}Stop and zone labels${toggle('labels','Stop and zone labels',p.labels)}</div>
   <div class="setting">${icon('line')}Route badges${toggle('codes','Route badges',p.codes)}</div>
   ${network?`<div class="setting">${icon('legend')}Legend${toggle('legend','Legend',!!p.legend?.on)}</div>`:''}
   <div class="setting">${icon('Bus')}Animated vehicles${toggle('vehicles','Animated vehicles',vehicles)}</div>
   <hr><div class="fieldlabel">Appearance</div>`
  const nav=(act:string,ic:string,name:string,extra='')=>`<button type="button" class="mode-nav" data-act="${act}">${icon(ic)}${name}${extra}${icon('right',16)}</button>`
  const modeButton=nav('mode-styles','layers','Style by mode')
  const stamp=style.bespoke?.furniture?.includes('stamp')?`<label>Stamp<select name="stamp">${[['','None'],['draft','Draft'],['approved','Approved']].map(([v,n])=>`<option value="${v}" ${(p.stamp||'')===v?'selected':''}>${n}</option>`).join('')}</select></label>`:''
  const controls=fixed?`<div class="fixedStyle">${stamp}${badgeSlider(p)}</div>${modeButton}`:
    asPanels?nav('customize-style','settings','Customize style')+modeButton:
    `<details class="customize" name="appearance"><summary>${icon('settings')}Customize style${icon('right',16)}</summary>
     ${customizeFields(p)}</details>
   ${modeButton}`
  const simplify=network?`<button type="button" class="mode-nav" data-act="simplify" ${p.routes.length?'':'disabled'}>${icon('straighten')}Simplify network${icon('right',16)}</button><hr>`:''
  const name=`<span class="styleName">${style.name}</span>`
  const picker=asPanels?nav('style-gallery','styles','Map style',name):`<details class="customize presetPicker" name="appearance">
    <summary>${icon('styles')}Map style${name}${icon('right',16)}</summary>
    ${stylePicker(p)}</details>`
  return simplify+display+picker+controls
}
// The touch counterpart of the shortcuts: what each gesture does on the map and the panel.
export const gestures=`<div class="shortcuts">
<div>Select<kbd>Tap</kbd></div><div>Settings for the selection<kbd>Tap its name in the bar</kbd></div><div>Item and map actions<kbd>Press and hold</kbd></div>
<div>Move the view<kbd>Drag</kbd></div><div>Zoom<kbd>Pinch</kbd></div><div>Zoom in there<kbd>Double tap empty map</kbd></div><div>Zoom out<kbd>Two-finger tap</kbd></div><div>Fit map<kbd>Fit button</kbd></div>
<div>Place a stop<kbd>Tap, then tap it again</kbd></div><div>Finish drawing<kbd>Done in the bar</kbd></div>
<div>Raise or lower the panel<kbd>Swipe or flick it</kbd></div></div>`
export const help=`<div class="shortcuts">${Object.values(tools).map(([name,key])=>`<div>${name}<kbd>${key}</kbd></div>`).join('')}
<div>Pan with any tool<kbd>Space + drag</kbd></div><div>Zoom<kbd>Scroll or pinch</kbd></div><div>Zoom in there<kbd>Double-click empty map</kbd></div><div>Fit map<kbd>0</kbd></div><div>Finish drawing<kbd>Enter</kbd></div><div>Exit tool<kbd>Esc</kbd></div>
<div>Add a bend to a route<kbd>Double-click the line</kbd></div><div>Draw a bend<kbd>${/Mac|iPhone|iPad/.test(navigator.platform)?'Cmd':'Ctrl'} or Alt + click</kbd></div><div>Flip the bend<kbd>Shift</kbd></div><div>Draw a route freehand<kbd>Drag</kbd></div><div>Undo / redo<kbd>Ctrl Z / Ctrl Y</kbd></div>
<div>Select several items<kbd>Shift + click</kbd></div><div>Select an area<kbd>Shift + drag</kbd></div>
<div>Item and map actions<kbd>Right-click</kbd></div><div>Actions for the selection<kbd>Shift F10</kbd></div><div>Save on this device<kbd>Ctrl S</kbd></div></div>
<p>The bar at the top changes with the selection: select a route, stop, zone or label to see its actions there. Click an item to select it, then drag to move it. Drag elsewhere to pan. Hold Space to pan over a selection. Drag a segment with Bend route to shape it. Select a label and drag its corner to resize. Right-click, or press and hold on touch screens, for actions on an item or the map.</p>`
