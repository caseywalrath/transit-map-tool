import { test } from 'node:test'
import assert from 'node:assert/strict'
import {blank,pt,newRoute,stopAt,sample,length,minus,type Project,type XY} from '../src/model.ts'
import {radialCompress,radialMap,bandCompress,shortenRuns,closeGaps,fitScale,Nearest,carrier,positions,areaIndex,trafficCentre} from '../src/compress.ts'
import {SimplifyRun,presets,presetOf,runsOff} from '../src/pipeline.ts'

const near=(a:XY,b:XY,tol=1e-6)=>length(minus(a,b))<tol
function build(lines:[number,number][][]){
  const p=blank('T');p.grid=12
  const at=new Map<string,string>()
  const add=(x:number,y:number)=>{
    const key=x+','+y
    if(!at.has(key)){const s=stopAt(pt(x,y),'S');p.stops.push(s);at.set(key,s.id)}
    return at.get(key)!
  }
  lines.forEach((line,i)=>{const r=newRoute(i);r.stops=line.map(([x,y])=>add(x,y));p.routes.push(r)})
  return p
}
const stopAtXY=(p:Project,x:number,y:number)=>p.stops.find(s=>near(s,pt(x,y),.01))!
function zone(p:Project,points:XY[]){
  p.zones.push({id:'z'+p.zones.length,name:'Z',type:'Other',color:'#000',points:points.map(q=>pt(q.x,q.y)),visible:true,label:pt()} as Project['zones'][number])
  return p.zones.at(-1)!
}

