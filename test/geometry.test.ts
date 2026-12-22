import { test } from 'node:test'
import assert from 'node:assert/strict'
import {blank,pt,sample,corridorDemo,isProject,newRoute,codeFrom,stopAt,removeRoute,removeStop,setService,setServiceDay,countStops,palette,textColor,WHITE_TEXT,luminance} from '../src/model.ts'
import {feature,prepare,canEdit,insertFeature,presets,type Kind} from '../src/features.ts'
import {lineColor,gridSizes,gridName,themeFor,themes,chooseStyle,modeStyle,additionalColors,parseHex,parseRGB,rgbValues,inSeason} from '../src/styles.ts'
import {elbow,snap,layout,nearest,world,unworld} from '../src/geometry.ts'
import {FLOOR} from '../src/corridors.ts'
const settings={view:'network' as const,routeId:'',layout:'drawn' as const,sx:1,sy:1}
test('grid, projection, octilinear path and reverse elbow',()=>{
  assert.deepEqual(snap(pt(47,-43),24),pt(48,-48))
  assert.deepEqual(nearest(pt(15,8),pt(),pt(12,0)),pt(12,0))
  assert.deepEqual(elbow(pt(),pt(60,36)),[pt(36,36)])
  assert.deepEqual(elbow(pt(),pt(60,36),true),[pt(24,0)])
  assert.deepEqual(world(0,0,0),pt(128,128))
})
test('sample preserves references and transfers after deleting a route',()=>{
  const p=sample()
  assert.ok(isProject(JSON.parse(JSON.stringify(p))))
  const central=p.stops.find(s=>s.name==='Central')!
  assert.equal(layout(p,settings).counts.get(central.id),2)
  removeRoute(p,p.routes[0])
  assert.equal(layout(p,settings).counts.get(central.id),1)
  removeStop(p,central.id)
  assert.equal(layout(p,settings).counts.has(central.id),false)
  assert.ok(isProject(p))
})
test('shared partial track has different lanes in both directions',()=>{
  const p=blank('Test')
  const a=newRoute(0),b=newRoute(1)
  p.routes.push(a,b)
  const stops=[0,24,72,96].map(x=>stopAt(pt(x),String(x)))
  p.stops=stops
  a.stops=[stops[0].id,stops[3].id]
  b.stops=[stops[2].id,stops[1].id]
  const d=layout(p,settings)
  assert.deepEqual(d.tracks.get(b.id),[pt(72,5),pt(24,5)])
  assert.deepEqual(d.tracks.get(a.id)?.filter(q=>q.y!==0),[pt(24,-5),pt(72,-5)])
})
test('route diagrams omit bends and preserve network geometry',()=>{
  const p=sample(),r=p.routes[3],before=structuredClone(p)
  const d=layout(p,{...settings,routeId:r.id,view:'route',layout:'vertical',sy:.5})
  assert.equal(d.stops.size,10)
  assert.deepEqual(d.tracks.get(r.id)?.at(-1),pt(0,315))
  assert.deepEqual(p,before)
})
test('project validator rejects malformed colors, IDs and references',()=>{
  const p=sample()
  p.routes[0].color='invalid'
  assert.equal(isProject(p),false)
  p.routes[0].color='#ff0099'
  p.routes[0].stops.push('missing')
  assert.equal(isProject(p),false)
})
test('automatic labels avoid the vertical track',()=>{
  const p=blank('Test'),r=newRoute(0)
  p.routes.push(r)
  p.stops=[0,96,192].map(y=>stopAt(pt(0,y),'Stop'))
  r.stops=p.stops.map(s=>s.id)
  const result=layout(p,settings)
  // A terminus may label past the end of the line; the stop between moves beside the track.
  const [top,middle,bottom]=[...result.stops.values()].map(s=>s.label)
  assert.ok(middle.x!==0&&(top.x!==0||top.y<0)&&(bottom.x!==0||bottom.y>0))
})
test('a loop has two visits to the terminal in route view',()=>{
  const p=sample(),r=p.routes[0]
  r.stops.push(r.stops[0])
  const result=layout(p,{...settings,routeId:r.id,view:'route',layout:'horizontal'})
  assert.equal(result.stops.size,r.stops.length)
  assert.equal(result.stops.get(r.stops[0])?.x,0)
})
test('shared corridors cap their total width through a turn, widening rather than thinning lines past a floor',()=>{
  for(const n of [2,3,4,5,8,12]){
    const p=blank('Spine')
    p.stops=[pt(0,0),pt(120,0),pt(120,-100)].map((q,i)=>stopAt(q,'S'+i))
    for(let i=0;i<n;i++){
      const r=newRoute(i)
      r.stops=p.stops.map(s=>s.id)
      if(i%2)r.stops.reverse()
      p.routes.push(r)
    }
    const d=layout(p,settings)
    const tracks=p.routes.map((r,i)=>i%2?d.tracks.get(r.id)!.toReversed():d.tracks.get(r.id)!)
    const width=d.runs.get(p.routes[0].id)![0].width
    // Within 22 while lines can thin; past that, lines stay at the floor and the corridor widens.
    assert.ok(width>=themeFor(p).width*FLOOR-.001)
    assert.ok(tracks.at(-1)![0].y-tracks[0][0].y+width<=Math.max(22,n*width+(n-1)*.5)+.001)
    for(const [i,[start,turn,end]] of tracks.entries()){
      assert.ok(Math.abs(start.y-(end.x-120))<.001)
      assert.equal(start.y,turn.y)
      assert.equal(end.x,turn.x)
      if(i)assert.ok(start.y-tracks[i-1][0].y>=width)
    }
  }
})
test('a limited route retains all track, but only served stops count and appear in a strip',()=>{
  const p=sample(),r=p.routes[0],s=p.stops.find(s=>s.name==='Central')!
  const before=layout(p,settings)
  setService(r,s.id,false)
  const d=layout(p,settings)
  assert.equal(countStops(p,r),8)
  assert.equal(d.counts.get(s.id),1)
  assert.deepEqual(d.tracks.get(r.id),before.tracks.get(r.id))
  assert.equal(layout(p,{...settings,view:'route',layout:'vertical',routeId:r.id}).stops.has(s.id),false)
  assert.ok(isProject(p))
  removeStop(p,s.id)
  assert.deepEqual(r.skipped,[])
  assert.ok(isProject(p))
})
test('shared lane order follows approaching branches regardless of creation order',()=>{
  const p=corridorDemo(),order=p.routes.map(r=>r.id)
  p.routes.reverse()
  const d=layout(p,settings),market=p.stops.find(s=>s.name==='Market St')!
  assert.ok(isProject(p))
  assert.deepEqual(d.bands.get('504000,312000')!.ids,order)
  assert.equal(d.counts.get(market.id),2)
  assert.ok(d.passes.has(market.id))
  assert.ok(d.runs.get(order[0])!.some(run=>run.width<themeFor(p).width-.01))
  p.routes.forEach(r=>r.visible=r.code==='C')
  const one=layout(p,settings)
  assert.equal(one.runs.get(order[2])!.length,1)
  assert.equal(one.passes.has(market.id),false)
})
test('a route that skips a shared station takes an outer lane',()=>{
  for(const middle of [1,2]){
    const p=blank('Express')
    p.stops=[0,96,192].map(x=>stopAt(pt(x),String(x)))
    p.routes=[0,1,2,3].map(i=>({...newRoute(i),stops:p.stops.map(s=>s.id)}))
    setService(p.routes[middle],p.stops[1].id,false)
    const d=layout(p,settings)
    const ids=d.bands.get('96000,0')!.ids
    const at=ids.indexOf(p.routes[middle].id)
    assert.ok(at===0||at===ids.length-1)
  }
})
test('styles preserve explicit colors, accept old saves and validate fonts, icons and service',()=>{
  const p=sample(),r=p.routes[0]
  assert.ok(isProject(p))
  p.style='atlas'
  assert.notEqual(lineColor(p,r),r.color)
  r.customColor=true
  assert.equal(lineColor(p,r),r.color)
  p.notes.push({x:1,y:2,id:'test',text:'Gate',color:'#af56d2',size:20,font:'Mono',symbol:'Airport'})
  assert.ok(isProject(p))
  assert.equal(isProject({...p,style:'__proto__'}),false)
  assert.equal(isProject({...p,notes:[{...p.notes[0],symbol:'wrong' as never}]}),false)
  assert.equal(isProject({...p,notes:[{...p.notes[0],font:'wrong' as never}]}),false)
  r.skipped=['unknown']
  assert.equal(isProject(p),false)
  assert.equal(new Set(gridSizes.map(gridName)).size,5)
})
test('legacy scenery upgrades once and deleted features stay deleted',()=>{
  const old=JSON.parse(JSON.stringify(sample()))
  delete old.features
  assert.ok(isProject(old))
  const p=prepare(old)
  assert.deepEqual(p.features.map(f=>f.kind),['River','Park','Park'])
  const id=p.features[0].id
  assert.equal(prepare(p).features[0].id,id)
  p.features=[]
  assert.equal(prepare(p).features.length,0)
  const blankOld={...old,features:undefined,scenery:false}
  assert.equal(prepare(blankOld).features.length,0)
})
test('feature geometry and export flags survive project round trips',()=>{
  const p=blank('Layers')
  for(const k of Object.keys(presets) as Kind[]){
    const f=feature(k)
    f.points=[pt(),pt(25,20),pt(20,50)]
    f.text='Lake & Park'
    if(k==='River')f.exported=false
    insertFeature(p,f)
  }
  p.locked=['base']
  assert.ok(!canEdit(p,'base')&&canEdit(p,'transit'))
  assert.ok(isProject(JSON.parse(JSON.stringify(p))))
  assert.ok(p.features.findIndex(f=>f.kind==='Road')<p.features.findIndex(f=>f.kind==='Park'))
  assert.equal(p.features.find(f=>f.kind==='River')?.exported,false)
  const f=p.features.at(-1)!
  f.points.pop()
  assert.equal(isProject(p),false)
  f.points.push(pt(0,20))
  f.width=NaN
  assert.equal(isProject(p),false)
})
test('preset modifiers and dark mode preserve explicit colors and validate projects',()=>{
  const p=sample(),r=p.routes[0]
  p.mods={width:8,stop:'square',radius:25}
  p.dark=true
  for(const key of Object.keys(themes).filter(key=>!themes[key].bespoke)){
    p.style=key
    const theme=themeFor(p)
    assert.equal(theme.width,8)
    assert.ok(theme.dark&&theme.ink!==theme.paper)
    assert.ok(isProject(p))
  }
  r.customColor=true
  assert.equal(lineColor(p,r),r.color)
  p.mods.palette=['#000000']
  assert.equal(isProject(p),false)
  p.mods={paper:'not a color'}
  assert.equal(isProject(p),false)
})
test('fixed styles ignore customizations and dark mode and keep to their palette',()=>{
  const p=sample(),r=p.routes[0]
  p.mods={width:8,stop:'square',radius:25,ink:'#111111'}
  for(const key of Object.keys(themes).filter(key=>themes[key].bespoke)){
    p.style=key
    for(const dark of [false,true]){
      p.dark=dark
      const theme=themeFor(p),fixed=themes[key]
      assert.equal(theme.width,fixed.width,key)
      assert.equal(theme.ink,fixed.ink,key)
      assert.equal(theme.paper,fixed.bespoke!.paper,key)
      assert.equal(theme.dark,fixed.bespoke!.dark,key)
      assert.equal(theme.palette.length,12,key)
      r.customColor=true;r.color='#123456'
      assert.ok(theme.palette.includes(lineColor(p,r)),key)
      r.customColor=false;r.color=palette[2]
      assert.equal(lineColor(p,r),theme.palette[2],key)
    }
    assert.ok(isProject(p))
  }
})
test('switching presets and dark mode retains customizations per project',()=>{
  const p=sample()
  p.mods={ink:'#111111',nightInk:'#eeeeee',radius:38}
  chooseStyle(p,'fjord')
  assert.equal(themeFor(p).radius,themes.fjord.radius)
  chooseStyle(p,'harbor')
  assert.equal(themeFor(p).ink,'#111111')
  p.dark=true
  assert.equal(themeFor(p).ink,'#eeeeee')
  assert.equal(themeFor(p).radius,38)
  assert.ok(isProject(p))
})
test('modes share one width by default and mode overrides scale with map style',()=>{
  const p=sample()
  const width=(mode:string)=>{
    const r=p.routes.find(r=>r.mode===mode)!
    return layout(p,settings).runs.get(r.id)![0].width
  }
  assert.equal(width('Bus'),width('Rail'))
  assert.equal(width('BRT'),width('Rail'))
  assert.equal(modeStyle(p,'Bus').stop,100)
  p.modeStyles={Bus:{width:60,stop:72,pattern:'Dashed'}}
  chooseStyle(p,'fjord')
  assert.equal(width('Bus'),themes.fjord.width*.6)
  assert.equal(width('BRT'),themes.fjord.width)
  const routeId=p.routes.find(r=>r.mode==='Bus')!.id
  const diagram=layout(p,{...settings,routeId,view:'route',layout:'horizontal'})
  assert.equal(diagram.styles.get(routeId)?.pattern,'Dashed')
  assert.ok(isProject(JSON.parse(JSON.stringify(p))))
  p.modeHierarchy=false
  assert.equal(width('Bus'),width('Rail'))
  assert.equal(modeStyle(p,'Bus').pattern,'Solid')
  p.modeHierarchy=true
  assert.equal(modeStyle(p,'Bus').pattern,'Dashed')
  assert.ok(!isProject({...p,modeStyles:{Plane:p.modeStyles.Bus}}))
  assert.ok(!isProject({...p,modeStyles:{Bus:{...p.modeStyles.Bus,width:0}}}))
  assert.ok(!isProject({...p,modeStyles:{Bus:{...p.modeStyles.Bus,pattern:'invalid' as never}}}))
})
test('badges tell modes apart: outlined for bus, lined for BRT, solid for rail',async()=>{
  const {badgeKind}=await import('../src/styles.ts'),{badgeWidth}=await import('../src/geometry.ts'),{badgeShape}=await import('../src/bespoke.ts')
  const p=sample(),bus=p.routes.find(r=>r.mode==='Bus')!
  assert.deepEqual(['Rail','Light rail','Subway','Tram','BRT','Bus','Ferry','Other'].map(m=>badgeKind(p,m)),['Solid','Solid','Solid','Solid','Lined','Outlined','Outlined','Solid'])
  assert.equal(badgeWidth(p,{...bus,mode:'BRT'}),badgeWidth(p,bus)+8)
  // A mode styled before badges were a choice keeps its default badge.
  p.modeStyles={Bus:{width:60,stop:72,pattern:'Dashed'}}
  assert.equal(badgeKind(p,'Bus'),'Outlined')
  p.modeStyles.Bus.badge='Solid'
  assert.equal(badgeKind(p,'Bus'),'Solid')
  assert.ok(isProject(JSON.parse(JSON.stringify(p))))
  assert.ok(!isProject({...p,modeStyles:{Bus:{...p.modeStyles.Bus,badge:'Hollow' as never}}}))
  assert.equal(badgeKind({...p,modeHierarchy:false},'BRT'),'Solid')
  // Every style draws the three kinds differently.
  for(const key of Object.keys(themes)){
    const t=themeFor(p,key),made=(['Solid','Lined','Outlined'] as const).map(kind=>badgeShape(t,40,26,'#3b6ef6',0,t.paper,kind).shape)
    assert.equal(new Set(made).size,3,key)
  }
})
test('mixed-width lanes stay separated, centered and proportional through a turn',()=>{
  const p=blank('Shared line')
  p.modeStyles={Bus:{width:75,stop:85,pattern:'Solid'}}
  p.stops=[pt(),pt(100),pt(100,100)].map((q,i)=>stopAt(q,String(i)))
  p.routes=['Bus','Rail','Bus','BRT'].map((mode,i)=>{
    const stops=p.stops.map(s=>s.id)
    return {...newRoute(i),mode,stops:i%2?stops.reverse():stops}
  })
  const d=layout(p,settings)
  const lanes=p.routes.map(r=>{
    const path=d.tracks.get(r.id)!
    const [a,,b]=path[0].y<50?path:path.toReversed()
    assert.ok(Math.abs(a.y-(100-b.x))<.001)
    return {y:a.y,w:d.runs.get(r.id)![0].width}
  })
  assert.ok(Math.abs(lanes[0].w/lanes[1].w-.75)<.001)
  lanes.sort((a,b)=>a.y-b.y)
  const min=lanes[0].y-lanes[0].w/2,max=lanes[3].y+lanes[3].w/2
  assert.ok(max-min<=Math.max(22,lanes.reduce((k,l)=>k+l.w,0)+3*.5)+.001&&Math.abs(min+max)<.001)
  for(const r of p.routes)assert.ok(d.runs.get(r.id)![0].width>=themeFor(p).width*modeStyle(p,r.mode).width/100*FLOOR-.001,r.mode)
  for(let i=1;i<lanes.length;i++)assert.ok(lanes[i].y-lanes[i-1].y>(lanes[i].w+lanes[i-1].w)/2)
})
test('extended palettes reflect the current preset, theme, and custom swatches',()=>{
  const p=blank('Palette')
  for(const style of Object.keys(themes))for(const dark of [false,true]){
    p.style=style;p.dark=dark
    const base=themeFor(p).palette,extra=additionalColors(base)
    assert.equal(new Set([...base,...extra]).size,48,style)
    for(const color of extra)assert.equal(parseRGB(rgbValues(color).map(String)),color)
  }
  p.style='harbor'
  const base=themeFor(p).palette
  p.mods={palette:['#aabbcc',...base.slice(1)]}
  assert.notEqual(additionalColors(base)[0],additionalColors(themeFor(p).palette)[0])
  assert.equal(parseHex(' 20C0aD '),'#20c0ad')
  assert.equal(parseHex('#1122gg'),undefined)
  assert.equal(parseRGB(['0','255','9']),'#00ff09')
  assert.equal(parseRGB(['','2','4']),undefined)
  assert.equal(parseRGB(['0','256','1']),undefined)
})


