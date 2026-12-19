import {type Project,type XY,type Stop,pt,plus,minus,scale,length,mean,removeStop} from './model.ts'
import {path,nearest} from './geometry.ts'
import {network} from './simplify.ts'

// The eight map directions; a diagonal step moves one cell on both axes.
export const dirs=[pt(1,0),pt(1,1),pt(0,1),pt(-1,1),pt(-1,0),pt(-1,-1),pt(0,-1),pt(1,-1)]
export const dirOf=(d:XY)=>((Math.round(Math.atan2(d.y,d.x)/(Math.PI/4))%8)+8)%8
const cross=(a:XY,b:XY)=>a.x*b.y-a.y*b.x
const dot=(a:XY,b:XY)=>a.x*b.x+a.y*b.y
const same=(a:XY,b:XY)=>Math.abs(a.x-b.x)<.01&&Math.abs(a.y-b.y)<.01
// Segments cross at a point inside both (touching at shared ends does not count).
export function crosses(a:XY,b:XY,c:XY,d:XY){
  if(same(a,c)||same(a,d)||same(b,c)||same(b,d))return false
  const r=minus(b,a),s=minus(d,c),den=cross(r,s)
  if(Math.abs(den)<1e-9)return false
  const t=cross(minus(c,a),s)/den,u=cross(minus(c,a),r)/den
  return t>1e-6&&t<1-1e-6&&u>1e-6&&u<1-1e-6
}
// Segments lie on one line and share more than a point.
export function overlaps(a:XY,b:XY,c:XY,d:XY){
  const r=minus(b,a),l=length(r)
  if(l<1e-9||Math.abs(cross(r,minus(c,a)))/l>.5||Math.abs(cross(r,minus(d,a)))/l>.5)return false
  const u=scale(r,1/l),t1=dot(minus(c,a),u),t2=dot(minus(d,a),u)
  return Math.min(Math.max(t1,t2),l)-Math.max(Math.min(t1,t2),0)>.5
}
const distance=(q:XY,a:XY,b:XY)=>length(minus(q,nearest(q,a,b)))

// Everything that is not a stop but sits on the map: zones, labels and basemap shapes.
function others(p:Project){
  const list:XY[]=[]
  for(const z of p.zones)list.push(...z.points)
  for(const n of p.notes)list.push(n)
  for(const f of p.features)list.push(...f.points)
  return list
}
// Scale the map about its middle so the typical stop spacing is `target`.
export function compact(p:Project,target:number){
  const all=new Map(p.stops.map(s=>[s.id,s])),gaps:number[]=[]
  for(const r of p.routes)for(let i=1;i<r.stops.length;i++){
    const a=all.get(r.stops[i-1]),b=all.get(r.stops[i])
    if(a&&b&&a!==b)gaps.push(length(minus(a,b)))
  }
  gaps.sort((a,b)=>a-b)
  const gap=gaps[Math.floor(gaps.length/2)]
  if(!gap)return 1
  const k=target/gap,mid=mean(p.stops)
  for(const q of [...p.stops,...others(p)])Object.assign(q,plus(mid,scale(minus(q,mid),k)))
  return k
}
// Move zones, labels and basemap shapes with the stops around them: each point
// shifts by the inverse-distance-weighted shift of its nearest stops.
export function warp(p:Project,before:Map<string,XY>){
  const moves=p.stops.filter(s=>before.has(s.id)).map(s=>({at:before.get(s.id)!,by:minus(s,before.get(s.id)!)}))
  if(!moves.length)return
  for(const q of others(p)){
    const near=moves.map(m=>({m,d:length(minus(q,m.at))})).sort((a,b)=>a.d-b.d).slice(0,8)
    let w=0,shift=pt()
    for(const {m,d} of near){const k=1/(d*d+1);w+=k;shift=plus(shift,scale(m.by,k))}
    Object.assign(q,plus(q,scale(shift,1/w)))
  }
}
// Drop shape points that sit on a straight run between their neighbors.
export function dropStraightBends(p:Project){
  const {adj,structural}=network(p),all=new Map(p.stops.map(s=>[s.id,s]))
  let removed=0
  for(const s of [...p.stops]){
    if(!s.bend||structural.has(s.id)||adj.get(s.id)?.size!==2)continue
    const [a,b]=[...adj.get(s.id)!].map(id=>all.get(id)!)
    if(distance(s,a,b)<.5){removeStop(p,s.id);adj.get(a.id)!.delete(s.id);adj.get(b.id)!.delete(s.id);adj.get(a.id)!.add(b.id);adj.get(b.id)!.add(a.id);removed++}
  }
  return removed
}

