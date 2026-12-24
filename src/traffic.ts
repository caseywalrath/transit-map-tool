import {clamp,plus,scale,type XY} from './model.ts'
import {streetStyle,side,type Kind,type Street} from './neighborhoods.ts'
import {track} from './world.ts'

export type Trip={
  path:ReturnType<typeof track>,speed:number,offset:number,color:string,priority:number,
  oneWay?:boolean,parked?:boolean,
  street?:Street,van?:boolean,height?:(distance:number)=>number
}

// A stream travels one side of an uninterrupted span of road. Keep the lanes
// clear of transit ways, water, station stairs and the ends of short streets.
export function trafficPlan(streets:Street[],kindAt:(q:XY)=>Kind,clear:(q:XY)=>boolean,seed:number){
  const cars:Trip[]=[]
  const colors=['#e89965','#6a93b3','#f5d374','#fffcf3','#49627b','#a4c6bd','#df786c']
  let state=seed
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  for(const street of streets){
    const {role,path}=street
    if(role==='corridor'||role==='landing'||path.total<35)continue
    const kind=kindAt(path.at(path.total/2))
    const {rank,width}=streetStyle(street,kind)
    const speed=rank==='Highway'?20:rank==='Boulevard'?12:rank==='Local'?6:9
    const priority=rank==='Highway'?4:rank==='Boulevard'?3:rank==='Local'?1:2
    const spacing=rank==='Highway'?52:rank==='Boulevard'?63:rank==='Local'?115:83
    const lane=role==='collector'?Math.min(width/4,street.stationAccess?2.25:1.5):Math.min(width/4,3.5)
    for(const sign of [1,-1]){
      let points:XY[]=[]
      function finish(){
        const route=track(sign===1?points:points.reverse())
        points=[]
        if(route.total<26)return
        const count=Math.floor(route.total/spacing+random())
        if(!count)return
        const phase=random(),pace=speed*(.9+random()*.2)
        for(let i=0;i<count;i++){
          cars.push({path:route,street,priority,speed:pace,offset:(i+phase)*route.total/count,
            color:colors[Math.floor(random()*colors.length)],van:random()<(kind==='Industrial' ? .6:.16)})
        }
      }
      for(let d=3;d<path.total-3;d+=2){
        const q=plus(path.at(d),scale(side(path.heading(d)),-sign*lane))
        if(clear(q))points.push(q)
        else if(points.length)finish()
      }
      finish()
    }
  }
  // Sample across the whole city even on large maps.
  if(cars.length<=140)return cars
  return Array.from({length:140},(_,i)=>cars[Math.floor(i*cars.length/140)])
}

export function trafficPose(trip:Trip,d:number){
  const {path,height}=trip
  const size=clamp(Math.min(d,path.total-d)/(height?1.2:4),0,1)
  return {at:path.at(d),dir:path.heading(d),size,y:height?.(d)??0}
}

type Lock={owner?:number}
type Crossing={start:number,end:number,locks:Lock[]}
type Lane={trip:Trip,agents:number[],crossings:Crossing[]}

// Compare actual offset lanes, including T junctions and drawn roads. A pair of
// conflicting stretches shares a lock. Through traffic in opposite lanes of
// one road can pass simultaneously. Walkers above street level are independent.
function intersections(lanes:Lane[]){
  type Sample={lane:Lane,q:XY,d:number,dir:XY}
  const bins=new Map<number,Sample[]>()
  for(const lane of lanes){
    const {path,street,height}=lane.trip
    const hits=new Map<Lane,{a:Crossing,b:Crossing}>()
    const count=Math.ceil(path.total/1.5)
    for(let i=0;i<=count;i++){
      const d=i*path.total/count
      if(height&&height(d)>2.6)continue
      const q=path.at(d),dir=path.heading(d)
      const key=Math.floor(q.x/8)+Math.floor(q.y/8)*4096
      for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++){
        const bin=bins.get(key+x+4096*y)
        if(!bin)continue
        for(const other of bin){
          const l=other.lane
          if(l===lane||street&&street===l.trip.street||height&&l.trip.height)continue
          const dx=other.q.x-q.x,dy=other.q.y-q.y
          if(height||l.trip.height){
            const axis=height?other.dir:dir
            if(Math.abs(dx*axis.y-dy*axis.x)>1.65||Math.abs(dx*axis.x+dy*axis.y)>3.6)continue
          }else if(dx*dx+dy*dy>6.4**2)continue
          let pair=hits.get(l)
          if(!pair){
            const lock:Lock={}
            pair={a:{start:d,end:d,locks:[lock]},b:{start:other.d,end:other.d,locks:[lock]}}
            hits.set(l,pair)
            lane.crossings.push(pair.a)
            l.crossings.push(pair.b)
          }
          pair.a.end=d
          pair.b.start=Math.min(pair.b.start,other.d)
          pair.b.end=Math.max(pair.b.end,other.d)
        }
      }
      const bin=bins.get(key)??[]
      bin.push({lane,q,d,dir})
      bins.set(key,bin)
    }
  }
  // Reserve adjacent crossings together so nobody waits in the middle of a junction.
  for(const lane of lanes){
    const groups:Crossing[]=[]
    for(const next of lane.crossings.sort((a,b)=>a.start-b.start)){
      const prev=groups.at(-1)
      if(prev&&prev.end+8>=next.start){
        prev.end=Math.max(prev.end,next.end)
        prev.locks.push(...next.locks)
      }else groups.push(next)
    }
    lane.crossings=groups
  }
}

