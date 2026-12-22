import {type Project,type Route,type Stop,type Zone,type Note,countStops,length,minus,swapKey,drawOrder} from './model.ts'
import {type Feature,canEdit,minimum,presets} from './features.ts'
import {type Drawing} from './geometry.ts'
import {hasStop,allStops,branchName,servedStops} from './branches.ts'
import {lineColor} from './styles.ts'
import {esc} from './render.ts'
import {icon,badge,type Tool} from './ui.ts'
import {glyph} from './baseUI.ts'
import {type EndRef,trimStops,routeEnds,endStopId,shared} from './routeEnds.ts'

export type MenuTarget={kind:string,id:string,i:number}
export type Resolved={type:'route',obj:Route}|{type:'stop',obj:Stop}|{type:'zone',obj:Zone}|{type:'note',obj:Note}|{type:'feature',obj:Feature}
export type Draft={kind:'route',obj:Route,ready:boolean,undo:boolean,bend:boolean}|
  {kind:'zone',obj:Zone,ready:boolean,undo:boolean}|{kind:'shape',obj:Feature,ready:boolean,undo:boolean}
export type MenuContext={single:boolean,tool:Tool,draft?:Draft,others:MenuTarget[],touch?:boolean,
  // What Undo and Redo would change, named, when there is history to walk.
  history?:{undo?:string,redo?:string,mod:string},
  shape?:{kind:'stop'|'arrow'|'bend'|'detour',name:string,turn:number,len:number,min:number,max:number,saved:boolean},
  // On a shaped diagram's line: whether a bend fits where the menu opened.
  addBend?:boolean,
  // On a route's badge in Route view: whether it has been moved from its usual place.
  badge?:{id:string,moved:boolean},
  // The branch under the pointer, on a route's line.
  branch?:{id:string},
  // On a route: the end nearer the pointer, and the routes sharing the stretch under it.
  end?:'start'|'end',lanes?:string[]}

