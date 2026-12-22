import { test } from 'node:test'
import assert from 'node:assert/strict'
import {length,minus,blank,pt,newRoute,stopAt,isProject,type Project,type Stop} from '../src/model.ts'
import {layout} from '../src/geometry.ts'
import {canJoin,joinBends,detachBend,isJunction,joinableBend,junctionsAmong} from '../src/junctions.ts'

const settings={view:'network' as const,routeId:'',layout:'drawn' as const,sx:1,sy:1}
// Two routes from different stations to a shared station R, each turning at its own bend on the way.
function twoRoutes(){
  const p:Project=blank('T')
  const add=(x:number,y:number,name:string,bend=false)=>{const s:Stop={...stopAt(pt(x,y),name),...bend?{bend:true}:{}};p.stops.push(s);return s}
  const s1=add(0,0,'North'),s2=add(0,240,'South'),r=add(480,120,'Central')
  const j1=add(240,120,'Bend',true),j2=add(240,120,'Bend',true)
  const a=newRoute(0),b=newRoute(1)
  a.name='A';b.name='B'
  a.stops=[s1.id,j1.id,r.id];b.stops=[s2.id,j2.id,r.id]
  p.routes.push(a,b)
  return {p,a,b,j1,j2,r}
}

test('bends of two routes join into one junction, and a route can detach from it',()=>{
  const {p,a,b,j1,j2}=twoRoutes()
  assert.ok(canJoin(p,j2.id,j1.id))
  assert.equal(joinableBend(p,pt(242,118),5,j2.id)?.id,j1.id)
  assert.ok(joinBends(p,j2.id,j1.id))
  assert.deepEqual(b.stops[1],j1.id)
  assert.ok(!p.stops.some(s=>s.id===j2.id))
  assert.ok(isJunction(p,j1.id))
  assert.ok(isProject(p))
  const own=detachBend(p,b.id,j1.id)!
  assert.equal(b.stops[1],own.id)
  assert.equal(a.stops[1],j1.id)
  // It moves off the junction, to the inside of its own turn, and stays apart there.
  assert.ok(length(minus(own,j1))>=24)
  assert.ok(own.y>j1.y&&own.bend&&own.apart)
  assert.ok(isProject(JSON.parse(JSON.stringify(p))))
  assert.ok(!isJunction(p,j1.id))
})
test('a route never joins its own bend',()=>{
  const {p,a,j1,j2}=twoRoutes()
  a.stops.splice(2,0,j2.id)
  assert.ok(!canJoin(p,j2.id,j1.id))
  assert.ok(!joinBends(p,j2.id,j1.id))
  assert.equal(joinableBend(p,pt(240,120),5,undefined,a),undefined)
})
test('Route view runs routes together from a junction',()=>{
  const {p,a,b,j1,j2}=twoRoutes()
  const view={...settings,view:'route' as const,routeId:a.id,layout:'horizontal' as const}
  p.routeViews={[a.id]:{routes:[b.id]} as NonNullable<Project['routeViews']>[string]}
  // Apart, the routes only meet at Central.
  let d=layout(p,view)
  assert.ok(!d.plan!.junctions.size)
  assert.deepEqual(d.plan!.legStops.get(a.id)!.length,2)
  joinBends(p,j2.id,j1.id)
  assert.deepEqual([...junctionsAmong(p,[a,b])],[j1.id])
  d=layout(p,view)
  assert.equal(d.fallback,undefined)
  assert.deepEqual(d.plan!.legStops.get(a.id),a.stops)
  assert.deepEqual(d.plan!.legStops.get(b.id),b.stops)
  // From the junction to Central both lines share one band: parallel lanes.
  const [ja,jb]=[a.id,b.id].map(id=>d.tracks.get(id)!)
  assert.ok(Math.abs(ja.at(-1)!.y-jb.at(-1)!.y)>1,'separate lanes at Central')
  const junction=d.stops.get(j1.id)!
  assert.ok(junction.bend,'drawn as a plain corner')
  // In one route's own Route view the junction is just a bend.
  delete p.routeViews
  assert.equal(layout(p,view).plan!.junctions.size,0)
})

test('a detached bend is drawn where it is, close to the junction, until it joins again',()=>{
  const {p,b,j1,j2}=twoRoutes()
  joinBends(p,j2.id,j1.id)
  const own=detachBend(p,b.id,j1.id,pt(j1.x,j1.y+8))!
  const drawn=()=>layout(p,settings).stops.get(own.id)!
  assert.equal(drawn().y,j1.y+8)
  delete own.apart
  assert.equal(drawn().y,j1.y,'an ordinary corner that close is drawn as one with the junction')
  own.apart=true
  assert.ok(joinBends(p,j1.id,own.id))
  assert.equal(own.apart,undefined)
})