// A uniform bucket grid for placed stops and edges, so each check looks nearby only.
class Buckets<T>{
  cells=new Map<string,Set<T>>()
  where=new Map<T,string[]>()
  size:number
  constructor(size:number){this.size=size}
  private keys(a:XY,b:XY){
    const out:string[]=[],s=this.size
    for(let x=Math.floor(Math.min(a.x,b.x)/s);x<=Math.floor(Math.max(a.x,b.x)/s);x++)
      for(let y=Math.floor(Math.min(a.y,b.y)/s);y<=Math.floor(Math.max(a.y,b.y)/s);y++)out.push(x+','+y)
    return out
  }
  add(a:XY,b:XY,v:T){
    this.remove(v)
    const keys=this.keys(a,b);this.where.set(v,keys)
    for(const k of keys){if(!this.cells.has(k))this.cells.set(k,new Set());this.cells.get(k)!.add(v)}
  }
  remove(v:T){for(const k of this.where.get(v)||[])this.cells.get(k)!.delete(v);this.where.delete(v)}
  near(a:XY,b:XY,pad:number){
    const seen=new Set<T>()
    for(const k of this.keys(pt(Math.min(a.x,b.x)-pad,Math.min(a.y,b.y)-pad),pt(Math.max(a.x,b.x)+pad,Math.max(a.y,b.y)+pad)))
      for(const v of this.cells.get(k)||[])seen.add(v)
    return seen
  }
}
const straight=(a:XY,b:XY)=>{const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y);return dx<.01||dy<.01||Math.abs(dx-dy)<.01}
const turnCost=[0,.3,1,3,Infinity]
const turnBetween=(d:number,e:number)=>Math.min((d-e+8)%8,(e-d+8)%8)
// Polish a placed network: each stop with a crooked edge tries the grid points
// around it and moves where its own edges are straighter, without bends at its
// neighbors, collisions, overlaps or new crossings. Returns the number of moves.
export function refineNetwork(p:Project,origin:Map<string,XY>,spacing:number,passes=4){
  const grid=p.grid||12,all=new Map(p.stops.map(s=>[s.id,s]))
  const {adj}=network(p)
  const ek=(a:string,b:string)=>a<b?a+'|'+b:b+'|'+a
  const ends=new Map<string,[string,string]>()
  for(const [a,ns] of adj)for(const b of ns)ends.set(ek(a,b),a<b?[a,b]:[b,a])
  // Each visit of a route to a stop, with the stops before and after it.
  const visits=new Map<string,[string,string][]>()
  for(const r of p.routes){
    const ids=path(r)
    for(let i=1;i+1<ids.length;i++){
      if(!visits.has(ids[i]))visits.set(ids[i],[])
      visits.get(ids[i])!.push([ids[i-1],ids[i+1]])
    }
  }
  const nodes=new Buckets<string>(spacing*2),edges=new Buckets<string>(spacing*2)
  for(const s of all.values())if(adj.has(s.id))nodes.add(s,s,s.id)
  for(const [k,[a,b]] of ends)edges.add(all.get(a)!,all.get(b)!,k)
  const score=(n:string,c:XY)=>{
    const pos=(id:string)=>id===n?c:all.get(id)!
    for(const id of nodes.near(c,c,grid))if(id!==n&&length(minus(all.get(id)!,c))<grid/2)return Infinity
    let total=length(minus(c,origin.get(n)!))*.3
    const out=new Set<number>()
    for(const m of adj.get(n)!){
      const M=all.get(m)!
      if(same(M,c))return Infinity
      const d=dirOf(minus(M,c))
      if(out.has(d))return Infinity
      out.add(d)
      if(!straight(c,M))total+=2*spacing
      for(const id of nodes.near(c,M,grid))if(id!==n&&id!==m&&distance(all.get(id)!,c,M)<grid/2)return Infinity
      for(const k of edges.near(c,M,1)){
        const [x,y]=ends.get(k)!
        if(x===n||y===n)continue
        const X=all.get(x)!,Y=all.get(y)!
        if(overlaps(c,M,X,Y))return Infinity
        if(crosses(c,M,X,Y)&&!crosses(origin.get(n)!,origin.get(m)!,origin.get(x)!,origin.get(y)!))total+=3*spacing
      }
    }
    // Bends where routes pass through this stop and its neighbors.
    for(const at of [n,...adj.get(n)!])for(const [a,b] of visits.get(at)||[]){
      if(at!==n&&a!==n&&b!==n)continue
      const P=pos(a),Q=pos(at),R=pos(b)
      total+=turnCost[turnBetween(dirOf(minus(Q,P)),dirOf(minus(R,Q)))]*spacing*.5
    }
    return total
  }
  let moves=0
  for(let pass=0;pass<passes;pass++){
    let changed=0
    for(const s of all.values()){
      if(!adj.has(s.id)||[...adj.get(s.id)!].every(m=>straight(s,all.get(m)!)))continue
      const here=pt(s.x,s.y)
      let best=here,low=score(s.id,here)
      for(let dx=-4;dx<=4;dx++)for(let dy=-4;dy<=4;dy++){
        if(!dx&&!dy)continue
        const c=pt(here.x+dx*grid,here.y+dy*grid),v=score(s.id,c)
        if(v<low-1e-6){low=v;best=c}
      }
      if(best!==here){
        Object.assign(s,best);nodes.add(s,s,s.id)
        for(const m of adj.get(s.id)!)edges.add(s,all.get(m)!,ek(s.id,m))
        changed++
      }
    }
    moves+=changed
    if(!changed)break
  }
  return moves
}

