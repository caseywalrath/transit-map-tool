import {pt,plus,minus,scale,length,unit,type Route,type XY} from './model.ts'

export type Segment={r:Route,index:number,a:XY,b:XY,lo:number,hi:number,axis:XY,peers:Segment[]}
export type Band={ids:string[],axis:XY,total:number,gap:number,widths:Map<string,number>,offsets:Map<string,number>}
type Span=Band & {links:Map<Span,number>,sign:number,approach:Map<string,number>}
type Piece={span:Span,a:XY,b:XY,dir:number}
export type Run={width:number,points:XY[]}
const dot=(a:XY,b:XY)=>a.x*b.x+a.y*b.y
const cross=(a:XY,b:XY)=>a.x*b.y-a.y*b.x
export const pointKey=(q:XY)=>Math.round(q.x*1000)+','+Math.round(q.y*1000)
export const normal=(q:XY)=>pt(-q.y,q.x)
export const laneOffset=(band:Band,id:string)=>band.offsets.get(id)!

// Compress all modes proportionally in a shared corridor, retaining a small gap.
function packLanes(ids:string[],weights:Map<string,number>){
  const gap=Math.min(.5,22/ids.length*.075)
  const sum=ids.reduce((n,id)=>n+weights.get(id)!,0)
  const ratio=ids.length===1?1:Math.min(1,(22-ids.length*gap)/sum)
  return {total:sum*ratio+(ids.length-1)*gap,gap,offsets:new Map<string,number>(),
    widths:new Map(ids.map(id=>[id,weights.get(id)!*ratio]))}
}

// Split at actual overlap boundaries, including when an express skips a station.
export function corridors(segments:Map<string,Segment[]>,weights:Map<string,number>){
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
          const ids=[...new Set(shared.filter(s=>s.lo<mid&&s.hi>mid).map(s=>s.r.id))]
          span={axis,ids,...packLanes(ids,weights),sign:0,links:new Map(),approach:new Map()}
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
    if(after&&!span.links.has(after.span))side+=cross(span.axis,unit(minus(after.b,b)))
    // A branch joining an already occupied track needs the outermost lane.
    if(side)span.approach.set(id,(span.approach.get(id)||0)+side*span.ids.length)
  })
  for(const span of spans.values()){
    if(span.ids.length<2)continue
    if(span.sign)continue
    span.sign=1
    const queue=[span]
    const scores=new Map<string,number>()
    for(const curr of queue){
      for(const [id,side] of curr.approach)scores.set(id,(scores.get(id)||0)+curr.sign*side)
      for(const [other,factor] of curr.links){
        if(!other.sign){other.sign=factor*curr.sign;queue.push(other)}
      }
    }
    for(const curr of queue){
      curr.ids.sort((a,b)=>Math.round(((scores.get(a)||0)-(scores.get(b)||0))*1000))
      if(curr.sign<0)curr.ids.reverse()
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
    tracks.set(id,path);runs.set(id,routeRuns)
  }
  return {tracks,runs,bands}
}
