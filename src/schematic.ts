import {type Project,type XY,type Stop,pt,plus,minus,scale,length,mean,removeStop,stopAt} from './model.ts'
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

// ── Schematic layout on an octilinear grid graph ─────────────────────────────
// After Bast, Brosi and Storandt, "Metro maps on octilinear grid graphs" (2020).
// The network is reduced to structural stops (terminals and junctions) and the
// chains of stations between them. Each chain is routed, busiest first, as a
// cheapest path through a coarse grid whose hops run in the eight directions:
// every hop costs one, a bend costs by its angle (none sharper than 90°), and
// moving a structural stop away from where it is costs by distance. Used grid
// edges, path interiors, the exits used at each stop and crossing diagonals are
// closed to later chains. Stations then spread evenly along their chain's path.

type Chain={from:string,to:string,inner:string[],via?:string[]}
// Chains between structural stops. A chain that would return to its own start
// gets its middle station made structural, so every chain joins two stops.
export function chains(p:Project){
  const {adj,structural}=network(p)
  const all=new Map(p.stops.map(s=>[s.id,s]))
  for(;;){
    const out:Chain[]=[],seen=new Set<string>()
    let split=''
    for(const u of structural){
      if(!adj.has(u))continue
      for(const first of adj.get(u)!){
        if(seen.has(u+'>'+first))continue
        const inner:string[]=[]
        let prev=u,at=first
        while(!structural.has(at)){
          inner.push(at)
          const next=[...adj.get(at)!].find(n=>n!==prev)!
          prev=at;at=next
        }
        seen.add(u+'>'+first);seen.add(at+'>'+(inner.length?inner[inner.length-1]:u))
        if(at===u){
          const stations=inner.filter(id=>!all.get(id)!.bend)
          split=(stations.length?stations:inner)[Math.floor((stations.length?stations:inner).length/2)]
          break
        }
        out.push({from:u,to:at,inner})
      }
      if(split)break
    }
    if(!split)return {chains:out,structural}
    structural.add(split)
  }
}