// One fixed-step clock for the entire street scene. Admission order is stable
// across rendering rates. A waiting approach eventually outranks new arrivals.
export function streetMotion(trips:Trip[]){
  const lanes=new Map<Trip['path'],Lane>()
  const agents=trips.map((trip,i)=>{
    let lane=lanes.get(trip.path)
    if(!lane){
      lane={trip,agents:[],crossings:[]}
      lanes.set(trip.path,lane)
    }
    lane.agents.push(i)
    return {i,trip,lane,d:trip.offset,speed:trip.speed,wait:0,held:undefined as Crossing|undefined,limit:Infinity,parked:!!trip.parked}
  })
  intersections([...lanes.values()])
  const dt=1/30
  let remainder=0
  function release(a:typeof agents[number]){
    if(a.held)for(const lock of a.held.locks)lock.owner=undefined
    a.held=undefined
  }
  let carsOn=true,peopleOn=true
  const active=(trip:Trip)=>trip.height?peopleOn:carsOn
  function step(seconds:number){
    const requests:{agent:typeof agents[number],zone:Crossing,eta:number}[]=[]
    for(const a of agents){
      if(a.parked||!active(a.trip)){release(a);continue}
      if(a.held&&a.d>a.held.end+1)release(a)
      a.limit=Infinity
      for(const i of a.lane.agents){
        const front=agents[i]
        if(front.d>a.d||front.d===a.d&&i<a.i)a.limit=Math.min(a.limit,front.d-6.5)
      }
      if(a.held)continue
      const zone=a.lane.crossings.find(z=>a.d<=z.end+1)
      if(!zone)continue
      const stop=zone.start-1.2
      const eta=(stop-a.d)/a.trip.speed
      if(eta>.85)continue
      if(a.limit<zone.end+1)a.limit=Math.min(a.limit,stop)
      else requests.push({agent:a,zone,eta})
    }
    const rank=(a:typeof agents[number])=>a.trip.priority+Math.floor(a.wait/3)*6
    requests.sort((a,b)=>Number(b.eta<0)-Number(a.eta<0)||rank(b.agent)-rank(a.agent)||a.eta-b.eta||a.agent.i-b.agent.i)
    for(const {agent:a,zone} of requests){
      if(zone.locks.some(lock=>lock.owner!==undefined))a.limit=Math.min(a.limit,zone.start-1.2)
      else{
        for(const lock of zone.locks)lock.owner=a.i
        a.held=zone
      }
    }
    for(const a of agents){
      const {trip}=a
      if(a.parked||!active(trip))continue
      const space=Math.max(0,a.limit-a.d)
      const target=Math.min(trip.speed,Math.sqrt(2*trip.speed*space))
      a.speed=Math.min(target,a.speed+trip.speed*seconds)
      a.wait=space<.1?a.wait+seconds:0
      a.d=Math.min(a.limit,a.d+a.speed*seconds)
      if(a.d>=trip.path.total){
        release(a)
        a.parked=!!trip.oneWay
        a.d=a.parked?trip.path.total:0
        a.wait=0
      }
    }
  }
  // Clear any conflicting seed positions before rendering the first frame.
  step(0)
  return {agents,advance(delta:number,cars=true,people=true){
    if(carsOn!==cars||peopleOn!==people){
      carsOn=cars
      peopleOn=people
      step(0)
    }
    remainder+=delta
    while(remainder+1e-9>=dt){step(dt);remainder-=dt}
  }}
}
