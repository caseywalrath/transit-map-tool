import { test } from 'node:test'
import assert from 'node:assert/strict'
import {blank,pt,newRoute,stopAt,isProject,type Project} from '../src/model.ts'
import {network,scoreStops,planStops,simplifyStops} from '../src/simplify.ts'

// Two routes share a trunk A–B–C–D and split at D: one to E, one to F.
// Minor stops sit along the trunk and the branches.
function sample(){
  const p=blank('T');p.grid=12
  const s=(name:string,x:number,y:number,extra={})=>{const k={...stopAt(pt(x,y),name),...extra};p.stops.push(k);return k.id}
  const A=s('A',0,0),m1=s('m1',100,2),B=s('B',200,0,{timepoint:true,trips:40}),m2=s('m2',300,1),C=s('Downtown Transit Center',400,0),
    m3=s('m3',500,-1),D=s('D',600,0),m4=s('m4',720,10),E=s('E',800,200),m5=s('m5',720,-10,{trips:80}),F=s('F',800,-200)
  const r1=newRoute(0),r2=newRoute(1)
  r1.stops=[A,m1,B,m2,C,m3,D,m4,E];r2.stops=[A,m1,B,m2,C,m3,D,m5,F]
  p.routes.push(r1,r2)
  return {p,ids:{A,m1,B,m2,C,m3,D,m4,E,m5,F}}
}
const names=(p:Project,ids:Iterable<string>)=>[...ids].map(id=>p.stops.find(s=>s.id===id)!.name).sort()
test('network marks terminals and junctions as structural',()=>{
  const {p}=sample()
  assert.deepEqual(names(p,network(p).structural),['A','D','E','F'])
})
test('scores rank timepoints, then names and trips',()=>{
  const {p,ids}=sample()
  const score=scoreStops(p)
  assert.equal(score.get(ids.A),Infinity)
  assert.ok(score.get(ids.B)!>score.get(ids.C)!)
  assert.ok(score.get(ids.C)!>score.get(ids.m5)!)
  assert.ok(score.get(ids.m5)!>score.get(ids.m4)!)
})
test('planStops keeps structure at 0, all at 1, and the best in between',()=>{
  const {p}=sample()
  assert.deepEqual(names(p,planStops(p,0).keep),['A','D','E','F'])
  assert.equal(planStops(p,1).keep.size,11)
  assert.deepEqual(names(p,planStops(p,2/7).keep),['A','B','D','Downtown Transit Center','E','F'])
})
test('simplifyStops turns dropped stops into shape points and thins straight runs',()=>{
  const {p,ids}=sample()
  const r=simplifyStops(p,2/7)
  assert.equal(r.stations,6)
  // m1, m2 and m3 sit almost on the trunk line, so they go; m4 and m5 turn the branches, so they stay as bends.
  assert.equal(r.removed,3)
  assert.deepEqual(p.routes[0].stops,[ids.A,ids.B,ids.C,ids.D,ids.m4,ids.E])
  assert.deepEqual(p.routes[1].stops,[ids.A,ids.B,ids.C,ids.D,ids.m5,ids.F])
  assert.equal(p.stops.find(s=>s.id===ids.m4)!.bend,true)
  assert.ok(isProject(p))
})
test('without thinning every stop stays, as a station or a shape point',()=>{
  const {p}=sample()
  const r=simplifyStops(p,0,false)
  assert.equal(r.removed,0)
  assert.equal(p.stops.length,11)
  assert.equal(p.stops.filter(s=>s.bend).length,7)
})
test('a loop route keeps its first stop',()=>{
  const p=blank('L'),r=newRoute(0)
  p.stops=[[0,0],[100,0],[100,100],[0,100]].map(([x,y],i)=>stopAt(pt(x,y),'S'+i))
  r.stops=p.stops.map(s=>s.id);r.loop=true;p.routes.push(r)
  simplifyStops(p,0)
  assert.equal(p.stops.find(s=>s.id===r.stops[0])!.bend,undefined)
})
