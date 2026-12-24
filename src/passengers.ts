import {clamp,minus,plus,scale,unit,length,type XY} from './model.ts'
import {side} from './neighborhoods.ts'
import {carPose,type Line,type World,type Pose} from './world.ts'
import type {Station,Service} from './stations.ts'
import {access,type Walk} from './walking.ts'
import {trafficPose,type streetMotion} from './traffic.ts'

type Agent=ReturnType<typeof streetMotion>['agents'][number]
type Rider={id:number,changes:number}
type Slot={walk:Walk,agent:Agent,rider?:Rider}
type QueueItem={rider:Rider,at:XY,since:number,ready:number}
type Stop={service:Service,entry:XY,waiting:QueueItem[],out:Slot[],inbound:number,expected:number}
type Door={at:XY,edge:XY,offset:number,side:number,gap:number}
type Visit={start:number,stop:Stop,doors:Door[],boarding:Rider[],alighting:Rider[]}
type Movement={rider:Rider,stop:Stop,start:number,end:number,from:XY,to:XY,slot?:Slot,fade?:boolean}
export type Figure={id:number,at:XY,dir:XY,y:number,size:number,stride:number}
export const doorOffset=(offset:number)=>-Math.sign(offset)*2
export const boardingTime=2.12

// Limit each correction to its own section so very short stop spacings
// cannot reverse a journey. Loop endpoints share the same physical platform.
function docking(line:Line,stops:Map<string,Stop>){
  const {marks,total}=line
  const docks=marks.map((d,i)=>{
    const call=line.calls.find(c=>c.distance===d)
    const service=call&&stops.get(call.id)?.service
    if(!service||!service.platform)return d
    const center=service.line===line?service.platform.center:line.nearest(service.platform.at)
    return clamp(center,i?d-(d-marks[i-1])*.48:0,i<marks.length-1?d+(marks[i+1]-d)*.48:total)
  })
  if(line.loop)docks[docks.length-1]=total+docks[0]
  return docks
}

function doorsAt(line:Line,pose:Pose,stop:Stop){
  const p=stop.service.platform!
  const normal=side(p.dir)
  return (line.bus||line.ferry?[0]:[-6,6]).flatMap(offset=>{
    const car=carPose(line,pose,offset)
    const center=plus(car.at,scale(car.forward,doorOffset(offset)))
    const v=minus(p.at,center)
    const along=v.x*p.dir.x+v.y*p.dir.y
    const across=v.x*normal.x+v.y*normal.y
    const axis=side(car.forward)
    const sign=axis.x*normal.x+axis.y*normal.y
    const half=line.ferry?2.5:1.95
    const gap=across-p.w/2-half
    if(Math.abs(along)>p.d/2-.65||gap<-.25||gap>3.6||Math.abs(sign)<.84)return []
    return [{offset,side:Math.sign(sign),gap,at:plus(center,scale(axis,Math.sign(sign)*(half-.3))),
      edge:plus(center,scale(normal,across-p.w/2+.9))}]
  })
}

