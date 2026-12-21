import { test } from 'node:test'
import assert from 'node:assert/strict'
import {zipSync,strToU8} from 'fflate'
import {isProject,pt} from '../src/model.ts'
import {simplifyRing} from '../src/geometry.ts'
import {branching} from './fixtures/branching.ts'
import {readFeed,feedProject,stopKey,mergeStops,routeTree,patternRows,headway,stationName,importNotes} from '../src/gtfs.ts'

const zip=(files:Record<string,string>)=>new File([zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)]))) as Uint8Array<ArrayBuffer>],'flex.zip')
// A Flex-only feed: stop_times name a location_id area and no stop_id, like demand-response exports.
const circle=Array.from({length:4001},(_,i)=>{const a=i/4000*2*Math.PI;return [-104.8+.1*Math.cos(a),38.9+.08*Math.sin(a)]})
const flex={
  'routes.txt':'agency_id,route_id,route_short_name,route_long_name,route_type,route_color,eligibility_restricted\n1,R1,,Metro Mobility,3,612f92,1\n',
  'trips.txt':'route_id,service_id,trip_id\r\nR1,S1,T1\r\nR1,S1,T2\r\n',
  'stop_times.txt':'trip_id,stop_id,location_id,stop_sequence\nT1,,area_1,1\nT1,,area_1,2\nT2,,area_2,1\n',
  'stops.txt':'stop_id,stop_name,stop_lat,stop_lon\nX,Unused,38.8,-104.8\n',
  'locations.geojson':JSON.stringify({type:'FeatureCollection',features:[
    {id:'area_1',type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[circle]}},
    {id:'area_2',type:'Feature',properties:{},geometry:{type:'MultiPolygon',coordinates:[[[[-104.5,38.5],[-104.4,38.5],[-104.4,38.6],[-104.5,38.5]]]]}},
    {id:'unused',type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,0]]]}}]})
}
test('Flex service areas import as zones',async()=>{
  const p=await readFeed(zip(flex))
  assert.equal(p.routes.length,0)
  assert.equal(p.stops.length,0)
  assert.deepEqual(p.zones.map(z=>[z.name,z.type,z.color]),[['Metro Mobility 1','Paratransit','#612f92'],['Metro Mobility 2','Paratransit','#612f92']])
  assert.ok(p.zones[0].points.length>=20&&p.zones[0].points.length<=240)
  assert.equal(p.zones[1].points.length,3)
  assert.ok(isProject(p))
})
test('Flex feed without locations.geojson explains what is missing',async()=>{
  const {'locations.geojson':_,...rest}=flex
  await assert.rejects(readFeed(zip(rest)),/no locations\.geojson/)
})
test('simplifyRing drops collinear points and caps the vertex count',()=>{
  assert.deepEqual(simplifyRing([pt(0,0),pt(5,0),pt(10,0),pt(10,10),pt(0,10),pt(0,0)],1),[pt(0,0),pt(10,0),pt(10,10),pt(0,10)])
  const many=Array.from({length:5000},(_,i)=>pt(Math.cos(i/5000*2*Math.PI)*1000,Math.sin(i/5000*2*Math.PI)*1000))
  assert.ok(simplifyRing(many,.1,100).length<=100)
  assert.deepEqual(simplifyRing([pt(0,0),pt(1,1)],1),[])
})

