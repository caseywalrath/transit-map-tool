import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,corridorDemo,length,minus} from '../src/model.ts'
import {makeWorld} from '../src/world.ts'
import {stationPlan} from '../src/stations.ts'
import {footpaths} from '../src/walking.ts'
import {streetMotion} from '../src/traffic.ts'
import {passengers} from '../src/passengers.ts'

function city(){
  const world=makeWorld(sample())!
  const stations=stationPlan(world,()=>'Downtown')
  const {walkers}=footpaths(stations,()=>'sidewalk',1)
  const motion=streetMotion(walkers)
  const riders=passengers(world,stations,walkers,motion.agents)
  const harbor=riders.runs.find(r=>r.line.name==='Harbor Line')!
  let step=0
  function advance(seconds:number){
    while(step<seconds*10){
      motion.advance(.1)
      riders.update(++step/10)
      const ids=riders.figures.map(f=>f.id)
      assert.equal(new Set(ids).size,ids.length)
      assert.ok(ids.length<=riders.capacity)
    }
  }
  riders.update(0)
  return {riders,harbor,advance}
}

test('A platform queue stays put through alighting, then crosses the gap and leaves aboard the train',()=>{
  const {riders,harbor,advance}=city()
  const stop=[...harbor.platforms.values()].find(s=>s.service.call.name==='Union Sq')!
  const {at,rider}=stop.waiting[0]
  const figure=()=>riders.figures.find(f=>f.id===rider.id)
  assert.deepEqual(figure()!.at,at)
  advance(3.5)
  const visit=harbor.visit!
  assert.equal(visit.stop,stop)
  assert.equal(visit.doors.length,2)
  assert.ok(visit.alighting.every(r=>riders.figures.some(f=>f.id===r.id)))
  assert.deepEqual(figure()!.at,at)
  assert.equal(figure()!.stride,0)
  riders.update(3.5)
  assert.equal(harbor.visit,visit)
  advance(5.9)
  assert.ok(length(minus(figure()!.at,at))>.5)
  assert.ok(visit.doors.some(d=>length(minus(figure()!.at,d.at))<d.gap+.8))
  advance(8)
  assert.equal(harbor.visit,undefined)
  assert.equal(figure(),undefined)
  assert.ok(harbor.onboard.includes(rider))
})

test('A Harbor Line rider walks the Central transfer, queues and boards the connecting service',()=>{
  const {riders,harbor,advance}=city()
  advance(8)
  const passengersFromUnion=harbor.onboard.slice()
  advance(16)
  const central=harbor.visit!
  assert.equal(central.stop.service.call.name,'Central')
  assert.deepEqual(central.alighting,passengersFromUnion)
  const transfer=central.stop.out.find(s=>s.rider&&s.walk.to)!
  const rider=transfer.rider!
  const target=riders.stops.get(transfer.walk.to!)!
  const connection=riders.runs.find(r=>r.line===target.service.line)!
  assert.notEqual(connection.line.routeId,harbor.line.routeId)
  assert.equal(target.service.call.id,central.stop.service.call.id)
  advance(24)
  assert.ok(transfer.agent.d>0&&!transfer.agent.parked)
  assert.ok(riders.figures.some(f=>f.id===rider.id))
  advance(70)
  assert.ok(transfer.agent.parked)
  assert.ok(target.waiting.some(w=>w.rider===rider))
  advance(126)
  assert.ok(connection.onboard.includes(rider))
  assert.equal(rider.changes,1)
})

test('Doors align with shifted and compact platforms on both approaches, even without street access',()=>{
  const world=makeWorld(corridorDemo())!
  const stations=stationPlan(world,()=>'Downtown')
  const riders=passengers(world,stations,[],[])
  let compact=false,shifted=false
  const sides=new Map<string,Set<number>>()
  for(let t=0;t<240;t+=.5){
    const poses=riders.update(t)
    for(const [i,pose] of poses.entries()){
      const {visit,line}=riders.runs[i]
      if(pose.stopped===undefined){assert.equal(visit,undefined);continue}
      assert.ok(visit,pose.here!.name)
      const platform=visit.stop.service.platform!
      compact ||= platform.compact
      shifted ||= Math.abs(pose.distance-pose.here!.distance)>1
      for(const door of visit.doors){
        assert.ok(door.gap>=0&&door.gap<=3.6)
        const key=line.routeId+':'+pose.here!.id
        const signs=sides.get(key)??new Set<number>()
        signs.add(door.side)
        sides.set(key,signs)
      }
    }
  }
  assert.ok(compact&&shifted)
  assert.ok([...sides.values()].some(s=>s.size===2))
})

test('An unmodeled stop keeps its timetable without opening doors or unloading onto the tracks',()=>{
  const world=makeWorld(sample())!
  const riders=passengers(world,new Map(),[],[])
  const i=world.lines.findIndex(l=>l.name==='Harbor Line')
  const poses=riders.update(3)
  assert.equal(poses[i].here?.name,'Union Sq')
  assert.equal(riders.runs[i].visit,undefined)
  assert.deepEqual(riders.figures,[])
})
