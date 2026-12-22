import { test } from 'node:test'
import assert from 'node:assert/strict'
import {blank,pt,newRoute,stopAt,isProject,removeStop,removeRoute,viewSettings,updateRouteView,type Project,type Settings,type Note} from '../src/model.ts'
import {legs,journeys,allStops,edges,branchName,capOf,branchOrder,servedStops} from '../src/branches.ts'
import {layout} from '../src/geometry.ts'
import {diagram,DIRS} from '../src/diagram.ts'
import {shapeTarget,shapeAt,nudge,setShape,straightenFrom,bendAt,canBend,addBend,removeBend,usualLengths,setDetour} from '../src/shaping.ts'
import {detourKey} from '../src/detours.ts'
import {placeSegmentLabels,treePath,dragAlong} from '../src/segmentLabels.ts'
import {describeChange} from '../src/changeLabel.ts'

const network:Settings={view:'network',routeId:'',layout:'drawn',sx:1,sy:1}
const routeView=(p:Project,id:string,layout:Settings['layout'],flipped=false):Settings=>viewSettings(p,{view:'route',routeId:id,layout,sx:1,sy:1,flipped})
// A main line A–B–C–D running east, with a branch leaving C for E and F to the north.
function forked(){
  const p=blank('Test'),r=newRoute(0)
  const at=(x:number,y:number,name:string)=>{const s=stopAt(pt(x,y),name);p.stops.push(s);return s.id}
  const [a,b,c,d]=[at(0,0,'A'),at(96,0,'B'),at(192,0,'C'),at(288,0,'D')]
  const [e,f]=[at(192,-96,'E'),at(192,-192,'F')]
  r.name='Main';r.stops=[a,b,c,d];r.branches=[{id:'x',from:c,stops:[e,f]}]
  p.routes.push(r)
  return {p,r,ids:{a,b,c,d,e,f}}
}

test('a branched route splits into legs, journeys and edges',()=>{
  const {p,r,ids}=forked()
  assert.deepEqual(legs(r).map(l=>l.id),[r.id,r.id+'/x'])
  assert.deepEqual(legs(r)[1].stops,[ids.c,ids.e,ids.f])
  assert.deepEqual(journeys(r).map(j=>j.stops.length),[4,5])
  assert.equal(allStops(r).length,6)
  assert.equal(edges(r).length,5)
  assert.equal(branchName(p,r.branches![0]),'To F')
  assert.equal(servedStops(p,r),6)
  assert.equal(capOf(r,'end',r.branches![0]),'terminus')
  r.branches![0].end='arrow'
  assert.equal(capOf(r,'end',r.branches![0]),'arrow')
  assert.ok(isProject(JSON.parse(JSON.stringify(p))))
})
test('branches whose parent or start is missing are left out',()=>{
  const {r,ids}=forked()
  r.branches!.push({id:'y',from:ids.e,parent:'x',stops:[ids.a]},{id:'z',from:ids.b,parent:'gone',stops:[ids.d]})
  assert.deepEqual(branchOrder(r).map(b=>b.id),['x','y'])
})
test('validation rejects a branch from a stop the route lacks and a bad note anchor',()=>{
  const {p,r,ids}=forked()
  const bad=structuredClone(p);bad.routes[0].branches![0].from='nowhere'
  assert.equal(isProject(bad),false)
  const note:Note={id:'n',x:0,y:0,text:'Every 10 min',size:13,color:'#000000',on:{route:r.id,from:ids.a,to:ids.f}}
  p.notes.push(note)
  assert.ok(isProject(p))
  note.on!.t=2
  assert.equal(isProject(p),false)
})
test('each leg is drawn with its own track, and an arrow end gets a cap past its stop',()=>{
  const {p,r}=forked()
  r.ends={end:'arrow'};r.branches![0].end='arrow'
  const d=layout(p,network)
  assert.ok(d.tracks.get(r.id)&&d.tracks.get(r.id+'/x'))
  assert.equal(d.caps.length,2)
  for(const c of d.caps)assert.ok(Math.hypot(c.tip.x-c.from.x,c.tip.y-c.from.y)>10)
})

