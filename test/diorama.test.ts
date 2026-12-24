import test from 'node:test'
import assert from 'node:assert/strict'
import {corridorDemo,length,minus,pt,sample} from '../src/model.ts'
import {carPose,makeWorld,track} from '../src/world.ts'
import {areasOf,zoning} from '../src/neighborhoods.ts'
import {stationPlan} from '../src/stations.ts'
import {trafficPlan,trafficPose,streetMotion,type Trip} from '../src/traffic.ts'
import {planLandmarks} from '../src/landmarks.ts'
import {access,bridgeLevel,footpaths} from '../src/walking.ts'

test('Platforms clear all passing routes and curves, including the five-track interchange',()=>{
  for(const project of [sample(),corridorDemo()]){
    const world=makeWorld(project)!
    const stations=stationPlan(world,zoning(areasOf(world),new Map()))
    for(const station of stations.values())for(const {line,platform} of station.services){
      assert.ok(platform,station.name+' on '+line.name)
      // Sample actual centerlines independently of the planner's segment tests.
      const {at,dir,w,d}=platform.footprint
      for(const {guide} of world.lines)for(let i=0;i<guide.total;i++){
        const v=minus(guide.at(i),at)
        const along=Math.abs(v.x*dir.x+v.y*dir.y)-d/2
        const across=Math.abs(v.x*dir.y-v.y*dir.x)-w/2
        assert.ok(Math.hypot(Math.max(0,along),Math.max(0,across))>2.8)
      }
    }
    const central=[...stations.values()].find(s=>s.name==='Central')!
    if(project.name==='Juniper Bay'){
      assert.equal(central.services.length,5)
      assert.equal(central.services.filter(s=>s.platform?.compact).length,3)
    }
  }
})

test('A short track keeps service but drops a platform that cannot fit',()=>{
  const p=sample()
  p.routes=[p.routes[0]]
  p.routes[0].stops=p.routes[0].stops.slice(0,2)
  const [a,b]=p.routes[0].stops.map(id=>p.stops.find(s=>s.id===id)!)
  b.x=a.x+5
  const stop=stationPlan(makeWorld(p)!,()=>'Residential').get(a.id)!
  assert.equal(stop.services.length,1)
  assert.equal(stop.services[0].platform,undefined)
})

test('Rail cars follow bends individually and retain spacing at both ends',()=>{
  const line=makeWorld(sample())!.lines[0],pose=line.position(0)
  for(const distance of [0,line.total]){
    const p={...pose,distance}
    assert.ok(Math.abs(length(minus(carPose(line,p,6).at,carPose(line,p,-6).at))-12)<.01)
    for(const offset of [-12,12]){
      const {at}=carPose(line,p,offset)
      assert.ok(length(minus(line.guide.at(line.guide.nearest(at)),at))<.01)
    }
  }
  const bend={...pose,distance:line.calls[1].distance}
  assert.ok(length(minus(carPose(line,bend,6).forward,carPose(line,bend,-6).forward))>.1)
})

test('Traffic keeps to opposite lanes and repeats with the same clock and seed',()=>{
  const points=[pt(),pt(380,0)]
  const road={role:'highway' as const,points,path:track(points),width:14,stations:[],crossings:[]}
  const plan=()=>trafficPlan([road],()=>'Industrial',q=>Math.abs(q.x-190)>20,23)
  const cars=plan()
  assert.ok(cars.length>2)
  const simulate=(trips:Trip[])=>{
    const motion=streetMotion(trips)
    motion.advance(2)
    return motion.agents.map(a=>trafficPose(a.trip,a.d))
  }
  const positions=simulate(cars)
  assert.deepEqual(positions,simulate(plan()))
  assert.ok(positions.some(p=>p.dir.x>0)&&positions.some(p=>p.dir.x<0))
  for(const car of cars){
    assert.ok(car.path.total<190)
    const a=trafficPose(car,0),b=trafficPose(car,1)
    assert.notDeepEqual(a.at,b.at)
    assert.ok(a.dir.x*a.at.y>0)
    assert.ok(Math.abs(b.at.x-190)>20)
  }
  assert.deepEqual(trafficPlan([{...road,role:'corridor'}],()=>'Downtown',()=>true,23),[])
})

function crossing(){
  const east={path:track([pt(-50,0),pt(50,0)]),offset:36,speed:10,priority:1,color:'red'}
  const north={...east,path:track([pt(0,50),pt(0,-50)]),priority:3}
  return {east,north}
}