export function passengers(world:World,stations:Map<string,Station>,walkers:Walk[],agents:Agent[]){
  let serial=0
  const newRider=():Rider=>({id:serial++,changes:0})
  const stops=new Map<Service,Stop>()
  const queues=new Map<string,Map<string,Stop>>()
  const moving:Movement[]=[]
  const figures:Figure[]=[]
  function join(stop:Stop,rider:Rider,time:number,initial=false){
    const p=stop.service.platform!
    const along=stop.service.line.bus||stop.service.line.ferry?[-1,1,-2,2,-3,3,-4,4]:[-5,5,-3,3,-1,1,-2,2]
    const places=along.map(z=>plus(plus(p.at,scale(side(p.dir),-p.w/2+(p.compact ? .55:1.12))),scale(p.dir,z)))
    const at=places.find(q=>stop.waiting.every(w=>length(minus(w.at,q))>.74))??places[0]
    const ready=time+(initial?0:length(minus(at,stop.entry))/3)
    stop.waiting.push({rider,at,since:time,ready})
  }
  for(const station of stations.values())for(const service of station.services){
    if(!service.platform)continue
    const stop:Stop={service,entry:access(service)[0].at,waiting:[],out:[],inbound:0,expected:0}
    stops.set(service,stop)
    const route=queues.get(service.line.routeId)??new Map<string,Stop>()
    route.set(station.id,stop)
    queues.set(service.line.routeId,route)
    for(let i=0;i<(service.line.bus||service.line.ferry?3:4);i++)join(stop,newRider(),0,true)
  }
  const slots=walkers.map((walk,i)=>{
    const slot:Slot={walk,agent:agents[i]}
    if(walk.from)stops.get(walk.from)!.out.push(slot)
    else{
      stops.get(walk.to!)!.inbound++
      stops.get(walk.to!)!.expected++
      slot.rider=newRider()
    }
    return slot
  })
  const runs=world.lines.map(line=>{
    const platforms=queues.get(line.routeId)??new Map<string,Stop>()
    const docks=docking(line,platforms)
    return {line,platforms,docks,onboard:[newRider(),newRider()],visit:undefined as Visit|undefined}
  })

  function arrive(run:typeof runs[number],stop:Stop,doors:Door[],start:number){
    const alighting=run.onboard.splice(0)
    // Reserve the connection before dispatching exits. Keep the same rider
    // all the way to the next queue and allow one transfer per journey.
    alighting.sort((a,b)=>a.changes-b.changes)
    alighting.forEach((rider,i)=>{
      const door=doors[i%doors.length]
      const slot=stop.out.find(s=>{
        if(s.rider||!s.walk.to||rider.changes)return false
        const target=stops.get(s.walk.to)!
        return target.waiting.length+target.expected<8
      })??
        stop.out.find(s=>!s.rider&&!s.walk.to)
      if(slot){
        slot.rider=rider
        slot.agent.d=0
        if(slot.walk.to){
          rider.changes++
          stops.get(slot.walk.to)!.expected++
        }
      }
      const begin=start+.22+Math.floor(i/doors.length)*(alighting.length>2*doors.length ? .2:.52)
      const end=begin+1.28
      moving.push({rider,stop,start:begin,end,from:door.at,to:door.edge})
      const p=stop.service.platform!
      const exit=slot?stop.entry:plus(p.at,plus(scale(side(p.dir),-p.w/2+.7),scale(p.dir,-p.d/2+.4)))
      moving.push({rider,stop,start:end,end:end+length(minus(exit,door.edge))/3,
        from:door.edge,to:exit,slot,fade:!slot})
    })
    const boarding:Rider[]=[]
    const openings=doors.map(door=>({door,used:0}))
    for(const w of [...stop.waiting]){
      if(w.ready>start||boarding.length===doors.length*2)continue
      const distance=(d:Door)=>length(minus(d.edge,w.at))
      const opening=openings.filter(o=>o.used<2).sort((a,b)=>distance(a.door)-distance(b.door))[0]
      const {door}=opening
      const begin=start+boardingTime+opening.used++*.53
      const edge=begin+.6
      moving.push({rider:w.rider,stop,start,end:begin,from:w.at,to:w.at})
      moving.push({rider:w.rider,stop,start:begin,end:edge,from:w.at,to:door.edge})
      moving.push({rider:w.rider,stop,start:edge,end:begin+1.78,from:door.edge,to:door.at})
      stop.waiting.splice(stop.waiting.indexOf(w),1)
      boarding.push(w.rider)
    }
    run.visit={start,stop,doors,boarding,alighting}
  }

  function draw(rider:Rider,stop:Stop,from:XY,to:XY,t:number,size=1){
    const delta=minus(to,from),walking=t<1&&length(delta)>.01
    const dir=walking?unit(delta):scale(side(stop.service.platform!.dir),-1)
    figures.push({id:rider.id,at:plus(from,scale(delta,t)),dir,y:stop.service.line.level+.76,
      size,stride:walking?Math.sin(t*length(delta)*4)*.52:0})
  }
  function update(now:number){
    figures.length=0
    const poses=runs.map(run=>{
      const pose=run.line.position(now,run.docks)
      const stop=pose.here&&run.platforms.get(pose.here.id)
      if(run.visit&&(pose.stopped===undefined||run.visit.stop!==stop||now-pose.stopped>run.visit.start+.01)){
        run.onboard.push(...run.visit.boarding)
        run.visit=undefined
      }
      if(!run.visit&&stop&&pose.stopped!==undefined){
        const doors=doorsAt(run.line,pose,stop)
        if(doors.length)arrive(run,stop,doors,now-pose.stopped)
      }
      return pose
    })
    for(let i=moving.length-1;i>=0;i--){
      const m=moving[i]
      if(now<m.start)continue
      if(now>=m.end){
        if(m.slot){
          const {agent,walk}=m.slot
          agent.d=0
          agent.speed=walk.speed
          agent.parked=false
        }
        moving.splice(i,1)
      }else{
        const t=(now-m.start)/(m.end-m.start)
        draw(m.rider,m.stop,m.from,m.to,t,m.fade?Math.min(1,(1-t)*5):1)
      }
    }
    for(const s of slots){
      const {agent,walk}=s
      if(s.rider&&agent.parked&&agent.d>=walk.path.total){
        if(walk.to){
          const target=stops.get(walk.to)!
          target.expected--
          join(target,s.rider,now)
        }
        s.rider=undefined
      }
      if(!s.rider&&!walk.from){
        const target=stops.get(walk.to!)!
        if(target.waiting.length+target.expected<4){
          target.expected++
          s.rider=newRider()
          agent.d=0
          agent.parked=false
        }
      }
      if(!s.rider||agent.parked)continue
      const {at,dir,y}=trafficPose(walk,agent.d)
      const lane=y<.5 ? .36:0
      const size=clamp(Math.min(walk.from?2:agent.d,walk.to?2:walk.path.total-agent.d)/1.2,0,1)
      figures.push({id:s.rider.id,at:plus(at,scale(side(dir),-lane)),dir,y:y+.04,size,
        stride:Math.sin(agent.d*3.8)*.58*agent.speed/walk.speed})
    }
    for(const stop of stops.values()){
      if(!stop.inbound&&!stop.waiting.length&&!runs.some(r=>r.visit?.stop===stop))join(stop,newRider(),now)
      for(const w of stop.waiting){
        const t=now>=w.ready?1:(now-w.since)/(w.ready-w.since)
        draw(w.rider,stop,stop.entry,w.at,t)
      }
    }
    return poses
  }
  return {update,runs,figures,stops,slots,capacity:walkers.length+stops.size*12+world.lines.length*8}
}
