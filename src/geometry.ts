import {corridors,pointKey,snapNear,joinClose,CORRIDOR,CORRIDOR_MAX,type Segment,type Run,type SnapPiece} from './corridors.ts'
import {isLoop,allStops,visibleLegs,capOf} from './branches.ts'
import {diagram,drawnArrows,bendsBetween} from './diagram.ts'
import {badgeKind,lineColor,modeStyle,themeFor} from './styles.ts'
import {runsOn,serves,pt,plus,minus,scale,unit,length,clamp,anchorFor,viewSettings,type XY,type Route,type Branch,type Stop,type Project,type Settings,laneGaps} from './model.ts'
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
export {isLoop,path} from './branches.ts'
// The line drawn for one leg of a route (its main line or a branch, see branches.ts), or for a connecting
// route drawn into Route view. id is the leg id; route is the route it belongs to.
export type DrawnLeg={id:string,r:Route,branch?:Branch,stops:string[],arrow?:boolean,connecting?:boolean,
  // The diagram nodes a connecting route's loop runs through between two stops, keyed "from|to".
  via?:Map<string,string[]>}
// An arrowhead at the end of a leg: the line runs from the end of its track to the tip.
export type ArrowCap={id:string,from:XY,tip:XY,dir:XY,width:number}
// How a stop's label sits in a horizontal or vertical diagram.
export type LabelSpot={delta:XY,anchor:'start'|'middle'|'end',rotate:number}
export const ARROW_HEAD=2.2
export function layout(p:Project,view:Settings){
  const v=viewSettings(p,view)
  const single=v.view==='route'
  const routes=single?[v.routeId,...(v.routeIds||[])].map(id=>p.routes.find(r=>r.id===id)).filter((r):r is Route=>!!r):
    p.routes.filter(r=>r.visible&&runsOn(r,v.serviceDay))
  const all=new Map(p.stops.map(s=>[s.id,s]))
  let straight=single&&v.layout!=='drawn',fallback:string|undefined
  const made=straight?diagram(p,v,routes,all):undefined
  const plan=made&&'fallback' in made?undefined:made
  if(made&&'fallback' in made){fallback=made.fallback;straight=false}
  if(plan)for(const [id,s] of plan.extra)all.set(id,s)
  const legs:DrawnLeg[]=[]
  for(const r of routes)for(const l of visibleLegs(r,v.serviceDay)){
    const stops=plan?plan.legStops.get(l.id):l.stops
    if(stops)legs.push({id:l.id,r,branch:l.branch,stops})
  }
  const extras=plan||(single?drawnArrows(p,v,routes,all):undefined)
  if(extras){legs.push(...extras.connecting);for(const [id,s] of extras.extra)all.set(id,s)}
  const stops=new Map<string,Stop>(),counts=new Map<string,number>()
  const segments=new Map<string,Segment[]>(),groups=new Map<string,Segment[]>()
  const service=new Map<string,Set<string>>(),passes=new Set<string>(),calls=new Map<string,Set<string>>()
  const project=(pos:XY)=>single?pt(pos.x*v.sx,pos.y*v.sy):pt(pos.x,pos.y)
  const dot=(a:XY,b:XY)=>a.x*b.x+a.y*b.y
  const visited=new Map<string,Set<string>>()
  // Each stretch's drawn points, kept until near-meeting corners have snapped together.
  const pieces:(SnapPiece&{leg:DrawnLeg,lane:string,index:number})[]=[]
  for(const leg of legs){
    const r=leg.r,edges:Segment[]=[]
    let prevBend=false,prevApart=false
    const seen=visited.get(r.id)||new Set<string>()
    visited.set(r.id,seen)
    let prev:XY|undefined,prevId=''
    leg.stops.forEach((id,index)=>{
      const found=all.get(id)!
      // A stop hidden in Route view stays on the drawn line as a plain point.
      const s=single&&v.hiddenStops?.includes(id)||leg.arrow&&index>0?{...found,bend:true}:found
      if(straight&&s.bend&&!leg.arrow&&!plan?.junctions.has(id))return
      const raw=plan?plan.pos.get(id)!:s
      const q=project(raw)
      const stop={...s,...q}
      const tip=leg.arrow&&index>0
      if(!tip&&!s.bend&&!serves(r,s))passes.add(id)
      if(!tip&&!s.bend&&serves(r,s))calls.set(leg.id,(calls.get(leg.id)||new Set()).add(pointKey(q)))
      if(!tip&&(!leg.connecting||!stops.has(id)))stops.set(id,stop)
      if(tip){/* An arrow's tip is not a stop. */}
      else if(leg.connecting){if(!counts.has(id))counts.set(id,0)}
      else if(!seen.has(id)&&serves(r,s)){
        counts.set(id,(counts.get(id)||0)+1)
        if(!service.has(id))service.set(id,new Set())
        service.get(id)!.add(r.id).add(leg.id)
      }else{
        if(!counts.has(id))counts.set(id,0)
        if(serves(r,s))service.get(id)?.add(leg.id)
      }
      if(!leg.connecting&&!tip)seen.add(id)
      if(leg.connecting&&!tip&&serves(r,s)){
        if(!service.has(id))service.set(id,new Set())
        service.get(id)!.add(leg.id)
      }
      if(prev){
        // A shaped diagram's stretch runs through its bends.
        const corners=plan&&!tip?(leg.via?.get(prevId+'|'+id)||bendsBetween(plan,prevId,id)).map(k=>plan.pos.get(k)!):[]
        const pts=[prev,...(straight||tip?corners:elbow(prev,s)),raw].map(project)
        // Stations and arrow tips stay put; bends and the corners between stops may snap.
        const apart=!!(s.bend&&s.apart||prevApart)
        const own=(j:number)=>apart&&(j>0||prevApart)&&(j<pts.length-1||!!s.apart)
        pieces.push({leg,lane:leg.id,index,route:r.id,pts,apart,fixed:pts.map((_,j)=>own(j)||!!leg.arrow||!!leg.connecting||j===0&&!prevBend||j===pts.length-1&&!s.bend)})
      }
      prev=raw;prevId=id;prevBend=!!s.bend;prevApart=!!s.bend&&!!s.apart
    })
    segments.set(leg.id,edges)
  }
  // On the network map, corners of different routes that nearly meet are drawn as one.
  const styles=new Map(legs.map(l=>{const m=modeStyle(p,l.r.mode);return [l.id,{...m,pattern:l.branch?.pattern??l.r.pattern??m.pattern}]}))
  const baseWidth=themeFor(p).width
  const weights=new Map(legs.map(l=>[l.id,baseWidth*styles.get(l.id)!.width/100]))
  // Lines too close for their lanes to fit side by side share one corridor.
  const spread=1+laneGaps[p.laneGap??0]
  const joined=straight||single?new Map<string,XY>():joinClose(pieces,id=>weights.get(id)!*spread,p.laneGap?CORRIDOR_MAX:CORRIDOR)
  const snapped=straight||single?new Map<string,XY>():snapNear(pieces,CORRIDOR/2)
  for(const [id,s] of stops)if(s.bend){const near=joined.get(pointKey(s)),to=snapped.get(pointKey(near||s))||near;if(to)stops.set(id,{...s,...to})}
  for(const {leg,index,pts} of pieces){
    const edges=segments.get(leg.id)!
    for(let j=1;j<pts.length;j++){
      const a=pts[j-1],b=pts[j]
      if(length(minus(a,b))<.01)continue
      const axis=unit((a.x===b.x?a.y<b.y:a.x<b.x)?minus(b,a):minus(a,b))
      const key=[axis.x,axis.y,axis.x*a.y-axis.y*a.x].map(n=>Math.round(n*10000)).join(':')
      const peers=groups.get(key)||[]
      const lo=Math.min(dot(a,axis),dot(b,axis)),hi=Math.max(dot(a,axis),dot(b,axis))
      const seg={r:leg.r,leg:leg.id,branch:leg.branch,index,a,b,axis,lo,hi,peers}
      peers.push(seg);groups.set(key,peers);edges.push(seg)
    }
  }
  // A branch carries on from the side of the band its parent was on.
  const leads=new Map<string,XY>()
  for(const l of legs){
    if(!l.branch)continue
    const parent=legs.find(k=>k.r===l.r&&(k.branch?.id===l.branch!.parent||!k.branch&&!l.branch!.parent))
    const at=parent?.stops.indexOf(l.stops[0])??-1
    const before=at>0?stops.get(parent!.stops[at-1])||all.get(parent!.stops[at-1]):undefined
    if(before)leads.set(l.id,project(plan?plan.pos.get(parent!.stops[at-1])||before:before))
  }
  const {tracks,runs,bands}=corridors(segments,weights,calls,new Set(p.laneSwaps||[]),laneGaps[p.laneGap??0],leads,themeFor(p).radius)
  if(!single){
    const attached=new Set(p.routes.flatMap(r=>allStops(r)))
    for(const s of p.stops)if(!attached.has(s.id)&&!s.bend)stops.set(s.id,s)
  }
  for(const [id,s] of stops){
    const band=bands.get(pointKey(s))
    if(band&&band.ids.some(rid=>!service.get(id)?.has(rid)))passes.add(id)
  }
  if(!straight&&p.labels)autoLabels(stops,tracks,[])
  const colors=new Map(legs.map(l=>[l.id,lineColor(p,l.r)]))
  const caps=arrowCaps(p,v,legs,tracks,runs,all,straight)
  return {routes,legs,colors,styles,stops,counts,tracks,runs,bands,service,segments,single,straight,passes,caps,plan,fallback,view:v,
    labelSpots:plan?.labels||new Map<string,LabelSpot>()}
}
// Where each arrowhead goes: past the end stop by a little, or on the end point when the line ends on a bend.
function arrowCaps(p:Project,v:Settings,legs:DrawnLeg[],tracks:Map<string,XY[]>,runs:Map<string,Run[]>,all:Map<string,Stop>,straight:boolean){
  const out:ArrowCap[]=[]
  for(const l of legs){
    const track=tracks.get(l.id)||[],list=runs.get(l.id)||[]
    if(track.length<2||l.connecting&&!l.arrow||isLoop(l.r)&&!l.branch)continue
    const children=(l.r.branches||[]).filter(b=>(b.parent||'')===(l.branch?.id||''))
    const ends:('start'|'end')[]=[]
    if(l.arrow)ends.push('end')
    else{
      if(!l.branch&&capOf(l.r,'start')==='arrow')ends.push('start')
      if(capOf(l.r,'end',l.branch)==='arrow'&&!children.some(b=>b.from===l.stops.at(-1)))ends.push('end')
    }
    for(const end of ends){
      const from=end==='end'?track.at(-1)!:track[0],next=end==='end'?track.at(-2)!:track[1]
      const width=(end==='end'?list.at(-1):list[0])?.width||4
      const dir=unit(minus(from,next)),head=width*ARROW_HEAD
      const last=all.get(end==='end'?l.stops.at(-1)!:l.stops[0])
      const reach=l.arrow?0:straight?(v.layout==='vertical'?35*v.sy:48*v.sx):last?.bend?0:Math.max(.75*p.grid,head+12)
      out.push({id:l.id,from,tip:plus(from,scale(dir,reach||head*.5)),dir,width})
    }
  }
  return out
}
type Rect={x:number,y:number,w:number,h:number}
// A lined badge needs room for its inner line.
export const badgeWidth=(p:Project,r:Route)=>Math.max(26,12+r.code.length*9)+(badgeKind(p,r.mode)==='Lined'?8:0)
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
  // Move a default label out of anything already taken. Keep manual anchors.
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
