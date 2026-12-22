// Shaping a horizontal or vertical Route view: turning a stretch, a bend or an arrow in 45° steps and
// changing its length in grid steps, by dragging, from the context menu or with the arrow keys.
import {DIRS,bendNode,parseBend,type Plan,type Stretch} from './diagram.ts'
import {MAX_OUT,USUAL_OUT} from './detours.ts'
import {pt,clamp,maxBends,updateRouteView,type XY,type Turn,type Project,type Settings} from './model.ts'
import {type Drawing} from './geometry.ts'

type Piece={turn:number,len:number}
// What a drag or a menu turns: one piece of a stretch (the last for a stop, the one ending at a bend for a
// bend) or an arrow. Turning the piece before a bend turns the next piece back by as much, so the line
// beyond keeps its direction and only shifts: a jog. Turning a stop's piece turns everything beyond it.
export type ShapeTarget={kind:'stop'|'arrow'|'bend'|'detour',key:string,stop:string,piece:number,pieces:Piece[],
  pivot:XY,base:number,turn:number,len:number,saved:boolean,min:number,max:number,
  // For a connecting route's loop, whose len is signed steps off the line: the way it is measured.
  side?:XY,auto?:number}
const mod8=(n:number)=>((n%8)+8)%8
// Turns run −4..3 from the base. A stretch may turn up to 90° either way; one that turns off a line
// that carries on, up to 135°, so only straight back along the line is out of reach. An arrow turns all
// the way round: straight back (−4), it runs beside the line.
// A piece after a bend turns up to 90°.
const relative=(dir:number,base:number)=>mod8(dir-base+4)-4

