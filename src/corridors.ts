import {pt,plus,minus,scale,length,unit,type Route,type Branch,type XY} from './model.ts'

// leg is the lane's id: a route's main line keeps the route id, a branch is route id + '/' + branch id.
export type Segment={r:Route,leg:string,branch?:Branch,index:number,a:XY,b:XY,lo:number,hi:number,axis:XY,peers:Segment[]}
export type Band={ids:string[],axis:XY,total:number,gap:number,widths:Map<string,number>,offsets:Map<string,number>}
type Span=Band & {links:Map<Span,number>,sign:number,approach:Map<string,number>,ends:string[]}
type Piece={span:Span,a:XY,b:XY,dir:number}
export type Run={width:number,points:XY[]}
const dot=(a:XY,b:XY)=>a.x*b.x+a.y*b.y
const cross=(a:XY,b:XY)=>a.x*b.y-a.y*b.x
export const pointKey=(q:XY)=>Math.round(q.x*1000)+','+Math.round(q.y*1000)
export const normal=(q:XY)=>pt(-q.y,q.x)
export const laneOffset=(band:Band,id:string)=>band.offsets.get(id)!

// A corridor's width before lanes are thinned, and the most it may widen to make room for lane gaps.
export const CORRIDOR=22,CORRIDOR_MAX=30
// However many lines share a corridor, none is thinned below this share of its own width: past that point
// the corridor widens instead, so a line changes width by a quarter at most where it joins or leaves.
export const FLOOR=.75
// Compress all modes proportionally in a shared corridor, retaining a small gap. A chosen gap (laneGap,
// a share of the corridor's average lane width) widens the corridor up to CORRIDOR_MAX; past that, lanes
// and gaps thin together, so the gap always keeps the same proportion to the lines beside it.
function packLanes(ids:string[],weights:Map<string,number>,laneGap=0){
  const n=ids.length,sum=ids.reduce((k,id)=>k+weights.get(id)!,0)
  if(laneGap&&n>1){
    const space=(n-1)*laneGap*sum/n
    const ratio=Math.min(1,Math.max(FLOOR,Math.min(CORRIDOR_MAX,CORRIDOR+space)/(sum+space))),gap=laneGap*sum/n*ratio
    return {total:(sum+space)*ratio,gap,offsets:new Map<string,number>(),widths:new Map(ids.map(id=>[id,weights.get(id)!*ratio]))}
  }
  const gap=Math.min(.5,CORRIDOR/n*.075)
  const ratio=n===1?1:Math.min(1,Math.max(FLOOR,(CORRIDOR-n*gap)/sum))
  return {total:sum*ratio+(ids.length-1)*gap,gap,offsets:new Map<string,number>(),
    widths:new Map(ids.map(id=>[id,weights.get(id)!*ratio]))}
}

