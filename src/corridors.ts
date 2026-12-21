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
// Compress all modes proportionally in a shared corridor, retaining a small gap. A chosen gap (laneGap,
// a share of the corridor's average lane width) widens the corridor up to CORRIDOR_MAX; past that, lanes
// and gaps thin together, so the gap always keeps the same proportion to the lines beside it.
function packLanes(ids:string[],weights:Map<string,number>,laneGap=0){
  const n=ids.length,sum=ids.reduce((k,id)=>k+weights.get(id)!,0)
  if(laneGap&&n>1){
    const space=(n-1)*laneGap*sum/n
    const ratio=Math.min(1,Math.min(CORRIDOR_MAX,CORRIDOR+space)/(sum+space)),gap=laneGap*sum/n*ratio
    return {total:(sum+space)*ratio,gap,offsets:new Map<string,number>(),widths:new Map(ids.map(id=>[id,weights.get(id)!*ratio]))}
  }
  const gap=Math.min(.5,CORRIDOR/n*.075)
  const ratio=n===1?1:Math.min(1,(CORRIDOR-n*gap)/sum)
  return {total:sum*ratio+(ids.length-1)*gap,gap,offsets:new Map<string,number>(),
    widths:new Map(ids.map(id=>[id,weights.get(id)!*ratio]))}
}

// Split at actual overlap boundaries, including when an express skips a station.
// served: the stop positions (pointKey) at which each route calls.
// swaps: pairs of route ids (swapKey) whose lanes trade places wherever they share a bundle.
// leads: for a branch, the point on its parent just before the fork, so it leaves the band on its parent's side.
export function corridors(segments:Map<string,Segment[]>,weights:Map<string,number>,served=new Map<string,Set<string>>(),swaps=new Set<string>(),laneGap=0,leads=new Map<string,XY>()){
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
  for(const [id,list] of pieces){
    const routeRuns:Run[]=[],path:XY[]=[]
    const add=(q:XY,width:number)=>{
      let run=routeRuns.at(-1)
      const prev=path.at(-1)
      if(prev&&length(minus(q,prev))<.01)return
      if(!run||width!==run.width){
        run={points:prev?[prev]:[],width}
        routeRuns.push(run)
      }
      run.points.push(q);path.push(q)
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
          if(length(minus(miter,a))<Math.min(28,length(minus(prev.a,a))*.85,length(minus(b,a))*.85)){
            Object.assign(last,miter)
          }else add(start,width)
        }else if(length(gap)>.01){
          // Shift on the less crowded side of a merge.
          if(prev.span.ids.length<span.ids.length){
            Object.assign(last,minus(last,scale(from,Math.min(17,length(minus(prev.a,a))*.4))))
            add(start,width)
          }else{
            add(plus(start,scale(to,Math.min(17,length(minus(b,a))*.4))),prev.span.widths.get(id)!)
          }
        }
      }else add(start,width)
      add(end,width)
    }
    tracks.set(id,path);runs.set(id,taper(routeRuns))
  }
  return {tracks,runs,bands}
}

// Where a line's width changes, on entering or leaving a bundle, it narrows or widens in steps over a
// short stretch on its wider side, so the bundle's lanes keep their width and no edge jumps.
const TAPER=22,STEPS=12
function splitAt(points:XY[],t:number):[XY[],XY[]]{
  let run=0
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],len=length(minus(b,a))
    if(run+len>=t){const q=plus(a,scale(minus(b,a),(t-run)/(len||1)));return [[...points.slice(0,i),q],[q,...points.slice(i)]]}
    run+=len
  }
  return [points,[points.at(-1)!]]
}
const lengthOf=(points:XY[])=>points.reduce((k,q,i)=>i?k+length(minus(q,points[i-1])):0,0)
// The stretch split into equal pieces whose widths step from `from` toward `to`.
function steps(points:XY[],from:number,to:number):Run[]{
  const total=lengthOf(points),out:Run[]=[]
  let rest=points
  for(let j=0;j<STEPS;j++){
    const [piece,after]=j<STEPS-1?splitAt(rest,total/STEPS):[rest,[]]
    out.push({points:piece,width:from+(to-from)*(j+.5)/STEPS})
    rest=after
  }
  return out
}
export function taper(runs:Run[]):Run[]{
  if(runs.length<2)return runs
  const out:Run[]=runs.map(r=>({...r,points:[...r.points]}))
  for(let i=out.length-2;i>=0;i--){
    const a=out[i],b=out[i+1]
    if(Math.abs(a.width-b.width)<.05)continue
    const wide=a.width>b.width?a:b,len=lengthOf(wide.points),t=Math.min(TAPER,len*.45)
    if(t<.5)continue
    if(wide===a){
      const [head,tail]=splitAt(a.points,len-t)
      out.splice(i,1,{points:head,width:a.width},...steps(tail,a.width,b.width))
    }else{
      const [head,tail]=splitAt(b.points,t)
      out.splice(i+1,1,...steps(head,a.width,b.width),{points:tail,width:b.width})
    }
  }
  return out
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