test('route badges follow the name until edited',()=>{
  const r=newRoute(0)
  assert.equal(r.name,'Route 1')
  assert.equal(r.code,'1')
  assert.equal(r.autoCode,true)
  assert.equal(codeFrom('Route 12 Rapid'),'12')
  assert.equal(codeFrom('Line 7A'),'7A')
  assert.equal(codeFrom('Harbor Night Owl Express'),'HNO')
  assert.equal(codeFrom('Crosstown'),'C')
  assert.deepEqual(sample().routes.map(r=>r.code),sample().routes.map(r=>codeFrom(r.name)))
})

test('day filtering preserves partial weekdays, manual visibility and unscheduled routes',()=>{
  const p=sample()
  const [partial,saturday,sunday,hidden,unknown]=p.routes
  partial.days=['Tue','Thu']
  saturday.days=['Sat']
  sunday.days=['Sun']
  hidden.visible=false
  unknown.days=[]
  const visible=(serviceDay?:'Weekday'|'Saturday'|'Sunday')=>layout(p,{...settings,serviceDay}).routes.map(r=>r.id)
  assert.deepEqual(visible('Weekday'),[partial.id])
  assert.deepEqual(visible('Saturday'),[saturday.id])
  assert.deepEqual(visible('Sunday'),[sunday.id])
  assert.deepEqual(visible(),[partial.id,saturday.id,sunday.id,unknown.id])
  setServiceDay(partial,'Saturday',true)
  assert.deepEqual(partial.days,['Tue','Thu','Sat'])
  setServiceDay(partial,'Weekday',false)
  assert.deepEqual(partial.days,['Sat'])
  setServiceDay(partial,'Weekday',true)
  assert.deepEqual(partial.days,['Mon','Tue','Wed','Thu','Fri','Sat'])
})

