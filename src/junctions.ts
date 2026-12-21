// Junctions: a bend that several routes share. Bends snap together into one when they meet, so the
// routes turn as one there and Route view keeps them running side by side through it; detaching gives
// one route its own bend again.
import {type Project,type Route,type Stop,type XY,stopAt,forgetInView,pt,length,minus} from './model.ts'
import {hasStop} from './branches.ts'

// Every stop list of the route: its main line and each branch's own stops.
const lists=(r:Route)=>[r.stops,...(r.branches||[]).map(b=>b.stops)]
export const bendUsers=(p:Project,id:string)=>p.routes.filter(r=>hasStop(r,id))
export function isJunction(p:Project,id:string){
  return !!p.stops.find(s=>s.id===id)?.bend&&bendUsers(p,id).length>1
}
// Whether bend `a` may join bend `b`: both bends, and no route runs through both, which would
// make that route turn twice at one point.
export function canJoin(p:Project,a:string,b:string){
  if(a===b)return false
  const sa=p.stops.find(s=>s.id===a),sb=p.stops.find(s=>s.id===b)
  if(!sa?.bend||!sb?.bend)return false
  return !p.routes.some(r=>hasStop(r,a)&&hasStop(r,b))
}
// The bend nearest q within `within` that bend `id` (or, for a bend not placed yet, a bend on `route`)
// may join, or undefined.
export function joinableBend(p:Project,q:XY,within:number,id?:string,route?:Route){
  let best:Stop|undefined,dist=within
  for(const s of p.stops){
    if(!s.bend||s.id===id)continue
    if(id?!canJoin(p,id,s.id):route&&hasStop(route,s.id))continue
    const d=length(minus(s,q))
    if(d<=dist){best=s;dist=d}
  }
  return best
}
// Bend `from` becomes part of bend `into`: every route through `from` now runs through `into`.
export function joinBends(p:Project,from:string,into:string){
  if(!canJoin(p,from,into))return false
  for(const r of p.routes)for(const list of lists(r))list.forEach((k,i)=>{if(k===from)list[i]=into})
  p.stops=p.stops.filter(s=>s.id!==from)
  for(const v of Object.values(p.routeViews||{}))forgetInView(v,from)
  return true
}
// Route `routeId` leaves the junction: it gets a bend of its own at `at`, or at the junction.
export function detachBend(p:Project,routeId:string,id:string,at?:XY){
  const r=p.routes.find(k=>k.id===routeId),s=p.stops.find(k=>k.id===id)
  if(!r||!s?.bend||!isJunction(p,id)||!hasStop(r,id))return
  const own:Stop={...stopAt(at||pt(s.x,s.y),s.name),bend:true}
  p.stops.push(own)
  for(const list of lists(r))list.forEach((k,i)=>{if(k===id)list[i]=own.id})
  return own
}
// The bends that are junctions among these routes: each shared by at least two of them.
export function junctionsAmong(p:Project,routes:Route[]){
  const count=new Map<string,number>()
  for(const r of routes)for(const id of new Set(lists(r).flat()))count.set(id,(count.get(id)||0)+1)
  const out=new Set<string>()
  for(const [id,n] of count)if(n>1&&p.stops.find(s=>s.id===id)?.bend)out.add(id)
  return out
}
