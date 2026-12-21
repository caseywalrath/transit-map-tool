import {legs,edges} from './branches.ts'
import {type Project,type Stop,type XY,length,minus,clamp,removeStop} from './model.ts'
import {path,isLoop,nearest} from './geometry.ts'

// The route network as a graph of stops. A stop is structural when the map
// would read differently without it: a terminal, a junction where routes join
// or split, or a stop a route visits twice. Everything else is a station on a
// stretch where every route passes straight through.
export function network(p:Project){
  const adj=new Map<string,Set<string>>(),routes=new Map<string,Set<string>>()
  const structural=new Set<string>()
  const link=(a:string,b:string)=>{
    if(!adj.has(a))adj.set(a,new Set())
    adj.get(a)!.add(b)
  }
  for(const r of p.routes)for(const leg of legs(r)){
    const ids=leg.stops
    // A loop keeps its first stop, so it never becomes all shape points. Branch forks and ends stay too.
    if(leg.branch){structural.add(ids[0]);structural.add(ids.at(-1)!)}
    else if(r.stops.length){structural.add(r.stops[0]);if(!isLoop(r))structural.add(r.stops[r.stops.length-1])}
    const seen=new Set<string>()
    r.stops.forEach(id=>{if(seen.has(id))structural.add(id);seen.add(id)})
    ids.forEach((id,i)=>{
      if(!routes.has(id))routes.set(id,new Set())
      routes.get(id)!.add(r.id)
      const next=ids[i+1]
      if(next!==undefined&&next!==id){link(id,next);link(next,id)}
    })
  }
  for(const [id,n] of adj)if(n.size!==2)structural.add(id)
  return {adj,routes,structural}
}

const important=/\b(transit|station|terminal|transfer|center|centre|hospital|medical|college|university|campus|airport|mall|plaza|stadium|arena|park ?(?:&|and) ?ride|downtown|depot|exchange|interchange|hub|core)\b/i
// Rank stations that may become shape points. Timepoints count most: the
// agency picked them as the stops that matter for the timetable.
export function scoreStops(p:Project){
  const {routes,structural}=network(p)
  const maxTrips=Math.max(1,...p.stops.map(s=>s.trips||0))
  const score=new Map<string,number>()
  for(const s of p.stops){
    if(s.bend||!routes.has(s.id))continue
    score.set(s.id,structural.has(s.id)?Infinity:
      (s.timepoint?2:0)+(important.test(s.name)?1.5:0)+(routes.get(s.id)!.size-1)+1.5*Math.log1p(s.trips||0)/Math.log1p(maxTrips))
  }
  return score
}
// Typical distance between consecutive stops, so spacing rules follow the map's scale.
function typicalGap(p:Project,all:Map<string,Stop>){
  const gaps:number[]=[]
  for(const r of p.routes)for(const [x,y] of edges(r)){
    const a=all.get(x),b=all.get(y)
    if(a&&b&&a!==b)gaps.push(length(minus(a,b)))
  }
  gaps.sort((a,b)=>a-b)
  return gaps[Math.floor(gaps.length/2)]||p.grid||24
}
// The stations to keep at a detail level from 0 (structure only) to 1 (all).
// Higher scores are kept first; a station closer than the spacing to one
// already kept is dropped, so what remains is evenly spread.
export function planStops(p:Project,detail:number){
  detail=clamp(detail,0,1)
  const score=scoreStops(p),all=new Map(p.stops.map(s=>[s.id,s]))
  const keep=new Set([...score].filter(([,v])=>v===Infinity).map(([id])=>id))
  const minor=[...score].filter(([,v])=>v!==Infinity).sort((a,b)=>b[1]-a[1]||(all.get(b[0])!.trips||0)-(all.get(a[0])!.trips||0))
  if(detail>=1)return {keep:new Set(score.keys()),total:score.size}
  const quota=Math.round(detail*minor.length),gap=typicalGap(p,all)*2*(1-detail)
  const cell=Math.max(gap,1),cells=new Map<string,XY[]>()
  const key=(q:XY,dx=0,dy=0)=>Math.floor(q.x/cell+dx)+','+Math.floor(q.y/cell+dy)
  const add=(q:XY)=>{const k=key(q);if(!cells.has(k))cells.set(k,[]);cells.get(k)!.push(q)}
  const crowded=(q:XY)=>{
    for(const dx of [-1,0,1])for(const dy of [-1,0,1])for(const o of cells.get(key(q,dx,dy))||[])if(length(minus(o,q))<gap)return true
    return false
  }
  for(const id of keep)add(all.get(id)!)
  let kept=0
  for(const [id] of minor){
    if(kept>=quota)break
    const s=all.get(id)!
    if(crowded(s))continue
    keep.add(id);add(s);kept++
  }
  return {keep,total:score.size}
}
// Douglas–Peucker on an open polyline; returns the indexes to keep.
function peucker(points:XY[],tol:number){
  const keep=new Set([0,points.length-1])
  const stack:[number,number][]=[[0,points.length-1]]
  while(stack.length){
    const [s,t]=stack.pop()!
    let best=0,at=-1
    for(let i=s+1;i<t;i++){const d=length(minus(points[i],nearest(points[i],points[s],points[t])));if(d>best){best=d;at=i}}
    if(at>=0&&best>tol){keep.add(at);stack.push([s,at],[at,t])}
  }
  return keep
}
// Turn the stations below the cut into shape points, then (with thin) drop
// shape points that barely change the line. Shape points are thinned per
// stretch of the network, so every route on a shared stretch keeps the same ones.
export function simplifyStops(p:Project,detail:number,thin=true){
  const {keep}=planStops(p,detail)
  let bends=0,removed=0
  for(const s of p.stops)if(!s.bend&&!keep.has(s.id)&&p.routes.some(r=>r.stops.includes(s.id))){s.bend=true;bends++}
  if(thin){
    const all=new Map(p.stops.map(s=>[s.id,s]))
    const tol=(p.grid||12)/2+typicalGap(p,all)*.5*(1-clamp(detail,0,1))
    const {adj,structural}=network(p)
    const loose=(id:string)=>all.get(id)?.bend&&!structural.has(id)&&adj.get(id)?.size===2
    const done=new Set<string>(),drop=new Set<string>()
    for(const id of adj.keys()){
      if(!loose(id)||done.has(id))continue
      // Walk both ways from this shape point to the stations or junctions that end the stretch.
      const [left,right]=[...adj.get(id)!]
      const walk=(from:string,to:string)=>{
        const out:string[]=[]
        let prev=from,at=to
        while(loose(at)&&!done.has(at)&&at!==id){out.push(at);done.add(at);const next=[...adj.get(at)!].find(n=>n!==prev)!;prev=at;at=next}
        return {run:out,end:at}
      }
      done.add(id)
      const a=walk(id,left),b=walk(id,right)
      const chain=[a.end,...a.run.reverse(),id,...b.run,b.end]
      if(chain[0]===chain[chain.length-1]&&chain.length<4)continue
      const pts=chain.map(k=>all.get(k)!)
      const kept=peucker(pts,tol)
      chain.forEach((k,i)=>{if(i>0&&i<chain.length-1&&!kept.has(i))drop.add(k)})
    }
    for(const id of drop){removeStop(p,id);removed++}
  }
  return {stations:p.stops.filter(s=>!s.bend).length,bends:bends,removed}
}