test('unworld inverts world at whole and fractional zooms',()=>{
  for(const [lat,lon,z] of [[39.747,-104.994,13],[-33.87,151.21,10.4],[51.5,-0.12,16.75],[0,179.9,3]]){
    const back=unworld(world(lat,lon,z),z)
    assert.ok(Math.abs(back.lat-lat)<1e-9&&Math.abs(back.lon-lon)<1e-9,`${lat},${lon} at ${z}`)
  }
})

test('fixed style line helpers keep the ends of each line in place',async()=>{
  const {wobble,staircase,roundPoints}=await import('../src/bespoke.ts')
  const line=[pt(0,0),pt(100,0),pt(160,60)]
  const shaky=wobble(roundPoints(line,30),1.4,3)
  assert.deepEqual(shaky[0],line[0])
  assert.deepEqual(shaky.at(-1),line.at(-1))
  assert.ok(shaky.every(q=>Math.abs(q.y)<62))
  const steps=staircase(line,10)
  assert.deepEqual(steps.at(-1),line.at(-1))
  for(let i=1;i<steps.length;i++)assert.ok(steps[i].x===steps[i-1].x||steps[i].y===steps[i-1].y)
})

test('seasonal fixed styles are in season during their months only',()=>{
  const day=(m:number)=>new Date(2026,m-1,15)
  assert.ok(inSeason(themes.winter,day(12))&&inSeason(themes.winter,day(1))&&!inSeason(themes.winter,day(6)))
  assert.ok(inSeason(themes.halloween,day(10))&&!inSeason(themes.halloween,day(11)))
  assert.ok(inSeason(themes.blossom,day(4))&&!inSeason(themes.blossom,day(5)))
  assert.ok(!inSeason(themes.parchment,day(12))&&!inSeason(themes.harbor,day(12)))
})