export type StraightenOptions={compact?:boolean,spacing?:number}
// Straighten the whole network to horizontal, vertical and 45° lines on the grid.
// Corridors with the most routes are placed first. Each next stop goes along
// one of the eight directions from a placed neighbor, at a whole number of grid
// steps, choosing the spot nearest its real position with a penalty for bends.
// Spots on another stop, along another line, or adding a crossing the real
// network does not have are ruled out or penalized.
export function straightenNetwork(p:Project,opts:StraightenOptions={}){
  const grid=p.grid||12
  if(opts.compact!==false)compact(p,(opts.spacing??4)*grid)
  const all=new Map(p.stops.map(s=>[s.id,s]))
  const origin=new Map(p.stops.map(s=>[s.id,pt(s.x,s.y)]))
  const {adj}=network(p)
  // Routes per edge, and for each directed edge a→b the stops that come before a on the same routes.
  const weight=new Map<string,number>(),before2=new Map<string,string[]>()
  const ek=(a:string,b:string)=>a<b?a+'|'+b:b+'|'+a
  for(const r of p.routes){
    const ids=path(r)
    for(let i=0;i+1<ids.length;i++){
      const a=ids[i],b=ids[i+1]
      if(a===b)continue
      weight.set(ek(a,b),(weight.get(ek(a,b))||0)+1)
      if(i>0){const k=a+'>'+b;if(!before2.has(k))before2.set(k,[]);before2.get(k)!.push(ids[i-1])}
      if(i+2<ids.length){const k=b+'>'+a;if(!before2.has(k))before2.set(k,[]);before2.get(k)!.push(ids[i+2])}
    }
  }
  const spacing=(opts.spacing??4)*grid
  const placed=new Map<string,XY>()
  const nodes=new Buckets<string>(spacing*2),edges=new Buckets<string>(spacing*2)
  const free=(q:XY)=>{
    for(let r=0;r<12;r++)for(let dx=-r;dx<=r;dx++)for(let dy=-r;dy<=r;dy++){
      if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue
      const c=pt(q.x+dx*grid,q.y+dy*grid)
      if(![...nodes.near(c,c,grid)].some(id=>length(minus(placed.get(id)!,c))<grid/2))return c
    }
    return q
  }
  const place=(id:string,q:XY)=>{placed.set(id,q);nodes.add(q,q,id)}
  const link=(a:string,b:string)=>edges.add(placed.get(a)!,placed.get(b)!,a+'|'+b)
  // Cost of putting b at c, reached from the placed stop a; Infinity rules it out.
  const cost=(a:string,b:string,c:XY)=>{
    const A=placed.get(a)!,B0=origin.get(b)!
    let total=length(minus(c,B0))
    // Bends against the line arriving at a.
    const into=(before2.get(a+'>'+b)||[]).filter(id=>placed.has(id))
    if(into.length){
      const d=dirOf(minus(A,placed.get(into[0])!)),e=dirOf(minus(c,A))
      total+=turnCost[turnBetween(d,e)]*spacing
    }
    // Another edge already leaving a in this direction would overlap.
    for(const n of adj.get(a)!){
      const N=placed.get(n)
      if(N&&n!==b&&placed.has(n)&&dirOf(minus(N,A))===dirOf(minus(c,A))&&dot(minus(N,A),minus(c,A))>0)return Infinity
    }
    for(const id of nodes.near(A,c,grid)){
      if(id===a)continue
      const q=placed.get(id)!
      if(length(minus(q,c))<grid/2||distance(q,A,c)<grid/2)return Infinity
    }
    // Lines already drawn: never run along one, and avoid crossings the real network does not have.
    for(const k of edges.near(A,c,1)){
      const [x,y]=k.split('|')
      if(x===a||y===a)continue
      const X=placed.get(x)!,Y=placed.get(y)!
      if(overlaps(A,c,X,Y))return Infinity
      if(crosses(A,c,X,Y)&&!crosses(origin.get(a)!,B0,origin.get(x)!,origin.get(y)!))total+=3*spacing
    }
    return total
  }
  const options=(a:string,b:string)=>{
    const A=placed.get(a)!,v=minus(origin.get(b)!,A),out:XY[]=[]
    for(const u of dirs){
      const k=Math.round(dot(v,u)/dot(u,u)/grid)
      for(const n of [k-1,k,k+1])if(n>=1)out.push(plus(A,scale(u,n*grid)))
    }
    return out
  }
  // Frontier of edges from placed to unplaced stops, busiest first (a binary heap).
  const heap:{w:number,a:string,b:string}[]=[]
  const push=(e:{w:number,a:string,b:string})=>{heap.push(e);let i=heap.length-1;while(i&&heap[(i-1)>>1].w<heap[i].w){[heap[i],heap[(i-1)>>1]]=[heap[(i-1)>>1],heap[i]];i=(i-1)>>1}}
  const pop=()=>{const top=heap[0],last=heap.pop()!;if(heap.length){heap[0]=last;let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<heap.length&&heap[l].w>heap[m].w)m=l;if(r<heap.length&&heap[r].w>heap[m].w)m=r;if(m===i)break;[heap[i],heap[m]]=[heap[m],heap[i]];i=m}}return top}
  const grow=(a:string)=>{for(const b of adj.get(a)||[])if(!placed.has(b))push({w:(weight.get(ek(a,b))||0)+1/(1+length(minus(origin.get(a)!,origin.get(b)!))),a,b})}
  const order=[...adj.keys()].sort((x,y)=>adj.get(y)!.size-adj.get(x)!.size)
  let moved=0
  for(const start of order){
    if(placed.has(start))continue
    place(start,free(pt(Math.round(origin.get(start)!.x/grid)*grid,Math.round(origin.get(start)!.y/grid)*grid)))
    grow(start)
    while(heap.length){
      const {a,b}=pop()
      if(placed.has(b))continue
      let best:XY|undefined,low=Infinity
      for(const c of options(a,b)){const v=cost(a,b,c);if(v<low){low=v;best=c}}
      place(b,best??free(pt(Math.round(origin.get(b)!.x/grid)*grid,Math.round(origin.get(b)!.y/grid)*grid)))
      // Record b's edges to stops already placed.
      for(const n of adj.get(b)!)if(placed.has(n))link(b,n)
      grow(b)
    }
  }
  for(const [id,q] of placed){
    const s=all.get(id) as Stop
    if(!same(s,q))moved++
    Object.assign(s,q)
  }
  const refined=refineNetwork(p,origin,spacing)
  // Zones, labels and basemap shapes follow the stops from where they started.
  warp(p,origin)
  const removed=dropStraightBends(p)
  return {moved,removed,refined}
}
