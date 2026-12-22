// Junctions: a bend that several routes share. Bends snap together into one when they meet, so the
// routes turn as one there and Route view keeps them running side by side through it; detaching gives
// one route its own bend again.
import {type Project,type Route,type Stop,type XY,stopAt,forgetInView,pt,length,minus,plus,scale,unit} from './model.ts'
import {nearest} from './geometry.ts'
import {hasStop,legs} from './branches.ts'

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
  delete p.stops.find(s=>s.id===into)!.apart
  for(const v of Object.values(p.routeViews||{}))forgetInView(v,from)
  return true
}
// A free point beside `s` for a detached bend or end of route `routeId`, far enough off to be seen and
// to stay apart: two grid steps, or more on a fine grid. ways are the directions to try, best first; one
// that comes out on a stop or on another route's line is passed over.
export function clearSpot(p:Project,s:XY,routeId:string,ways:XY[],most=Infinity){
  const g=p.grid||24,all=new Map(p.stops.map(k=>[k.id,k]))
  const lines=p.routes.filter(r=>r.id!==routeId).flatMap(r=>legs(r).flatMap(l=>l.stops.slice(1).map((b,i)=>[all.get(l.stops[i])!,all.get(b)!])))
  const steps=Math.max(1,Math.min(Math.max(2,Math.ceil(24/g)),Math.floor(most/g)))
  let best:XY|undefined,room=-1
  for(const way of ways){
    const to=plus(s,scale(pt(Math.round(way.x),Math.round(way.y)),steps*g))
    const q=p.snap?pt(Math.round(to.x/g)*g,Math.round(to.y/g)*g):to
    const clear=Math.min(...p.stops.map(k=>length(minus(k,q))),...lines.map(([a,b])=>length(minus(q,nearest(q,a,b)))))
    if(clear>=Math.min(g,12))return q
    if(clear>room){best=q;room=clear}
  }
  return best
}
const turned=(u:XY,by:number)=>{const a=Math.round(Math.atan2(u.y,u.x)/(Math.PI/4))+by;return pt(Math.cos(a*Math.PI/4),Math.sin(a*Math.PI/4))}
export const waysFrom=(u:XY,turns:number[])=>turns.map(by=>turned(u,by))
// Where a route's detached bend goes: to the inside of its own turn, or to one side where it runs straight.
function besideBend(p:Project,r:Route,s:Stop){
  const line=legs(r).map(l=>l.stops).find(l=>l.includes(s.id))!,i=line.indexOf(s.id)
  const sides=[line[i-1],line[i+1]].map(id=>p.stops.find(k=>k.id===id)).filter(k=>!!k).map(k=>minus(k,s)).filter(d=>length(d)>1e-6)
  const inside=sides.map(unit).reduce((a,b)=>plus(a,b),pt()),most=Math.min(...sides.map(length))/2
  const ways=length(inside)>.3?waysFrom(inside,[0,1,-1,2,-2,4,3,-3]):waysFrom(sides[0]||pt(1,0),[2,-2,1,-1,3,-3])
  return clearSpot(p,s,r.id,ways,most)||pt(s.x,s.y)
}
// Route `routeId` leaves the junction: it gets a bend of its own at `at`, or a little way off the junction.
export function detachBend(p:Project,routeId:string,id:string,at?:XY){
  const r=p.routes.find(k=>k.id===routeId),s=p.stops.find(k=>k.id===id)
  if(!r||!s?.bend||!isJunction(p,id)||!hasStop(r,id))return
  const own:Stop={...stopAt(at||besideBend(p,r,s),s.name),bend:true,apart:true}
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
