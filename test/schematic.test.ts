import { test } from 'node:test'
import assert from 'node:assert/strict'
import {blank,pt,newRoute,stopAt,isProject,sample,corridorDemo,length,minus,type Project} from '../src/model.ts'
import {crosses,overlaps,compact,warp,straightenNetwork,dropStraightBends,gridLayout,chains} from '../src/schematic.ts'

const straight=(a:{x:number,y:number},b:{x:number,y:number})=>{const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y);return dx<.01||dy<.01||Math.abs(dx-dy)<.01}
function edges(p:Project){
  const all=new Map(p.stops.map(s=>[s.id,s])),out:[{x:number,y:number},{x:number,y:number}][]=[]
  for(const r of p.routes)for(let i=1;i<r.stops.length;i++)out.push([all.get(r.stops[i-1])!,all.get(r.stops[i])!])
  return out
}
const coincident=(p:Project)=>new Set(p.stops.map(s=>s.x+','+s.y)).size!==p.stops.length
function jagged(){
  // A wobbly west–east route crossed by a wobbly north–south one at a shared stop.
  const p=blank('J');p.grid=12
  const add=(x:number,y:number)=>{const s=stopAt(pt(x,y),'S');p.stops.push(s);return s.id}
  const mid=add(300,305)
  const a=newRoute(0),b=newRoute(1)
  a.stops=[add(0,0),add(97,12),add(203,-9),mid,add(410,290),add(500,318),add(611,301)]
  b.stops=[add(310,0),add(296,110),add(318,190),mid,add(290,420),add(306,515)]
  p.routes.push(a,b)
  return p
}
test('crosses and overlaps',()=>{
  assert.ok(crosses(pt(0,0),pt(10,10),pt(0,10),pt(10,0)))
  assert.ok(!crosses(pt(0,0),pt(10,10),pt(10,10),pt(20,0)))   // touching at an end
  assert.ok(overlaps(pt(0,0),pt(10,0),pt(5,0),pt(20,0)))
  assert.ok(!overlaps(pt(0,0),pt(10,0),pt(10,0),pt(20,0)))    // end to end
  assert.ok(!overlaps(pt(0,0),pt(10,0),pt(0,5),pt(10,5)))     // parallel
})
test('compact scales to the target spacing about the middle',()=>{
  const p=jagged()
  const k=compact(p,48)
  assert.ok(k<1)
  const gaps=edges(p).map(([a,b])=>length(minus(a,b))).sort((a,b)=>a-b)
  assert.ok(Math.abs(gaps[Math.floor(gaps.length/2)]-48)<1)
})
test('straightenNetwork leaves every edge straight or 45°, on the grid, without collisions',()=>{
  const p=jagged()
  const shared=p.routes[0].stops[3]
  straightenNetwork(p)
  for(const [a,b] of edges(p))assert.ok(straight(a,b),`edge ${a.x},${a.y} → ${b.x},${b.y}`)
  for(const s of p.stops){assert.equal(s.x%12,0);assert.equal(s.y%12,0)}
  assert.ok(!coincident(p))
  assert.equal(p.routes[0].stops[3],shared)
  assert.equal(p.routes[1].stops[3],shared)
  // The east–west route still runs west to east, and the north–south one north to south.
  const all=new Map(p.stops.map(s=>[s.id,s]))
  const xs=p.routes[0].stops.map(id=>all.get(id)!.x),ys=p.routes[1].stops.map(id=>all.get(id)!.y)
  assert.deepEqual(xs,[...xs].sort((a,b)=>a-b))
  assert.deepEqual(ys,[...ys].sort((a,b)=>a-b))
  assert.ok(isProject(p))
})
test('warp moves zones and labels with the stops around them',()=>{
  const p=blank('W')
  p.stops=[stopAt(pt(0,0),'A'),stopAt(pt(100,0),'B')]
  p.zones.push({id:'z',name:'Z',type:'Microtransit',color:'#9060f1',visible:true,points:[pt(0,10),pt(100,10),pt(50,60)],label:pt()})
  p.notes.push({...pt(0,-10),id:'n',text:'N',size:14,color:'#000000'})
  const before=new Map(p.stops.map(s=>[s.id,pt(s.x,s.y)]))
  for(const s of p.stops)s.y+=50
  warp(p,before)
  assert.ok(p.zones[0].points.every(q=>Math.abs(q.y-[60,60,110][p.zones[0].points.indexOf(q)])<1))
  assert.ok(Math.abs(p.notes[0].y-40)<1)
})
test('dropStraightBends removes shape points on a straight run only',()=>{
  const p=blank('B'),r=newRoute(0)
  p.stops=[stopAt(pt(0,0),'A'),{...stopAt(pt(48,0),'b'),bend:true},{...stopAt(pt(96,0),'c'),bend:true},stopAt(pt(144,48),'D')]
  r.stops=p.stops.map(s=>s.id);p.routes.push(r)
  assert.equal(dropStraightBends(p),1)
  assert.deepEqual(p.stops.map(s=>s.name),['A','c','D'])
})
test('the demos straighten without collisions or broken projects',()=>{
  for(const p of [sample(),corridorDemo()]){
    const zone=p.zones[0]?.points.length
    straightenNetwork(p)
    assert.ok(!coincident(p))
    assert.ok(isProject(p))
    if(zone)assert.equal(p.zones[0].points.length,zone)
    const crooked=edges(p).filter(([a,b])=>!straight(a,b)).length
    assert.ok(crooked<=2,`${p.name}: ${crooked} crooked edges`)
  }
})