test('stopKey ignores direction, bay and street order',()=>{
  assert.equal(stopKey('Academy & Palmer Park (NB)'),stopKey('Palmer Park/Academy'))
  assert.equal(stopKey('Main St @ 5th Ave SB'),stopKey('5th Ave and Main St'))
  assert.equal(stopKey('Downtown Terminal Bay 4'),stopKey('Downtown Terminal Bay B'))
  assert.notEqual(stopKey('Main/5th'),stopKey('Main/6th'))
})
test('mergeStops joins same-name pairs, near neighbors and parent stations',()=>{
  const at=(id:string,name:string,dy:number,dx=0,parent?:string)=>({id,name,lat:38.8+dy/111320,lon:-104.8+dx/86700,parent})
  const g=mergeStops([
    at('a1','Main/5th',0),at('a2','5th & Main (SB)',40),      // same corner, other side of the street
    at('b1','Main/6th',150),                                   // close but a different name
    at('c1','Main/5th',900),                                   // same name, too far
    at('t','Terminal',2000),at('t1','Bay A',2030,0,'t'),at('t2','Bay B',2000,60,'t'),
    at('x1','Oak/Elm',3000),at('x2','Elm Loop',3015)            // nearly touching, different names
  ],id=>id==='a2'?5:1)
  assert.equal(g.get('a1'),'a2')                               // the busier stop leads the group
  assert.equal(g.get('b1'),'b1')
  assert.equal(g.get('c1'),'c1')
  assert.deepEqual([g.get('t1'),g.get('t2')],['t','t'])
  assert.equal(g.get('x1'),g.get('x2'))
})
test('routeTree lays patterns onto one line, extending it and branching off',()=>{
  const dist=()=>1
  // South: W…L. North: U…W, then on to E, which leaves the line at H.
  const tree=routeTree([
    {dir:'0',seq:['W','M','H','J','L'],trips:20},
    {dir:'0',seq:['U','V','W','M','H','E'],trips:10},
    {dir:'0',seq:['G','V','W','M','H','E'],trips:10},
    {dir:'1',seq:['L','J','H','M','W'],trips:20}
  ],dist)
  assert.deepEqual(tree.stops,['U','V','W','M','H','J','L'])
  assert.deepEqual(tree.branches.map(b=>[b.parent,b.from,b.stops]),[['','H',['E']],['','V',['G']]])
  assert.deepEqual(tree.shaping,[0,1,2])
  assert.equal(tree.partial,0)
})
test('routeTree folds short one-way runs and leaves out detours that rejoin',()=>{
  const pos:Record<string,number>={A:0,B:1,X:1.5,C:2,D:3,E:4,P:10,Q:11,R:12}
  const dist=(a:string,b:string)=>Math.abs(pos[a]-pos[b])
  // X is served inbound only, between B and C.
  assert.deepEqual(routeTree([{dir:'0',seq:['A','B','C','D'],trips:3},{dir:'1',seq:['D','C','X','B','A'],trips:3}],dist).stops,['A','B','X','C','D'])
  // A long detour can't be a tree: it stays out and is counted.
  const t=routeTree([{dir:'0',seq:['A','B','C','D','E'],trips:3},{dir:'1',seq:['E','P','Q','R','A'],trips:3}],dist)
  assert.deepEqual(t.stops,['A','B','C','D','E'])
  assert.equal(t.partial,1)
  // Rare patterns don't shape the map, and without direction_id nothing is reversed.
  assert.deepEqual(routeTree([{dir:'',seq:['A','B'],trips:30},{dir:'',seq:['B','A','Z'],trips:2}],dist).stops,['A','B'])
  assert.deepEqual(routeTree([{dir:'',seq:['A','B'],trips:3},{dir:'',seq:['B','A','Z'],trips:2}],dist).stops,['Z','A','B'])
  // A one-way run next to a branch's start goes into the branch.
  const b=routeTree([{dir:'0',seq:['A','B','C'],trips:9},{dir:'0',seq:['W','B','C'],trips:9},{dir:'1',seq:['C','B','P','W'],trips:9}],dist)
  assert.deepEqual(b.branches.map(k=>[k.from,k.stops]),[['B',['P','W']]])
})
test('patternRows pairs directions and folds short turns into the row they overlap',()=>{
  const rows=patternRows([
    {dir:'0',seq:['W','M','H','J','L'],trips:20},
    {dir:'0',seq:['U','V','W','M','H','E'],trips:10},
    {dir:'1',seq:['L','J','H','M','W'],trips:20},
    {dir:'1',seq:['E','H','M','W','V','U'],trips:10},
    {dir:'0',seq:['W','M','H'],trips:4}
  ],()=>1)
  assert.deepEqual(rows,[[0,2,4],[1,3]])
})
test('headway is the median daytime gap on the busiest service',()=>{
  const at=(service:string,...hours:number[])=>hours.map(h=>({service,t:h*3600}))
  assert.equal(headway([...at('WK',5,6,6.25,6.5,6.75,7,8,21),...at('SA',9,10)]),'15')
  assert.equal(headway(at('WK',7,8)),'')
  assert.equal(headway([{service:'WK',t:-1},{service:'WK',t:-1}]),'')
})
test('stationName drops the travel direction',()=>{
  assert.equal(stationName('70th Ave SB'),'70th Ave')
  assert.equal(stationName('Academy & Palmer Park (NB)'),'Academy & Palmer Park')
  assert.equal(stationName('Clear Creek-Federal Station Northbound'),'Clear Creek-Federal Station')
  assert.equal(stationName('SB'),'SB')
  assert.equal(stationName('Westbury'),'Westbury')
})
test('mergeStops joins a stop named more fully close by, and ignores compass letters',()=>{
  assert.equal(stopKey('W 112th Ave & Federal Blvd NB'),stopKey('112th Ave & Federal Blvd SB'))
  const at=(id:string,name:string,dy:number)=>({id,name,lat:39.88+dy/111320,lon:-105.02})
  const g=mergeStops([at('a','Federal Blvd & W 104th Ave SB',0),at('b','Federal Blvd/W 104th Ave BRT NB',45),at('c','Federal Blvd & 104th Ave BRT',300)])
  assert.equal(g.get('a'),g.get('b'))
  assert.equal(g.get('c'),'c')
})
test('MMT-style feed: opposite-side stops merge into shared stations',async()=>{
  const feed={
    'routes.txt':'route_id,route_short_name,route_long_name,route_type,route_color\n1,1,One,3,ff0000\n2,2,Two,3,0000ff\n',
    'trips.txt':'route_id,service_id,trip_id,direction_id\n1,S,t1,0\n1,S,t2,1\n2,S,t3,0\n',
    'stop_times.txt':'trip_id,stop_id,stop_sequence,timepoint\nt1,a,1,1\nt1,b,2,0\nt1,c,3,1\nt2,c2,1,1\nt2,b2,2,0\nt2,a2,3,1\nt3,b2,1,1\nt3,d,2,1\n',
    'stops.txt':'stop_id,stop_name,stop_lat,stop_lon\na,Main/1st,38.80,-104.8\na2,1st & Main,38.8003,-104.8\nb,Main/2nd,38.81,-104.8\nb2,2nd & Main (SB),38.8103,-104.8\nc,Main/3rd,38.82,-104.8\nc2,Main/3rd,38.8203,-104.8\nd,Oak/2nd,38.81,-104.78\n',
    'calendar.txt':'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday\nS,1,1,1,1,1,0,0\n'
  }
  const p=await readFeed(zip(feed))
  assert.equal(p.stops.length,4)
  const [one,two]=p.routes
  assert.equal(one.stops.length,3)
  assert.equal(one.stops[1],two.stops[0])                      // 2nd & Main is one shared station
  const b=p.stops.find(s=>s.id===one.stops[1])!
  assert.equal(b.trips,3)
  assert.equal(b.timepoint,true)
  assert.equal(p.stops.find(s=>s.id===one.stops[0])!.timepoint,true)
  assert.deepEqual(one.days,['Mon','Tue','Wed','Thu','Fri'])
  assert.ok(isProject(p))
})

