// A snapshot in tabletop coordinates. Keep the editor's projected track offsets and bends.
import {clamp,minus,plus,scale,length,pt,unit,serves,type Project,type ServiceDay,type XY} from './model.ts'
import {branchName} from './branches.ts'
import {layout} from './geometry.ts'
import {roundPoints} from './bespoke.ts'
import {travelled} from './vehicles.ts'

export const dwell=4.8

export function makeWorld(p:Project,serviceDay?:ServiceDay){
  const drawing=layout(p,{view:'network',routeId:'',layout:'drawn',sx:1,sy:1,serviceDay})
  const features=p.scenery&&!p.hidden?.includes('base')?p.features.filter(f=>f.visible):[]
  const symbols=p.hidden?.includes('labels')?[]:p.notes.flatMap(n=>n.symbol&&!n.on?[{at:pt(n.x,n.y),kind:n.symbol,name:n.text}]:[])
  const points=[...drawing.stops.values(),...features.flatMap(f=>f.points),...symbols.map(n=>n.at)]
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
  for(const q of points){
    left=Math.min(left,q.x);right=Math.max(right,q.x)
    top=Math.min(top,q.y);bottom=Math.max(bottom,q.y)
  }
  if(!points.length)return
  const ratio=clamp(960/Math.max(right-left,bottom-top,1),.000001,3)
  const center=pt((left+right)/2,(top+bottom)/2)
  const project=(q:XY)=>scale(minus(q,center),ratio)
  const width=Math.max(320,(right-left)*ratio+130),depth=Math.max(320,(bottom-top)*ratio+130)
  const scenery=features.map(f=>({...f,width:f.width*ratio,points:f.points.map(project)}))
  const lines=drawing.legs.flatMap((leg,index)=>{
    const points=roundPoints((drawing.tracks.get(leg.id)||[]).map(project),15)
    const path=track(points)
    if(path.total<.1)return []
    const r=leg.r
    const calls=leg.stops.flatMap((id,i)=>{
      const stop=drawing.stops.get(id)
      if(!stop||!serves(r,stop))return []
      const distance=i===0?0:i===leg.stops.length-1?path.total:path.nearest(project(stop))
      return [{id,name:stop.name,distance,at:path.at(distance),hub:(drawing.counts.get(id)||0)>1}]
    }).sort((a,b)=>a.distance-b.distance)
    const marks=[0,...calls.map(c=>c.distance).filter(d=>d>0&&d<path.total),path.total]
      .filter((d,i,all)=>!i||d>all[i-1])
    const bus=r.mode==='Bus'||r.mode==='BRT',ferry=r.mode==='Ferry'
    // Leave vertical room for surface vehicles, including the mast on ferry crossings.
    const level=(ferry ? .35 : bus ? 1 : 10)+(index%12)*.015
    const name=(r.name||r.code)+(leg.branch?' · '+branchName(p,leg.branch):'')
    const loop=leg.stops[0]===leg.stops.at(-1)
    // The stop marks the middle of a vehicle. Carry the deck and its clearance
    // zone past a terminal without changing stop distances or the timetable.
    const overhang=bus?6:ferry?8:12
    const guidePoints=loop?points:[
      plus(path.at(0),scale(path.heading(0),-overhang)),...points,
      plus(path.at(path.total),scale(path.heading(path.total),overhang))]
    const guide=loop?path:track(guidePoints)
    const speed=bus?11:16
    const run=path.total/speed,duration=run+(marks.length-1)*dwell
    // Start the demo on the inbound trip, a few seconds before crossing the river into downtown.
    const riverStop=name==='Harbor Line'?calls.find(c=>c.name==='Union Sq'):undefined
    const offset=riverStop&&!loop?duration+Math.max(0,(path.total-riverStop.distance)/speed+
      dwell*(marks.length-2-marks.indexOf(riverStop.distance))-2.6):
      duration*((.16+index*.27)%1)
    function position(seconds:number,docks=marks){
      const time=seconds+offset
      const reverse=!loop&&Math.floor(time/duration)%2===1
      const t=time%duration
      const progress=travelled(marks,reverse?Math.max(0,duration-t-dwell):t,run,dwell)
      const here=calls.find(c=>Math.abs(c.distance-progress)<1e-6)
      const next=reverse?calls.findLast(c=>c.distance<progress):calls.find(c=>c.distance>progress)
      // Retain the timetable while aligning the physical stop with its boarding edge.
      const i=Math.max(1,marks.findIndex(d=>d>=progress))
      const fraction=(progress-marks[i-1])/(marks[i]-marks[i-1])
      const along=docks[i-1]+fraction*(docks[i]-docks[i-1])
      const distance=loop?(along+path.total)%path.total:along
      const j=here?marks.indexOf(here.distance):-1
      const arrival=reverse?(path.total-progress)/speed+(marks.length-2-j)*dwell:
        progress/speed+(j-1)*dwell
      const stopped=here&&t>=arrival&&t<arrival+dwell?t-arrival:undefined
      const forward=scale(path.heading(distance),reverse?-1:1)
      return {distance,forward,at:path.at(distance),here,next,reverse,stopped}
    }
    return [{...path,position,marks,points,guidePoints,guide,loop,calls,name,routeId:r.id,code:r.code,mode:r.mode,color:drawing.colors.get(leg.id)!,level,bus,ferry}]
  })
  return {width,depth,lines,scenery,symbols:symbols.map(s=>({...s,at:project(s.at)}))}
}

export type World=NonNullable<ReturnType<typeof makeWorld>>
export type Line=World['lines'][number]
export type Pose=ReturnType<Line['position']>

// Each car follows its own section of the bend. Extend terminal tangents so
// front and rear cars never collapse onto the same point at the last stop.
export function carPose(line:Line,pose:Pose,offset:number){
  const sign=pose.reverse?-1:1
  const d=pose.distance+sign*offset
  if(line.loop){
    const along=(d%line.total+line.total)%line.total
    return {at:line.at(along),forward:line.heading(along)}
  }
  const end=clamp(d,0,line.total)
  const heading=line.heading(end)
  return {at:plus(line.at(end),scale(heading,d-end)),forward:scale(heading,sign)}
}

// Distances along the rounded polyline drive the rails, station locations and camera together.
export function track(points:XY[]){
  const segments:{start:XY,dir:XY,from:number,to:number}[]=[]
  let total=0
  for(let i=1;i<points.length;i++){
    const start=points[i-1],delta=minus(points[i],start),size=length(delta)
    if(size<.001)continue
    segments.push({start,dir:unit(delta),from:total,to:total+size})
    total+=size
  }
  function at(d:number){
    const s=segments.find(s=>s.to>=d)??segments.at(-1)!
    return plus(s.start,scale(s.dir,clamp(d,s.from,s.to)-s.from))
  }
  function nearest(q:XY){
    let best=Infinity,distance=0
    for(const s of segments){
      const v=minus(q,s.start)
      const along=clamp(v.x*s.dir.x+v.y*s.dir.y,0,s.to-s.from)
      const gap=length(minus(v,scale(s.dir,along)))
      if(gap<best){best=gap;distance=s.from+along}
    }
    return distance
  }
  return {at,nearest,total,segments,heading:(d:number)=>unit(minus(at(d+3),at(d-3)))}
}