// Split at actual overlap boundaries, including when an express skips a station.
// served: the stop positions (pointKey) at which each route calls.
// swaps: pairs of route ids (swapKey) whose lanes trade places wherever they share a bundle.
// leads: for a branch, the point on its parent just before the fork, so it leaves the band on its parent's side.
export function corridors(segments:Map<string,Segment[]>,weights:Map<string,number>,served=new Map<string,Set<string>>(),swaps=new Set<string>(),laneGap=0,leads=new Map<string,XY>(),radius=0){
  const rank=new Map([...segments.keys()].map((id,i)=>[id,i]))
  const spans=new Map<string,Span>(),pieces=new Map<string,Piece[]>(),bands=new Map<string,Band>()
  const tracks=new Map<string,XY[]>(),runs=new Map<string,Run[]>()
  for(const [id,edges] of segments){
    const list:Piece[]=[]
    for(const {axis,lo,hi,peers,a,b} of edges){
      const dir=dot(a,axis)<dot(b,axis)?1:-1
      const shared=peers.filter(e=>e.hi>lo+.01&&e.lo<hi-.01)
      const cuts=[...new Set([lo,hi,...shared.flatMap(s=>[s.lo,s.hi]).filter(t=>t>lo+.01&&t<hi-.01)])].sort((a,b)=>(a-b)*dir)
      const at=(d:number)=>plus(a,scale(axis,d-dot(a,axis)))
      for(let i=1;i<cuts.length;i++){
        const start=at(cuts[i-1]),end=at(cuts[i]),mid=(cuts[i]+cuts[i-1])/2
        const key=[pointKey(start),pointKey(end)].sort().join('|')
        let span=spans.get(key)
        if(!span){
          const ids=[...new Set(shared.filter(s=>s.lo<mid&&s.hi>mid).map(s=>s.leg))]
          span={axis,ids,...packLanes(ids,weights,laneGap),sign:0,links:new Map(),approach:new Map(),ends:[pointKey(start),pointKey(end)]}
          spans.set(key,span)
        }
        const prev=list.at(-1)
        // The same route order must follow the inside of a bend even if the
        // canonical axis flips, or a second route travels in reverse.
        if(prev&&span!==prev.span&&span.ids.length>1&&prev.span.ids.length>1&&
          span.ids.some(k=>k!==id&&prev.span.ids.includes(k))){
          span.links.set(prev.span,prev.dir*dir)
          prev.span.links.set(span,prev.dir*dir)
        }
        list.push({span,a:start,b:end,dir})
        for(const point of [start,end]){
          const k=pointKey(point)
          if((bands.get(k)?.ids.length||0)<span.ids.length)bands.set(k,span)
        }
      }
    }
    pieces.set(id,list)
  }
  // Sort once per connected bundle using the side that each branch approaches
  // from. A through train or a terminating service gets a neutral score.
  for(const [id,list] of pieces)list.forEach(({a,b,span},i)=>{
    if(span.ids.length<2)return
    const before=list[i-1],after=list[i+1]
    let side=0
    if(before&&!span.links.has(before.span))side+=cross(span.axis,unit(minus(before.a,a)))
    else if(!i&&leads.has(id))side+=cross(span.axis,unit(minus(leads.get(id)!,a)))
    if(after&&!span.links.has(after.span))side+=cross(span.axis,unit(minus(after.b,b)))
    // A branch joining an already occupied track needs the outermost lane.
    if(side)span.approach.set(id,(span.approach.get(id)||0)+side*span.ids.length)
  })
  const bundles:Span[][]=[]
  for(const span of spans.values()){
    if(span.ids.length<2)continue
    if(span.sign)continue
    span.sign=1
    const queue=[span]
    bundles.push(queue)
    const scores=new Map<string,number>()
    for(const curr of queue){
      for(const [id,side] of curr.approach)scores.set(id,(scores.get(id)||0)+curr.sign*side)
      for(const [other,factor] of curr.links){
        if(!other.sign){other.sign=factor*curr.sign;queue.push(other)}
      }
    }
    const outside=skipperSides(queue,scores,served),order=new Map(rank)
    // A swapped pair trades every sort key, so both routes keep a consistent
    // side through merges and splits in the bundle.
    if(swaps.size){
      const members=[...new Set(queue.flatMap(s=>s.ids))]
      for(const key of swaps){
        const [a,b]=key.split('|')
        if(!members.includes(a)||!members.includes(b))continue
        for(const m of [scores,outside,order] as Map<string,number>[]){
          const x=m.get(a),y=m.get(b)
          if(y===undefined)m.delete(a);else m.set(a,y)
          if(x===undefined)m.delete(b);else m.set(b,x)
        }
      }
    }
    const score=(id:string)=>Math.round((scores.get(id)||0)*1000)
    for(const curr of queue){
      curr.ids.sort((a,b)=>score(a)-score(b)||(outside.get(a)||0)-(outside.get(b)||0)||(order.get(a)||0)-(order.get(b)||0))
      if(curr.sign<0)curr.ids.reverse()
    }
  }

  // One width through a bundle: every line in it is thinned as much as its most crowded stretch needs,
  // so a line keeps its width as others join and leave instead of stepping at each merge.
  for(const queue of bundles){
    let ratio=1,gap=Infinity
    for(const span of queue){
      for(const id of span.ids)ratio=Math.min(ratio,span.widths.get(id)!/weights.get(id)!)
      gap=Math.min(gap,span.gap)
    }
    for(const span of queue){
      for(const id of span.ids)span.widths.set(id,weights.get(id)!*ratio)
      span.gap=gap
      span.total=span.ids.reduce((k,id)=>k+span.widths.get(id)!,0)+(span.ids.length-1)*gap
    }
  }
  for(const span of spans.values()){
    let left=-span.total/2
    for(const id of span.ids){
      const width=span.widths.get(id)!
      span.offsets.set(id,left+width/2)
      left+=width+span.gap
    }
  }
  // Stations where this line calls and at least one other line calls too: their marks span the band.
  const callers=new Map<string,number>()
  for(const keys of served.values())for(const k of keys)callers.set(k,(callers.get(k)||0)+1)
  for(const [id,list] of pieces){
    // The drawn path, the station (if any) at each point, and each stretch's width from its corridor.
    const path:XY[]=[],keys:(string|undefined)[]=[],widths:number[]=[]
    const add=(q:XY,width:number,key?:string)=>{
      const prev=path.at(-1)
      if(prev&&length(minus(q,prev))<.01){if(key)keys[keys.length-1]=key;return}
      if(prev)widths.push(width)
      path.push(q);keys.push(key)
    }
    for(let i=0;i<list.length;i++){
      const {span,a,b}=list[i]
      const width=span.widths.get(id)!
      const shift=scale(normal(span.axis),laneOffset(span,id))
      const start=plus(a,shift),end=plus(b,shift)
      const prev=list[i-1],last=path.at(-1)
      if(prev&&last){
        const from=unit(minus(prev.b,prev.a)),to=unit(minus(b,a))
        const det=cross(from,to),gap=minus(start,last)
        if(Math.abs(det)>.001){
          // Intersect translated edges to keep curved parallel lines concentric.
          const miter=plus(last,scale(from,cross(gap,to)/det))
          if(length(minus(miter,a))<Math.min(Math.max(28,Math.max(span.total,prev.span.total)*.75),length(minus(prev.a,a))*.85,length(minus(b,a))*.85)){
            Object.assign(last,miter)
          }else add(start,width,pointKey(a))
        }else if(length(gap)>.01){
          // Shift on the less crowded side of a merge.
          if(prev.span.ids.length<span.ids.length){
            Object.assign(last,minus(last,scale(from,Math.min(17,length(minus(prev.a,a))*.4))))
            keys[keys.length-1]=undefined
            add(start,width,pointKey(a))
          }else{
            add(plus(start,scale(to,Math.min(17,length(minus(b,a))*.4))),prev.span.widths.get(id)!)
          }
        }
      }else add(start,width,pointKey(a))
      add(end,width,pointKey(b))
    }
    const mine=served.get(id),covered=(k?:string)=>!!k&&!!mine?.has(k)&&(callers.get(k)||0)>1
    tracks.set(id,path);runs.set(id,legRuns(path,keys.map(covered),widths,radius))
  }
  return {tracks,runs,bands}
}

