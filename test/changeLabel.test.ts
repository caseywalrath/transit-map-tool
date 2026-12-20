import { test } from 'node:test'
import assert from 'node:assert/strict'
import {blank,pt,newRoute,stopAt} from '../src/model.ts'
import {describeChange} from '../src/changeLabel.ts'

function map(){
  const p=blank('Test'),r=newRoute(0)
  p.stops=[stopAt(pt(0,0),'Central'),stopAt(pt(48,0),'Market St'),stopAt(pt(96,0),'Pier')]
  r.stops=p.stops.map(s=>s.id);r.name='Crosstown'
  p.routes.push(r)
  return p
}
const step=(change:(p:ReturnType<typeof map>)=>void)=>{
  const before=map(),after=structuredClone(before)
  change(after)
  return describeChange(before,after)?.label
}

test('names a single moved, renamed, recolored or hidden item',()=>{
  assert.equal(step(p=>{p.stops[1].x+=24}),'Moved Market St')
  assert.equal(step(p=>{p.stops[1].label=pt(4,-20)}),'Moved Market St label')
  assert.equal(step(p=>{p.stops[0].name='Union'}),'Renamed Union')
  assert.equal(step(p=>{p.routes[0].color='#123456'}),'Recolored Crosstown')
  assert.equal(step(p=>{p.routes[0].visible=false}),'Hid Crosstown')
  assert.equal(step(p=>{p.routes[0].frequency='4'}),'Edited Crosstown')
})
test('counts several items and names additions and deletions before the routes they touch',()=>{
  assert.equal(step(p=>{for(const s of p.stops)s.y+=24}),'Moved 3 stops')
  assert.equal(step(p=>{p.stops[0].x+=1;p.routes[0].color='#123456'}),'Edited 2 items')
  assert.equal(step(p=>{p.stops.splice(1,1);p.routes[0].stops.splice(1,1)}),'Deleted Market St')
  assert.equal(step(p=>{const s=stopAt(pt(144,0),'Airport');p.stops.push(s);p.routes[0].stops.push(s.id)}),'Added Airport')
})
test('falls back to map settings, and to nothing when the map is unchanged',()=>{
  assert.equal(step(p=>{p.grid=48}),'Changed map settings')
  assert.equal(step(()=>{}),undefined)
})
