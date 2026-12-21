import {allStops} from './branches.ts'
import {type Project,type XY,pt,plus,minus,scale,length} from './model.ts'
import {path} from './geometry.ts'
import {network} from './simplify.ts'

// Ways to pull a network's empty space in, before or after the schematic layout.
// Each moves every stop, zone corner, label and basemap point by the same rule,
// so nothing is left behind. The rules only ever shrink space by a positive
// factor, so points never pass each other: stop order along a line and the
// order of parallel lines stay the same.

const quantile=(a:number[],q:number)=>{if(!a.length)return 0;const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(s.length*q))]}
const median=(a:number[])=>quantile(a,.5)
// Everything that is not a stop but sits on the map: zones, labels and basemap shapes.
export function others(p:Project){
  const list:XY[]=[]
  for(const z of p.zones)list.push(...z.points)
  for(const n of p.notes)list.push(n)
  for(const f of p.features)list.push(...f.points)
  return list
}
const everything=(p:Project):XY[]=>[...p.stops,...others(p)]
// Stops that read as stations: on a route and not a shape point.
export function stations(p:Project){
  const used=new Set(p.routes.flatMap(r=>allStops(r)))
  return p.stops.filter(s=>!s.bend&&used.has(s.id))
}
// Straight-line distances between neighboring stations along each route, skipping shape points.
export function stationGaps(p:Project){
  const all=new Map(p.stops.map(s=>[s.id,s])),gaps:number[]=[]
  for(const r of p.routes){
    let last:XY|undefined
    for(const id of path(r)){
      const s=all.get(id)
      if(!s||s.bend)continue
      if(last&&last!==s)gaps.push(length(minus(s,last)))
      last=s
    }
  }
  return gaps
}
export const typicalGap=(p:Project)=>median(stationGaps(p))
// The map's size in typical station gaps squared: comparable before and after a rescale.
export function areaIndex(p:Project){
  const st=stations(p),g=typicalGap(p)
  if(st.length<2||!g)return 0
  const xs=st.map(s=>s.x),ys=st.map(s=>s.y)
  return (Math.max(...xs)-Math.min(...xs))*(Math.max(...ys)-Math.min(...ys))/(g*g)
}
// The longer side of the box around the stations.
export function mapSpan(p:Project){
  const st=stations(p)
  if(st.length<2)return 0
  const xs=st.map(s=>s.x),ys=st.map(s=>s.y)
  return Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))
}
// The middle of the network weighted by trips, so the busiest stops pull it toward downtown.
export function trafficCentre(p:Project){
  let w=0,x=0,y=0
  for(const s of stations(p)){const k=1+(s.trips||0);w+=k;x+=s.x*k;y+=s.y*k}
  return w?pt(x/w,y/w):pt()
}

// Nearest points by a uniform grid, for warping many points at once.
export class Nearest<T>{
  cells=new Map<string,{at:XY,v:T}[]>()
  size:number
  count=0
  constructor(items:{at:XY,v:T}[]){
    const xs=items.map(i=>i.at.x),ys=items.map(i=>i.at.y)
    const area=items.length?(Math.max(...xs)-Math.min(...xs)+1)*(Math.max(...ys)-Math.min(...ys)+1):1
    this.size=Math.max(1,Math.sqrt(area/Math.max(1,items.length))*2)
    for(const i of items){
      const k=Math.floor(i.at.x/this.size)+','+Math.floor(i.at.y/this.size)
      if(!this.cells.has(k))this.cells.set(k,[])
      this.cells.get(k)!.push(i)
    }
    this.count=items.length
  }
  // The k nearest items with their distances, nearest first.
  near(q:XY,k:number){
    const cx=Math.floor(q.x/this.size),cy=Math.floor(q.y/this.size),found:{v:T,at:XY,d:number}[]=[]
    const want=Math.min(k,this.count)
    for(let ring=0;;ring++){
      for(let x=cx-ring;x<=cx+ring;x++)for(let y=cy-ring;y<=cy+ring;y++){
        if(Math.max(Math.abs(x-cx),Math.abs(y-cy))!==ring)continue
        for(const i of this.cells.get(x+','+y)||[])found.push({v:i.v,at:i.at,d:length(minus(q,i.at))})
      }
      // Anything in a further ring is at least ring cells away.
      if(found.length>=want){
        found.sort((a,b)=>a.d-b.d)
        if(found.length===this.count||found[want-1].d<=ring*this.size)return found.slice(0,want)
      }
      if(ring>4096)return found.sort((a,b)=>a.d-b.d).slice(0,want)
    }
  }
}
// Carry points from one arrangement of the stops to another: each point moves
// by the inverse-distance-weighted move of the eight stops nearest it.
export function carrier(from:Map<string,XY>,to:Map<string,XY>){
  const moves=[...from].filter(([id])=>to.has(id)).map(([id,at])=>({at,v:minus(to.get(id)!,at)}))
  const index=new Nearest(moves)
  return (q:XY)=>{
    if(!moves.length)return pt(q.x,q.y)
    let w=0,shift=pt()
    for(const {v,d} of index.near(q,8)){const k=1/(d*d+1);w+=k;shift=plus(shift,scale(v,k))}
    return plus(q,scale(shift,1/w))
  }
}
export const positions=(p:Project)=>new Map(p.stops.map(s=>[s.id,pt(s.x,s.y)]))

