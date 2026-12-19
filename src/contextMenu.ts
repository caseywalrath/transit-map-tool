import {type Project,type Route,type Stop,type Zone,type Note,countStops,length} from './model.ts'
import {type Feature,canEdit,minimum,presets} from './features.ts'
import {type Drawing} from './geometry.ts'
import {lineColor} from './styles.ts'
import {esc} from './render.ts'
import {icon,badge,type Tool} from './ui.ts'
import {glyph} from './baseUI.ts'

export type MenuTarget={kind:string,id:string,i:number}
export type Resolved={type:'route',obj:Route}|{type:'stop',obj:Stop}|{type:'zone',obj:Zone}|{type:'note',obj:Note}|{type:'feature',obj:Feature}
export type Draft={kind:'route',obj:Route,ready:boolean,undo:boolean,bend:boolean}|
  {kind:'zone',obj:Zone,ready:boolean,undo:boolean}|{kind:'shape',obj:Feature,ready:boolean,undo:boolean}
export type MenuContext={single:boolean,tool:Tool,draft?:Draft,others:MenuTarget[]}

const kinds:Record<string,Resolved['type']>={route:'route',badge:'route',extend:'route',stop:'stop',label:'stop',zone:'zone',vertex:'zone',zoneLabel:'zone',
  note:'note',feature:'feature',corner:'feature',midpoint:'feature',geoLabel:'feature'}
// Map a hit target (a route stroke, a label, a vertex handle…) to the object it belongs to.
export function resolve(p:Project,t:MenuTarget):Resolved|undefined{
  const find=(type:Resolved['type']):Resolved|undefined=>{
    const list={route:p.routes,stop:p.stops,zone:p.zones,note:p.notes,feature:p.features}[type] as {id:string}[]
    const obj=list.find(o=>o.id===t.id)
    return obj&&{type,obj} as Resolved
  }
  const type=kinds[t.kind]
  if(type)return find(type)
  if(t.kind==='size')return find('stop')||find('zone')||find('note')
}

const mac=()=>/Mac|iPhone|iPad/.test(navigator.platform)
const mod=(key:string)=>(mac()?'⌘':'Ctrl ')+key
const del=()=>mac()?'⌫':'Del'
type Opt={hint?:string,checked?:boolean,disabled?:boolean,danger?:boolean,data?:string}
function entry(act:string,ic:string,label:string,o:Opt={}){
  const check=o.checked!==undefined
  return `<button type="button" class="item" role="${check?'menuitemcheckbox':'menuitem'}" ${check?`aria-checked="${o.checked}"`:''} data-act="${act}" ${o.data||''} ${o.danger?'data-danger="true"':''} ${o.disabled?'disabled':''}>`+
    `${ic.startsWith('<')?ic:icon(ic,16)}<span class="itemText">${esc(label)}</span>${check?`<span class="tick">${o.checked?icon('check',15):''}</span>`:''}${o.hint?`<kbd>${esc(o.hint)}</kbd>`:''}</button>`
}
const rule='<hr role="separator">'
const sections=(...groups:string[][])=>groups.map(g=>g.join('')).filter(Boolean).join(rule)
const title=(mark:string,name:string,detail:string)=>`<div class="menu-title" role="presentation">${mark}<span class="menuText"><strong>${esc(name)}</strong><small>${esc(detail)}</small></span></div>`
const plural=(n:number,word:string)=>`${n} ${word}${n===1?'':'s'}`
const swatch=(color:string)=>`<span class="swatch" style="background:${color}20;border-color:${color}"></span>`
const mark=(ic:string)=>`<span class="ctxMark">${ic.startsWith('<')?ic:icon(ic,16)}</span>`
function routeBadge(p:Project,r:Route){return badge({...r,color:lineColor(p,r)})}
function markOf(p:Project,o:Resolved){
  switch(o.type){
    case 'route':return routeBadge(p,o.obj)
    case 'stop':return mark(o.obj.bend?'bend':'stop')
    case 'zone':return swatch(o.obj.color)
    case 'note':return mark(o.obj.symbol?'landmark':'text')
    case 'feature':return mark(glyph(o.obj.kind))
  }
}
const nameOf=(o:Resolved)=>o.type==='note'?o.obj.text:o.type==='stop'&&o.obj.bend?'Route bend':o.obj.name

