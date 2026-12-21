import {allStops} from './branches.ts'
import {pt,plus,minus,length,type XY,type Project,type Route,type Stop} from './model.ts'
import {elbow,nearest} from './geometry.ts'

const round=(n:number,grid:number)=>grid?Math.round(n/grid)*grid:n
// The point nearest q on one of the eight 45° rays from a, on the grid when
// a is: a diagonal moves the same whole number of cells on both axes.
export function rayPoint(a:XY,q:XY,grid:number){
  const d=minus(q,a)
  const turn=Math.round(Math.atan2(d.y,d.x)/(Math.PI/4))
  const u=pt(Math.round(Math.cos(turn*Math.PI/4)),Math.round(Math.sin(turn*Math.PI/4)))
  const k=round((d.x*u.x+d.y*u.y)/(u.x*u.x+u.y*u.y),grid)
  return plus(a,pt(u.x*k,u.y*k))
}
// Move b onto a straight or 45° line from a when that removes a small jog.
// A wide elbow is a deliberate shape and stays.
function align(a:XY,b:XY,grid:number):XY|undefined{
  const d=minus(b,a),ax=Math.abs(d.x),ay=Math.abs(d.y)
  if(ax<.01||ay<.01||Math.abs(ax-ay)<.01)return
  const m=round((ax+ay)/2,grid)||grid
  const options:[XY,number][]=[[pt(b.x,a.y),ay],[pt(a.x,b.y),ax],[plus(a,pt(Math.sign(d.x)*m,Math.sign(d.y)*m)),Math.abs(ax-ay)/Math.SQRT2]]
  const [best,cost]=options.sort((u,v)=>u[1]-v[1])[0]
  if(cost>Math.max(grid*1.5,length(d)*.3))return
  return best
}
// Straighten one route: stops it shares with other routes stay in place, and
// bends that no longer change the line's shape are removed. Returns the number
// of stops moved or bends removed.
export function straighten(p:Project,r:Route,grid:number){
  const all=new Map(p.stops.map(s=>[s.id,s]))
  const shared=new Set([...p.routes.filter(k=>k!==r).flatMap(k=>allStops(k)),...(r.branches||[]).map(b=>b.from)])
  const ids=r.stops.filter((id,i)=>r.stops.indexOf(id)===i)
  let changes=0
  const start=Math.max(0,ids.findIndex(id=>shared.has(id)))
  const fixed=new Set([ids[start]])
  const step=(from:string,to:string)=>{
    const a=all.get(from)!,b=all.get(to)!
    if(fixed.has(to)||shared.has(to)){fixed.add(to);return}
    const next=align(a,b,grid)
    if(next&&length(minus(next,b))>.01){Object.assign(b,next);changes++}
    fixed.add(to)
  }
  for(let i=start-1;i>=0;i--)step(ids[i+1],ids[i])
  for(let i=start+1;i<ids.length;i++)step(ids[i-1],ids[i])
  // A bend is redundant when it lies on the straight line between its
  // neighbors, or where the automatic elbow between them already turns.
  for(let i=1;i<r.stops.length-1;i++){
    const s=all.get(r.stops[i])!
    if(!s.bend||shared.has(s.id))continue
    const a=all.get(r.stops[i-1])!,b=all.get(r.stops[i+1])!
    const corner=elbow(a,b)[0]
    const onLine=length(minus(nearest(s,a,b),s))<.01&&!corner
    if(onLine||corner&&length(minus(corner,s))<.01||length(minus(a,s))<.01){
      r.stops.splice(i,1);i--;changes++
      if(!p.routes.some(k=>k.stops.includes(s.id)))p.stops=p.stops.filter((k:Stop)=>k.id!==s.id)
    }
  }
  return changes
}