// 1. Shrink towards a centre. Space keeps its size inside the core and shrinks
// towards `edge` of its size further out, on a Gaussian falloff. The new
// distance from the centre is the integral of that factor, so it always grows
// with the old distance. `strength` 0–1 sets how far the outskirts shrink;
// `core` 0–1 sets the size of the core relative to the network's spread.
export function radialCompress(p:Project,strength:number,core=.5,centre?:XY){
  const c=centre||trafficCentre(p),st=stations(p)
  const spread=median(st.map(s=>length(minus(s,c))))
  const sigma=spread*(.35+1.3*core),edge=1-.75*strength
  const ring={centre:c,sigma,edge}
  if(strength<=0||!spread)return ring
  const {forward}=radialMap(ring)
  for(const q of everything(p))Object.assign(q,forward(q))
  return ring
}
export type Radial={centre:XY,sigma:number,edge:number}
// The radial rule and its inverse. The inverse solves f(r)=r′ by bisection:
// f grows with r and f(r) ≥ edge×r, so r lies between 0 and r′/edge.
export function radialMap({centre:c,sigma,edge}:Radial){
  const k=sigma*Math.sqrt(Math.PI/2)
  const f=(r:number)=>sigma>0?edge*r+(1-edge)*k*erf(r/(sigma*Math.SQRT2)):r
  const along=(q:XY,to:(r:number)=>number)=>{
    const d=minus(q,c),r=length(d)
    return r>1e-9?plus(c,scale(d,to(r)/r)):pt(q.x,q.y)
  }
  return {f,
    forward:(q:XY)=>along(q,f),
    inverse:(q:XY)=>along(q,target=>{
      let lo=0,hi=target/Math.max(edge,1e-6)
      for(let i=0;i<60;i++){const m=(lo+hi)/2;if(f(m)<target)lo=m;else hi=m}
      return (lo+hi)/2
    })}
}
// The scale and shift that best carry one arrangement of the stops onto another, by least squares.
export function fitScale(from:Map<string,XY>,to:Map<string,XY>){
  const ids=[...from.keys()].filter(id=>to.has(id))
  if(!ids.length)return {forward:(q:XY)=>pt(q.x,q.y),inverse:(q:XY)=>pt(q.x,q.y)}
  let ax=0,ay=0,bx=0,by=0
  for(const id of ids){const a=from.get(id)!,b=to.get(id)!;ax+=a.x;ay+=a.y;bx+=b.x;by+=b.y}
  ax/=ids.length;ay/=ids.length;bx/=ids.length;by/=ids.length
  let num=0,den=0
  for(const id of ids){const a=from.get(id)!,b=to.get(id)!;num+=(a.x-ax)*(b.x-bx)+(a.y-ay)*(b.y-by);den+=(a.x-ax)**2+(a.y-ay)**2}
  const k=den>1e-9&&num>0?num/den:1
  return {k,forward:(q:XY)=>pt(bx+(q.x-ax)*k,by+(q.y-ay)*k),inverse:(q:XY)=>pt(ax+(q.x-bx)/k,ay+(q.y-by)/k)}
}
// Abramowitz–Stegun 7.1.26, accurate to about 1e-7.
export function erf(x:number){
  const s=Math.sign(x);x=Math.abs(x)
  const t=1/(1+.3275911*x)
  return s*(1-((((1.061405429*t-1.453152027)*t+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x))
}

// 2. Shrink empty bands. Along each axis, the scale at a point follows how many
// stations are nearby along that axis: bands as busy as the busiest quarter keep
// their size, emptier ones shrink towards `1−0.8×strength`. Working on x and y
// apart keeps horizontal and vertical lines straight. `anchor` (the traffic
// centre by default) stays put and space closes in towards it from both sides,
// so a long line out one side does not drag the core along.
export function bandCompress(p:Project,strength:number,anchor?:XY){
  if(strength<=0)return
  const st=stations(p),edge=1-.8*strength,g=typicalGap(p)
  if(st.length<3)return
  const fixed=anchor||trafficCentre(p)
  for(const ax of ['x','y'] as const){
    const v=st.map(s=>s[ax]),lo=Math.min(...v),hi=Math.max(...v),n=512
    if(hi-lo<1e-6)continue
    const h=(hi-lo)/n,bw=Math.max(n/60,.75*g/h),d=new Float64Array(n+1)
    for(const x of v){
      const c=(x-lo)/h
      for(let i=Math.max(0,Math.floor(c-3*bw));i<=Math.min(n,Math.ceil(c+3*bw));i++)d[i]+=Math.exp(-((i-c)**2)/(2*bw*bw))
    }
    // The busy reference is the upper quartile of the occupied bands, so long sparse lines do not lower it.
    const ref=quantile([...d].filter(x=>x>1e-3),.75)||1,cum=new Float64Array(n+1)
    for(let i=1;i<=n;i++)cum[i]=cum[i-1]+h*(edge+(1-edge)*Math.min(1,(d[i]+d[i-1])/2/ref))
    const map=(x:number)=>{
      if(x<=lo)return lo+(x-lo)*edge
      if(x>=hi)return lo+cum[n]+(x-hi)*edge
      const c=(x-lo)/h,i=Math.min(n-1,Math.floor(c))
      return lo+cum[i]+(cum[i+1]-cum[i])*(c-i)
    }
    const shift=fixed[ax]-map(fixed[ax])
    for(const q of everything(p))q[ax]=map(q[ax])+shift
  }
}

// 3. Shorten long runs. A run between two stations that is the only link
// between two parts of the network (a bridge, such as a spur out to another
// town) is shortened to `cap` by sliding the smaller part along the run. Runs
// inside loops are left alone: shortening one would bend the rest of the loop.
export function shortenRuns(p:Project,cap:number){
  const {adj,structural}=network(p),all=new Map(p.stops.map(s=>[s.id,s]))
  const ends=new Set([...structural,...p.stops.filter(s=>!s.bend&&adj.has(s.id)).map(s=>s.id)])
  type Run={a:string,b:string,inner:string[]}
  const runs:Run[]=[],seen=new Set<string>()
  for(const u of ends)for(const first of adj.get(u)||[]){
    if(seen.has(u+'>'+first))continue
    const inner:string[]=[]
    let prev=u,at=first,guard=0
    while(!ends.has(at)&&guard++<1e5){
      inner.push(at)
      const next=[...adj.get(at)!].find(n=>n!==prev)
      if(next===undefined)break
      prev=at;at=next
    }
    seen.add(u+'>'+first);seen.add(at+'>'+(inner.length?inner[inner.length-1]:u))
    if(at!==u&&ends.has(at))runs.push({a:u,b:at,inner})
  }
  // Bridges by Tarjan's low-link, counting parallel runs as separate edges.
  const links=new Map<string,{to:string,e:number}[]>()
  runs.forEach((r,e)=>{
    for(const [x,y] of [[r.a,r.b],[r.b,r.a]]){if(!links.has(x))links.set(x,[]);links.get(x)!.push({to:y,e})}
  })
  const order=new Map<string,number>(),low=new Map<string,number>(),bridges:number[]=[]
  let time=0
  for(const root of links.keys()){
    if(order.has(root))continue
    const stack:{u:string,via:number,i:number}[]=[{u:root,via:-1,i:0}]
    order.set(root,time);low.set(root,time++)
    while(stack.length){
      const top=stack[stack.length-1],list=links.get(top.u)!
      if(top.i<list.length){
        const {to,e}=list[top.i++]
        if(e===top.via)continue
        if(order.has(to))low.set(top.u,Math.min(low.get(top.u)!,order.get(to)!))
        else{order.set(to,time);low.set(to,time++);stack.push({u:to,via:e,i:0})}
      }else{
        stack.pop()
        if(stack.length){
          const parent=stack[stack.length-1].u
          low.set(parent,Math.min(low.get(parent)!,low.get(top.u)!))
          if(low.get(top.u)!>order.get(parent)!)bridges.push(top.via)
        }
      }
    }
  }
  const before=positions(p)
  let shortened=0
  for(const e of bridges){
    const r=runs[e],a=all.get(r.a)!,b=all.get(r.b)!,chord=length(minus(b,a))
    if(chord<=cap)continue
    // Each side of the bridge, found without crossing the bridge itself.
    const reach=(from:string)=>{
      const set=new Set([from]),queue=[from]
      while(queue.length){
        const u=queue.pop()!
        for(const {to,e:f} of links.get(u)!)if(f!==e&&!set.has(to)){set.add(to);queue.push(to)}
      }
      return set
    }
    const sideB=reach(r.b),sideA=reach(r.a)
    const count=(set:Set<string>)=>[...set].filter(id=>!all.get(id)!.bend).length
    const moveB=count(sideB)<=count(sideA)
    const fixed=moveB?a:b,moving=moveB?b:a
    const shift=scale(minus(fixed,moving),(chord-cap)/chord)
    // Every stop on the moving side, including the shape points of its runs.
    const movingEnds=moveB?sideB:sideA
    const move=new Set(movingEnds)
    runs.forEach((q,f)=>{if(f!==e&&movingEnds.has(q.a))q.inner.forEach(id=>move.add(id))})
    // Shape points along the bridge slide part of the way, by their distance from the fixed end.
    const line=moveB?r.inner:[...r.inner].reverse()
    let run=0
    const lens=line.map((id,i)=>run+=length(minus(all.get(id)!,i?all.get(line[i-1])!:fixed)))
    const total=run+(line.length?length(minus(moving,all.get(line[line.length-1])!)):0)||1
    line.forEach((id,i)=>{const s=all.get(id)!;Object.assign(s,plus(s,scale(shift,lens[i]/total)))})
    for(const id of move){const s=all.get(id)!;Object.assign(s,plus(s,shift))}
    shortened++
  }
  if(shortened){
    const carry=carrier(before,positions(p))
    for(const q of others(p))Object.assign(q,carry(q))
  }
  return shortened
}

// 4. Close empty rows and columns of a 45° layout. Between two neighboring
// stop levels, a band with nothing in it but vertical lines can be cut down to
// `keep` without changing any angle; the same holds for columns crossed only by
// horizontal lines. Cuts are whole grid steps, so stops stay on the grid.
export function closeGaps(p:Project,keep:number,grid:number){
  const all=new Map(p.stops.map(s=>[s.id,s])),segs:[XY,XY][]=[]
  for(const r of p.routes){
    const ids=path(r)
    for(let i=1;i<ids.length;i++){const a=all.get(ids[i-1]),b=all.get(ids[i]);if(a&&b&&a!==b)segs.push([a,b])}
  }
  let removed=0
  for(const ax of ['y','x'] as const){
    const other=ax==='y'?'x':'y'
    const levels=[...new Set(p.stops.map(s=>Math.round(s[ax]*100)/100))].sort((a,b)=>a-b)
    if(levels.length<2)continue
    const index=new Map(levels.map((l,i)=>[l,i])),blocked=new Int32Array(levels.length)
    const at=(n:number)=>index.get(Math.round(n*100)/100)!
    // A line that moves along the other axis while crossing a band would change angle.
    for(const [a,b] of segs){
      if(Math.abs(a[other]-b[other])<.01)continue
      const i=at(Math.min(a[ax],b[ax])),j=at(Math.max(a[ax],b[ax]))
      blocked[i]++;blocked[j]--
    }
    const cut=new Float64Array(levels.length)
    let run=0,total=0
    for(let i=0;i+1<levels.length;i++){
      run+=blocked[i]
      const gap=levels[i+1]-levels[i]
      if(run===0&&gap>keep)total+=Math.floor((gap-keep)/grid+1e-6)*grid
      cut[i+1]=total
    }
    if(!total)continue
    removed+=total
    const map=(n:number)=>{
      if(n<=levels[0])return n
      if(n>=levels[levels.length-1])return n-total
      let lo=0,hi=levels.length-1
      while(hi-lo>1){const m=(lo+hi)>>1;if(levels[m]<=n)lo=m;else hi=m}
      const t=(n-levels[lo])/(levels[hi]-levels[lo])
      return n-(cut[lo]+(cut[hi]-cut[lo])*t)
    }
    for(const q of everything(p))q[ax]=map(q[ax])
  }
  return removed
}
