// Dragging a route's end handle moves where the route ends: back along its own line to an earlier
// stop, onto another stop, or to a new spot. A click on the handle still extends the route.
import {type Route,type XY,pt,minus,length} from './model.ts'
import {branchOrder,branchName} from './branches.ts'
import {nearest,coord} from './geometry.ts'
import {lineColor} from './styles.ts'
import {accent} from './tokens.ts'
import {toast} from './dom.ts'
import {p,camera,stop} from './state.ts'
import {reach,gridPoint} from './drawing.ts'
import {stopName} from './whimsy.ts'
import {checkpoint,changed} from './projects.ts'
import {type EndRef,endStopId,trimStops,trimTo,trimmed,moveEnd,lineBack,beforeEnd,shared} from './routeEnds.ts'

export type EndCandidate={kind:'trim',stop:string,why?:string}|{kind:'stop',stop:string}|{kind:'point',at:XY}|{kind:'none',why?:string}

// The end a handle stands for: data-i 0 is the start, 1 the end, 2 onward each branch's end.
export function endRef(r:Route,i:number):EndRef|undefined{
  if(i===0)return {route:r.id,end:'start'}
  if(i===1)return {route:r.id,end:'end'}
  const b=branchOrder(r)[i-2]
  return b&&{route:r.id,end:'end',branch:b.id}
}
const limitWhy=(limit?:string)=>limit==='branch'?'A branch leaves from this line, so it stops there':'A route keeps at least two stops'
// What letting go at q would do.
export function endCandidate(ref:EndRef,q:XY):EndCandidate{
  const end=endStopId(p,ref),{ids,limit}=trimStops(p,ref)
  if(!end)return {kind:'none'}
  const back=lineBack(p,ref).map(id=>stop(id)).filter(s=>!!s)
  const onLine=new Set(back.map(s=>s.id))
  // Back along the line to a station it may not reach: stop at the last one it may.
  const toward=(id:string):EndCandidate=>{
    if(id===end)return {kind:'none'}
    if(ids.includes(id))return {kind:'trim',stop:id}
    return ids.length>1?{kind:'trim',stop:ids.at(-1)!,why:limitWhy(limit)}:{kind:'none',why:limitWhy(limit)}
  }
  const hit=p.stops.filter(s=>!s.bend&&length(minus(s,q))*camera.scale<reach(14)).sort((a,b)=>length(minus(a,q))-length(minus(b,q)))[0]
  if(hit)return onLine.has(hit.id)?toward(hit.id):{kind:'stop',stop:hit.id}
  // Near the line itself: the station nearest along it.
  let run=0,best=Infinity,at=0
  const along=new Map<string,number>()
  back.forEach((s,i)=>{
    if(i){
      const a=back[i-1],pos=nearest(q,a,s),dist=length(minus(pos,q))
      if(dist<best){best=dist;at=run+length(minus(pos,a))}
      run+=length(minus(s,a))
    }
    if(!s.bend&&!along.has(s.id))along.set(s.id,run)
  })
  if(best*camera.scale<reach(12)){
    const near=[...along].sort((a,b)=>Math.abs(a[1]-at)-Math.abs(b[1]-at))[0]
    if(near)return toward(near[0])
  }
  const spot=gridPoint(q),own=stop(end)
  if(own&&length(minus(own,spot))<1e-6)return {kind:'none'}
  return {kind:'point',at:spot}
}
// The preview while dragging: the stretch that goes, struck through, and the new last stretch.
export function endPreview(ref:EndRef,c:EndCandidate){
  const r=p.routes.find(k=>k.id===ref.route)
  if(!r||c.kind==='none')return ''
  const u=1/camera.scale,color=lineColor(p,r),line=(pts:XY[])=>pts.map(coord).join('L')
  const ring=(q:XY)=>`<g transform="translate(${coord(q)}) scale(${u})"><circle r="15" fill="${accent}" opacity=".18"/><circle r="8" fill="white" stroke="${accent}" stroke-width="3"/></g>`
  const strike=(pts:XY[])=>pts.length>1?`<path d="M${line(pts)}" fill="none" stroke="white" stroke-width="${9*u}" stroke-linecap="round" stroke-linejoin="round" opacity=".7"/><path d="M${line(pts)}" fill="none" stroke="${accent}" stroke-width="${3*u}" stroke-dasharray="${6*u} ${5*u}" stroke-linecap="round" stroke-linejoin="round"/>`:''
  if(c.kind==='trim'){
    const pts=trimmed(p,ref,c.stop).map(id=>stop(id)).filter(s=>!!s)
    return strike(pts)+(pts[0]?ring(pts[0]):'')
  }
  const from=beforeEnd(p,ref),end=stop(endStopId(p,ref)||''),to=c.kind==='stop'?stop(c.stop):c.at
  if(!to)return ''
  return (from&&end?strike([from,end]):'')+
    (from?`<path d="M${line([from,to])}" fill="none" stroke="${color}" stroke-width="${6*u}" stroke-linecap="round" opacity=".6"/>`:'')+ring(to)
}
// Let go: apply the candidate as one undo step.
export function applyEnd(ref:EndRef,c:EndCandidate){
  if(c.kind==='none'){if(c.why)toast(c.why);return false}
  const r=p.routes.find(k=>k.id===ref.route)
  if(!r)return false
  const b=ref.branch?r.branches?.find(k=>k.id===ref.branch):undefined
  const name=b?branchName(p,b):r.name
  checkpoint()
  let why=''
  if(c.kind==='trim')why=trimTo(p,ref,c.stop)?'':'This end can’t move there'
  else if(c.kind==='stop')why=moveEnd(p,ref,{stop:c.stop})
  else why=moveEnd(p,ref,{at:pt(c.at.x,c.at.y),name:shared(p,ref)?stopName(p):undefined})
  changed()
  if(why&&why!=='unchanged'){toast(why);return false}
  const now=stop(endStopId(p,ref)||'')
  if(c.kind==='trim'&&c.why)toast(c.why)
  else if(c.kind!=='point'&&now)toast(`${name} now ${ref.end==='start'?'starts':'ends'} at ${now.name}`)
  return true
}
