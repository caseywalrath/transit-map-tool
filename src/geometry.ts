import {corridors,pointKey,type Band,type Segment} from './corridors.ts'
import {lineColor,modeStyle,themeFor} from './styles.ts'
import {runsOn,serves,pt,plus,minus,scale,unit,length,clamp,anchorFor,type XY,type Route,type Stop,type Project,type Settings} from './model.ts'
export const coord=(p:XY)=>p.x+','+p.y
export function snap(p:XY,g:number){return g?pt(Math.round(p.x/g)*g,Math.round(p.y/g)*g):p}
export function elbow(a:XY,b:XY,reverse=false){
  const {x,y}=minus(b,a)
  const m=Math.min(Math.abs(x),Math.abs(y))
  if(m<.01||Math.abs(Math.abs(x)-Math.abs(y))<.01)return []
  const d=pt(Math.sign(x)*m,Math.sign(y)*m)
  return [reverse?minus(b,d):plus(a,d)]
}
export function rounded(points:XY[],radius=18){
  if(!points.length)return ''
  let d='M'+coord(points[0])
  for(let i=1;i<points.length-1;i++){
    const p=points[i],a=minus(points[i-1],p),b=minus(points[i+1],p)
    const rad=Math.min(radius,length(a)/2,length(b)/2)
    d+='L'+coord(plus(p,scale(unit(a),rad)))+'Q'+coord(p)+' '+coord(plus(p,scale(unit(b),rad)))
  }
  return d+'L'+coord(points[points.length-1])
}
export function nearest(p:XY,a:XY,b:XY){
  const d=minus(b,a),v=minus(p,a)
  const t=clamp((v.x*d.x+v.y*d.y)/(d.x*d.x+d.y*d.y||1),0,1)
  return plus(a,scale(d,t))
}
// A loop runs from its last stop back to the first. The closing edge inserts at the end.
export const isLoop=(r:Route)=>!!r.loop&&r.stops.length>2&&r.stops[0]!==r.stops.at(-1)
export const path=(r:Route)=>isLoop(r)?[...r.stops,r.stops[0]]:r.stops
export function layout(p:Project,v:Settings){
  const single=v.view==='route',straight=single&&v.layout!=='drawn'
  let routes=p.routes.filter(r=>single?r.id===v.routeId:r.visible&&runsOn(r,v.serviceDay))
  const all=new Map(p.stops.map(s=>[s.id,s]))
  // A circular line visits its first station twice in a linear diagram.
  if(straight)routes=routes.map(r=>{
    const used=new Set<string>()
    const ids=path(r).filter(id=>serves(r,all.get(id)!)).map((id,i)=>{
      if(!used.has(id)){used.add(id);return id}
      const visit=id+'-visit-'+i
      all.set(visit,{...all.get(id)!,id:visit})
      return visit
    })
    return {...r,stops:ids}
  })
  const stops=new Map<string,Stop>(),counts=new Map<string,number>()
  const segments=new Map<string,Segment[]>(),groups=new Map<string,Segment[]>()
  const service=new Map<string,Set<string>>(),passes=new Set<string>(),calls=new Map<string,Set<string>>()
  const project=(pos:XY)=>single?pt(pos.x*v.sx,pos.y*v.sy):pt(pos.x,pos.y)
  const dot=(a:XY,b:XY)=>a.x*b.x+a.y*b.y
  for(const r of routes){
    const edges:Segment[]=[]
    const visited=new Set<string>()
    let prev:XY|undefined,n=0
    ;(straight?r.stops:path(r)).forEach((id,index)=>{
      const s=all.get(id)!
      if(straight&&s.bend)return
      const position=straight&&v.flipped?r.stops.length-1-n:n
      const raw=straight?(v.layout==='vertical'?pt(0,position*70):pt(position*96,0)):s
      const q=project(raw)
      const stop={...s,...q}
      if(!s.bend&&!serves(r,s))passes.add(id)
      if(!s.bend&&serves(r,s))calls.set(r.id,(calls.get(r.id)||new Set()).add(pointKey(q)))
      stops.set(id,stop)
      if(!visited.has(id)&&serves(r,s)){
        counts.set(id,(counts.get(id)||0)+1)
        if(!service.has(id))service.set(id,new Set())
        service.get(id)!.add(r.id)
      }else if(!counts.has(id))counts.set(id,0)
      visited.add(id)
      if(prev){
        const pts=[prev,...(straight?[]:elbow(prev,s)),raw].map(project)
        for(let j=1;j<pts.length;j++){
          const a=pts[j-1],b=pts[j]
          if(length(minus(a,b))<.01)continue
          const axis=unit((a.x===b.x?a.y<b.y:a.x<b.x)?minus(b,a):minus(a,b))
          const key=[axis.x,axis.y,axis.x*a.y-axis.y*a.x].map(n=>Math.round(n*10000)).join(':')
          const peers=groups.get(key)||[]
          const lo=Math.min(dot(a,axis),dot(b,axis)),hi=Math.max(dot(a,axis),dot(b,axis))
          const seg={r,index,a,b,axis,lo,hi,peers}
          peers.push(seg);groups.set(key,peers);edges.push(seg)
        }
      }
      prev=raw;n++
    })
    segments.set(r.id,edges)
  }
  const styles=new Map(routes.map(r=>[r.id,modeStyle(p,r.mode)]))
  const baseWidth=themeFor(p).width
  const weights=new Map(routes.map(r=>[r.id,baseWidth*styles.get(r.id)!.width/100]))
  const {tracks,runs,bands}=corridors(segments,weights,calls,new Set(p.laneSwaps||[]))
  if(!single){
    const attached=new Set(p.routes.flatMap(r=>r.stops))
    for(const s of p.stops)if(!attached.has(s.id)&&!s.bend)stops.set(s.id,s)
  }
  const badges=badgeLayout(stops,p.codes?routes:[],straight,bands,(p.badgeScale??100)/100)
  for(const [id,s] of stops){
    const band=bands.get(pointKey(s))
    if(band&&band.ids.some(rid=>!service.get(id)?.has(rid)))passes.add(id)
  }
  if(!straight&&p.labels)autoLabels(stops,tracks,badges.boxes)
  const colors=new Map(routes.map(r=>[r.id,lineColor(p,r)]))
  return {routes,colors,styles,stops,counts,tracks,runs,bands,service,segments,single,straight,offsets:badges.offsets,sizes:badges.sizes,passes}
}
type Rect={x:number,y:number,w:number,h:number}
export const badgeWidth=(r:Route)=>Math.max(26,12+r.code.length*9)
function badgeLayout(stops:Map<string,Stop>,routes:Route[],straight:boolean,bands:Map<string,Band>,size:number){
  type End={r:Route,end:number,a:XY,pos:XY}
  const boxes:Rect[]=[],offsets=new Map<string,XY[]>(),sizes=new Map<string,number>()
  const groups=new Map<string,End[]>()
  for(const r of routes){
    if(r.hideCode)continue
    offsets.set(r.id,[pt(),pt()])
    for(const end of [0,1]){
      const a=stops.get(end?r.stops.at(-1)!:r.stops[0])
      const b=stops.get(end?r.stops.at(-2)!:r.stops[1])
      if(!a||end&&(a.id===r.stops[0]||isLoop(r)))continue
      const delta=r.badges[end]
      const offset=!straight&&length(delta)?delta:b?scale(unit(minus(a,b)),36*Math.max(1,size)):pt(-34,0)
      const pos=plus(a,offset),key=pointKey(a)+'/'+pointKey(pos)
      if(!groups.has(key))groups.set(key,[])
      groups.get(key)!.push({r,end,a,pos})
    }
  }
  for(const group of groups.values()){
    const {a,pos}=group[0],band=bands.get(pointKey(a))
    const side=Math.abs(pos.x-a.x)>=Math.abs(pos.y-a.y)
    const factor=size*(group.length===1?1:group.length>3?.74:.86)
    const width=Math.max(...group.map(k=>badgeWidth(k.r)))*factor+3,height=26*factor+3
    if(band)group.sort((u,v)=>(band.ids.indexOf(u.r.id)-band.ids.indexOf(v.r.id))*(side?1:-Math.sign(band.axis.y)))
    const rows=Math.min(6,group.length)
    group.forEach(({r,end},i)=>{
      const row=(i%rows)-(Math.min(rows,group.length-Math.floor(i/rows)*rows)-1)/2
      const col=Math.floor(i/rows)
      const start=plus(pos,side?pt(Math.sign(pos.x-a.x)*col*width,row*height):pt(row*width,Math.sign(pos.y-a.y)*col*height))
      const w=badgeWidth(r)*factor,h=26*factor
      let at=start
      for(let n=1;n<routes.length*4&&boxes.some(q=>Math.abs(q.x+q.w/2-at.x)<(q.w+w)/2+1&&Math.abs(q.y+q.h/2-at.y)<(q.h+h)/2+1);n++){
        const step=(n%2?1:-1)*Math.ceil(n/2)
        at=plus(start,side?pt(0,step*height):pt(step*width,0))
      }
      sizes.set(r.id+':'+end,factor)
      offsets.get(r.id)![end]=minus(at,a)
      boxes.push({x:at.x-w/2,y:at.y-h/2,w,h})
    })
  }
  return {boxes,offsets,sizes}
}
// Score candidate label bounds against tracks, stops and labels already placed.
function autoLabels(stops:Map<string,Stop>,tracks:Map<string,XY[]>,taken:Rect[]){
  if(stops.size>350)return
  const lines:[XY,XY][]=[]
  for(const points of tracks.values())for(let i=1;i<points.length;i++)lines.push([points[i-1],points[i]])
  function box(s:Stop,delta:XY):Rect{
    const anchor=s.anchor||anchorFor(delta)
    const h=(s.size||14)+4,w=s.name.length*(s.size||14)*.55+6
    return {x:s.x+delta.x-(anchor==='middle'?w/2:anchor==='end'?w:0),y:s.y+delta.y-h/2,w,h}
  }
  // Move a default label out of a stack of terminal codes. Keep manual anchors.
  for(const [id,s] of stops){
    if(s.bend||s.anchor||s.auto||s.hidden)continue
    const b=box(s,s.label)
    if(taken.some(q=>q.x<b.x+b.w&&q.x+q.w>b.x&&q.y<b.y+b.h&&q.y+q.h>b.y))
      stops.set(id,{...s,auto:true})
  }
  if(![...stops.values()].some(s=>s.auto))return
  const targets=[pt(0,-23),pt(0,23),pt(17,0),pt(-17,0),pt(16,-22),pt(-16,-22),pt(16,22),pt(-16,22),pt(0,-42),pt(0,42),pt(34,0),pt(-34,0)]
  for(const s of stops.values()){
    if(s.bend)continue
    taken.push({x:s.x-12,y:s.y-12,w:24,h:24})
    if(!s.auto&&!s.hidden)taken.push(box(s,s.label))
  }
  for(const [id,s] of stops){
    if(!s.auto||s.bend||s.hidden)continue
    let best=Infinity,chosen=targets[0]
    for(const offset of targets){
      const {x,y,w,h}=box(s,offset)
      let cost=0
      for(const rect of taken)if(rect.x<x+w&&rect.x+rect.w>x&&rect.y<y+h&&rect.y+rect.h>y)cost+=5
      if(cost>=best)continue
      for(const [a,b] of lines){
        if(Math.max(a.x,b.x)<x-5||Math.min(a.x,b.x)>x+w+5||Math.max(a.y,b.y)<y-5||Math.min(a.y,b.y)>y+h+5)continue
        const pos=nearest(pt(x+w/2,y+h/2),a,b)
        if(pos.x>x-5&&pos.x<x+w+5&&pos.y>y-5&&pos.y<y+h+5)cost+=3
      }
      if(cost<best){best=cost;chosen=offset}
      if(!cost)break
    }
    stops.set(id,{...s,label:chosen});taken.push(box(s,chosen))
  }
}
export type Drawing=ReturnType<typeof layout>
export function world(lat:number,lon:number,z:number){
  const m=256*2**z
  return pt(m*(lon+180)/360,m*(1-Math.asinh(Math.tan(clamp(lat,-85,85)*Math.PI/180))/Math.PI)/2)
}
// The latitude and longitude at a world point, the inverse of world().
export function unworld(q:XY,z:number){
  const m=256*2**z
  return {lat:clamp(Math.atan(Math.sinh(Math.PI*(1-2*q.y/m)))*180/Math.PI,-85,85),lon:((q.x/m*360)%360+360)%360-180}
}
// Douglas–Peucker for a closed ring. Raises the tolerance until the ring fits in max points.
export function simplifyRing(ring:XY[],tol:number,max=240):XY[]{
  const dist=(p:XY,a:XY,b:XY)=>{
    const d=minus(b,a),l=d.x*d.x+d.y*d.y
    const t=l?clamp(((p.x-a.x)*d.x+(p.y-a.y)*d.y)/l,0,1):0
    return length(minus(p,plus(a,scale(d,t))))
  }
  const pts=ring.filter((q,i)=>i===0||length(minus(q,ring[i-1]))>0)
  if(pts.length>1&&length(minus(pts[0],pts[pts.length-1]))===0)pts.pop()
  if(pts.length<3)return []
  // Split at the point farthest from the first so both halves are open polylines.
  let far=1
  pts.forEach((q,i)=>{if(length(minus(q,pts[0]))>length(minus(pts[far],pts[0])))far=i})
  const run=(line:XY[],e:number)=>{
    const keep=new Uint8Array(line.length);keep[0]=keep[line.length-1]=1
    const stack:[number,number][]=[[0,line.length-1]]
    while(stack.length){
      const [s,t]=stack.pop()!;let best=0,at=-1
      for(let i=s+1;i<t;i++){const v=dist(line[i],line[s],line[t]);if(v>best){best=v;at=i}}
      if(at>=0&&best>e){keep[at]=1;stack.push([s,at],[at,t])}
    }
    return line.filter((_,i)=>keep[i])
  }
  for(let e=tol;;e*=1.5){
    const a=run(pts.slice(0,far+1),e),b=run([...pts.slice(far),pts[0]],e)
    const out=[...a,...b.slice(1,-1)]
    if(out.length<=max||e>1e6)return out.length>=3?out:[]
  }
}
