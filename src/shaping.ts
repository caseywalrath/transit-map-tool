// Shaping a horizontal or vertical Route view: turning a stretch or an arrow in 45° steps and
// changing its length in grid steps, by dragging, from the context menu or with the arrow keys.
import {DIRS,type Plan} from './diagram.ts'
import {pt,clamp,updateRouteView,type XY,type Turn,type Project,type Settings} from './model.ts'
import {type Drawing} from './geometry.ts'

export type ShapeTarget={kind:'stop'|'arrow',key:string,pivot:XY,base:number,turn:number,len:number,saved:boolean,limit:number}
const mod8=(n:number)=>((n%8)+8)%8
// Turns run −4..3 from the base. A stretch may turn up to 90° either way; one that turns off a line
// that carries on, and an arrow, up to 135°, so only straight back along the line is out of reach.
const relative=(dir:number,base:number)=>mod8(dir-base+4)-4

// Map coordinates of a diagram node.
function mapPos(plan:Plan,v:Settings,id:string){const q=plan.pos.get(id);return q&&pt(q.x*v.sx,q.y*v.sy)}
// A map offset as diagram steps, with a flip undone, so turns keep their meaning in a flipped view.
function steps(plan:Plan,v:Settings,q:XY){
  let x=q.x/v.sx/plan.unit,y=q.y/v.sy/plan.unit
  if(plan.flipped){if(v.layout==='vertical')y=-y;else x=-x}
  return pt(x,y)
}
// What a target on the map shapes, if anything: a stop with a stretch, or an arrow.
export function shapeTarget(d:Drawing,v:Settings,t:{kind:string,id:string}|undefined):ShapeTarget|undefined{
  const plan=d.plan
  if(!t||!plan||!d.single||!d.straight)return
  if(t.kind==='stop'||t.kind==='label'){
    const s=plan.stretches.get(t.id),pivot=s&&mapPos(plan,v,s.parent)
    if(!s||!pivot)return
    return {kind:'stop',key:t.id,pivot,base:s.base,turn:s.turn,len:s.len,saved:s.saved,limit:s.off?3:2}
  }
  if(t.kind==='arrow'){
    const a=plan.arrows.find(k=>k.key===t.id),pivot=a&&mapPos(plan,v,a.at)
    if(!a||!pivot)return
    return {kind:'arrow',key:a.key,pivot,base:a.base,turn:relative(a.dir,a.base),len:a.len,saved:a.saved,limit:3}
  }
}
// The turn and length for a pointer at q: the angle from the pivot snaps to 45°, the distance
// along that direction to whole steps.
export function shapeAt(d:Drawing,v:Settings,s:ShapeTarget,q:XY):Turn|undefined{
  const plan=d.plan!
  const delta=steps(plan,v,pt(q.x-s.pivot.x,q.y-s.pivot.y))
  if(Math.hypot(delta.x,delta.y)<.35)return
  const limit=s.limit
  const turn=clamp(relative(Math.round(Math.atan2(delta.y,delta.x)/(Math.PI/4)),s.base),-limit,limit)
  const u=DIRS[mod8(s.base+turn)]
  const len=Math.round(clamp((delta.x*u.x+delta.y*u.y)/(u.x*u.x+u.y*u.y),1,8))
  return {turn,len}
}
// Turn left or right, or grow or shrink, one step. Left and right are as seen on the map.
export function nudge(v:Settings,s:ShapeTarget,change:'left'|'right'|'longer'|'shorter'):Turn{
  const limit=s.limit
  const way=(change==='right'?1:change==='left'?-1:0)*(v.flipped?-1:1)
  return {turn:clamp(s.turn+way,-limit,limit),len:clamp(s.len+(change==='longer'?1:change==='shorter'?-1:0),1,8)}
}
// Saves a turn in the route's setup.
export function setShape(p:Project,v:Settings,s:ShapeTarget,turn:Turn|undefined){
  const field=s.kind==='stop'?'shape':'arrowShapes'
  const next={...(v[field]||{})}
  if(turn)next[s.key]=turn;else delete next[s.key]
  updateRouteView(p,v,{[field]:next})
}
// Straighten here: the stretch and everything beyond it return to their usual shape.
export function straightenFrom(p:Project,v:Settings,d:Drawing,s:ShapeTarget){
  if(s.kind==='arrow'){setShape(p,v,s,undefined);return}
  const plan=d.plan!,beyond=new Set([s.key])
  for(let grew=true;grew;){
    grew=false
    for(const [n,k] of plan.stretches)if(!beyond.has(n)&&beyond.has(k.parent)){beyond.add(n);grew=true}
  }
  const shape={...(v.shape||{})},arrowShapes={...(v.arrowShapes||{})}
  for(const n of beyond)delete shape[n]
  for(const a of plan.arrows)if(beyond.has(a.at))delete arrowShapes[a.key]
  updateRouteView(p,v,{shape,arrowShapes})
}
// The stop at the end of a stretch, or the route an arrow stands for.
export function shapeName(p:Project,s:ShapeTarget){
  if(s.kind==='arrow')return (p.routes.find(r=>r.id===s.key.split('@')[0])?.name||'Route')+' arrow'
  return p.stops.find(k=>k.id===s.key.split('-visit-')[0])?.name||'Stop'
}
// "90° · 3 steps", for the bar while dragging.
export function describe(t:Turn){
  return `${Math.abs(t.turn)*45}° · ${t.len} step${t.len===1?'':'s'}`
}