// A line's width changes only where a reader won't see it change along a straight stretch:
// each straight leg, from one corner to the next, keeps one width, the narrowest of the corridors it runs in.
// Where two legs' widths differ the change is hidden under a station mark, spread over a short lane-shift
// diagonal, or spread around the corner's curve (a step at the corner in square-cornered styles).
const STEPS=12,UNDER_MARK=4,SHIFT_MAX=24,ARC_SAMPLES=10
const lengthOf=(points:XY[])=>points.reduce((k,q,i)=>i?k+length(minus(q,points[i-1])):0,0)
// The points of a polyline between two distances along it.
function slice(points:XY[],at:number[],from:number,to:number){
  const point=(t:number)=>{
    let i=1
    while(i<points.length-1&&at[i]<t)i++
    const a=points[i-1],b=points[i],len=at[i]-at[i-1]
    return len>1e-9?plus(a,scale(minus(b,a),(t-at[i-1])/len)):a
  }
  const out=[point(from)]
  for(let i=0;i<points.length;i++)if(at[i]>from+1e-6&&at[i]<to-1e-6)out.push(points[i])
  out.push(point(to))
  return out
}
// The stretch split into equal pieces whose widths step from `from` toward `to`.
function steps(points:XY[],at:number[],from:number,to:number,a:number,b:number):Run[]{
  const out:Run[]=[]
  for(let j=0;j<STEPS;j++)out.push({points:slice(points,at,a+(b-a)*j/STEPS,a+(b-a)*(j+1)/STEPS),width:from+(to-from)*(j+.5)/STEPS})
  return out
}
// A path's runs of one width. covered: whether a station mark spans the band at each point; widths: one per stretch.
export function legRuns(path:XY[],covered:boolean[],widths:number[],radius=0):Run[]{
  if(path.length<2)return []
  if(widths.every(w=>Math.abs(w-widths[0])<.05))return [{points:path,width:widths[0]}]
  const n=path.length,dir=(i:number)=>unit(minus(path[i+1],path[i]))
  const corner=(i:number)=>{const a=dir(i-1),b=dir(i);return Math.abs(cross(a,b))>.02||dot(a,b)<0}
  type Leg={from:number,to:number,width:number,shift?:boolean}
  const legs:Leg[]=[]
  for(let i=1,start=0;i<n;i++)if(i===n-1||corner(i)||covered[i]){
    legs.push({from:start,to:i,width:Math.min(...widths.slice(start,i))});start=i
  }
  // A short diagonal between two parallel legs, where a line moves over into its lane, carries the change itself;
  // when it ends at a station, it keeps the width of its other end and the change goes under the station's mark.
  for(let k=1;k<legs.length-1;k++){
    const leg=legs[k],before=legs[k-1],after=legs[k+1]
    const a=dir(before.to-1),b=dir(after.from)
    if(length(minus(path[leg.to],path[leg.from]))>SHIFT_MAX||Math.abs(cross(a,b))>=.02||dot(a,b)<=0||before.shift)continue
    if(covered[leg.to])leg.width=before.width
    else if(covered[leg.from])leg.width=after.width
    else leg.shift=true
  }
  // Where the change falls at a rounded corner, the corner's curve is drawn here (as the drawing would round it)
  // so the change can follow it.
  const points:XY[]=[],enter:number[]=[],leave:number[]=[]
  const differs=(k:number)=>Math.abs(legs[k].width-legs[k+1].width)>=.05
  const at:number[]=[]
  const push=(q:XY)=>{at.push(points.length?at.at(-1)!+length(minus(q,points.at(-1)!)):0);points.push(q)}
  let k=0
  for(let i=0;i<n;i++){
    while(k<legs.length-1&&legs[k].to<i)k++
    const turning=i>0&&i<n-1&&legs[k].to===i&&k<legs.length-1&&differs(k)&&!legs[k].shift&&!legs[k+1].shift&&!covered[i]&&corner(i)&&radius>0
    if(turning){
      const q=path[i],a=minus(path[i-1],q),b=minus(path[i+1],q),rad=Math.min(radius,length(a)/2,length(b)/2)
      const p0=plus(q,scale(unit(a),rad)),p2=plus(q,scale(unit(b),rad))
      for(let j=0;j<=ARC_SAMPLES;j++){
        const t=j/ARC_SAMPLES,u=1-t
        push(pt(u*u*p0.x+2*u*t*q.x+t*t*p2.x,u*u*p0.y+2*u*t*q.y+t*t*p2.y))
        if(j===0)enter[i]=at.at(-1)!
      }
      leave[i]=at.at(-1)!
    }else{push(path[i]);enter[i]=leave[i]=at.at(-1)!}
  }
  // Each change as a stretch [a, b] along the drawn points, stepping between two widths.
  const changes:{a:number,b:number,from:number,to:number}[]=[]
  for(let k=0;k<legs.length-1;k++){
    const leg=legs[k],next=legs[k+1],v=leg.to
    if(next.shift&&k+2<legs.length){
      const after=legs[k+2]
      if(Math.abs(leg.width-after.width)>=.05)changes.push({a:leave[next.from],b:enter[next.to],from:leg.width,to:after.width})
      continue
    }
    if(leg.shift||!differs(k))continue
    if(covered[v]){
      const h=Math.min(UNDER_MARK,(enter[v]-leave[leg.from])*.45,(enter[next.to]-leave[v])*.45)
      changes.push({a:enter[v]-h,b:leave[v]+h,from:leg.width,to:next.width})
    }else changes.push({a:enter[v],b:leave[v],from:leg.width,to:next.width})
  }
  // Constant stretches take their leg's width; a change of zero length is a step at its corner.
  const runs:Run[]=[]
  const emit=(run:Run)=>{
    const last=runs.at(-1)
    if(last&&Math.abs(last.width-run.width)<1e-9)last.points.push(...run.points.slice(1))
    else runs.push(run)
  }
  let pos=0,leg=0
  const widthAt=(t:number)=>{while(leg<legs.length-1&&enter[legs[leg].to]<=t)leg++;return legs[leg].width}
  for(const c of [...changes,{a:at.at(-1)!,b:at.at(-1)!,from:0,to:0}]){
    if(c.a>pos+1e-6)emit({points:slice(points,at,pos,c.a),width:widthAt((pos+c.a)/2)})
    if(c.b>c.a+1e-6)for(const r of steps(points,at,c.from,c.to,c.a,c.b))emit(r)
    pos=Math.max(pos,c.b)
  }
  return runs.length?runs:[{points:path,width:widths[0]}]
}