test('fixed style furniture draws in its box and leaves room in full exports',async()=>{
  const {furniture,furnitureMargin,furnitureInfo,dimensionLine}=await import('../src/bespoke.ts')
  const p=sample(),box={x:0,y:0,w:800,h:500}
  for(const key of Object.keys(themes)){
    p.style=key
    const t=themeFor(p),info=furnitureInfo(p,true)
    const svg=furniture(t,box,10,info,'over')+furniture(t,box,10,info,'under')
    if(!t.bespoke?.furniture)assert.equal(svg,'',key)
    assert.ok(!svg.includes('NaN')&&!svg.includes('undefined'),key)
  }
  p.style='blueprint'
  assert.equal(furnitureMargin(themeFor(p),{}).bottom,0)
  assert.ok(furnitureMargin(themeFor(p),{stamp:'draft'}).bottom>0)
  assert.ok(furniture(themeFor(p),box,10,{...furnitureInfo(p,false),stamp:'approved'},'over').includes('APPROVED'))
  p.style='pixel'
  assert.ok(furniture(themeFor(p),box,10,furnitureInfo(p,true),'over').includes('PRESS START'))
  assert.ok(!furniture(themeFor(p),box,10,furnitureInfo(p,false),'over').includes('PRESS START'))
  const dim=dimensionLine(themeFor(p),[pt(0,0),pt(240,0),pt(30,40)],24)
  assert.ok(dim.includes('10.0 u'))
  assert.equal(dimensionLine(themeFor(p),[pt(0,0),pt(20,0)],24),'')
})