// Map coordinates of a diagram node.
function mapPos(plan:Plan,v:Settings,id:string){const q=plan.pos.get(id);return q&&pt(q.x*v.sx,q.y*v.sy)}
// A map offset as diagram steps, with a flip undone, so turns keep their meaning in a flipped view.
function steps(plan:Plan,v:Settings,q:XY){
  let x=q.x/v.sx/plan.unit,y=q.y/v.sy/plan.unit
  if(plan.flipped){if(v.layout==='vertical')y=-y;else x=-x}
  return pt(x,y)
}
// A stretch's pieces as saved: each turn relative to the piece before it.
function piecesOf(s:Stretch):Piece[]{
  return s.pieces.map((q,k)=>({turn:k?relative(q.dir,s.pieces[k-1].dir):s.turn,len:q.len}))
}
// The node a piece starts from.
const startOf=(n:string,s:Stretch,i:number)=>i?bendNode(n,i):s.parent
// A piece of a stretch as a target.
function pieceTarget(plan:Plan,v:Settings,kind:'stop'|'bend',key:string,n:string,i:number):ShapeTarget|undefined{
  const s=plan.stretches.get(n),pivot=s&&mapPos(plan,v,startOf(n,s,i))
  if(!s||!pivot||i<0||i>=s.pieces.length)return
  const pieces=piecesOf(s),limit=i?2:s.off?3:2
  let min=-limit,max=limit
  // A jog turns the next piece back, which turns no more than 90° either way.
  if(kind==='bend'){const sum=pieces[i].turn+pieces[i+1].turn;min=Math.max(min,sum-2);max=Math.min(max,sum+2)}
  return {kind,key,stop:n,piece:i,pieces,pivot,base:i?s.pieces[i-1].dir:s.base,turn:pieces[i].turn,len:pieces[i].len,saved:s.saved,min,max}
}
// What a target on the map shapes, if anything: a stop with a stretch, a bend, or an arrow.
export function shapeTarget(d:Drawing,v:Settings,t:{kind:string,id:string}|undefined):ShapeTarget|undefined{
  const plan=d.plan
  if(!t||!plan||!d.single||!d.straight)return
  if(t.kind==='stop'||t.kind==='label'){
    const s=plan.stretches.get(t.id)
    return s&&pieceTarget(plan,v,'stop',t.id,t.id,s.pieces.length-1)
  }
  if(t.kind==='dbend'){
    const b=parseBend(t.id)
    return b&&pieceTarget(plan,v,'bend',t.id,b.stop,b.k-1)
  }
  if(t.kind==='detour'){
    const k=plan.detours.find(q=>q.key===t.id),pivot=k&&mapPos(plan,v,k.mid)
    if(!k||!pivot)return
    return {kind:'detour',key:k.key,stop:k.a,piece:0,pieces:[],pivot,base:0,turn:0,len:k.out,saved:k.saved,min:0,max:0,side:k.side,auto:k.auto}
  }
  if(t.kind==='arrow'){
    const a=plan.arrows.find(k=>k.key===t.id),pivot=a&&mapPos(plan,v,a.at)
    if(!a||!pivot)return
    const turn=relative(a.dir,a.base)
    return {kind:'arrow',key:a.key,stop:a.at,piece:0,pieces:[{turn,len:a.len}],pivot,base:a.base,turn,len:a.len,saved:a.saved,min:-4,max:3}
  }
}
// The turn and length for a pointer at q: the angle from the pivot snaps to 45°, the distance
// along that direction to whole steps.
export function shapeAt(d:Drawing,v:Settings,s:ShapeTarget,q:XY):Turn|undefined{
  const plan=d.plan!
  const delta=steps(plan,v,pt(q.x-s.pivot.x,q.y-s.pivot.y))
  if(s.side)return {turn:0,len:Math.round(clamp(delta.x*s.side.x+delta.y*s.side.y,-MAX_OUT,MAX_OUT))}
  if(Math.hypot(delta.x,delta.y)<.35)return
  const turn=clamp(relative(Math.round(Math.atan2(delta.y,delta.x)/(Math.PI/4)),s.base),s.min,s.max)
  const u=DIRS[mod8(s.base+turn)]
  const len=Math.round(clamp((delta.x*u.x+delta.y*u.y)/(u.x*u.x+u.y*u.y),1,8))
  return {turn,len}
}
// Turn left or right, or grow or shrink, one step. Left and right are as seen on the map.
export function nudge(v:Settings,s:ShapeTarget,change:'left'|'right'|'longer'|'shorter'):Turn{
  // A loop moves across the line, or further from and nearer to it.
  if(s.kind==='detour'){
    const by=change==='right'?1:change==='left'?-1:(change==='longer'?1:-1)*(Math.sign(s.len)||Math.sign(s.auto||1))
    return {turn:0,len:clamp(change==='shorter'&&!s.len?0:s.len+by,-MAX_OUT,MAX_OUT)}
  }
  const way=(change==='right'?1:change==='left'?-1:0)*(v.flipped?-1:1)
  // An arrow goes on round past straight back.
  const turn=s.kind==='arrow'?relative(s.turn+way,0):clamp(s.turn+way,s.min,s.max)
  return {turn,len:clamp(s.len+(change==='longer'?1:change==='shorter'?-1:0),1,8)}
}
// Writes a stretch's pieces back as its saved turn.
function savePieces(p:Project,v:Settings,n:string,list:Piece[]){
  const entry:Turn={turn:list[0].turn,len:list[0].len}
  if(list.length>1)entry.bends=list.slice(1).map(k=>({turn:k.turn,len:k.len}))
  updateRouteView(p,v,{shape:{...(v.shape||{}),[n]:entry}})
}
// Saves a turn in the route's setup.
export function setShape(p:Project,v:Settings,s:ShapeTarget,turn:Turn|undefined){
  if(s.kind==='detour'){
    const next={...(v.detours||{})}
    if(turn)next[s.key]=turn.len||0;else delete next[s.key]
    updateRouteView(p,v,{detours:Object.keys(next).length?next:undefined})
    return
  }
  if(s.kind==='arrow'||!turn){
    const field=s.kind==='arrow'?'arrowShapes':'shape'
    const next={...(v[field]||{})}
    if(turn)next[s.key]=turn;else delete next[s.key]
    updateRouteView(p,v,{[field]:next})
    return
  }
  const list=s.pieces.map(k=>({...k})),i=s.piece
  const delta=turn.turn-list[i].turn
  list[i]={turn:turn.turn,len:turn.len}
  if(s.kind==='bend')list[i+1].turn-=delta
  savePieces(p,v,s.stop,list)
}
// The place on a stretch nearest q where a bend could go: the piece, and the whole step along it.
export function bendAt(d:Drawing,v:Settings,q:XY){
  const plan=d.plan
  if(!plan||!d.single||!d.straight)return
  let best:{stop:string,piece:number,at:number,dist:number}|undefined
  for(const [n,s] of plan.stretches)s.pieces.forEach((piece,i)=>{
    const a=mapPos(plan,v,startOf(n,s,i)),b=mapPos(plan,v,i<s.pieces.length-1?bendNode(n,i+1):n)
    if(!a||!b)return
    const ab=pt(b.x-a.x,b.y-a.y),l2=ab.x*ab.x+ab.y*ab.y
    const t=l2?clamp(((q.x-a.x)*ab.x+(q.y-a.y)*ab.y)/l2,0,1):0
    const dist=Math.hypot(a.x+ab.x*t-q.x,a.y+ab.y*t-q.y)
    if(!best||dist<best.dist)best={stop:n,piece:i,at:Math.round(t*piece.len),dist}
  })
  return best
}
// Whether a bend fits at a spot: the piece is longer than one step and the stretch has room for another.
export function canBend(d:Drawing,spot:{stop:string,piece:number}|undefined){
  const s=spot&&d.plan?.stretches.get(spot.stop)
  return !!s&&s.pieces.length<=maxBends&&(s.pieces[spot!.piece]?.len||0)>=2
}
// A new bend splits a piece at a whole step, so nothing moves until it is dragged. Returns its node id.
export function addBend(p:Project,v:Settings,d:Drawing,spot:{stop:string,piece:number,at:number}){
  const s=d.plan?.stretches.get(spot.stop)
  if(!s||!canBend(d,spot))return
  const list=piecesOf(s),piece=list[spot.piece]
  const at=clamp(spot.at,1,piece.len-1)
  list.splice(spot.piece,1,{turn:piece.turn,len:at},{turn:0,len:piece.len-at})
  savePieces(p,v,spot.stop,list)
  return bendNode(spot.stop,spot.piece+1)
}
// Removing a bend joins the pieces on either side in the direction of the later one, so the line
// beyond keeps its direction; a jog straightens out.
export function removeBend(p:Project,v:Settings,d:Drawing,id:string){
  const b=parseBend(id),s=b&&d.plan?.stretches.get(b.stop)
  if(!b||!s||b.k<1||b.k>=s.pieces.length)return false
  const list=piecesOf(s),i=b.k-1,limit=i?2:s.off?3:2
  list.splice(i,2,{turn:clamp(list[i].turn+list[i+1].turn,-limit,limit),len:Math.min(8,list[i].len+list[i+1].len)})
  savePieces(p,v,b.stop,list)
  return true
}
// Lengths summing to total (at least one step each), in proportion to the lengths given.
function spread(lens:number[],total:number){
  const sum=lens.reduce((a,b)=>a+b,0),goal=Math.max(total,lens.length)
  const out=lens.map(l=>Math.max(1,Math.floor(l/sum*goal)))
  const order=lens.map((l,i)=>i).sort((i,j)=>(lens[j]/sum*goal%1)-(lens[i]/sum*goal%1))
  for(let k=0;out.reduce((a,b)=>a+b,0)<goal;k++)out[order[k%order.length]]++
  for(let k=0;out.reduce((a,b)=>a+b,0)>goal;k++){const i=order[order.length-1-k%order.length];if(out[i]>1)out[i]--}
  return out
}
// Reset distances: every stretch and arrow returns to its usual length, its turns and bends kept;
// a bent stretch shares its usual length among its pieces, in proportion. Returns the new shape, or
// nothing when every length is already usual.
export function usualLengths(v:Settings,d:Drawing){
  const plan=d.plan
  if(!plan)return
  let changed=false
  const shape:Record<string,Turn>={},arrowShapes:Record<string,Turn>={}
  for(const [n,t] of Object.entries(v.shape||{})){
    const list=[{turn:t.turn,len:t.len},...(t.bends||[])]
    const lens=spread(list.map(k=>k.len),plan.stretches.get(n)?.natural??2)
    if(lens.some((l,i)=>l!==list[i].len))changed=true
    const entry:Turn={turn:t.turn,len:lens[0]}
    if(t.bends?.length)entry.bends=t.bends.map((b,i)=>({turn:b.turn,len:lens[i+1]}))
    shape[n]=entry
  }
  for(const [k,t] of Object.entries(v.arrowShapes||{})){
    const len=plan.arrows.find(a=>a.key===k)?.natural??2
    if(t.len!==len)changed=true
    arrowShapes[k]={turn:t.turn,len}
  }
  return changed?{shape:v.shape&&shape,arrowShapes:v.arrowShapes&&arrowShapes}:undefined
}
// Straighten here: the stretch and everything beyond it return to their usual shape.
export function straightenFrom(p:Project,v:Settings,d:Drawing,s:ShapeTarget){
  if(s.kind==='arrow'||s.kind==='detour'){setShape(p,v,s,undefined);return}
  const plan=d.plan!,beyond=new Set([s.stop])
  for(let grew=true;grew;){
    grew=false
    for(const [n,k] of plan.stretches)if(!beyond.has(n)&&beyond.has(k.parent)){beyond.add(n);grew=true}
  }
  const shape={...(v.shape||{})},arrowShapes={...(v.arrowShapes||{})}
  for(const n of beyond)delete shape[n]
  for(const a of plan.arrows)if(beyond.has(a.at))delete arrowShapes[a.key]
  updateRouteView(p,v,{shape,arrowShapes})
}
// Puts a connecting route along the line, on its own path beside it, or on the other side of the line.
export function setDetour(p:Project,v:Settings,s:ShapeTarget,way:'line'|'own'|'flip'){
  const len=way==='line'?0:way==='flip'?-s.len:s.len||s.auto||USUAL_OUT
  setShape(p,v,s,{turn:0,len})
}
// The stop at the end of a stretch, the stop a bend leads to, or the route an arrow stands for.
export function shapeName(p:Project,s:ShapeTarget){
  if(s.kind==='detour')return p.routes.find(r=>r.id===s.key.split('@')[0])?.name||'Route'
  if(s.kind==='arrow')return (p.routes.find(r=>r.id===s.key.split('@')[0])?.name||'Route')+' arrow'
  const name=p.stops.find(k=>k.id===s.stop.split('-visit-')[0])?.name||'Stop'
  return s.kind==='bend'?'Bend toward '+name:name
}
// "90° · 3 steps", for the bar while dragging.
export function describe(t:Turn,kind?:ShapeTarget['kind']){
  if(kind==='detour')return t.len?`Own path · ${Math.abs(t.len)} step${Math.abs(t.len)===1?'':'s'} out`:'Along the line'
  return `${Math.abs(t.turn)*45}° · ${t.len} step${t.len===1?'':'s'}`
}