// Among routes that tie on approach side, a route that skips stations in the
// bundle takes an outer lane, so a station's serving lanes stay contiguous.
// The key is in the bundle's frame: negative sorts first, positive last.
function skipperSides(queue:Span[],scores:Map<string,number>,served:Map<string,Set<string>>){
  const stops=new Set<string>()
  for(const set of served.values())for(const k of set)stops.add(k)
  const skips=new Map<string,number>()
  for(const span of queue)for(const k of span.ends){
    if(!stops.has(k)||!span.ids.some(id=>served.get(id)?.has(k)))continue
    for(const id of span.ids)if(!served.get(id)?.has(k))skips.set(id,(skips.get(id)||0)+1)
  }
  const ids=[...new Set(queue.flatMap(span=>span.ids))]
  const value=(id:string)=>scores.get(id)||0
  const sides=new Map<string,number>()
  // Group the skippers by score; within a tie, the most frequent skipper goes
  // to the far edge first, alternating, unless the tie is itself at one edge.
  const groups=new Map<number,string[]>()
  for(const id of ids)if(skips.has(id)){
    const key=Math.round(value(id)*1000)
    groups.set(key,[...(groups.get(key)||[]),id])
  }
  for(const [key,list] of groups){
    const below=ids.some(id=>Math.round(value(id)*1000)<key)
    const above=ids.some(id=>Math.round(value(id)*1000)>key)
    list.sort((a,b)=>skips.get(b)!-skips.get(a)!||(a<b?-1:1))
    list.forEach((id,i)=>{
      const side=below&&!above?1:above&&!below?-1:i%2?1:-1
      sides.set(id,side*(skips.size+1-i))
    })
  }
  return sides
}