function viewItems(){
  return [entry('ctx-center','locate','Center here'),entry('ctx-zoom-in','zoom-in','Zoom in',{hint:'+'}),
    entry('ctx-zoom-out','zoom-out','Zoom out',{hint:'−'}),entry('fit','fit','Fit map',{hint:'0'})]
}
function mapMenu(p:Project,c:MenuContext){
  const transit=canEdit(p,'transit'),labels=canEdit(p,'labels'),zones=canEdit(p,'zones')
  return sections(
    c.tool==='pointer'?[]:[entry('cancel','pointer','Exit tool',{hint:'Esc'})],
    [entry('ctx-route','line','Draw route here',{disabled:!transit}),entry('ctx-zone','zone','Draw zone here',{disabled:!zones}),
      entry('ctx-stop','stop','Add stop here',{disabled:!transit}),
      entry('ctx-label','text','Add label here',{disabled:!labels}),entry('ctx-landmark','landmark','Add landmark here',{disabled:!labels})],
    viewItems(),
    [entry('dots','grid','Show grid',{checked:p.dots}),entry('snap','magnet','Snap to grid',{checked:p.snap})],
    [entry('basemap','layers','Layers')])
}
function routeMenu(p:Project,r:Route,t:MenuTarget){
  const n=r.stops.length,onLine=t.kind==='route'
  return title(routeBadge(p,r),r.name,`${r.mode} · ${plural(countStops(p,r),'stop')}`)+sections(
    [entry('ctx-edit','edit','Edit route'),
      ...onLine?[entry('ctx-add-stop','stop','Add stop here'),entry('ctx-add-bend','bend','Add bend here')]:[]],
    t.kind==='badge'?[entry('ctx-reset-badge','reset','Reset badge position',{data:`data-i="${t.i}"`,disabled:!length(r.badges[t.i]||{x:0,y:0})}),
      entry('ctx-hide-badge','hide','Hide route badges')]:[],
    [entry('prepend','backward','Extend start',{disabled:!n}),entry('extend','forward',n?'Extend end':'Draw route')],
    [entry('isolate','strip','Open in route view'),entry('duplicate','copy','Duplicate',{hint:mod('D')}),
      entry('variant','branch','Add variant'),entry('route-eye','hide','Hide route')],
    [entry('remove','trash','Delete route',{hint:del(),danger:true})])
}
function stopMenu(p:Project,s:Stop){
  if(s.bend)return title(mark('bend'),'Route bend','Shapes the line between stops')+sections(
    [entry('make-stop','stop','Convert to stop')],[entry('remove','trash','Delete bend',{hint:del(),danger:true})])
  const routes=p.routes.filter(r=>r.stops.includes(s.id))
  const ends=routes.filter(r=>r.stops[0]===s.id||r.stops.at(-1)===s.id).slice(0,3)
  return title(mark('stop'),s.name,routes.length?plural(routes.length,'route'):'Not on a route')+sections(
    [entry('ctx-edit','edit','Edit stop'),...ends.map(r=>entry('from-stop','line','Extend '+r.name,{data:`data-rid="${r.id}"`}))],
    [entry('ctx-stop-label',s.hidden?'eye':'hide',s.hidden?'Show label':'Hide label'),
      entry('reset-label','reset','Reset label position',{disabled:!!s.auto}),entry('copy-label','copy','Duplicate label',{hint:mod('D')})],
    routes.length?[entry('make-bend','bend','Convert to bend')]:[],
    [entry('remove','trash','Delete stop',{hint:del(),danger:true})])
}
function zoneMenu(z:Zone,t:MenuTarget){
  const label=t.kind==='zoneLabel'
  return title(swatch(z.color),z.name,z.type)+sections(
    [entry('ctx-edit','edit','Edit zone'),
      ...t.kind==='vertex'?[entry('ctx-zone-vertex','minus','Remove corner',{data:`data-i="${t.i}"`,disabled:z.points.length<=3})]:[]],
    [entry('duplicate','copy','Duplicate',{hint:label?'':mod('D')}),entry('copy-label','copy','Duplicate label',{hint:label?mod('D'):''}),
      entry('zone-eye','hide','Hide zone')],
    [entry('remove','trash','Delete zone',{hint:del(),danger:true})])
}
function noteMenu(n:Note){
  const landmark=!!n.symbol,kind=landmark?'landmark':'label'
  return title(mark(landmark?'landmark':'text'),n.text,landmark?'Landmark':'Text label')+sections(
    [entry('ctx-edit','edit','Edit '+kind),...landmark?[entry('ctx-note-name',n.hidden?'eye':'hide',n.hidden?'Show name':'Hide name')]:[]],
    [entry('duplicate','copy','Duplicate',{hint:mod('D')})],
    [entry('remove','trash','Delete '+kind,{hint:del(),danger:true})])
}
function featureMenu(p:Project,f:Feature,t:MenuTarget){
  const i=p.features.indexOf(f),last=p.features.length-1,kind=f.kind.toLowerCase()
  const order=(to:string,ic:string,label:string,disabled:boolean)=>entry('ctx-order',ic,label,{data:`data-to="${to}"`,disabled})
  return title(mark(glyph(f.kind)),f.name,f.kind+' · '+plural(f.points.length,'point'))+sections(
    [entry('ctx-edit','edit','Edit '+kind),
      ...t.kind==='corner'?[entry('ctx-drop-vertex','minus','Remove vertex',{hint:del(),data:`data-i="${t.i}"`,disabled:f.points.length<=minimum(f.kind)})]:[],
      ...t.kind==='midpoint'?[entry('ctx-add-vertex','add','Add vertex here',{data:`data-i="${t.i}"`})]:[]],
    [order('front','to-front','Bring to front',i===0),order('forward','up','Bring forward',i===0),
      order('backward','down','Send backward',i===last),order('back','to-back','Send to back',i===last)],
    [...presets[f.kind].area?[]:[entry('ctx-reverse','reverse','Reverse path')],entry('duplicate','copy','Duplicate',{hint:mod('D')}),
      entry('ctx-export','image','Include in exports',{checked:f.exported})],
    [entry('ctx-feature-lock','locked','Lock '+kind),entry('ctx-feature-hide','hide','Hide '+kind)],
    [entry('remove','trash','Delete '+kind,{hint:t.kind==='corner'?'':del(),danger:true})])
}
function draftMenu(p:Project,x:Draft){
  if(x.kind==='route'){
    const r=x.obj,n=r.stops.length
    return title(routeBadge(p,r),r.name,'Drawing · '+plural(n,'point'))+sections(
      [entry('finish','check','Done drawing',{hint:'Enter',disabled:!x.ready}),entry('undo','undo','Undo last point',{hint:mod('Z'),disabled:!x.undo})],
      [entry('next-bend','bend','Next point is a bend',{checked:x.bend,hint:/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ / Alt':'Ctrl / Alt'})],
      [entry('cancel','close','Exit drawing',{hint:'Esc'})])
  }
  const n=x.obj.points.length,zone=x.kind==='zone'
  return title(zone?swatch((x.obj as Zone).color):mark(glyph((x.obj as Feature).kind)),x.obj.name,'Drawing · '+plural(n,zone?'corner':'point'))+sections(
    [entry('finish','check',zone?'Finish zone':'Finish shape',{hint:'Enter',disabled:!x.ready}),
      entry('undo','undo',zone?'Remove last corner':'Remove last point',{hint:mod('Z'),disabled:!x.undo})],
    x.kind==='shape'?[entry('terrain-snap','magnet','Snap vertices to grid',{checked:x.obj.snap})]:[],
    [entry('cancel','close',zone?'Discard zone':'Discard shape',{hint:'Esc'})])
}
function others(p:Project,list:MenuTarget[]){
  const rows=list.map(t=>{
    const o=resolve(p,t)
    return o?entry('ctx-pick',markOf(p,o),nameOf(o),{data:`data-id="${o.obj.id}" data-target="${t.kind}"`}):''
  }).join('')
  return rows&&rule+'<div class="menu-label" role="presentation">Also here</div>'+rows
}
export function contextMenu(p:Project,d:Drawing,t:MenuTarget|undefined,c:MenuContext){
  if(c.draft)return draftMenu(p,c.draft)
  if(c.single){
    const r=p.routes.find(k=>k.id===d.routes[0]?.id)
    return (r?title(routeBadge(p,r),r.name,'Route view'):'')+sections(viewItems(),[entry('network','branch','Back to network')])
  }
  const o=t&&resolve(p,t)
  let body=''
  if(o&&t)switch(o.type){
    case 'route':body=routeMenu(p,o.obj,t);break
    case 'stop':body=stopMenu(p,o.obj);break
    case 'zone':body=zoneMenu(o.obj,t);break
    case 'note':body=noteMenu(o.obj);break
    case 'feature':body=featureMenu(p,o.obj,t);break
  }
  // The wrapper's data-id gives every item its object, matching the sidebar's buttons.
  return `<div class="ctxBody" role="none" ${o?`data-id="${o.obj.id}"`:''}>${body||mapMenu(p,c)}</div>`+others(p,c.others)
}
