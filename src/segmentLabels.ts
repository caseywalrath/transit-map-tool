// Labels anchored to a stretch of route between two stops ("Every 10 min", "Fare zone 2"). They are
// placed from the drawing, so the same code serves the network view and every Route view layout.
import {pt,plus,minus,scale,length,unit,type XY,type Note,type Project,type Settings} from './model.ts'
import {edges} from './branches.ts'
import {pointKey,type Segment} from './corridors.ts'
import {type Drawing} from './geometry.ts'
import {obstacles,type Rect} from './badges.ts'

export type SegmentLabel={
  note:Note,
  pos:XY,             // the text's anchor point
  angle:number,       // degrees, never upside down
  anchor:'start'|'middle'|'end',
  side:'left'|'right',
  fits:boolean,       // false when the text is longer than its piece of line
  box:Rect,
  line:XY[],          // the stretch's centre line, from `from` to `to`
  mark?:[XY,XY],      // a dashed tick across every lane, ending at the text
}
const dot=(a:XY,b:XY)=>a.x*b.x+a.y*b.y
// The stops between two stops of a route, through the one path its tree has.
export function treePath(p:Project,routeId:string,from:string,to:string){
  const r=p.routes.find(k=>k.id===routeId)
  if(!r)return []
  const adj=new Map<string,string[]>()
  for(const [a,b] of edges(r)){adj.set(a,[...(adj.get(a)||[]),b]);adj.set(b,[...(adj.get(b)||[]),a])}
  const prev=new Map<string,string>([[from,'']]),queue=[from]
  for(const n of queue)for(const k of adj.get(n)||[])if(!prev.has(k)){prev.set(k,n);queue.push(k)}
  if(!prev.has(to))return []
  const out=[to]
  while(out[0]!==from)out.unshift(prev.get(out[0])!)
  return out
}
// The drawn pieces of a stretch, in order from `from` to `to`.
function pieces(p:Project,d:Drawing,n:Note):[XY,XY,Segment][]{
  const on=n.on!,path=treePath(p,on.route,on.from,on.to)
  const out:[XY,XY,Segment][]=[]
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i]
    for(const leg of d.legs){
      if(leg.r.id!==on.route||leg.connecting)continue
      const ia=leg.stops.indexOf(a),ib=leg.stops.indexOf(b)
      if(ia<0||ib<0||Math.abs(ia-ib)!==1)continue
      // A piece belongs to the stop it ends at; straight layouts skip bends, so a piece may end beyond b.
      const hi=Math.max(ia,ib)
      let list=(d.segments.get(leg.id)||[]).filter(s=>s.index===hi)
      if(!list.length&&d.straight){
        const next=(d.segments.get(leg.id)||[]).find(s=>s.index>hi)
        list=next&&!out.some(([,,s])=>s===next)?[next]:[]
      }
      const forward=ib>ia
      for(const s of forward?list:[...list].reverse())out.push(forward?[s.a,s.b,s]:[s.b,s.a,s])
      break
    }
  }
  return out
}
// How far the outermost lane at a point reaches from the line's centre.
function reach(d:Drawing,s:Segment,q:XY[]){
  let out=0
  for(const k of q){
    const band=d.bands.get(pointKey(k))
    if(band?.ids.includes(s.leg))out=Math.max(out,band.total/2)
  }
  return out||(d.runs.get(s.leg)?.[0]?.width||6)/2
}
export function placeSegmentLabels(p:Project,v:Settings,d:Drawing,extra:Rect[]=[]):SegmentLabel[]{
  const notes=p.notes.filter(n=>n.on)
  if(!notes.length)return []
  const {hard}=obstacles(p,v,d,extra)
  const placed:SegmentLabel[]=[]
  for(const n of notes){
    const list=pieces(p,d,n)
    if(!list.length)continue
    const lens=list.map(([a,b])=>length(minus(b,a))),total=lens.reduce((x,y)=>x+y,0)
    if(total<1)continue
    // The longest piece, or the one holding the point the label was dragged to.
    let k=lens.indexOf(Math.max(...lens)),along=lens[k]/2
    if(n.on!.t!==undefined){
      let left=n.on!.t*total
      k=0
      while(k<list.length-1&&left>lens[k]){left-=lens[k];k++}
      along=Math.min(left,lens[k])
    }
    const [a,b,seg]=list[k],dir=unit(minus(b,a))
    const centre=plus(a,scale(dir,along))
    const size=n.size,w=n.text.length*size*.55+4,h=size+2
    const gap=reach(d,seg,[a,b])+5
    const horizontal=Math.abs(dir.y)<.01,vertical=Math.abs(dir.x)<.01
    // Left and right as seen travelling from `from` to `to`.
    const leftNormal=pt(dir.y,-dir.x)
    const shape=(side:'left'|'right')=>{
      const nrm=side==='left'?leftNormal:scale(leftNormal,-1)
      let pos:XY,angle=0,anchor:SegmentLabel['anchor']='middle',box:Rect
      if(horizontal){
        pos=plus(centre,scale(nrm,gap+h/2));box={x:pos.x-w/2,y:pos.y-h/2,w,h}
      }else if(vertical){
        pos=plus(centre,scale(nrm,gap));anchor=nrm.x>0?'start':'end'
        box={x:anchor==='start'?pos.x:pos.x-w,y:pos.y-h/2,w,h}
      }else{
        angle=Math.atan2(dir.y,dir.x)*180/Math.PI
        if(angle>90)angle-=180
        if(angle<=-90)angle+=180
        pos=plus(centre,scale(nrm,gap+h/2))
        const r=Math.abs(Math.cos(angle*Math.PI/180))*w/2+h/2,q=Math.abs(Math.sin(angle*Math.PI/180))*w/2+h/2
        box={x:pos.x-r,y:pos.y-q,w:2*r,h:2*q}
      }
      return {pos,angle,anchor,box}
    }
    const cost=(box:Rect)=>{
      let c=0
      hard.some(box,()=>{c+=5;return false})
      for(const o of placed)if(o.box.x<box.x+box.w&&o.box.x+o.box.w>box.x&&o.box.y<box.y+box.h&&o.box.y+o.box.h>box.y)c+=8
      return c
    }
    // Two labels on one stretch take opposite sides.
    const shared=placed.find(o=>o.note.on!.route===n.on!.route&&o.note.on!.from===n.on!.from&&o.note.on!.to===n.on!.to)
    let side=n.on!.side
    if(!side){
      const l=shape('left'),r=shape('right')
      side=shared?(shared.side==='left'?'right':'left'):cost(r.box)<cost(l.box)?'right':'left'
      if(!shared&&cost(r.box)===cost(l.box))side=horizontal?(leftNormal.y<0?'left':'right'):vertical?(leftNormal.x>0?'left':'right'):'left'
    }
    const s=shape(side)
    // Stops at both ends keep their clearance.
    const room=lens[k]-12
    const fits=(horizontal||!vertical?w:h)<=room
    const across=side==='left'?leftNormal:scale(leftNormal,-1)
    const mark:[XY,XY]|undefined=n.on!.mark?[plus(centre,scale(across,-gap)),plus(centre,scale(across,gap))]:undefined
    placed.push({note:n,...s,side,fits,line:list.flatMap(([x,y],i)=>i?[y]:[x,y]),mark})
  }
  return placed
}
// Dragging a label: the point along the stretch nearest the pointer, and the side it is on.
export function dragAlong(p:Project,d:Drawing,n:Note,q:XY){
  const list=pieces(p,d,n)
  const lens=list.map(([a,b])=>length(minus(b,a))),total=lens.reduce((x,y)=>x+y,0)
  if(!list.length||total<1)return
  let best=Infinity,t=.5,side:'left'|'right'='left',dist=Infinity,walked=0
  list.forEach(([a,b],i)=>{
    const ab=minus(b,a),f=Math.max(0,Math.min(1,dot(minus(q,a),ab)/(dot(ab,ab)||1)))
    const at=plus(a,scale(ab,f)),gap=length(minus(q,at))
    if(gap<best){
      best=gap;dist=gap;t=(walked+f*lens[i])/total
      side=ab.x*(q.y-a.y)-ab.y*(q.x-a.x)<0?'left':'right'
    }
    walked+=lens[i]
  })
  return {t:Math.round(t*1000)/1000,side,dist}
}
