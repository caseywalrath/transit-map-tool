// A route is a tree: its main line, and branches that each leave their parent at a stop and never run
// back over it. These helpers turn that tree into the pieces the rest of the editor works with.
import {type Route,type Branch,type Project,type Cap,type ServiceDay,serves,runsOn} from './model.ts'

// A loop runs from its last stop back to the first. The closing edge inserts at the end.
export const isLoop=(r:Route)=>!!r.loop&&r.stops.length>2&&r.stops[0]!==r.stops.at(-1)
export const path=(r:Route)=>isLoop(r)?[...r.stops,r.stops[0]]:r.stops

// One piece of line that no other piece of the same route overlaps. The main line keeps the route's
// id; a branch's piece is route id + '/' + branch id and starts at the stop it leaves from.
export type Leg={id:string,route:Route,branch?:Branch,stops:string[]}
export const legId=(r:Route,b?:Branch)=>b?r.id+'/'+b.id:r.id
export function legOf(id:string){
  const [route,branch]=id.split('/')
  return {route,branch:branch as string|undefined}
}
// Branches in an order where every parent comes before its children; branches whose parent is missing
// or whose start isn't on the parent's line are left out.
export function branchOrder(r:Route):Branch[]{
  const list=r.branches||[],done:Branch[]=[],placed=new Set<string>()
  const lineOf=(id?:string)=>{
    if(!id)return path(r)
    const b=placed.has(id)?list.find(k=>k.id===id):undefined
    return b&&[b.from,...b.stops]
  }
  for(let pass=0;pass<=list.length;pass++)for(const b of list){
    if(placed.has(b.id))continue
    const line=lineOf(b.parent)
    if(line&&line.includes(b.from)&&b.stops.length){placed.add(b.id);done.push(b)}
  }
  return done
}
export function legs(r:Route):Leg[]{
  return [{id:r.id,route:r,stops:path(r)},...branchOrder(r).map(b=>({id:legId(r,b),route:r,branch:b,stops:[b.from,...b.stops]}))]
}
// Branches hidden by the service day filter, together with every branch that starts from one.
export function hiddenBranches(r:Route,day?:ServiceDay){
  const hidden=new Set<string>()
  if(!day)return hidden
  for(const b of branchOrder(r))if(hidden.has(b.parent||'')||b.days&&!runsOn({...r,days:b.days},day))hidden.add(b.id)
  return hidden
}
export const visibleLegs=(r:Route,day?:ServiceDay)=>{const hidden=hiddenBranches(r,day);return legs(r).filter(l=>!l.branch||!hidden.has(l.branch.id))}
// One stop list from the start of the tree to each of its ends. The main line's own end counts as an
// end only if no branch leaves from its last stop; the same goes for each branch.
export function journeys(r:Route,day?:ServiceDay):{stops:string[],branch?:Branch}[]{
  const hidden=hiddenBranches(r,day),order=branchOrder(r).filter(b=>!hidden.has(b.id))
  const lines=new Map<string,string[]>([['',path(r)]])
  for(const b of order){
    const parent=lines.get(b.parent||'')
    if(!parent)continue
    lines.set(b.id,[...parent.slice(0,parent.indexOf(b.from)+1),...b.stops])
  }
  const out:{stops:string[],branch?:Branch}[]=[]
  const ends=(key:string)=>{const line=lines.get(key)!;return !order.some(b=>(b.parent||'')===key&&b.from===line.at(-1))}
  if(ends(''))out.push({stops:lines.get('')!})
  for(const b of order)if(lines.has(b.id)&&ends(b.id))out.push({stops:lines.get(b.id)!,branch:b})
  return out
}
export function allStops(r:Route){
  return [...new Set([...r.stops,...(r.branches||[]).flatMap(b=>b.stops)])]
}
export const hasStop=(r:Route,id:string)=>r.stops.includes(id)||!!r.branches?.some(b=>b.stops.includes(id))
// Consecutive pairs along every leg.
export function edges(r:Route):[string,string][]{
  return legs(r).flatMap(l=>l.stops.slice(1).map((id,i)=>[l.stops[i],id] as [string,string]))
}
// The ends of the tree that a line can be extended from: the main line's two ends and each branch end.
export function legEnds(r:Route){
  const out:{id:string,branch?:Branch,start:boolean}[]=[]
  if(r.stops.length&&!isLoop(r)){out.push({id:r.stops.at(-1)!,start:false});if(r.stops.length>1)out.push({id:r.stops[0],start:true})}
  for(const b of branchOrder(r))out.push({id:b.stops.at(-1)!,branch:b,start:false})
  return out
}
// A branch named after its last stop unless the user named it.
export function branchName(p:Project,b:Branch){
  if(b.name)return b.name
  const last=[...b.stops].reverse().map(id=>p.stops.find(s=>s.id===id)).find(s=>s&&!s.bend)
  return last?'To '+last.name:'Branch'
}
export const capOf=(r:Route,end:'start'|'end',b?:Branch):Cap=>(b?end==='end'?b.end:undefined:r.ends?.[end])||'terminus'
// Count stops served across the whole tree.
export function servedStops(p:Project,r:Route){
  return allStops(r).filter(id=>{const s=p.stops.find(k=>k.id===id);return s&&serves(r,s)}).length
}
