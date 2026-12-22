// Moving where a route ends: trimming it back to an earlier stop, ending it at another stop, or giving
// it an end stop of its own. Only the route's own stop lists change; a stop other routes still use stays
// where it is, and a stop nothing uses any more is deleted.
import {type Project,type Route,type XY,type Stop,stopAt,removeStop,forgetInView,setService,dropTransfers,pt,plus,minus,scale,unit,length} from './model.ts'
import {clearSpot,waysFrom} from './junctions.ts'
import {branchOrder,isLoop,capOf} from './branches.ts'

// One end of a route: the main line's start or end, or a branch's end.
export type EndRef={route:string,end:'start'|'end',branch?:string}
type Line={list:string[],forks:Set<string>,min:number}

// The stops an end runs along, with the stops branches leave from and how many stations must stay.
// For a branch the line starts at the stop it leaves from, which the branch itself does not hold.
function lineOf(r:Route,ref:EndRef):Line|undefined{
  const order=branchOrder(r)
  if(ref.branch){
    const b=order.find(k=>k.id===ref.branch)
    if(!b||ref.end!=='end')return
    return {list:b.stops,forks:new Set(order.filter(k=>k.parent===b.id).map(k=>k.from)),min:1}
  }
  if(isLoop(r))return
  return {list:r.stops,forks:new Set(order.filter(k=>!k.parent).map(k=>k.from)),min:2}
}
const station=(p:Project,id:string)=>{const s=p.stops.find(k=>k.id===id);return !!s&&!s.bend}
export function endStopId(p:Project,ref:EndRef){
  const r=p.routes.find(k=>k.id===ref.route),line=r&&lineOf(r,ref)
  if(!line?.list.length)return
  return ref.end==='start'?line.list[0]:line.list.at(-1)
}
// The stations this end can be trimmed back to, nearest the end first, the end itself included.
// Trimming stops at a stop a branch leaves from and keeps two stations on the main line, one on a branch.
export function trimStops(p:Project,ref:EndRef):{ids:string[],limit?:'branch'|'short'}{
  const r=p.routes.find(k=>k.id===ref.route),line=r&&lineOf(r,ref)
  if(!line)return {ids:[]}
  const list=ref.end==='start'?[...line.list].reverse():line.list
  const ids:string[]=[]
  let limit:'branch'|'short'|undefined
  for(let i=list.length-1;i>=0;i--){
    const id=list[i]
    if(!station(p,id)&&i!==list.length-1)continue
    if(list.slice(0,i+1).filter(k=>station(p,k)).length<line.min){limit='short';break}
    ids.push(id)
    if(line.forks.has(id)){limit=i>0?'branch':undefined;break}
  }
  return {ids,limit}
}
// How many places in all routes use the stop, counting a stop a route visits twice twice.
function uses(p:Project,id:string){
  let n=0
  for(const r of p.routes){
    n+=r.stops.filter(k=>k===id).length
    for(const b of r.branches||[])n+=b.stops.filter(k=>k===id).length
  }
  return n
}
// Stops that left the route: deleted if nothing uses them, otherwise forgotten by this route only.
function release(p:Project,r:Route,gone:string[]){
  for(const id of new Set(gone)){
    if(!p.stops.some(s=>s.id===id))continue
    const onRoute=r.stops.includes(id)||!!r.branches?.some(b=>b.stops.includes(id)||b.from===id)
    if(!uses(p,id)){removeStop(p,id);continue}
    if(onRoute)continue
    if(r.skipped?.includes(id)){setService(r,id,true);if(!r.skipped.length)delete r.skipped}
    const view=p.routeViews?.[r.id]
    if(view)forgetInView(view,id)
    // A label on a stretch that left this route stays where it was, unanchored.
    for(const n of p.notes)if(n.on?.route===r.id&&(n.on.from===id||n.on.to===id)){
      const a=p.stops.find(s=>s.id===n.on!.from),b=p.stops.find(s=>s.id===n.on!.to)
      if(a&&b)Object.assign(n,scale(plus(a,b),.5))
      delete n.on
    }
  }
  dropTransfers(p)
}
// Cut the line back so it ends at `id`, one of trimStops.
export function trimTo(p:Project,ref:EndRef,id:string){
  const r=p.routes.find(k=>k.id===ref.route),line=r&&lineOf(r,ref)
  if(!r||!line||!trimStops(p,ref).ids.includes(id))return false
  const list=line.list
  const gone=ref.end==='start'?list.splice(0,list.indexOf(id)):list.splice(list.lastIndexOf(id)+1)
  if(!gone.length)return false
  release(p,r,gone)
  return true
}
export type EndTarget={stop:string}|{at:XY,name?:string}
// Where a drag of the end would leave it: trimmed back to a stop on its own line, ended at another
// stop, or at a new point. Returns an empty string when it can, or why it can't.
export function moveEnd(p:Project,ref:EndRef,target:EndTarget):string{
  const r=p.routes.find(k=>k.id===ref.route),line=r&&lineOf(r,ref)
  if(!r||!line?.list.length)return 'This end can’t move'
  const list=line.list,at=ref.end==='start'?0:list.length-1,end=list[at]
  if(line.forks.has(end))return 'A branch leaves from this end'
  if('stop' in target){
    if(target.stop===end)return 'unchanged'
    if(list.includes(target.stop)){
      if(trimTo(p,ref,target.stop))return ''
      return trimStops(p,ref).limit==='branch'?'A branch leaves before that stop':'A route needs at least two stops'
    }
    if(!station(p,target.stop))return 'Routes end at stops, not bends'
    list[at]=target.stop
    release(p,r,[end])
    return ''
  }
  const own=p.stops.find(s=>s.id===end)
  if(own&&uses(p,end)===1){Object.assign(own,pt(target.at.x,target.at.y));return ''}
  const s:Stop=stopAt(target.at,own?.bend?'Bend':target.name||own?.name||'Stop')
  if(own?.bend)s.bend=true
  p.stops.push(s)
  list[at]=s.id
  release(p,r,[end])
  return ''
}
// Whether the end is an arrow, and so may run on past its last stop.
export function arrowEnd(p:Project,ref:EndRef){
  const r=p.routes.find(k=>k.id===ref.route)
  return !!r&&capOf(r,ref.end,r.branches?.find(b=>b.id===ref.branch))==='arrow'
}
// Runs an arrow on from its end stop to a point: the line gains a bend there, which the arrowhead sits on.
export function pullArrow(p:Project,ref:EndRef,at:XY){
  const r=p.routes.find(k=>k.id===ref.route),line=r&&lineOf(r,ref)
  if(!line?.list.length||!arrowEnd(p,ref))return false
  const s:Stop={...stopAt(pt(at.x,at.y),'Bend'),bend:true}
  p.stops.push(s)
  if(ref.end==='start')line.list.unshift(s.id);else line.list.push(s.id)
  return true
}
// Whether the end's stop is shared: with another route, or with this route elsewhere.
export function shared(p:Project,ref:EndRef){
  const id=endStopId(p,ref)
  return !!id&&uses(p,id)>1
}
// A spot off to the side of the line for a detached end, so the route no longer runs through the stop it left.
export function beside(p:Project,ref:EndRef){
  const r=p.routes.find(k=>k.id===ref.route),line=r&&lineOf(r,ref)
  const id=endStopId(p,ref),s=p.stops.find(k=>k.id===id)
  if(!r||!line||!s)return
  const before=ref.end==='start'?line.list[1]:line.list.at(-2)??(ref.branch?r.branches?.find(b=>b.id===ref.branch)?.from:undefined)
  const q=p.stops.find(k=>k.id===before)
  const away=q&&length(minus(s,q))>1e-6?unit(minus(s,q)):pt(0,-1)
  return clearSpot(p,s,r.id,waysFrom(away,[2,-2,1,-1,3,-3]))
}
// The ends of a route that can move: both ends of the main line unless it is a loop, and each branch end.
export function routeEnds(r:Route):EndRef[]{
  if(isLoop(r))return []
  return [{route:r.id,end:'start'},{route:r.id,end:'end'},...branchOrder(r).map(b=>({route:r.id,end:'end' as const,branch:b.id}))]
}
// The point before the end along its line, for the preview of a moved end.
export function beforeEnd(p:Project,ref:EndRef){
  const r=p.routes.find(k=>k.id===ref.route),line=r&&lineOf(r,ref)
  if(!r||!line)return
  const id=ref.end==='start'?line.list[1]:line.list.length>1?line.list.at(-2):r.branches?.find(b=>b.id===ref.branch)?.from
  return p.stops.find(k=>k.id===id)
}
// The stops beyond `id` that trimming to it would remove, in order from it to the end.
export function trimmed(p:Project,ref:EndRef,id:string){
  const r=p.routes.find(k=>k.id===ref.route),line=r&&lineOf(r,ref)
  if(!line)return []
  const list=line.list
  return ref.end==='start'?list.slice(0,list.indexOf(id)+1).reverse():list.slice(list.lastIndexOf(id))
}
// The line's stops from this end back to its other end; a branch's runs on to the stop it leaves from.
export function lineBack(p:Project,ref:EndRef){
  const r=p.routes.find(k=>k.id===ref.route),line=r&&lineOf(r,ref)
  if(!r||!line)return []
  if(ref.end==='start')return [...line.list]
  const b=ref.branch?r.branches?.find(k=>k.id===ref.branch):undefined
  return [...line.list].reverse().concat(b?[b.from]:[])
}