test('Major roads win simultaneous arrivals, queued cars leave space and both roads make progress',()=>{
  const {east,north}=crossing()
  const trips=[east,north,{...east,offset:28}]
  const motion=streetMotion(trips)
  const [a,b,c]=motion.agents
  let yielded=false,passed=0
  for(let i=0;i<1800;i++){
    motion.advance(1/30)
    if(i===43)assert.ok(b.d>50&&a.d<44)
    if(a.speed===0)yielded=true
    if(a.d>60&&a.d<61)passed++
    for(const car of [a,c])assert.ok(Math.hypot(car.d-50,b.d-50)>5)
    if(a.d>0&&c.d>0)assert.ok(Math.abs(a.d-c.d)>6)
  }
  assert.ok(yielded&&passed>2)
  const fast=streetMotion(trips)
  for(let i=0;i<60;i++)fast.advance(1)
  assert.deepEqual(fast.agents.map(a=>a.d),motion.agents.map(a=>a.d))
})

test('An occupied crossing stays clear and a pedestrian has priority over new arrivals',()=>{
  const {east,north}=crossing()
  const walker={...north,height:()=>0,speed:2,priority:5,offset:47}
  const driving={...east,offset:40}
  const motion=streetMotion([driving,walker])
  motion.advance(1.1)
  assert.ok(motion.agents[0].d<47)
  motion.advance(5)
  assert.ok(motion.agents[0].d>50)
  for(const enabled of [true,false]){
    const scene=streetMotion([{...east,offset:49},walker])
    scene.advance(1,true,enabled)
    assert.ok(scene.agents[0].d>55)
  }
  const bridge=streetMotion([driving,{...walker,height:()=>10}])
  bridge.advance(1.2)
  assert.ok(bridge.agents[0].d>50)
})

test('Station walks reach sidewalks and forecourts, avoid barriers and follow the platform steps',()=>{
  const world=makeWorld(sample())!
  const hub=[...stationPlan(world,()=>'Downtown').values()].find(s=>s.name==='Central')!
  const station=new Map([[hub.id,hub]])
  const [start,finish]=hub.services.map(s=>access(s).at(-1)!.at)
  hub.site={at:pt(start.x+25,start.y),dir:pt(0,1),w:10,d:10}
  const terrain=(q:typeof start)=>Math.abs(q.x-start.x-9)<3&&Math.abs(q.y-start.y)<6?'blocked':
    Math.abs(q.x-start.x)>35?'sidewalk':'land'
  const {links,walkers}=footpaths(station,terrain,9)
  assert.ok(links.some(l=>l.kind==='street'))
  assert.ok(links.some(l=>l.kind==='entry'))
  assert.ok(links.every(l=>l.points.every(q=>terrain(q)!=='blocked')))
  const transfer=links.find(l=>l.kind==='transfer')!
  assert.deepEqual(transfer.points[0],finish)
  assert.deepEqual(transfer.points.at(-1),start)
  assert.ok(walkers.some(w=>w.height!(0)>10&&w.height!(w.path.total)>10&&w.height!(w.path.total/2)===0))
  const sealed=footpaths(station,()=>'blocked',9)
  assert.equal(sealed.links.length,0)
  assert.ok(sealed.walkers.every(w=>w.height!(0)>10))
})

test('A short busway crossing has a raised deck, while a protected barrier blocks the connection',()=>{
  const world=makeWorld(sample())!
  const hub=[...stationPlan(world,()=>'Downtown').values()].find(s=>s.name==='Central')!
  const station=new Map([[hub.id,hub]])
  const middle=hub.services.reduce((sum,s)=>sum+access(s).at(-1)!.at.y/2,0)
  const wall=(q:{y:number})=>Math.abs(q.y-middle)<4
  const {links,walkers}=footpaths(station,q=>wall(q)?'busway':'land',51)
  const transfer=links.find(l=>l.kind==='transfer')!
  assert.ok(transfer.bridge)
  const trip=walkers.find(w=>w.path.total>30)!
  for(let d=0;d<trip.path.total;d+=.4){
    if(wall(trip.path.at(d)))assert.equal(trip.height!(d),bridgeLevel)
  }
  assert.equal(footpaths(station,q=>wall(q)?'blocked':'land',51).links.length,0)
})

test('Landmarks prefer map symbols, respect the labels layer and require an open lot',()=>{
  const p=corridorDemo(),world=makeWorld(p)!
  const stations=stationPlan(world,()=>'Downtown')
  const places=planLandmarks(world,stations,()=>true)
  assert.deepEqual(places.slice(0,4).map(s=>s.kind),['University','Museum','Park','Airport'])
  assert.deepEqual(places[1].at,world.symbols[1].at)
  assert.ok(places.some(p=>p.kind==='Stadium'))
  assert.ok(places.some(p=>p.kind==='Tower'))
  assert.deepEqual(planLandmarks(world,stations,()=>false),[])
  p.hidden=['labels']
  assert.equal(makeWorld(p)!.symbols.length,0)
})