test('Route view lays an arm square to the spine and keeps it there when flipped',()=>{
  // The spine is the longest path, A to F; D leaves it at C.
  const {p,r,ids}=forked()
  for(const flipped of [false,true]){
    const v=routeView(p,r.id,'vertical',flipped),d=layout(p,v)
    const C=d.stops.get(ids.c)!,D=d.stops.get(ids.d)!,A=d.stops.get(ids.a)!,F=d.stops.get(ids.f)!
    assert.equal(A.x,F.x,'the spine is upright')
    assert.equal(D.y,C.y,'the arm leaves square')
    assert.ok(D.x>C.x,'on its side of the network')
    assert.equal(A.y<F.y,!flipped)
  }
})
test('Route view falls back to the drawn layout when routes split and rejoin',()=>{
  const {p,r,ids}=forked()
  r.branches![0].stops.push(ids.d)
  const plan=diagram(p,routeView(p,r.id,'vertical'),[r],new Map(p.stops.map(s=>[s.id,s])))
  assert.ok('fallback' in plan)
})
test('two arms leaving one stop on the same side take opposite sides',()=>{
  const {p,r,ids}=forked()
  const g=stopAt(pt(250,60),'G')
  p.stops.push(g)
  r.branches!.push({id:'y',from:ids.c,stops:[g.id]})
  const d=layout(p,routeView(p,r.id,'vertical'))
  const C=d.stops.get(ids.c)!,D=d.stops.get(ids.d)!,G=d.stops.get(g.id)!
  assert.equal(Math.sign(D.x-C.x),-Math.sign(G.x-C.x))
})
test('dragging a stop turns its stretch in 45° steps and saves it with the route',()=>{
  const {p,r,ids}=forked()
  const v=routeView(p,r.id,'vertical'),d=layout(p,v)
  const s=shapeTarget(d,v,{kind:'stop',id:ids.d})!
  assert.ok(s,'the end stop has a stretch')
  const unit=d.plan!.unit,ahead=DIRS[s.base],side=DIRS[(s.base+2)%8]
  // Pull the stop round to the side, three steps out.
  const q=pt(s.pivot.x+(side.x*3+ahead.x*.2)*unit,s.pivot.y+(side.y*3+ahead.y*.2)*unit)
  const turn=shapeAt(d,v,s,q)!
  assert.deepEqual(turn,{turn:2,len:3})
  const before=structuredClone(p)
  setShape(p,v,s,turn)
  assert.deepEqual(p.routeViews?.[r.id]?.shape?.[ids.d],{turn:2,len:3})
  assert.equal(describeChange(before,p)?.label,'Turned Main at D')
  const v2=viewSettings(p,v),d2=layout(p,v2)
  const C=d2.stops.get(ids.c)!,D=d2.stops.get(ids.d)!
  assert.equal(D.y,C.y,'the stretch now lies square to the line')
  assert.equal(Math.abs(D.x-C.x),3*unit)
  // An arm that turns off the spine may turn 135° either way, so it can angle back; length stays 1..8.
  assert.equal(s.max,3)
  assert.deepEqual(nudge(v2,{...s,turn:3,len:8},'right'),{turn:3,len:8})
  assert.deepEqual(nudge(v2,{...s,turn:2,len:8},'longer'),{turn:2,len:8})
  assert.deepEqual(nudge(v2,{...s,turn:0,len:2},'left'),{turn:-1,len:2})
  const back=DIRS[(s.base+3)%8]
  assert.deepEqual(shapeAt(d,v,s,pt(s.pivot.x+back.x*2*unit,s.pivot.y+back.y*2*unit)),{turn:3,len:2})
  // A stretch along the spine turns up to 90°.
  const spine=shapeTarget(d,v,{kind:'stop',id:ids.b})!
  assert.equal(spine.max,2)
  assert.deepEqual(nudge(v2,{...spine,turn:2},'right'),{turn:2,len:spine.len})
  straightenFrom(p,v2,d2,shapeTarget(d2,v2,{kind:'stop',id:ids.d})!)
  assert.equal(p.routeViews?.[r.id]?.shape,undefined)
})
test('a bend splits a stretch in place; dragging it makes a jog; removing it straightens the jog',()=>{
  const {p,r,ids}=forked()
  const v=routeView(p,r.id,'vertical'),d=layout(p,v)
  const before=new Map([...d.stops].map(([id,q])=>[id,{x:q.x,y:q.y}]))
  // D's stretch is four steps square off the spine; a bend two steps along it.
  const C=d.stops.get(ids.c)!,D=d.stops.get(ids.d)!
  const spot=bendAt(d,v,pt((C.x+D.x)/2,(C.y+D.y)/2))!
  assert.equal(spot.stop,ids.d)
  assert.ok(canBend(d,spot))
  const was=structuredClone(p)
  const id=addBend(p,v,d,spot)!
  assert.equal(describeChange(was,p)?.label,'Added a bend to Main toward D')
  const v2=viewSettings(p,v),d2=layout(p,v2)
  for(const [k,q] of before)assert.deepEqual({x:d2.stops.get(k)!.x,y:d2.stops.get(k)!.y},q,'nothing moves')
  assert.deepEqual(d2.plan!.bends.get(ids.d),[id])
  // Turning the piece before the bend turns the piece after it back: D shifts, its direction stays.
  const b=shapeTarget(d2,v2,{kind:'dbend',id})!
  assert.equal(b.kind,'bend')
  setShape(p,v2,b,{turn:b.turn+1,len:b.len})
  const v3=viewSettings(p,v2),d3=layout(p,v3)
  assert.equal(d3.plan!.stretches.get(ids.d)!.dir,d2.plan!.stretches.get(ids.d)!.dir)
  assert.notDeepEqual({x:d3.stops.get(ids.d)!.x,y:d3.stops.get(ids.d)!.y},before.get(ids.d))
  // A bend's corner is on the drawn line.
  const corner=d3.plan!.pos.get(id)!
  assert.ok([...d3.segments.values()].flat().some(seg=>Math.hypot(seg.a.x-corner.x*v3.sx,seg.a.y-corner.y*v3.sy)<.01))
  assert.ok(isProject(JSON.parse(JSON.stringify(p))))
  assert.ok(removeBend(p,v3,d3,id))
  const d4=layout(p,viewSettings(p,v3))
  assert.deepEqual({x:d4.stops.get(ids.d)!.x,y:d4.stops.get(ids.d)!.y},before.get(ids.d),'the jog straightens out')
  assert.equal(d4.plan!.bends.size,0)
})
test('saved turns may reach 135° on a stretch and 90° on a bend',()=>{
  const {p,r,ids}=forked()
  p.routeViews={[r.id]:{shape:{[ids.d]:{turn:3,len:2,bends:[{turn:-2,len:1}]}}}}
  assert.ok(isProject(p))
  p.routeViews[r.id].shape![ids.d].bends=[{turn:3,len:1}]
  assert.equal(isProject(p),false)
})
test('Reset distances returns lengths to usual and keeps every turn and bend',()=>{
  const {p,r,ids}=forked()
  p.routeViews={[r.id]:{shape:{[ids.d]:{turn:2,len:5,bends:[{turn:-1,len:3}]},[ids.b]:{turn:1,len:6}}}}
  const v=routeView(p,r.id,'vertical'),d=layout(p,v)
  const reset=usualLengths(v,d)!
  assert.deepEqual(reset.shape,{[ids.d]:{turn:2,len:1,bends:[{turn:-1,len:1}]},[ids.b]:{turn:1,len:2}})
  const before=structuredClone(p)
  updateRouteView(p,v,reset)
  assert.equal(describeChange(before,p)?.label,'Reset distances on Main')
  assert.equal(usualLengths(viewSettings(p,v),layout(p,viewSettings(p,v))),undefined,'nothing left to reset')
})
test('deleting a stop drops its saved turn',()=>{
  const {p,r,ids}=forked()
  const v=routeView(p,r.id,'vertical')
  updateRouteView(p,v,{shape:{[ids.d]:{turn:1,len:3}}})
  removeStop(p,ids.d)
  assert.equal(p.routeViews?.[r.id]?.shape,undefined)
  assert.ok(isProject(p))
})