// For drawing only: corners of different routes that nearly meet, closer than `tol`, are drawn as one
// point, and a corner close to another route's line is drawn on it, so the routes share track there
// instead of overlapping a little apart. Stations never move, and a piece
// at a detached bend (apart) neither moves nor draws others to it. Points move in place; returns how far
// each moved point went, keyed by its old pointKey.
export type SnapPiece={route:string,pts:XY[],fixed:boolean[],apart?:boolean}
export function snapNear(pieces:SnapPiece[],tol:number){
  type V={at:XY,routes:Set<string>,fixed:boolean,to?:V,onto?:XY}
  const verts=new Map<string,V>()
  for(const pc of pieces)pc.pts.forEach((q,j)=>{
    const k=pointKey(q)
    let v=verts.get(k)
    if(!v){v={at:pt(q.x,q.y),routes:new Set(),fixed:false};verts.set(k,v)}
    v.routes.add(pc.route)
    if(pc.fixed[j])v.fixed=true
  })
  const cell=Math.max(tol,1),cellOf=(q:XY)=>Math.floor(q.x/cell)+','+Math.floor(q.y/cell)
  const grid=new Map<string,V[]>()
  for(const v of verts.values()){const k=cellOf(v.at);if(!grid.has(k))grid.set(k,[]);grid.get(k)!.push(v)}
  const near=(q:XY)=>{
    const cx=Math.floor(q.x/cell),cy=Math.floor(q.y/cell),out:V[]=[]
    for(let x=cx-1;x<=cx+1;x++)for(let y=cy-1;y<=cy+1;y++)out.push(...grid.get(x+','+y)||[])
    return out
  }
  const others=(v:V,routes:Set<string>)=>[...routes].some(r=>!v.routes.has(r))
  // Corner onto corner: the corner on fewer routes moves to the busier one.
  const movable=[...verts.values()].filter(v=>!v.fixed).sort((a,b)=>a.routes.size-b.routes.size)
  for(const v of movable){
    let best:V|undefined,dist=tol
    for(const c of near(v.at)){
      if(c===v||c.fixed||c.to||!others(v,c.routes))continue
      const d=length(minus(c.at,v.at))
      if(d>1e-6&&d<dist){best=c;dist=d}
    }
    if(best)v.to=best
  }
  // Corner onto line: a corner left alone near another route's line moves onto it. Lines are indexed
  // in coarser cells, by points along them, each cell also holding the lines that pass beside it.
  const lineCell=cell*4,lineKey=(x:number,y:number)=>x+','+y
  const segs=new Map<string,{a:XY,b:XY,route:string}[]>()
  for(const pc of pieces)if(!pc.apart)for(let j=1;j<pc.pts.length;j++){
    const a=pc.pts[j-1],b=pc.pts[j],seg={a,b,route:pc.route}
    const n=Math.ceil(length(minus(b,a))/(lineCell/2))
    for(let i=0;i<=n;i++){
      const q=plus(a,scale(minus(b,a),n?i/n:0)),cx=Math.floor(q.x/lineCell),cy=Math.floor(q.y/lineCell)
      for(let x=cx-1;x<=cx+1;x++)for(let y=cy-1;y<=cy+1;y++){
        const k=lineKey(x,y),list=segs.get(k)
        if(!list)segs.set(k,[seg]);else if(list.at(-1)!==seg)list.push(seg)
      }
    }
  }
  const unsnapped=movable.filter(v=>!v.to&&!v.fixed)
  for(const v of unsnapped){
    let dist=tol
    for(const s of segs.get(lineKey(Math.floor(v.at.x/lineCell),Math.floor(v.at.y/lineCell)))||[]){
      if(v.routes.has(s.route))continue
      const d=minus(s.b,s.a),len2=d.x*d.x+d.y*d.y
      if(len2<1e-9)continue
      const t=Math.max(0,Math.min(1,((v.at.x-s.a.x)*d.x+(v.at.y-s.a.y)*d.y)/len2))
      const q=plus(s.a,scale(d,t)),k=length(minus(q,v.at))
      if(k>1e-6&&k<dist){dist=k;v.onto=q}
    }
  }
  const final=(v:V):XY=>{let c=v,guard=0;while(c.to&&guard++<64)c=c.to;return c.onto||c.at}
  const moved=new Map<string,XY>()
  for(const [k,v] of verts){
    const to=final(v)
    if(length(minus(to,v.at))>1e-6)moved.set(k,to)
  }
  for(const pc of pieces)for(const q of pc.pts){const to=moved.get(pointKey(q));if(to){q.x=to.x;q.y=to.y}}
  return moved
}