test('radial compression keeps the centre and the order of points along each ray',()=>{
  const ray:[number,number][]=Array.from({length:30},(_,i)=>[i*40,0])
  const p=build([ray,[[0,-400],[0,0],[0,400]]])
  const before=p.routes[0].stops.map(id=>p.stops.find(s=>s.id===id)!.x)
  const ring=radialCompress(p,.8,.3,pt(0,0))
  const after=p.routes[0].stops.map(id=>p.stops.find(s=>s.id===id)!.x)
  assert.equal(after[0],0)
  for(let i=1;i<after.length;i++)assert.ok(after[i]>after[i-1],'order kept')
  // Near the centre space keeps its size; far out it shrinks towards the edge factor.
  assert.ok(Math.abs((after[1]-after[0])/(before[1]-before[0])-1)<.05)
  const outer=(after[29]-after[28])/(before[29]-before[28])
  assert.ok(Math.abs(outer-ring.edge)<.05,`outer step ${outer} near ${ring.edge}`)
  for(const s of p.stops)assert.ok(Math.abs(s.y)<1e-9||Math.abs(s.x)<1e-9,'points stay on their rays')
})
test('radialMap inverse undoes forward',()=>{
  const m=radialMap({centre:pt(10,20),sigma:150,edge:.3})
  for(const q of [pt(10,20),pt(50,60),pt(-900,400),pt(3000,-2000)])assert.ok(near(m.inverse(m.forward(q)),q,1e-3))
})
test('radial compression at zero strength changes nothing',()=>{
  const p=sample(),before=positions(p)
  radialCompress(p,0)
  for(const s of p.stops)assert.ok(near(s,before.get(s.id)!))
})
test('band compression closes empty bands, keeps order, and keeps straight lines straight',()=>{
  // Two clusters of north–south lines with an empty band between them, joined by an east–west line.
  const west:[number,number][][]=[0,40,80].map(x=>[[x,0],[x,100],[x,200]])
  const east:[number,number][][]=[1000,1040,1080].map(x=>[[x,0],[x,100],[x,200]])
  const p=build([...west,...east,[[80,100],[1000,100]]])
  bandCompress(p,1)
  const now=p.routes.slice(0,6).map(r=>p.stops.find(s=>s.id===r.stops[0])!.x)
  for(let i=1;i<now.length;i++)assert.ok(now[i]>now[i-1],'column order kept')
  const gap=now[3]-now[2],width=now[2]-now[0]
  assert.ok(gap<(1000-80)*.5,`empty band shrank: ${gap}`)
  assert.ok(width>40,'busy band keeps most of its size')
  // Every north–south line is still vertical, and the east–west line still horizontal.
  for(const r of p.routes.slice(0,6)){const x=r.stops.map(id=>p.stops.find(s=>s.id===id)!.x);assert.ok(Math.max(...x)-Math.min(...x)<1e-9)}
  const link=p.routes[6].stops.map(id=>p.stops.find(s=>s.id===id)!.y)
  assert.ok(Math.abs(link[0]-link[1])<1e-9)
})
test('band compression holds the anchor still, so a long line out west does not drag the core',()=>{
  // A dense core of north–south lines and one sparse line running far out to the west.
  const core:[number,number][][]=[1000,1040,1080,1120].map(x=>[[x,0],[x,40],[x,80],[x,120]])
  const spur:[number,number][]=[[1000,40],[700,40],[400,40],[100,40]]
  const p=build([...core,spur])
  const anchor=pt(1060,60),west=stopAtXY(p,100,40),corner=stopAtXY(p,1000,0),far=stopAtXY(p,1120,120)
  bandCompress(p,1,anchor)
  assert.ok(west.x>400,`the far end moved in: ${west.x}`)
  assert.ok(Math.abs(corner.x-1000)<15&&Math.abs(far.x-1120)<15,`the core stays where it was: ${corner.x}, ${far.x}`)
  assert.ok(Math.abs(corner.y)<15&&Math.abs(far.y-120)<15,'and stays put across the other axis')
})
test('the longest run is a share of the map',()=>{
  // A square loop with a 1000-long spur: at 20% of the 1100-wide map the spur ends 220 from the loop.
  const p=build([[[0,0],[100,0],[100,100],[0,100],[0,0]],[[100,0],[1100,0]]])
  p.snap=false
  const run=new SimplifyRun(p),s={...presets.geographic,detail:100,thin:false,runs:20}
  const out=run.run(s).project,end=stopAtXY(p,1100,0)
  const moved=out.stops.find(q=>q.id===end.id)!
  assert.ok(Math.abs(moved.x-320)<1e-6,`spur end at ${moved.x}`)
  const off=run.run({...s,runs:runsOff}).project.stops.find(q=>q.id===end.id)!
  assert.equal(off.x,1100)
})
test('shortenRuns pulls in a long spur and leaves loops alone',()=>{
  // A square loop with a long spur east of its north-east corner.
  const p=build([[[0,0],[100,0],[100,100],[0,100],[0,0]],[[100,0],[1100,0]]])
  const z=zone(p,[pt(1090,-10),pt(1110,-10),pt(1110,10)])
  const loop=['0,100','100,100','0,0'].map(k=>{const [x,y]=k.split(',').map(Number);return stopAtXY(p,x,y)})
  const end=stopAtXY(p,1100,0)
  const n=shortenRuns(p,200)
  assert.equal(n,1)
  assert.ok(Math.abs(end.x-300)<1e-6&&Math.abs(end.y)<1e-6,`spur end now at ${end.x},${end.y}`)
  assert.deepEqual(loop.map(s=>[s.x,s.y]),[[0,100],[100,100],[0,0]])
  assert.ok(Math.abs(z.points[0].x-290)<1,'a zone at the spur end moves with it')
})
test('shortenRuns slides shape points along the bridge part of the way',()=>{
  const p=build([[[0,0],[100,0],[100,100],[0,100],[0,0]],[[100,0],[600,0],[1100,0]]])
  const mid=stopAtXY(p,600,0),end=stopAtXY(p,1100,0)
  mid.bend=true
  shortenRuns(p,500)
  assert.ok(near(end,pt(600,0)),`end at ${end.x}`)
  assert.ok(near(mid,pt(350,0)),`shape point at ${mid.x}`)
})
test('closeGaps cuts empty rows crossed only by vertical lines, in whole grid steps',()=>{
  const p=build([[[0,0],[120,0]],[[0,480],[120,480]],[[0,0],[0,480]]])
  // Rows first: 480 down to 24. Then the columns, now crossed only by horizontal lines: 120 down to 24.
  assert.equal(closeGaps(p,24,12),456+96)
  assert.deepEqual([...new Set(p.stops.map(s=>s.y))].sort((a,b)=>a-b),[0,24])
  assert.deepEqual([...new Set(p.stops.map(s=>s.x))].sort((a,b)=>a-b),[0,24])
})
test('closeGaps leaves a band crossed by a diagonal',()=>{
  const p=build([[[0,0],[120,0]],[[0,480],[120,480]],[[0,0],[480,480]]])
  assert.equal(closeGaps(p,24,12),0)
})
test('closeGaps moves zones with the rows around them',()=>{
  const p=build([[[0,0],[0,480]],[[120,0],[120,480]]])
  const z=zone(p,[pt(10,240),pt(20,480),pt(30,600)])
  closeGaps(p,24,12)
  assert.deepEqual(z.points.map(q=>q.y),[12,24,144])
})
test('fitScale recovers a scale and shift',()=>{
  const a=new Map([['a',pt(0,0)],['b',pt(10,0)],['c',pt(0,10)]])
  const b=new Map([...a].map(([k,q])=>[k,pt(q.x*3+5,q.y*3-2)]))
  const f=fitScale(a,b)
  assert.ok(near(f.forward(pt(4,4)),pt(17,10)))
  assert.ok(near(f.inverse(pt(17,10)),pt(4,4)))
})
test('Nearest finds the same neighbors as a full search',()=>{
  const items=Array.from({length:300},(_,i)=>({at:pt((i*7919)%997,(i*104729)%991),v:i}))
  const index=new Nearest(items)
  for(const q of [pt(0,0),pt(500,500),pt(2000,-300)]){
    const want=items.map(i=>length(minus(q,i.at))).sort((a,b)=>a-b).slice(0,8)
    assert.deepEqual(index.near(q,8).map(f=>f.d),want)
  }
})
test('carrier moves points with the stops around them',()=>{
  const from=new Map([['a',pt(0,0)],['b',pt(100,0)]]),to=new Map([['a',pt(10,0)],['b',pt(110,0)]])
  assert.ok(near(carrier(from,to)(pt(50,50)),pt(60,50)))
})
test('SimplifyRun starts every run from the original map and caches each step',()=>{
  const source=sample(),copy=JSON.stringify(source)
  const run=new SimplifyRun(source)
  const s={...presets.diagram}
  const a=run.run(s)
  assert.equal(JSON.stringify(source),copy,'source untouched')
  assert.ok(run.ready(s))
  assert.ok(!run.ready({...s,gaps:s.gaps+1}))
  const b=run.run({...s,outskirts:90})
  const c=run.run(s)
  assert.equal(JSON.stringify(c.project.stops),JSON.stringify(a.project.stops),'moving a slider back gives the same map')
  assert.notEqual(JSON.stringify(b.project.stops),JSON.stringify(a.project.stops))
  assert.ok(a.stats.kept<=a.stats.total)
  assert.equal(a.project.street.on,false)
})
test('SimplifyRun without lines stops at compression',()=>{
  const run=new SimplifyRun(sample())
  const r=run.run({...presets.poster},false)
  assert.ok(r.stats.partial)
  assert.ok(!run.ready(presets.poster))
})
test('geographic preset with no compression keeps positions and the street map',()=>{
  const source=sample(),run=new SimplifyRun(source)
  const s={...presets.geographic,detail:100}
  const {project}=run.run(s)
  const was=positions(source)
  for(const st of project.stops)if(was.has(st.id))assert.ok(near(st,was.get(st.id)!))
  assert.equal(project.street.on,source.street.on)
})
test('presets are recognised and compression shrinks the map',()=>{
  for(const name of Object.keys(presets))assert.equal(presetOf({...presets[name]}),name)
  assert.equal(presetOf({...presets.diagram,gaps:41}),undefined)
  const run=new SimplifyRun(sample())
  const plain=run.run({...presets.diagram,outskirts:0,gaps:0,runs:runsOff,lines:'geo'}).project
  const squeezed=run.run({...presets.diagram,outskirts:90,gaps:80,lines:'geo'}).project
  assert.ok(areaIndex(squeezed)<areaIndex(plain))
  assert.ok(Number.isFinite(trafficCentre(plain).x))
})

