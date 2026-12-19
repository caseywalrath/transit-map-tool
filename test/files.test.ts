import { test } from 'node:test'
import assert from 'node:assert/strict'
import {zipSync,strToU8} from 'fflate'
import {isProject,pt} from '../src/model.ts'
import {simplifyRing} from '../src/geometry.ts'
// files.ts pulls in render.ts, which reads a font constant esbuild defines at build time.
;(globalThis as {FONT_DATA?:string}).FONT_DATA=''
const {readFeed}=await import('../src/files.ts')

const zip=(files:Record<string,string>)=>new File([zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)])))],'flex.zip')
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
