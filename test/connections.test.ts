import {test} from 'node:test'
import assert from 'node:assert/strict'
import {hiddenInSource,resizeInset,resizeInsetSource,zoomInset,insetSource} from '../src/insets.ts'
import {sample,runsOn,setServiceDay,blank,stopAt,pt,newRoute,type Settings,isProject} from '../src/model.ts'
import {layout} from '../src/geometry.ts'
import {connections} from '../src/connections.ts'

test('crossings without transfer stops project onto both straight layouts',()=>{
  const p=blank('Crossing')
  p.stops=[pt(0,0),pt(200,0),pt(50,-40),pt(50,40)].map((q,i)=>stopAt(q,String(i)))
  p.routes=[newRoute(0),newRoute(1)]
  p.routes.forEach((r,i)=>r.stops=p.stops.slice(i*2,i*2+2).map(s=>s.id))
  const v:Settings={view:'route',routeId:p.routes[0].id,layout:'horizontal',sx:1,sy:1}
  const [h]=connections(p,v,layout(p,v))
  assert.equal(h.a.x,24);assert.equal(h.b.x,24)
  v.layout='vertical'
  const [vertical]=connections(p,v,layout(p,v))
  assert.equal(vertical.a.y,17.5);assert.equal(vertical.b.y,17.5)
  v.flipped=true
  const ids=[...p.routes[0].stops]
  const reversed=layout(p,v)
  assert.equal(reversed.stops.get(ids[0])!.y,70)
  assert.equal(connections(p,v,reversed)[0].a.y,52.5)
  v.layout='horizontal'
  assert.equal(connections(p,v,layout(p,v))[0].a.x,72)
  v.layout='drawn'
  assert.equal(layout(p,v).stops.get(ids[0])!.x,0)
  assert.deepEqual(p.routes[0].stops,ids)
  v.layout='vertical';v.flipped=false
  p.routes[1].visible=false
  assert.equal(connections(p,v,layout(p,v)).length,0)
  p.routes[1].visible=true;p.routes[1].stops=[...p.routes[0].stops]
  const [parallel]=connections(p,v,layout(p,v))
  assert.equal(parallel.a.x,parallel.b.x);assert.notEqual(parallel.a.x,0)
})
test('insets and badges validate before opening a project',()=>{
  const p=blank('Detail')
  p.insets=[{center:pt(),frame:pt(),zoom:2,width:200,height:120,visible:true}]
  p.badgeScale=125;p.badgeDensity=3
  assert.ok(isProject(p))
  p.insets[0].style='Lifted'
  assert.ok(isProject(JSON.parse(JSON.stringify(p))))
  assert.ok(!isProject({...p,insets:[{...p.insets[0],style:'unknown' as never}]}))
  p.insets[0].zoom=0
  assert.ok(!isProject(p))
})

test('hiding an intersection keeps it selectable and does not change network visibility',()=>{
  const p=sample()
  const v:Settings={view:'route',routeId:p.routes[0].id,layout:'drawn',sx:1,sy:1}
  const drawing=layout(p,v),id=connections(p,v,drawing)[0].id
  v.connectionOptions=new Map([[v.routeId,{hidden:new Set([id]),labels:new Set()}]])
  const available=new Set<string>()
  assert.ok(!connections(p,v,drawing,available).some(s=>s.id===id))
  assert.ok(available.has(id))
  assert.equal(p.routes.find(r=>r.id===id)?.visible,true)
})

test('inset resize anchors the opposite corner and keeps content stationary at the size limits',()=>{
  const i={center:pt(50,30),frame:pt(20,10),width:200,height:120,zoom:2,visible:true}
  assert.deepEqual(resizeInset(i,'nw',pt(100,80)),{center:pt(70,35),frame:pt(100,30),width:120,height:100})
  assert.deepEqual(resizeInset(i,'e',pt(600,80)),{center:pt(150,30),frame:pt(20,10),width:600,height:120})
  assert.deepEqual(zoomInset(i,pt(160,90),2),{center:pt(60,35),zoom:4})
})

test('microtransit schedules default to every day and only filter microtransit zones',()=>{
  const p=sample(),z=p.zones[0]
  assert.ok(runsOn(z,'Saturday'))
  setServiceDay(z,'Saturday',false)
  assert.ok(!runsOn(z,'Saturday'))
  assert.ok(runsOn(z,'Sunday')&&runsOn(z,'Weekday')&&runsOn(z))
  assert.ok(isProject(JSON.parse(JSON.stringify(p))))
  z.type='Fare zone'
  assert.ok(runsOn(z,'Saturday'))
})

test('inset source follows zoom and joins facing edges without crossing overlapping frames',()=>{
  const i={center:pt(50,30),frame:pt(140,10),width:200,height:120,zoom:2,visible:true,showSource:true}
  assert.deepEqual(insetSource(i),{x:0,y:0,width:100,height:60,lines:[[pt(100,0),pt(140,10)],[pt(100,60),pt(140,130)]]})
  assert.deepEqual(insetSource({...i,frame:pt(0,-150)}).lines,[[pt(0,0),pt(0,-30)],[pt(100,0),pt(200,-30)]])
  assert.deepEqual(insetSource({...i,frame:pt(20,10)}).lines,[])
  assert.equal(insetSource({...i,zoom:4}).width,50)
})

test('source handles preserve the opposite corner and aspect ratio across zoom limits',()=>{
  const i={center:pt(50,30),frame:pt(140,10),width:200,height:120,zoom:2,visible:true}
  for(const corner of ['nw','ne','sw','se']){
    const sx=corner.includes('w')?-1:1,sy=corner.includes('n')?-1:1
    for(const [dx,dy,zoom] of [[-50,-30,4],[300,0,1],[-200,-120,5],[12,-20,2]]){
      const next={...i,...resizeInsetSource(i,corner,pt(dx*sx,dy*sy))}
      const box=insetSource(next)
      assert.equal(next.zoom,zoom)
      assert.equal(box.width/box.height,200/120)
      assert.equal(box.x+(sx<0?box.width:0),sx<0?100:0)
      assert.equal(box.y+(sy<0?box.height:0),sy<0?60:0)
    }
  }
})

test('source filters are local to visible inset areas and independent of inset detail settings',()=>{
  const i={center:pt(50,30),frame:pt(140,10),width:200,height:120,zoom:2,visible:true,hideSourceStopLabels:true,hideBadges:true}
  const hide=hiddenInSource([i,{...i,center:pt(130,30),hideSourceStopLabels:false,hideSourceBadges:true}])
  assert.ok(hide('labels',pt(30,20)))
  assert.ok(!hide('badges',pt(30,20)))
  assert.ok(hide('badges',pt(90,20)))
  assert.ok(!hide('labels',pt(120,20)))
  assert.ok(!hiddenInSource([{...i,visible:false}])('labels',pt(30,20)))
})