test('mountains: drawn areas fill with peaks and Rohan raises ranges on open ground',async()=>{
  const {peakField,mountainRanges}=await import('../src/bespoke.ts')
  const style={ink:'#000000',paper:'#ffffff',shade:.8,line:.8}
  const square=[pt(0,0),pt(200,0),pt(200,120),pt(0,120)]
  const field=peakField(square,style)
  assert.ok((field.match(/<path/g)||[]).length>=30)
  assert.ok(!field.includes('NaN'))
  assert.equal(peakField([pt(0,0),pt(10,0)],style),'')
  const p=sample();p.style='rohan'
  const ranges=mountainRanges(p,themeFor(p))
  assert.ok(ranges.includes('<path')&&!ranges.includes('NaN'))
  // Peaks keep clear of stations.
  // Every corner of every peak keeps clear of stations.
  const paper=themeFor(p).bespoke!.fill!
  const corners=[...ranges.matchAll(new RegExp(`<path d="([^"]+)" fill="${paper}"`,'g'))].flatMap(m=>[...m[1].matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(c=>pt(+c[1],+c[2])))
  assert.ok(corners.length>20)
  for(const s of p.stops.filter(s=>!s.bend))assert.ok(corners.every(q=>Math.hypot(q.x-s.x,q.y-s.y)>14),s.name)
  const m=feature('Mountains');m.points=square
  assert.ok(presets.Mountains.area&&isProject({...p,features:[m]}))
})

test('Wien: track splits into whole car spaces clear of stations, with tunnels and ferries',async()=>{
  const {carLayout,routePoints,tickets,furniture,furnitureInfo,furnitureMargin,hill}=await import('../src/bespoke.ts')
  const a=pt(0,0),b=pt(200,0),c=pt(400,0)
  const {cars}=carLayout([a,b,c],0,11,{stops:[{at:a,clear:12},{at:b,clear:12},{at:c,clear:12}]})
  assert.ok(cars.length>=8)
  for(const car of cars){
    assert.ok(car.b>car.a)
    for(const s of [0,200,400])assert.ok(car.b<=s-12+.01||car.a>=s+12-.01,'a car space reaches into a station')
  }
  // Each stretch between stations fills evenly, so its first and last spaces sit equally far from the stations.
  const first=cars.filter(car=>car.b<200)
  assert.ok(Math.abs((first[0].a-12)-(188-first.at(-1)!.b))<.01)
  const marked=carLayout([a,c],0,11,{terrain:q=>q.x<150?'tunnel':q.x>300?'ferry':undefined}).cars
  assert.ok(marked.some(car=>car.kind==='tunnel')&&marked.some(car=>car.kind==='ferry')&&marked.some(car=>!car.kind))
  assert.deepEqual([1,2,3,4,5,6,7,8,9].map(routePoints),[1,2,4,7,10,15,18,21,24])
  const p=sample();p.style='grandtour'
  const list=tickets(p)
  assert.equal(list.length,p.routes.filter(r=>r.stops.filter(id=>!p.stops.find(s=>s.id===id)?.bend).length>1).length)
  for(const k of list)assert.ok(k.cars>=k.cities-1&&k.points>=k.cars&&themeFor(p).palette.includes(k.color))
  const box={x:0,y:0,w:1200,h:800},editor=furniture(themeFor(p),box,10,furnitureInfo(p,false),'over')
  const board=furniture(themeFor(p),box,10,furnitureInfo(p,true),'over')
  assert.ok(editor.includes(`${list[0].from} — ${list[0].to}`)&&!editor.includes('Route scoring'))
  assert.ok(board.includes('Route scoring')&&!board.includes('NaN'))
  assert.ok(furnitureMargin(themeFor(p),{}).right>20)
  // A short board lists what fits and counts the rest.
  const crowded=furniture(themeFor(p),{x:0,y:0,w:800,h:300},10,furnitureInfo(p,true),'over')
  assert.ok(/and \d+ more line/.test(crowded))
  assert.ok(hill(0,0,10,10,1,{ink:'#000000',paper:'#ffffff',shade:0,line:1}).includes('<path'))
})
test('Wien: station names are semibold with no ribbons, and the car track carries its spaces for vehicles',async()=>{
  Object.assign(globalThis,{FONT_DATA:'',EXTRA_FONTS:{}})
  const {artwork}=await import('../src/render.ts')
  const p=sample();p.style='grandtour'
  const art=artwork(p,settings,layout(p,settings))
  const spaces=[...art.matchAll(/data-cars="([^"]*)"/g)].map(m=>m[1])
  assert.ok(spaces.length>=p.routes.length&&spaces.every(s=>/^[\d.]+,[\d.]+( [\d.]+,[\d.]+)*$/.test(s)))
  assert.ok(!/<rect x="[^"]+" y="[^"]+" width="[^"]+" height="[^"]+" rx="1.5" fill="#f7eed6"/.test(art))
  assert.ok(/class="label"[^>]*font-weight="600"/.test(art))
  assert.ok(!art.includes('NaN'))
})
test('Flux: traces bevel their corners, parts keep to open ground and the board carries a title block',async()=>{
  const {chamfer,components,openGround,furniture,furnitureInfo,furnitureMargin,badgeShape}=await import('../src/bespoke.ts')
  const bent=chamfer([pt(0,0),pt(100,0),pt(100,100)],18)
  assert.deepEqual(bent.map(q=>[Math.round(q.x),Math.round(q.y)]),[[0,0],[82,0],[100,18],[100,100]])
  // A short leg limits the bevel to half its length, and a straight run keeps its point.
  assert.equal(Math.round(chamfer([pt(0,0),pt(10,0),pt(10,100)],18)[1].x),5)
  assert.equal(chamfer([pt(0,0),pt(50,0),pt(100,0)],18).length,3)
  const p=sample();p.style='circuit'
  const theme=themeFor(p),parts=components(p,theme),ground=openGround(p)
  assert.ok(ground.length>0&&parts.includes('U1')&&!parts.includes('NaN'))
  // Every chip body sits in open ground, clear of the stations.
  const chips=[...parts.matchAll(/<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="1.5" fill="#15181a"/g)].map(m=>m.slice(1).map(Number))
  assert.ok(chips.length>0)
  for(const [x,y,w,h] of chips)for(const s of p.stops.filter(s=>!s.bend))
    assert.ok(s.x<x-14||s.x>x+w+14||s.y<y-14||s.y>y+h+14,`a chip covers ${s.name}`)
  const box={x:0,y:0,w:1200,h:800},board=furniture(theme,box,10,furnitureInfo(p,true),'over')
  assert.ok(board.includes(p.name)&&/TM-\d{4}/.test(board)&&!board.includes('NaN'))
  assert.ok(furnitureMargin(theme,p).bottom>=9)
  assert.ok(badgeShape(theme,30,20,'#ff5a4e',0).shape.includes('#15181a'))
})
test('Fixed styles: rendered artwork never repeats an attribute on one element',async()=>{
  // A repeated attribute is invalid XML, and the exported image then fails to load.
  Object.assign(globalThis,{FONT_DATA:'',EXTRA_FONTS:{}})
  const {artwork}=await import('../src/render.ts')
  const {scenery}=await import('../src/scenery.ts')
  for(const key of Object.keys(themes)){
    const p=sample();p.style=key as typeof p.style
    const art=scenery(p)+artwork(p,settings,layout(p,settings))
    for(const tag of art.match(/<[a-zA-Z][^<>]*>/g)||[]){
      const names=[...tag.matchAll(/\s([a-zA-Z:-]+)="/g)].map(m=>m[1])
      assert.equal(new Set(names).size,names.length,`${key}: ${tag.slice(0,120)}`)
    }
  }
})
test('Vellum knight lands on each station in turn and never moves backward',async()=>{
  Object.assign(globalThis,{window:{matchMedia:()=>({matches:false})}})
  const {landings,hopAt}=await import('../src/vehicles.ts')
  const part=[{path:{getPointAtLength:(d:number)=>pt(d,0)},len:300}]
  const stops=[pt(0,0),pt(100,2),pt(205,0),pt(150,60),pt(303,0)].map(at=>({at}))
  assert.deepEqual(landings(part,300,stops,false),[0,100,204,300])
  assert.deepEqual(landings(part,300,stops,true),[0,96,200,300])
  const marks=[0,100,204,300]
  let was=-1
  const rests=new Set<number>()
  for(let i=0;i<=400;i++){
    const h=hopAt(marks,i/400)
    const at=h.flight>=0?h.a+(h.b-h.a)*(.5-.5*Math.cos(Math.PI*h.flight)):h.b
    assert.ok(at>=was-1e-9&&at<=300);was=at
    if(h.rest>=0)rests.add(at)
  }
  assert.deepEqual([...rests].sort((a,b)=>a-b),marks)
  assert.equal(hopAt(marks,1).b,300)
})
test('Rohan landmarks: a dark tower in the east and a white city in the west, with the ranges kept clear',async()=>{
  const {landmarkSpots,landmarks,mountainRanges,darkTower,whiteCity}=await import('../src/bespoke.ts')
  const p=sample();p.style='rohan'
  const theme=themeFor(p),spots=landmarkSpots(p)
  const tower=spots.find(q=>q.kind==='tower'),city=spots.find(q=>q.kind==='city')
  assert.ok(tower&&city&&tower.x>city.x)
  // Neither landmark covers a station.
  for(const q of spots)for(const s of p.stops.filter(s=>!s.bend))
    assert.ok(s.x<q.box.x||s.x>q.box.x+q.box.w||s.y<q.box.y||s.y>q.box.y+q.box.h,`${q.kind} covers ${s.name}`)
  const art=landmarks(spots,theme)
  assert.ok(art.includes(theme.bespoke!.accent!)&&!art.includes('NaN'))
  // Peaks clear out of the landmarks' ground.
  const peaks=(svg:string)=>(svg.match(/fill-opacity="0.92"/g)||[]).length
  const all=peaks(mountainRanges(p,theme))
  assert.ok(peaks(mountainRanges(p,theme,spots.map(q=>q.box)))<=all)
  assert.ok(peaks(mountainRanges(p,theme,[{x:-2000,y:-2000,w:6000,h:6000}]))<all)
  const s={ink:'#000000',paper:'#ffffff',shade:.9,line:1}
  assert.ok(!darkTower(0,0,80,3,s,'#ff0000').includes('NaN')&&!whiteCity(0,0,30,3,s,'#ff0000').includes('NaN'))
  assert.ok(theme.bespoke!.furniture!.includes('landmarks'))
})
test('Dessau side title stays small on a phone-width editor screen but keeps its poster size elsewhere',async()=>{
  const {furniture,furnitureInfo}=await import('../src/bespoke.ts')
  const p=sample();p.style='bauhaus'
  const theme=themeFor(p),font=(svg:string)=>Number(/font-size="([\d.]+)" font-weight="700"/.exec(svg)![1])
  const phone={x:0,y:0,w:390,h:700},desk={x:0,y:0,w:1100,h:850}
  const small=font(furniture(theme,phone,phone.w/52,furnitureInfo(p,false),'under'))
  const wide=font(furniture(theme,desk,desk.h/52,furnitureInfo(p,false),'under'))
  assert.ok(small<=390*.05+.01&&wide>100)
  // An export has a margin for the title, so a narrow export keeps the full size.
  assert.ok(font(furniture(theme,phone,phone.w/52,furnitureInfo(p,true),'over'))>small)
})

test('badge text is white unless the color is too light for it', ()=>{
  const full=(c:string)=>c==='#fff'?'#ffffff':c,contrast=(a:string,b:string)=>{const [x,y]=[luminance(full(a)),luminance(full(b))].sort((m,n)=>n-m);return (x+.05)/(y+.05)}
  for(const color of palette)assert.ok(contrast(color,textColor(color))>=(textColor(color)==='#fff'?WHITE_TEXT:3),color)
  // White stays on all but the lightest colors; amber and cyan take dark text.
  for(const color of ['#f34652','#3076f6','#0cbb83','#f87532','#f26ba9','#9056ee','#164d94','#273249'])assert.equal(textColor(color),'#fff',color)
  for(const color of ['#ffa610','#12b8da','#ffc25c'])assert.equal(textColor(color),'#182134',color)
  assert.equal(textColor('#ffffff'),'#182134')
  assert.equal(textColor('#000000'),'#fff')
})

test('lane gaps widen shared corridors up to a ceiling, then thin the lanes', () => {
  const view={view:'network' as const,routeId:'',layout:'drawn' as const,sx:1,sy:1}
  const demo=corridorDemo()
  const widest=(laneGap?:number)=>{
    const p=structuredClone(demo);p.laneGap=laneGap
    const bands=[...layout(p,view).bands.values()]
    return bands.reduce((a,b)=>b.ids.length>a.ids.length?b:a)
  }
  const none=widest(),small=widest(1),medium=widest(2)
  assert.ok(none.gap<=.5)
  assert.ok(small.gap>none.gap&&medium.gap>small.gap)
  // The ceiling holds unless it would thin lines past the floor.
  const full=(id:string)=>themeFor(demo).width*modeStyle(demo,demo.routes.find(r=>r.id===id)!.mode).width/100
  assert.ok(medium.total<=30.001||[...medium.widths].every(([id,w])=>w>=full(id)*FLOOR-.001))
  assert.ok(small.total>=none.total)
  // Lanes keep their order and never overlap.
  for(const band of [none,small,medium]){
    const centers=band.ids.map(id=>band.offsets.get(id)!)
    for(let i=1;i<centers.length;i++)assert.ok(centers[i]-centers[i-1]>=(band.widths.get(band.ids[i])!+band.widths.get(band.ids[i-1])!)/2+band.gap-.001)
  }
  const p=corridorDemo();p.laneGap=1
  assert.ok(isProject(JSON.parse(JSON.stringify(p))))
  p.laneGap=3
  assert.ok(!isProject(JSON.parse(JSON.stringify(p))))
})

// Three routes down x=0 from a shared stop: two turn off to the west and the east, and two more run
// `apart` to the right of them, on bends alone.
function closeLines(apart:number){
  const p=blank('T');p.labels=false;p.codes=false
  const add=(x:number,y:number,bend=false)=>{const s=stopAt(pt(x,y),'S');if(bend)s.bend=true;p.stops.push(s);return s.id}
  const hub=add(0,0),north=add(0,-120),j=add(0,96,true),b=add(apart,132,true),c=add(apart,240,true)
  const line=(...stops:string[])=>{const r=newRoute(p.routes.length);r.stops=stops;r.mode='Bus';p.routes.push(r);return r}
  const west=line(north,hub,j,add(-120,96)),east=line(add(-120,0),hub,j,add(120,96))
  const s1=line(north,hub,b,c,add(120,240)),s2=line(north,hub,b,add(120,132))
  return {p,j,b,west,east,s1,s2}
}
const laneAt=(d:ReturnType<typeof layout>,id:string,y:number)=>{
  const t=d.tracks.get(id)!,i=t.findIndex((q,k)=>k>0&&Math.min(q.y,t[k-1].y)<=y&&Math.max(q.y,t[k-1].y)>=y&&Math.abs(q.y-t[k-1].y)>1)
  const a=t[i-1],b=t[i]
  return a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y)
}
test('parallel lines too close to fit side by side are drawn as lanes of one corridor',()=>{
  const {p,b,west,east,s1,s2}=closeLines(12),d=layout(p,settings)
  const lanes=[west,east,s1,s2].map(r=>laneAt(d,r.id,60)).sort((x,y)=>x-y)
  const width=d.runs.get(east.id)!.reduce((n,r)=>Math.min(n,r.width),Infinity)
  lanes.slice(1).forEach((x,i)=>assert.ok(x-lanes[i]>=width-.01,`lanes ${lanes}`))
  assert.equal(p.stops.find(s=>s.id===b)!.x,12,'the saved bend keeps its place')
  assert.equal(d.stops.get(b)!.x,0)
  // Lines with room between them stay where they are.
  const far=closeLines(36)
  assert.equal(layout(far.p,settings).stops.get(far.b)!.x,36)
})
test('a crossing two routes cannot avoid falls under the stop, wherever the bend after it is',()=>{
  for(const [dx,dy] of [[0,0],[-12,0],[-24,0],[0,24],[0,-12],[-24,24]]){
    const {p,j,west,east}=closeLines(60)
    // West gets a bend of its own.
    const own={...stopAt(pt(dx,96+dy),'S'),bend:true,apart:true};p.stops.push(own)
    west.stops[west.stops.indexOf(j)]=own.id
    const d=layout(p,settings)
    assert.ok(laneAt(d,west.id,40)<laneAt(d,east.id,40),`bend at ${dx}, ${dy}`)
  }
})
