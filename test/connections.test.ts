import {test} from 'node:test'
import assert from 'node:assert/strict'
import {hiddenInSource,resizeInset,resizeInsetSource,zoomInset,insetSource} from '../src/insets.ts'
import {sample,runsOn,setServiceDay,blank,stopAt,pt,newRoute,type Settings,isProject} from '../src/model.ts'
import {layout as layoutOf} from '../src/geometry.ts'
import {transfersAt,showConnections} from '../src/connections.ts'

test('connections count only routes that call at the stop, on the chosen day, then walking transfers',()=>{
  const p=blank('Transfers')
  p.stops=[pt(0,0),pt(100,0),pt(200,0),pt(100,100),pt(100,-100),pt(130,0)].map((q,i)=>stopAt(q,String(i)))
  const [a,b,c,dn,up,near]=p.stops.map(s=>s.id)
  const trunk={...newRoute(0),stops:[a,b,c]}
  const calls={...newRoute(1),stops:[up,b,dn]}
  const passes={...newRoute(2),stops:[up,b,dn],skipped:[b]}
  const walk={...newRoute(3),stops:[near,dn]}
  const bus={...newRoute(4),mode:'Bus',stops:[up,b]}
  p.routes=[trunk,calls,passes,walk,bus]
  p.transfers=[[b,near]]
  const v:Settings={view:'route',routeId:trunk.id,layout:'drawn',sx:1,sy:1}
  const at=transfersAt(p,v,trunk)
  assert.deepEqual(at.get(b)!.map(t=>[t.r.id,t.walk]),[[calls.id,false],[bus.id,false],[walk.id,true]])
  assert.ok(!at.has(a)&&!at.has(c))
  bus.days=['Sat'];calls.visible=false
  assert.deepEqual(transfersAt(p,{...v,serviceDay:'Weekday'},trunk).get(b)!.map(t=>t.r.id),[walk.id])
  assert.ok(showConnections(v)&&!showConnections({...v,connections:false}))
})
test('Route view draws connection chips at their stops in each layout, as interchanges',async()=>{
  Object.assign(globalThis,{FONT_DATA:'',EXTRA_FONTS:{}})
  const {artwork}=await import('../src/render.ts')
  const p=sample(),trunk=p.routes[0]
  const expected=[...transfersAt(p,{view:'route',routeId:trunk.id,layout:'drawn',sx:1,sy:1},trunk).values()].reduce((n,l)=>n+l.length,0)
  assert.ok(expected>0)
  for(const layout of ['drawn','horizontal','vertical'] as const)for(const flipped of [false,true]){
    const v:Settings={view:'route',routeId:trunk.id,layout,sx:1,sy:1,flipped}
    const d=layoutOf(p,v),art=artwork(p,v,d)
    assert.equal((art.match(/class="connectionChip"/g)||[]).length,expected,layout)
    assert.ok(!art.includes('NaN'))
    // Chips sit below a horizontal line and left of a vertical one.
    const first=[...art.matchAll(/class="connectionChip" transform="translate\(([-\d.]+) ([-\d.]+)\)"/g)].map(m=>[Number(m[1]),Number(m[2])])
    const line=[...d.stops.values()].find(s=>!s.bend)!
    if(layout==='horizontal')assert.ok(first.every(([,y])=>y>line.y))
    if(layout==='vertical')assert.ok(first.every(([x])=>x<line.x))
    const off=artwork(p,{...v,connections:false},d)
    // Stops with connections draw the interchange symbol.
    const stopsWith=transfersAt(p,v,trunk).size
    assert.ok((art.match(/<circle r="10.5"/g)||[]).length>=stopsWith)
    assert.ok((off.match(/<circle r="10.5"/g)||[]).length<stopsWith)
    assert.ok(!off.includes('connectionChip'))
  }
})

test('insets and badges validate before opening a project',()=>{
  const p=blank('Detail')
  p.insets=[{center:pt(),frame:pt(),zoom:2,width:200,height:120,visible:true}]
  p.badgeScale=125
  assert.ok(isProject(p))
  p.insets[0].style='Lifted'
  assert.ok(isProject(JSON.parse(JSON.stringify(p))))
  assert.ok(!isProject({...p,insets:[{...p.insets[0],style:'unknown' as never}]}))
  p.insets[0].zoom=0
  assert.ok(!isProject(p))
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
