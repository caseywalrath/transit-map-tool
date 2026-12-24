import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,sample} from '../src/model.ts'
import {makeWorld} from '../src/world.ts'
import {areasOf,zoning,streetPlan,streetSections,streetStyle,type Area} from '../src/neighborhoods.ts'
import {placeSites,stationPlan} from '../src/stations.ts'

test('The Harbor ride crosses the river, waits at Union Sq and continues to Central',()=>{
  const p=sample(),before=structuredClone(p)
  const world=makeWorld(p)!
  assert.equal(world.lines.length,5)
  const ride=world.lines.find(l=>l.name==='Harbor Line')!
  assert.equal(ride.position(0).next?.name,'Union Sq')
  assert.equal(ride.position(3).here?.name,'Union Sq')
  assert.equal(ride.position(3).distance,ride.position(4).distance)
  assert.equal(ride.position(8).next?.name,'Central')
  assert.equal(ride.position(16).here?.name,'Central')
  assert.deepEqual(p,before)
})

test('Rebuilding the city honors route edits, skipped stops, bends and hidden scenery',()=>{
  assert.equal(makeWorld(blank('Empty')),undefined)
  const p=sample()
  p.routes[0].visible=false
  p.routes[1].skipped=[p.routes[1].stops[4]]
  p.routes[2].mode='Ferry'
  p.scenery=false
  const world=makeWorld(p)!
  assert.equal(world.lines.length,4)
  assert.equal(world.lines[0].calls.some(c=>c.name==='Central'),false)
  assert.ok(world.lines[1].ferry)
  assert.equal(world.lines[2].calls.some(c=>c.name==='_bend'),false)
  assert.deepEqual(world.scenery,[])
})

test('Neighborhoods follow the Harbor City network and respect drawn district boundaries',()=>{
  const areas=areasOf(makeWorld(sample())!)
  const central=areas.find(a=>a.name==='Central')!
  assert.equal(central.automatic,'Downtown')
  assert.equal(areas.find(a=>a.name==='Pine Hill')?.automatic,'Suburban')
  assert.equal(areas.find(a=>a.name==='Union Sq')?.automatic,'Waterfront')
  const {x,y}=central.at
  const district:Area={key:'district:test',name:'Works',automatic:'Residential',at:central.at,
    polygon:[{x:x-10,y:y-10},{x:x+10,y:y-10},{x:x+10,y:y+10},{x:x-10,y:y+10}]}
  const zone=zoning([...areas,district],new Map([[central.key,'Mixed use'],[district.key,'Industrial']]))
  assert.equal(zone(central.at),'Industrial')
  assert.equal(zone({x:x+15,y}),'Mixed use')
})

test('A route seeds both sides of each cross street and local roads avoid protected land',()=>{
  const p=sample()
  p.routes=[p.routes[0]]
  p.routes[0].stops=p.routes[0].stops.slice(0,2)
  const world=makeWorld(p)!
  const line=world.lines[0]
  const start=line.calls[0].at
  const open=(q:typeof start)=>Math.abs(q.y-start.y)<100
  const grid=streetPlan(world,()=>'Downtown',open,42,[])
  assert.deepEqual(grid[0].points,line.points)
  const crossing=grid.filter(s=>s.width===6&&s.points[0].x===start.x)
  assert.deepEqual(crossing.map(s=>Math.sign(s.points.at(-1)!.y-start.y)).sort(),[-1,1])
  assert.ok(grid.every(s=>s.points.every(open)))
  const suburbs=streetPlan(world,()=>'Suburban',open,42,[])
  assert.ok(suburbs[1].points.some(q=>Math.abs(q.x-start.x)>4))
  assert.deepEqual(suburbs.map(s=>s.points),streetPlan(world,()=>'Suburban',open,42,[]).map(s=>s.points))
})

test('One corridor changes street class at district boundaries and rapid transit widens access streets',()=>{
  const world=makeWorld(sample())!
  const roads=streetPlan(world,()=>'Residential',q=>Math.abs(q.x)<500&&Math.abs(q.y)<300,43,[])
  const bus=roads.find(s=>s.mode==='Bus')!
  const sections=streetSections(bus,q=>q.y<0?'Downtown':'Suburban')
  assert.ok(sections.some(s=>s.rank==='Boulevard'))
  assert.ok(sections.some(s=>s.rank==='Collector'))
  assert.equal(streetStyle(roads.find(s=>s.mode==='BRT')!,'Suburban').rank,'Boulevard')
  const access=roads.find(s=>s.stationAccess)!
  const regular=roads.find(s=>s.role==='collector'&&!s.stationAccess)!
  assert.ok(streetStyle(access,'Residential').width>streetStyle(regular,'Residential').width)
  assert.equal(streetStyle(roads.find(s=>s.role==='local')!,'Suburban').rank,'Local')
})

test('Stations use distinct serving routes and substitute a compact layout when no site fits',()=>{
  const p=sample(),world=makeWorld(p)!
  const central=p.stops.find(s=>s.name==='Central')!.id
  const stations=stationPlan(world,zoning(areasOf(world),new Map()))
  assert.deepEqual(stations.get(central)?.modes,['Rail','Light rail'])
  assert.equal(stations.get(central)?.type,'Downtown transit center')
  const suburban=stationPlan(world,()=>'Suburban')
  placeSites(suburban,()=>true)
  assert.equal(suburban.get(central)?.facility,'parking')
  assert.ok(suburban.get(central)?.site)
  const crowded=stationPlan(world,()=>'Suburban')
  placeSites(crowded,()=>false)
  assert.equal(crowded.get(central)?.site,undefined)
  assert.equal(crowded.get(central)?.type,'Suburban interchange')
  p.routes[0].skipped=[central]
  p.routes[1].mode='Ferry'
  const edited=makeWorld(p)!
  edited.lines.push(edited.lines[1])
  const landing=stationPlan(edited,()=>'Waterfront').get(central)!
  assert.deepEqual(landing.modes,['Ferry'])
  assert.equal(landing.services.length,1)
  assert.equal(landing.type,'Ferry landing')
})