const kinds:Record<string,Resolved['type']>={route:'route',badge:'route',extend:'route',stop:'stop',label:'stop',zone:'zone',vertex:'zone',zoneMid:'zone',zoneLabel:'zone',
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
    `${ic.startsWith('<')?ic:icon(ic,18)}<span class="itemText">${esc(label)}</span>${check?`<span class="tick">${o.checked?icon('check',15):''}</span>`:''}${o.hint?`<kbd>${esc(o.hint)}</kbd>`:''}</button>`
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

// Undo and Redo where the pointer already is, each naming its change.
function historyItems(c:MenuContext){
  const h=c.history,key=h?.mod
  return [h?.undo?entry('ctx-undo','undo','Undo '+lower(h.undo),{hint:key+'Z'}):'',h?.redo?entry('ctx-redo','redo','Redo '+lower(h.redo),{hint:key+'⇧Z'}):''].filter(Boolean)
}
const lower=(label:string)=>label.charAt(0).toLowerCase()+label.slice(1)
function mapMenu(p:Project,c:MenuContext){
  const transit=canEdit(p,'transit'),labels=canEdit(p,'labels'),zones=canEdit(p,'zones')
  return sections(
    historyItems(c),
    c.tool==='pointer'?[]:[entry('cancel','pointer','Exit tool',{hint:'Esc'})],
    c.touch&&c.tool==='pointer'?[entry('ctx-select-more','select','Select items')]:[],
    [entry('ctx-route','line','Draw Route',{disabled:!transit}),entry('ctx-zone','zone','Draw Zone',{disabled:!zones}),
      entry('ctx-stop','stop','Add Stop',{disabled:!transit}),
      entry('ctx-label','text','Add Label',{disabled:!labels}),entry('ctx-landmark','landmark','Add Landmark',{disabled:!labels})])
}
// Routes that share a corridor with r somewhere on the map.
export function lanePartners(p:Project,d:Drawing,r:Route){
  const ids=new Set<string>()
  for(const band of d.bands.values())if(band.ids.includes(r.id))for(const id of band.ids)if(id!==r.id)ids.add(id)
  return p.routes.filter(k=>ids.has(k.id))
}
function routeMenu(p:Project,d:Drawing,r:Route,t:MenuTarget,top:string[],c:MenuContext){
  const n=r.stops.length,onLine=t.kind==='route',branch=c.branch
  // Swap lanes names only the routes beside this one where the menu opened, when that is known.
  const here=c.lanes&&new Set(c.lanes)
  const partners=lanePartners(p,d,r).filter(k=>!here||here.has(k.id)).slice(0,4)
  const stack=drawOrder(p.routes.filter(k=>k.visible||k===r))
  return title(routeBadge(p,r),r.name,`${r.mode} · ${plural(servedStops(p,r),'stop')}${r.branches?.length?' · '+r.branches.length+(r.branches.length===1?' branch':' branches'):''}`)+sections(top,
    onLine&&branch?[entry('ctx-branch','settings','Branch settings',{data:`data-branch="${branch.id}"`})]:[],
    onLine?[entry('ctx-add-stop','stop','Add stop'),entry('ctx-add-bend','bend','Add bend'),entry('ctx-add-label','text','Add label here')]:[],
    [...r.loop?[]:endItems(p,r,c.end),...n<2?[]:[entry('ctx-straighten','straighten','Straighten route')]],
    // Only a move that changes something is offered.
    [...stack.at(-1)===r?[]:[entry('ctx-stack','to-front','Bring to front',{data:'data-to="front"'})],
      ...stack[0]===r?[]:[entry('ctx-stack','to-back','Send to back',{data:'data-to="back"'})]],
    partners.map(k=>entry('ctx-swap','swap','Swap lanes with '+k.name,{checked:!!p.laneSwaps?.includes(swapKey(r.id,k.id)),data:`data-with="${k.id}"`})),
    [entry('duplicate','copy','Duplicate',{hint:mod('D')}),entry('route-eye','hide','Hide route')],
    [entry('remove','trash','Delete route',{hint:del(),danger:true})])
}
// Extend and the arrow for the end of the route nearer the pointer, named by its end stop.
// The other end's are a right-click near it away, and the route bar's More menu has both arrows.
export function endItems(p:Project,r:Route,near:'start'|'end'='end'){
  const n=r.stops.length
  if(n<2)return [entry('extend','forward',n?'Extend route':'Draw route')]
  const id=near==='start'?r.stops[0]:r.stops[n-1],s=p.stops.find(k=>k.id===id)
  const name=s&&!s.bend&&s.name?s.name:near==='start'?'start':'end'
  return [entry(near==='start'?'prepend':'extend',near==='start'?'backward':'forward','Extend from '+name),
    entry('ctx-cap','arrow','Arrow at '+name,{checked:r.ends?.[near]==='arrow',data:`data-end="${near}"`})]
}
// Nearby stations a walking transfer could join, and the ones already joined.
export function transferOptions(p:Project,s:Stop){
  const linked=(p.transfers||[]).filter(t=>t.includes(s.id)).map(t=>t[0]===s.id?t[1]:t[0])
  const attached=new Set(p.routes.flatMap(r=>allStops(r)))
  const reach=Math.max(120,p.grid*6)
  // A walking transfer joins different lines, so stops on a route through s are skipped.
  const mine=new Set(p.routes.filter(r=>hasStop(r,s.id)).flatMap(r=>allStops(r)))
  const near=p.stops.filter(k=>k.id!==s.id&&!k.bend&&attached.has(k.id)&&!mine.has(k.id)&&!linked.includes(k.id)&&length(minus(k,s))<=reach)
    .sort((a,b)=>length(minus(a,s))-length(minus(b,s))).slice(0,3)
  return {linked:linked.map(id=>p.stops.find(k=>k.id===id)!).filter(Boolean),near}
}
function stopMenu(p:Project,s:Stop,top:string[]){
  if(s.bend){
    const users=p.routes.filter(r=>hasStop(r,s.id))
    const junction=users.length>1
    return title(mark('bend'),junction?'Junction':'Route bend',junction?plural(users.length,'route')+' turn here together':'Shapes the line between stops')+sections(top,
      junction?users.slice(0,4).map(r=>entry('detach-bend','unlink','Detach '+r.name,{data:`data-rid="${r.id}"`,disabled:!canEdit(p,'transit')})):[],
      [entry('make-stop','stop','Convert to stop')],[entry('remove','trash','Delete bend',{hint:del(),danger:true})])
  }
  const routes=p.routes.filter(r=>hasStop(r,s.id))
  const ends=routes.filter(r=>r.stops[0]===s.id||r.stops.at(-1)===s.id).slice(0,3)
  const branchEnds=routes.flatMap(r=>(r.branches||[]).filter(b=>b.stops.at(-1)===s.id).map(b=>({r,b}))).slice(0,3)
  return title(mark('stop'),s.name,routes.length?plural(routes.length,'route'):'Not on a route')+sections(top,
    [...ends.map(r=>entry('from-stop','line','Extend '+r.name,{data:`data-rid="${r.id}"`})),
      ...branchEnds.map(({r,b})=>entry('from-stop','line','Extend '+branchName(p,b),{data:`data-rid="${r.id}" data-branch="${b.id}"`})),
      ...stopEndItems(p,s,routes),
      ...branchItems(p,s,routes),
      entry('ctx-route-from','line','Draw Route from here',{disabled:!canEdit(p,'transit')})],
    [entry('ctx-stop-label',s.hidden?'eye':'hide',s.hidden?'Show label':'Hide label'),
      ...s.auto?[]:[entry('reset-label','reset','Reset label position')]],
    routes.length?[entry('make-bend','bend','Convert to bend')]:[],
    routes.length?transfers(p,s):[],
    [entry('remove','trash','Delete stop',{hint:del(),danger:true})])
}
// End or start a route at a stop it runs through, and give a route that ends at a shared stop its own.
function stopEndItems(p:Project,s:Stop,routes:Route[]){
  const out:string[]=[]
  const data=(e:EndRef)=>`data-rid="${e.route}" data-end="${e.end}"${e.branch?` data-branch="${e.branch}"`:''}`
  for(const r of routes.slice(0,3))for(const e of routeEnds(r)){
    const b=e.branch?r.branches?.find(k=>k.id===e.branch):undefined,name=b?branchName(p,b):r.name
    const end=endStopId(p,e)
    if(end===s.id){
      if(shared(p,e))out.push(entry('detach-end','unlink','Detach '+name+' from this stop',{data:data(e)}))
      continue
    }
    const line=b?b.stops:r.stops
    if(!line.includes(s.id))continue
    // Offered only where the route can end: a branch beyond the stop, or fewer than two stations left, rule it out.
    if(!trimStops(p,e).ids.includes(s.id))continue
    out.push(entry('end-here','cut',(e.end==='start'?'Start ':'End ')+name+' here',{data:data(e),disabled:!canEdit(p,'transit')}))
  }
  return out
}
// Add branch for each route through the stop, named by route when there are several.
export function branchItems(p:Project,s:Stop,routes:Route[]){
  const open=routes.filter(r=>!r.loop)
  return open.slice(0,4).map(r=>entry('add-branch','branch',open.length>1?'Add branch to '+r.name:'Add branch',
    {data:`data-rid="${r.id}"`,disabled:!canEdit(p,'transit')}))
}
function transfers(p:Project,s:Stop){
  const {linked,near}=transferOptions(p,s)
  return [...linked.map(k=>entry('unlink-transfer','unlink','Remove transfer to '+k.name,{data:`data-to="${k.id}"`})),
    ...near.map(k=>entry('link-transfer','transfer','Add transfer to '+k.name,{data:`data-to="${k.id}"`}))]
}
function legendMenu(){
  return title(mark('legend'),'Legend','Lists what the map shows')+sections(
    [entry('ctx-legend-reset','reset','Move below the map')],[entry('legend','hide','Hide legend')])
}
function zoneMenu(z:Zone,t:MenuTarget,top:string[]){
  const label=t.kind==='zoneLabel'
  return title(swatch(z.color),z.name,z.type)+sections(top,
    t.kind==='vertex'&&z.points.length>3?[entry('ctx-zone-vertex','minus','Remove corner',{data:`data-i="${t.i}"`})]:
      t.kind==='zoneMid'?[entry('ctx-zone-add','add','Add corner here',{data:`data-i="${t.i}"`})]:[],
    // On the zone's name, Duplicate label takes the shortcut; elsewhere only the zone is duplicated.
    [entry('duplicate','copy','Duplicate',{hint:label?'':mod('D')}),...label?[entry('copy-label','copy','Duplicate label',{hint:mod('D')})]:[],
      entry('zone-eye','hide','Hide zone')],
    [entry('remove','trash','Delete zone',{hint:del(),danger:true})])
}
function noteMenu(n:Note,top:string[]){
  const landmark=!!n.symbol,kind=landmark?'landmark':'label'
  return title(mark(landmark?'landmark':'text'),n.text,landmark?'Landmark':n.on?'Label on a line':'Text label')+sections(top,
    landmark?[entry('ctx-note-name',n.hidden?'eye':'hide',n.hidden?'Show name':'Hide name')]:[],
    n.on?[entry('ctx-note-side','swap','Switch side'),entry('ctx-note-detach','unlink','Detach from line')]:[],
    [entry('duplicate','copy','Duplicate',{hint:mod('D')})],
    [entry('remove','trash','Delete '+kind,{hint:del(),danger:true})])
}
function featureMenu(p:Project,f:Feature,t:MenuTarget,top:string[]){
  const i=p.features.indexOf(f),last=p.features.length-1,kind=f.kind.toLowerCase()
  const order=(to:string,ic:string,label:string)=>entry('ctx-order',ic,label,{data:`data-to="${to}"`})
  const vertex=t.kind==='corner'&&f.points.length>minimum(f.kind)
  return title(mark(glyph(f.kind)),f.name,f.kind+' · '+plural(f.points.length,'point'))+sections(top,
    [...vertex?[entry('ctx-drop-vertex','minus','Remove vertex',{hint:del(),data:`data-i="${t.i}"`})]:[],
      ...t.kind==='midpoint'?[entry('ctx-add-vertex','add','Add vertex here',{data:`data-i="${t.i}"`})]:[]],
    // Only the moves that change the order are offered.
    [...i===0?[]:[order('front','to-front','Bring to front'),order('forward','up','Bring forward')],
      ...i===last?[]:[order('backward','down','Send backward'),order('back','to-back','Send to back')]],
    [...presets[f.kind].area?[]:[entry('ctx-reverse','reverse','Reverse path')],entry('duplicate','copy','Duplicate',{hint:mod('D')})],
    [entry('ctx-feature-lock','locked','Lock '+kind),entry('ctx-feature-hide','hide','Hide '+kind)],
    [entry('remove','trash','Delete '+kind,{hint:vertex?'':del(),danger:true})])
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
    const s=c.shape
    if(s?.kind==='detour')return title(mark('stop'),s.name,'Between two stops')+sections(
      [entry('ctx-detour','bend','Own path',{checked:!!s.len,data:'data-way="own"'}),entry('ctx-detour','line','Along the line',{checked:!s.len,data:'data-way="line"'})],
      s.len?[entry('ctx-shape','add','Farther out',{hint:'↑',data:'data-way="longer"',disabled:Math.abs(s.len)>=8}),entry('ctx-shape','minus','Closer in',{hint:'↓',data:'data-way="shorter"'}),
        entry('ctx-detour','swap','Switch side',{data:'data-way="flip"'})]:[],
      s.saved?[entry('ctx-straighten-here','reset','Reset path')]:[])
    if(s){
      // A stop's stretch, or an arrow, turns and grows from here; the arrow keys do the same.
      // A bend's turns shift the line beyond it; Remove bend takes the place of Straighten here.
      const shape=[entry('ctx-shape','turn-left','Turn left',{hint:'←',data:'data-way="left"',disabled:s.kind!=='arrow'&&s.turn<=s.min}),
        entry('ctx-shape','turn-right','Turn right',{hint:'→',data:'data-way="right"',disabled:s.kind!=='arrow'&&s.turn>=s.max}),
        entry('ctx-shape','add','Longer',{hint:'↑',data:'data-way="longer"',disabled:s.len>=8}),
        entry('ctx-shape','minus','Shorter',{hint:'↓',data:'data-way="shorter"',disabled:s.len<=1}),
        s.kind==='bend'?entry('ctx-remove-dbend','trash','Remove bend',{hint:del()}):entry('ctx-straighten-here','straighten','Straighten here')]
      const detail={stop:'Stretch before this stop',bend:'Bend',arrow:'Arrow'}[s.kind]
      return title(mark(s.kind==='arrow'?'arrow':s.kind==='bend'?'bend':'stop'),s.name,detail)+sections(shape)
    }
    const owner=c.badge&&p.routes.find(k=>k.id===c.badge!.id)
    if(owner&&c.badge)return title(routeBadge(p,owner),owner.name,'Badge in Route view')+
      sections([entry('ctx-hide-badge','hide','Hide badge'),...c.badge.moved?[entry('ctx-reset-badge','reset','Reset position')]:[]])
    const bend=c.addBend===undefined?[]:[entry('ctx-add-dbend','bend','Add bend',{disabled:!c.addBend})]
    return (r?title(routeBadge(p,r),r.name,'Route view'):'')+sections(bend,historyItems(c),[entry('network','branch','Back to network')])
  }
  if(t?.kind==='legend')return `<div class="ctxBody" role="none">${legendMenu()}</div>`
  const o=t&&resolve(p,t)
  let body=''
  // Touch has no Shift key, so the menu starts picking several items instead.
  const top=c.touch&&c.tool==='pointer'?[entry('ctx-select-more','select','Select more')]:[]
  if(o&&t)switch(o.type){
    case 'route':body=routeMenu(p,d,o.obj,t,top,c);break
    case 'stop':body=stopMenu(p,o.obj,top);break
    case 'zone':body=zoneMenu(o.obj,t,top);break
    case 'note':body=noteMenu(o.obj,top);break
    case 'feature':body=featureMenu(p,o.obj,t,top);break
  }
  // The wrapper's data-id gives every item its object, matching the sidebar's buttons.
  return `<div class="ctxBody" role="none" ${o?`data-id="${o.obj.id}"`:''}>${body||mapMenu(p,c)}</div>`+others(p,c.others)
}