test('a segment label follows the path through the tree and sits beside its piece',()=>{
  const {p,r,ids}=forked()
  assert.deepEqual(treePath(p,r.id,ids.a,ids.f),[ids.a,ids.b,ids.c,ids.e,ids.f])
  const note:Note={id:'n',x:0,y:0,text:'Peak',size:13,color:'#000000',on:{route:r.id,from:ids.a,to:ids.b}}
  p.notes.push(note)
  let [l]=placeSegmentLabels(p,network,layout(p,network))
  assert.equal(l.angle,0);assert.equal(l.anchor,'middle');assert.ok(l.fits)
  assert.equal(l.pos.x,48,'centred on the piece')
  assert.notEqual(l.pos.y,0,'off the line')
  // Upright text beside a vertical piece.
  note.on={route:r.id,from:ids.e,to:ids.f,side:'right'}
  ;[l]=placeSegmentLabels(p,network,layout(p,network))
  assert.equal(l.angle,0);assert.notEqual(l.anchor,'middle');assert.equal(l.pos.y,-144)
  // In a vertical Route view the main line is upright too.
  note.on={route:r.id,from:ids.a,to:ids.b}
  const v=routeView(p,r.id,'vertical')
  ;[l]=placeSegmentLabels(p,v,layout(p,v))
  assert.notEqual(l.anchor,'middle')
})
test('diagonal labels never read upside down; long text is marked as not fitting',()=>{
  const p=blank('Test'),r=newRoute(0)
  const a=stopAt(pt(200,200),'A'),b=stopAt(pt(0,0),'B')
  p.stops=[a,b];r.stops=[a.id,b.id];p.routes.push(r)
  p.notes.push({id:'n',x:0,y:0,text:'Short',size:13,color:'#000000',on:{route:r.id,from:a.id,to:b.id}})
  const [l]=placeSegmentLabels(p,network,layout(p,network))
  assert.ok(l.angle>-90&&l.angle<=90)
  assert.equal(Math.round(l.angle),45)
  p.notes[0].text='A label far too long for this short stretch of line, which it cannot fit'
  assert.equal(placeSegmentLabels(p,network,layout(p,network))[0].fits,false)
})
test('two labels on one stretch take opposite sides, and a drag sets t and side',()=>{
  const {p,r,ids}=forked()
  const on={route:r.id,from:ids.a,to:ids.b}
  p.notes.push({id:'n1',x:0,y:0,text:'One',size:13,color:'#000000',on:{...on}},{id:'n2',x:0,y:0,text:'Two',size:13,color:'#000000',on:{...on}})
  const d=layout(p,network),[x,y]=placeSegmentLabels(p,network,d)
  assert.notEqual(x.side,y.side)
  const above=dragAlong(p,d,p.notes[0],pt(24,-30))!,below=dragAlong(p,d,p.notes[0],pt(72,30))!
  assert.equal(above.side,'left');assert.equal(below.side,'right')
  assert.equal(above.t,.25);assert.equal(below.t,.75)
})
test('deleting a stop moves a label anchor along; deleting its route detaches it',()=>{
  const {p,r,ids}=forked()
  p.notes.push({id:'n',x:5,y:6,text:'Peak',size:13,color:'#000000',on:{route:r.id,from:ids.a,to:ids.b}})
  removeStop(p,ids.b)
  assert.deepEqual([p.notes[0].on?.from,p.notes[0].on?.to],[ids.a,ids.c])
  removeRoute(p,r)
  assert.equal(p.notes[0].on,undefined)
  assert.deepEqual([p.notes[0].x,p.notes[0].y],[5,6])
  assert.ok(isProject(p))
})
test('the undo pill names branch changes',()=>{
  const {p,r,ids}=forked()
  const before=structuredClone(p)
  r.branches![0].pattern='Dotted'
  assert.equal(describeChange(before,p)?.label,'Dotted To F')
  const again=structuredClone(p)
  r.branches!.push({id:'y',from:ids.b,stops:[ids.f]})
  assert.equal(describeChange(again,p)?.label,'Added branch To F')
})
test('an arrow back along its line runs beside it, by itself and when dragged there',()=>{
  const {p}=forked(),r=p.routes[0],k=newRoute(1)
  delete r.branches
  const out=stopAt(pt(96,200),'Out');p.stops.push(out)
  // From D the other route follows Main back toward C, then leaves it at a bend.
  const bend=stopAt(pt(228,4),'Bend');bend.bend=true;p.stops.push(bend)
  k.stops=[r.stops.at(-1)!,bend.id,out.id];p.routes.push(k)
  updateRouteView(p,routeView(p,r.id,'horizontal'),{arrows:[k.id]})
  const see=()=>{const v=routeView(p,r.id,'horizontal'),d=layout(p,v);return {v,d,a:d.plan!.arrows[0]}}
  let {v,d,a}=see()
  assert.equal(a.dir,(a.base+4)%8)
  const line=d.tracks.get(a.key)!,main=d.tracks.get(r.id)!
  assert.ok(line.every(q=>Math.abs(q.y-line[0].y)<.1),'level')
  assert.ok(Math.abs(line[0].y-main.at(-1)!.y)>4,'in a lane of its own')
  // Dragged off and back: straight back is allowed, valid when saved, and turns pass through it.
  const target=()=>{const s=see();return {...s,s:shapeTarget(s.d,s.v,{kind:'arrow',id:s.a.key})!}}
  let t=target()
  assert.deepEqual(shapeAt(t.d,t.v,t.s,pt(t.s.pivot.x-3*t.d.plan!.unit,t.s.pivot.y)),{turn:-4,len:3})
  setShape(p,t.v,t.s,{turn:3,len:2});t=target()
  assert.deepEqual(nudge(t.v,t.s,'right'),{turn:-4,len:2})
  setShape(p,t.v,t.s,{turn:-4,len:2});t=target()
  assert.ok(isProject(JSON.parse(JSON.stringify(p))))
  assert.equal(nudge(t.v,t.s,'left').turn,3)
  assert.equal(nudge(t.v,t.s,'right').turn,-3)
  // A route that only heads roughly that way keeps to a free direction.
  updateRouteView(p,t.v,{arrowShapes:undefined})
  bend.x=200;bend.y=60
  assert.notEqual(see().a.dir,(a.base+4)%8)
})
test('hiding a stop in Route view keeps a connecting route whole past it',()=>{
  const p=forked(),r=p.r,k=newRoute(1)
  k.stops=[p.ids.a,p.ids.b,p.ids.c];p.p.routes.push(k)
  for(const kind of ['horizontal','drawn'] as const){
    updateRouteView(p.p,routeView(p.p,r.id,kind),{layout:kind,arrows:[k.id],hiddenStops:[p.ids.b]})
    const d=layout(p.p,routeView(p.p,r.id,kind))
    assert.equal(d.legs.filter(l=>l.r.id===k.id&&l.arrow).length,0,kind)
    assert.equal(d.legs.filter(l=>l.r.id===k.id).length,1,kind)
  }
})
test('a connecting route that strays from the line on the map loops beside it, and can be set by hand',()=>{
  const {p,r,ids}=forked(),k=newRoute(1);delete r.branches
  const [x,y]=[stopAt(pt(96,120),'Bend'),stopAt(pt(192,120),'Bend')]
  x.bend=y.bend=true;p.stops.push(x,y)
  k.stops=[ids.a,x.id,y.id,ids.d];p.routes.push(k)
  for(const kind of ['horizontal','vertical'] as const)for(const flipped of [false,true]){
    updateRouteView(p,routeView(p,r.id,kind),{layout:kind,flipped,arrows:[k.id],detours:undefined})
    const see=()=>{const v=routeView(p,r.id,kind,flipped),d=layout(p,v),t=d.plan!.detours[0];return {v,d,t,s:shapeTarget(d,v,{kind:'detour',id:t.key})!,track:d.tracks.get(k.id+'#0')!}}
    const across=(q:{x:number,y:number})=>kind==='horizontal'?q.y:q.x
    let s=see()
    assert.ok(s.t.out&&s.t.label)
    if(kind==='horizontal')assert.ok(s.t.out>0,'south of the line, as on the map')
    assert.equal(Math.round(Math.max(...s.track.map(q=>Math.abs(across(q))))/s.d.plan!.unit),2)
    // A drag sets the distance, across to the other side too.
    const by=kind==='horizontal'?pt(0,-3*s.d.plan!.unit):pt(-3*s.d.plan!.unit,0)
    assert.deepEqual(shapeAt(s.d,s.v,s.s,pt(s.s.pivot.x+by.x,s.s.pivot.y+by.y)),{turn:0,len:-3})
    setShape(p,s.v,s.s,{turn:0,len:-3});s=see()
    assert.equal(s.t.out,-3)
    assert.ok(isProject(JSON.parse(JSON.stringify(p))))
    setDetour(p,s.v,s.s,'line');s=see()
    assert.equal(s.t.out,0)
    assert.ok(s.t.label,'its badge stays, to bring the loop back')
    assert.ok(s.track.every(q=>Math.abs(across(q))<15))
    setDetour(p,s.v,s.s,'own');s=see()
    assert.equal(s.t.out,s.t.auto)
    straightenFrom(p,s.v,s.d,s.s)
    assert.equal(p.routeViews![r.id].detours,undefined)
  }
  // Close beside the line is not a detour.
  x.y=y.y=20
  assert.equal(layout(p,routeView(p,r.id,'horizontal')).plan!.detours[0].out,0)
  // A saved loop goes with its stop.
  updateRouteView(p,routeView(p,r.id,'horizontal'),{detours:{[detourKey(k.id,ids.a,ids.d)]:2}})
  assert.equal(layout(p,routeView(p,r.id,'horizontal')).plan!.detours[0].out,2)
  removeStop(p,ids.d)
  assert.equal(p.routeViews![r.id].detours,undefined)
})