test('route selection filters trips and Flex areas before enforcing route limits',async()=>{
  const routes=flex['routes.txt']+Array.from({length:210},(_,i)=>'1,X'+i+',,Unused,3,,0').join('\n')
  const file=zip({...flex,'routes.txt':routes,'trips.txt':flex['trips.txt'].replace('R1,S1,T2','X0,S1,T2')})
  const result=await readFeed(file,async rows=>{
    assert.equal(rows.length,211)
    return new Set(['R1'])
  })
  assert.deepEqual(result.zones.map(z=>z.name),['Metro Mobility'])
  await assert.rejects(readFeed(file,async()=>undefined),{name:'AbortError'})
})

test('patterns that leave the main line import as branches with their own headways',async()=>{
  const p=await readFeed(zip(branching()))
  assert.equal(p.routes.length,1)
  const [r]=p.routes,name=(id:string)=>p.stops.find(s=>s.id===id)!.name
  assert.deepEqual(r.stops.map(name),['US 36 Station','112th Ave & Newland St','112th Ave & Federal Blvd','Westminster Station','Clear Creek Station','Hampden Ave','Littleton Station'])
  assert.deepEqual(r.branches!.map(b=>[name(b.from),b.stops.map(name),b.frequency]),[
    ['Hampden Ave',['Englewood Ave'],'15'],['112th Ave & Federal Blvd',['Zuni St','Wagon Road'],'30']])
  assert.equal(r.frequency,'7')                                // gaps of 7 and 8 minutes where every pattern runs
  assert.equal(importNotes.get(p)?.partial,0)
  assert.ok(isProject(p))
})
test('the second import step can send patterns to separate routes',async()=>{
  let seen:string[]=[]
  const p=await readFeed(zip(branching()),async rows=>new Set(rows.map(r=>r.route_id)),async choices=>{
    seen=choices[0].rows.map(r=>r.label)
    return new Map([['F',[0,1,1]]])
  })
  assert.deepEqual(seen,['Westminster Station – Littleton Station','US 36 Station – Englewood Ave','Wagon Road – Englewood Ave'])
  assert.deepEqual(p.routes.map(r=>[r.name,r.code,r.stops.length,r.branches?.length??0,r.frequency]),[['Federal BRT','FBRT',4,0,'15'],['Federal BRT 2','FBRT2',7,1,'15']])
  assert.ok(isProject(p))
  // Without the second step, or with a single route, nothing is split.
  const whole=feedProject(new Uint8Array(await zip(branching()).arrayBuffer()),'x')
  assert.equal(whole.routes.length,1)
})