test('with Snap on, compression keeps stops on the grid and straight lines straight',()=>{
  for(const grid of [12,24])for(const set of [{outskirts:40},{gaps:60},{outskirts:80,gaps:60,runs:15}]){
    const p=sample();p.grid=grid
    const run=new SimplifyRun(p),s={...presets.geographic,detail:100,thin:false,...set}
    const was=new Map(p.stops.map(q=>[q.id,q]))
    for(const lines of [true,false]){
      const out=run.run(s,lines).project,at=new Map(out.stops.map(q=>[q.id,q]))
      for(const q of out.stops)assert.ok(q.x%grid===0&&q.y%grid===0,`${q.name} at ${q.x}, ${q.y}`)
      assert.equal(new Set(out.stops.map(q=>q.x+','+q.y)).size,out.stops.length,'no two stops on one point')
      for(const r of out.routes)r.stops.slice(1).forEach((id,i)=>{
        const a=was.get(r.stops[i])!,b=was.get(id)!,u=at.get(r.stops[i])!,w=at.get(id)!
        for(const ax of ['x','y'] as const)if(a[ax]===b[ax])assert.equal(u[ax],w[ax],`${a.name} to ${b.name}`)
        else assert.ok((b[ax]-a[ax])*(w[ax]-u[ax])>=0,'order kept')
      })
    }
  }
  // Without Snap, and without compression, nothing is put on the grid.
  const p=sample();p.stops[0].x+=5
  const kept=new SimplifyRun(p).run({...presets.geographic,detail:100,thin:false}).project
  assert.equal(kept.stops[0].x,p.stops[0].x)
  p.snap=false
  const free=new SimplifyRun(p).run({...presets.geographic,detail:100,thin:false,outskirts:40}).project
  assert.ok(free.stops.some(q=>q.x%p.grid!==0))
})
test('a gently curving line is not flattened onto one row',()=>{
  const p=build([Array.from({length:40},(_,i)=>[i*30,Math.round(i*i/6)] as [number,number])]);p.grid=24;p.snap=true
  const out=new SimplifyRun(p).run({...presets.geographic,detail:100,thin:false,gaps:30}).project
  const ys=out.stops.map(q=>q.y)
  assert.ok(Math.max(...ys)-Math.min(...ys)>150)
})