const stationsOf=(p:Project,i:number)=>p.routes[i].stops.filter(id=>!p.stops.find(s=>s.id===id)!.bend)
test('gridLayout routes every chain straight or 45°, keeping stations and their order',()=>{
  const p=jagged()
  const before=p.routes.map((_,i)=>stationsOf(p,i))
  const r=gridLayout(p)
  assert.equal(r.failed,0)
  for(const [a,b] of edges(p))assert.ok(straight(a,b),`edge ${a.x},${a.y} → ${b.x},${b.y}`)
  assert.deepEqual(p.routes.map((_,i)=>stationsOf(p,i)),before)
  assert.ok(!coincident(p))
  assert.ok(isProject(p))
})
test('gridLayout spaces stations at least two grid steps apart where there is room',()=>{
  const p=jagged()
  gridLayout(p)
  const all=new Map(p.stops.map(s=>[s.id,s]))
  for(let i=0;i<2;i++){
    const ids=stationsOf(p,i)
    for(let j=1;j<ids.length;j++){
      const a=all.get(ids[j-1])!,b=all.get(ids[j])!
      assert.ok(Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))>=2*p.grid)
    }
  }
})
test('chains split a loop so every chain joins two different stops',()=>{
  const p=blank('L'),r=newRoute(0)
  p.stops=[[0,0],[100,0],[100,100],[0,100]].map(([x,y],i)=>stopAt(pt(x,y),'S'+i))
  r.stops=p.stops.map(s=>s.id);r.loop=true;p.routes.push(r)
  const {chains:list}=chains(p)
  assert.ok(list.length>=2)
  assert.ok(list.every(c=>c.from!==c.to))
  const q=structuredClone(p)
  assert.equal(gridLayout(q).failed,0)
  assert.ok(edges(q).every(([a,b])=>straight(a,b)))
})
test('the demos lay out on the grid without failures',()=>{
  for(const p of [sample(),corridorDemo()]){
    const stations=p.stops.filter(s=>!s.bend).length,zone=p.zones[0]?.points.length
    const r=gridLayout(p)
    assert.equal(r.failed,0,p.name)
    assert.ok(edges(p).every(([a,b])=>straight(a,b)),p.name)
    assert.equal(p.stops.filter(s=>!s.bend).length,stations)
    assert.ok(!coincident(p))
    assert.ok(isProject(p))
    if(zone)assert.equal(p.zones[0].points.length,zone)
  }
})
