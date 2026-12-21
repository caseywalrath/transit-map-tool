import { test } from 'node:test'
import assert from 'node:assert/strict'
import {blank,pt,corridorDemo,isProject,newRoute,stopAt,removeStop,swapKey} from '../src/model.ts'
import {layout} from '../src/geometry.ts'
import {pointKey,snapNear} from '../src/corridors.ts'
import {straighten,rayPoint} from '../src/straighten.ts'
const settings={view:'network' as const,routeId:'',layout:'drawn' as const,sx:1,sy:1}
function line(points:[number,number,boolean?][]){
  const p=blank('Test'),r=newRoute(0)
  p.stops=points.map(([x,y,bend])=>({...stopAt(pt(x,y),'S'),...bend?{bend:true}:{}}))
  r.stops=p.stops.map(s=>s.id)
  p.routes.push(r)
  return {p,r}
}
test('45° lock snaps to the nearest ray on the grid',()=>{
  assert.deepEqual(rayPoint(pt(0,0),pt(100,10),24),pt(96,0))
  assert.deepEqual(rayPoint(pt(0,0),pt(70,80),24),pt(72,72))
  assert.deepEqual(rayPoint(pt(24,24),pt(20,-55),24),pt(24,-48))
  assert.deepEqual(rayPoint(pt(0,0),pt(-50,52),0),pt(-51,51))
})
test('straighten removes small jogs and keeps deliberate elbows',()=>{
  const {p,r}=line([[0,0],[240,24],[480,24],[720,264]])
  // Each stop aligns to the one before it, so the jog does not move down the line.
  assert.equal(straighten(p,r,24),3)
  assert.deepEqual(p.stops.map(s=>[s.x,s.y]),[[0,0],[240,0],[480,0],[744,264]])
  assert.equal(straighten(p,r,24),0)
  const wide=line([[0,0],[240,120]])
  assert.equal(straighten(wide.p,wide.r,24),0)
})
test('straighten keeps shared stops and drops redundant bends',()=>{
  const {p,r}=line([[0,0],[120,0,true],[240,0],[264,120]])
  const other=newRoute(1);other.stops=[p.stops[3].id];p.routes.push(other)
  straighten(p,r,24)
  assert.equal(r.stops.length,3)
  assert.equal(p.stops.length,3)
  assert.deepEqual([p.stops[2].x,p.stops[2].y],[264,120])
})
test('a loop closes back to its first stop',()=>{
  const {p,r}=line([[0,0],[240,0],[240,240]])
  r.loop=true
  const d=layout(p,settings)
  const track=d.tracks.get(r.id)!
  assert.ok(length({x:track[0].x-track.at(-1)!.x,y:track[0].y-track.at(-1)!.y})<1e-9)
  assert.equal(d.segments.get(r.id)!.at(-1)!.index,3)
  assert.ok(isProject(JSON.parse(JSON.stringify(p))))
  const strip=layout(p,{...settings,view:'route',routeId:r.id,layout:'horizontal'})
  assert.equal(strip.stops.size,4)
})
const length=(q:{x:number,y:number})=>Math.hypot(q.x,q.y)
test('a lane swap trades places consistently through the bundle',()=>{
  const p=corridorDemo()
  const union=p.stops.find(s=>s.name==='Union')!
  const before=layout(p,settings).bands.get(pointKey(union))!
  const [a,,c]=before.ids
  p.laneSwaps=[swapKey(a,c)]
  const after=layout(p,settings)
  const band=after.bands.get(pointKey(union))!
  assert.equal(band.ids.indexOf(a),before.ids.indexOf(c))
  assert.equal(band.ids.indexOf(c),before.ids.indexOf(a))
  // Every shared span orders the swapped pair the same way relative to each other.
  const sides=new Set<number>()
  for(const b of after.bands.values())if(b.ids.includes(a)&&b.ids.includes(c))sides.add(Math.sign(b.offsets.get(a)!-b.offsets.get(c)!)*Math.sign(b.axis.x+b.axis.y))
  assert.equal(sides.size,1)
})
test('transfers are validated and follow deleted stops',()=>{
  const {p}=line([[0,0],[240,0],[240,240]])
  p.transfers=[[p.stops[0].id,p.stops[2].id]]
  assert.ok(isProject(p))
  removeStop(p,p.stops[2].id)
  assert.deepEqual(p.transfers,[])
  p.transfers=[[p.stops[0].id,'missing']]
  assert.equal(isProject(p),false)
})
test('a line keeps one width through a bundle and tapers where it leaves it',()=>{
  // Four lines share the middle stretch, three the stretch before it; one line runs alone first.
  const p=blank('Test'),add=(x:number,y:number)=>{const s=stopAt(pt(x,y),'S');p.stops.push(s);return s.id}
  const w=add(0,240),a=add(240,240),b=add(480,240),c=add(720,240),e=add(960,240),n=add(240,0),s=add(480,480)
  const route=(stops:string[])=>{const r=newRoute(p.routes.length);r.stops=stops;p.routes.push(r);return r}
  const one=route([w,a,b,c,e]);route([n,a,b,c,e]);route([n,a,b,c]);route([s,b,c,e])
  const runs=layout(p,settings).runs.get(one.id)!
  const widths=runs.map(r=>r.width)
  // Alone, then a taper down, then one width for the rest of the line.
  assert.ok(widths[0]>widths.at(-1)!)
  const bundle=widths.slice(1).filter(k=>Math.abs(k-widths.at(-1)!)<1e-9)
  assert.ok(bundle.length>=1)
  const after=widths.slice(widths.findIndex(k=>Math.abs(k-widths.at(-1)!)<1e-9))
  assert.ok(after.every(k=>Math.abs(k-widths.at(-1)!)<1e-9),`one width through the bundle: ${after}`)
  const steps=widths.slice(1,widths.length-after.length)
  assert.ok(steps.length>3,'the change is spread over several steps')
  for(let i=1;i<steps.length;i++)assert.ok(steps[i]<steps[i-1])
})
test('corners of different routes that nearly meet are drawn as one, and stations stay put',()=>{
  const piece=(route:string,coords:[number,number][],fixed:boolean[])=>({route,pts:coords.map(([x,y])=>pt(x,y)),fixed})
  const a=piece('a',[[0,0],[240,120],[720,120]],[true,false,true])
  const b=piece('b',[[0,240],[246,124],[720,120]],[true,false,true])
  const c=piece('c',[[480,-120],[480,116]],[true,false])
  const far=piece('d',[[0,400],[300,430]],[true,false])
  snapNear([a,b,c,far],11)
  assert.deepEqual(b.pts[1],a.pts[1],'the near corners meet')
  assert.deepEqual(a.pts[0],pt(0,0),'stations never move')
  assert.equal(c.pts[1].y,120,'a corner near another line moves onto it')
  assert.deepEqual(far.pts[1],pt(300,430),'a corner far from others stays')
  // Corners of one route are left alone even when close together.
  const own=piece('e',[[0,600],[100,600],[104,604],[200,604]],[true,false,false,true])
  snapNear([own],11)
  assert.deepEqual(own.pts[2],pt(104,604))
})