export type GridOptions={compact?:boolean,spacing?:number,cell?:number,room?:number}
export function gridLayout(p:Project,opts:GridOptions={}){
  const grid=p.grid||12,spacing=(opts.spacing??6)*grid,D=(opts.cell??2)*grid
  if(opts.compact!==false)compact(p,spacing)
  const all=new Map(p.stops.map(s=>[s.id,s]))
  const origin=new Map(p.stops.map(s=>[s.id,pt(s.x,s.y)]))
  const {chains:list,structural}=chains(p)
  if(!list.length)return {routed:0,failed:0}
  // Shape points inside chains are dropped: the grid path gives the shape.
  for(const c of list){c.via=c.inner;c.inner=c.inner.filter(id=>!all.get(id)!.bend)}
  const weight=new Map<string,number>()
  for(const r of p.routes){const ids=path(r);for(let i=0;i+1<ids.length;i++){const k=ids[i]+'>'+ids[i+1];weight.set(k,(weight.get(k)||0)+1)}}
  const chainWeight=(c:Chain)=>{
    const first=c.inner[0]??c.to
    return (weight.get(c.from+'>'+first)||0)+(weight.get(first+'>'+c.from)||0)
  }
  // The grid covers the network with three cells to spare.
  const pts=[...structural].map(id=>origin.get(id)!).concat(list.flatMap(c=>c.inner.map(id=>origin.get(id)!)))
  const minX=Math.min(...pts.map(q=>q.x))-3*D,minY=Math.min(...pts.map(q=>q.y))-3*D
  const ox=Math.floor(minX/grid)*grid,oy=Math.floor(minY/grid)*grid
  const W=Math.ceil((Math.max(...pts.map(q=>q.x))+3*D-ox)/D)+1,H=Math.ceil((Math.max(...pts.map(q=>q.y))+3*D-oy)/D)+1
  const at=(n:number)=>pt(ox+(n%W)*D,oy+Math.floor(n/W)*D)
  const cellOf=(q:XY)=>clampCell(Math.round((q.x-ox)/D),W)+clampCell(Math.round((q.y-oy)/D),H)*W
  const step=dirs.map(d=>d.x+d.y*W)
  const blocked=new Uint8Array(W*H)          // 1: a path runs straight through, 3: a path turns here, 2: a stop sits here
  const ports=new Uint8Array(W*H)            // directions already leaving each stop
  const used=new Set<string>()
  const edgeKey=(a:number,b:number)=>a<b?a+'-'+b:b+'-'+a
  const placed=new Map<string,number>()
  const hop=[1,1.15]
  let turn=[0,1,2.5,Infinity,Infinity],radius=3
  const candidates=(id:string)=>{
    if(placed.has(id))return [{n:placed.get(id)!,cost:0}]
    const q=origin.get(id)!,c=cellOf(q),cx=c%W,cy=Math.floor(c/W),out:{n:number,cost:number}[]=[]
    for(let dx=-radius;dx<=radius;dx++)for(let dy=-radius;dy<=radius;dy++){
      const x=cx+dx,y=cy+dy
      if(x<0||y<0||x>=W||y>=H)continue
      const n=x+y*W
      // Keep a free ring around every stop, so each keeps exits for its lines.
      if(blocked[n]||[-1,0,1].some(ax=>[-1,0,1].some(ay=>{const u=x+ax,v=y+ay;return u>=0&&v>=0&&u<W&&v<H&&blocked[u+v*W]===2})))continue
      out.push({n,cost:1.5*length(minus(at(n),q))/D})
    }
    return out
  }
  const cellSteps=D/grid,room=opts.room??3
  // Search buffers are shared by every chain; a stamp marks the entries this search wrote.
  const size=W*H*9
  const best=new Float64Array(size),prev=new Int32Array(size),hops=new Uint16Array(size)
  const seen=new Uint32Array(size),closed=new Uint32Array(size)
  let stamp=0
  const route=(c:Chain)=>{
    const starts=candidates(c.from),ends=new Map(candidates(c.to).map(e=>[e.n,e.cost]))
    stamp++
    const g=(k:number)=>seen[k]===stamp?best[k]:Infinity
    // A*: every hop costs at least one, so the cell distance to the target area is a lower bound.
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
    for(const n of ends.keys()){const x=n%W,y=Math.floor(n/W);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
    const h=(n:number)=>{const x=n%W,y=Math.floor(n/W);return Math.max(x0-x,x-x1,y0-y,y-y1,0)}
    // Search only a box around both ends, so a chain with no way through gives up quickly.
    let bx0=x0,bx1=x1,by0=y0,by1=y1
    for(const s of starts){const x=s.n%W,y=Math.floor(s.n/W);bx0=Math.min(bx0,x);bx1=Math.max(bx1,x);by0=Math.min(by0,y);by1=Math.max(by1,y)}
    const pad=Math.max(10,Math.ceil(Math.max(bx1-bx0,by1-by0)/2))
    bx0-=pad;bx1+=pad;by0-=pad;by1+=pad
    let budget=300_000
    // Hops the path needs for its stations to sit two grid steps apart; each one short costs 3.
    const need=Math.ceil((c.inner.length+1)*2/cellSteps)
    // States are a grid point and the direction of arrival (8 for "just started").
    const heap:[number,number][]=[]
    const push=(cost:number,s:number)=>{heap.push([cost,s]);let i=heap.length-1;while(i&&heap[(i-1)>>1][0]>heap[i][0]){[heap[i],heap[(i-1)>>1]]=[heap[(i-1)>>1],heap[i]];i=(i-1)>>1}}
    const pop=()=>{const top=heap[0],last=heap.pop()!;if(heap.length){heap[0]=last;let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<heap.length&&heap[l][0]<heap[m][0])m=l;if(r<heap.length&&heap[r][0]<heap[m][0])m=r;if(m===i)break;[heap[i],heap[m]]=[heap[m],heap[i]];i=m}}return top}
    const reach=(k:number,cost:number,from:number,n:number)=>{
      if(cost>=g(k))return
      seen[k]=stamp;best[k]=cost;prev[k]=from;hops[k]=from<0?0:hops[from]+1
      push(cost+h(n),k)
    }
    for(const s of starts)reach(s.n*9+8,s.cost,-1,s.n)
    let goal=-1
    while(heap.length){
      const [,k]=pop()
      if(closed[k]===stamp)continue
      closed[k]=stamp
      const cost=best[k]
      const n=Math.floor(k/9),din=k%9
      if(din!==8&&ends.has(n)){goal=k;break}
      if(--budget<0)break
      const x=n%W,y=Math.floor(n/W)
      for(let d=0;d<8;d++){
        // Lines may cross only where both run straight: a crossing never looks like a junction.
        if(blocked[n]===1&&din!==8&&d!==din)continue
        const nx=x+dirs[d].x,ny=y+dirs[d].y
        if(nx<0||ny<0||nx>=W||ny>=H||nx<bx0||nx>bx1||ny<by0||ny>by1)continue
        const m=n+step[d]
        if(din===8&&ports[n]&(1<<d))continue
        if(used.has(edgeKey(n,m)))continue
        if(d%2&&used.has(edgeKey(x+dirs[d].x+y*W,x+(y+dirs[d].y)*W)))continue
        const target=ends.has(m)
        if(!target&&(blocked[m]===2||blocked[m]===3))continue
        if(target&&placed.has(c.to)&&ports[m]&(1<<((d+4)%8)))continue
        const t=din===8?0:turn[turnBetween(din,d)]
        if(t===Infinity)continue
        let next=cost+hop[d%2]+t+(!target&&blocked[m]===1?4:0)
        if(target)next+=ends.get(m)!+room*Math.max(0,need-hops[k]-1)
        reach(m*9+d,next,k,m)
      }
    }
    if(goal<0)return
    const cells:number[]=[]
    for(let k=goal;k>=0;k=prev[k])cells.push(Math.floor(k/9))
    cells.reverse()
    return cells
  }
  const paths=new Map<Chain,number[]>(),visits=new Uint8Array(W*H)
  let failed=0
  // Grow the layout outward: close loops between placed stops first, while
  // there is room, then extend from placed stops, busiest chains first.
  const left=new Set(list)
  const next=()=>{
    let pick:Chain|undefined,rank=-1
    for(const c of left){
      const r=(placed.has(c.from)?1:0)+(placed.has(c.to)?1:0)
      const better=r>rank||r===rank&&(chainWeight(c)>chainWeight(pick!)||chainWeight(c)===chainWeight(pick!)&&c.inner.length>pick!.inner.length)
      if(better){pick=c;rank=r}
    }
    left.delete(pick!)
    return pick!
  }
  while(left.size){
    const c=next()
    if(c.from===c.to){failed++;continue}
    let cells=route(c)
    if(!cells){
      // Retry once with a wider search for unplaced stops and costly 135° turns.
      turn=[0,1,2.5,8,Infinity];radius=5
      cells=route(c)
      turn=[0,1,2.5,Infinity,Infinity];radius=3
    }
    if(!cells){failed++;continue}
    const first=cells[0],last=cells[cells.length-1]
    placed.set(c.from,first);placed.set(c.to,last)
    blocked[first]=blocked[last]=2
    for(let i=1;i+1<cells.length;i++){
      const n=cells[i]
      if(cells[i]-cells[i-1]!==cells[i+1]-cells[i])blocked[n]=3
      else if(!blocked[n])blocked[n]=1
    }
    for(let i=0;i+1<cells.length;i++){
      const a=cells[i],b=cells[i+1],d=step.indexOf(b-a)
      used.add(edgeKey(a,b))
      if(i===0)ports[a]|=1<<d
      if(i===cells.length-2)ports[b]|=1<<((d+4)%8)
    }
    for(const n of cells)visits[n]++
    paths.set(c,cells)
  }
  // Stops the grid could not route keep their place, on the nearest free point.
  for(const id of structural){
    if(placed.has(id)||!origin.has(id))continue
    const c=candidates(id).sort((a,b)=>a.cost-b.cost)[0]
    const n=c?c.n:cellOf(origin.get(id)!)
    placed.set(id,n);blocked[n]=2
  }
  for(const [id,n] of placed)Object.assign(all.get(id)!,at(n))
  // Lay each chain's stations along its path, on whole grid steps where there is room.
  const replace=new Map<string,string[]>()   // "from>firstInner" → new inner ids in that direction
  const removeIds=new Set<string>()
  for(const c of list){
    const original=c.via!
    const cells=paths.get(c)
    let line:XY[]
    if(cells){
      // Merge straight runs into segments.
      const corners=[at(cells[0])]
      for(let i=1;i+1<cells.length;i++){
        if(cells[i]-cells[i-1]!==cells[i+1]-cells[i])corners.push(at(cells[i]))
      }
      corners.push(at(cells[cells.length-1]))
      line=corners
    }else line=[pt(all.get(c.from)!.x,all.get(c.from)!.y),pt(all.get(c.to)!.x,all.get(c.to)!.y)]
    // Steps along each segment (a diagonal step moves one grid cell on both axes).
    const segSteps=line.slice(1).map((q,i)=>Math.max(Math.abs(q.x-line[i].x),Math.abs(q.y-line[i].y))/grid)
    const total=segSteps.reduce((a,b)=>a+b,0)
    const k=c.inner.length
    const pointAt=(s:number)=>{
      let rest=s
      for(let i=0;i<segSteps.length;i++){
        if(rest<=segSteps[i]||i===segSteps.length-1){
          const f=segSteps[i]?rest/segSteps[i]:0
          return pt(line[i].x+(line[i+1].x-line[i].x)*f,line[i].y+(line[i+1].y-line[i].y)*f)
        }
        rest-=segSteps[i]
      }
      return line[line.length-1]
    }
    const roomy=cells&&total>=k+1
    const stepsAt=c.inner.map((_,j)=>roomy?Math.round((j+1)*total/(k+1)):(j+1)*total/(k+1))
    if(roomy){
      // A station on a grid point another line crosses would read as a transfer: step it aside.
      const crossing=(st:number)=>{const q=pointAt(st),n=cellOf(q);return visits[n]>1&&same(at(n),q)}
      for(let j=0;j<k;j++){
        if(j&&stepsAt[j]<=stepsAt[j-1])stepsAt[j]=stepsAt[j-1]+1
        if(crossing(stepsAt[j]))for(const d of [1,-1,2,-2]){
          const st=stepsAt[j]+d
          if(st>0&&st<total&&(!j||st>stepsAt[j-1])&&!crossing(st)){stepsAt[j]=st;break}
        }
      }
    }
    c.inner.forEach((id,j)=>Object.assign(all.get(id)!,pointAt(stepsAt[j])))
    // Corners not under a station become shared shape points.
    const seq:{s:number,id:string}[]=c.inner.map((id,j)=>({s:stepsAt[j],id}))
    let acc=0
    for(let i=0;i+1<segSteps.length;i++){
      acc+=segSteps[i]
      if(seq.some(e=>Math.abs(e.s-acc)<1e-6))continue
      const b={...stopAt(line[i+1],''),bend:true}
      p.stops.push(b);all.set(b.id,b)
      seq.push({s:acc,id:b.id})
    }
    seq.sort((a,b)=>a.s-b.s)
    const ids=seq.map(e=>e.id)
    const firstOld=original[0]??c.to,lastOld=original[original.length-1]??c.from
    replace.set(c.from+'>'+firstOld,ids)
    replace.set(c.to+'>'+lastOld,[...ids].reverse())
  }
  // Rewrite each route through the new chains; old shape points inside chains go.
  const kept=new Set(list.flatMap(c=>c.inner))
  for(const r of p.routes){
    const ids=path(r),out:string[]=[ids[0]]
    for(let i=0;i+1<ids.length;){
      const a=ids[i]
      let j=i+1
      // Skip to the next structural stop, remembering the first stop after a.
      const first=ids[j]
      while(j<ids.length-1&&!structural.has(ids[j]))j++
      const swap=replace.get(a+'>'+(structural.has(first)&&first===ids[j]?ids[j]:first))
      if(swap)out.push(...swap)
      else out.push(...ids.slice(i+1,j).filter(id=>kept.has(id)))
      out.push(ids[j])
      i=j
    }
    if(path(r).length!==r.stops.length)out.pop()
    for(const id of r.stops)if(!out.includes(id))removeIds.add(id)
    r.stops=out
  }
  for(const id of removeIds)if(!p.routes.some(r=>r.stops.includes(id)))p.stops=p.stops.filter(s=>s.id!==id)
  warp(p,origin)
  let loopy=0
  for(const [c,cells] of paths){const a=at(cells[0]),b=at(cells[cells.length-1]);if(cells.length-1>2*Math.max(1,Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))/D))loopy++}
  return {routed:paths.size,failed,loopy}
}
const clampCell=(n:number,max:number)=>Math.max(0,Math.min(max-1,n))
