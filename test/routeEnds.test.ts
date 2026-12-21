import { test } from 'node:test'
import assert from 'node:assert/strict'
import {blank,pt,newRoute,stopAt,isProject,drawOrder,restack,type Project} from '../src/model.ts'
import {trimStops,trimTo,moveEnd,beside,shared,type EndRef} from '../src/routeEnds.ts'

// Routes as lists of stop names; a stop with the same name is shared.
function build(lines:string[][]){
  const p=blank('T');p.grid=24
  const ids=new Map<string,string>()
  let x=0
  const add=(name:string)=>{
    if(!ids.has(name)){const s=stopAt(pt(x,0),name);x+=48;p.stops.push(s);ids.set(name,s.id)}
    return ids.get(name)!
  }
  lines.forEach((line,i)=>{const r=newRoute(i);r.name='R'+i;r.stops=line.map(add);p.routes.push(r)})
  return {p,id:(name:string)=>ids.get(name)!,names:(list:string[])=>list.map(k=>p.stops.find(s=>s.id===k)?.name)}
}
const has=(p:Project,id:string)=>p.stops.some(s=>s.id===id)

test('trimming the end removes the stops beyond, deleting those no other route uses',()=>{
  const {p,id,names}=build([['A','B','C','D'],['X','D']])
  const ref:EndRef={route:p.routes[0].id,end:'end'}
  assert.ok(trimTo(p,ref,id('B')))
  assert.deepEqual(names(p.routes[0].stops),['A','B'])
  assert.ok(!has(p,id('C')),'C served only this route')
  assert.ok(has(p,id('D')),'D still serves the other route')
  assert.ok(isProject(p))
})
test('trimming the start keeps two stations and stops at a stop a branch leaves from',()=>{
  const {p,id,names}=build([['A','B','C','D','E']])
  const r=p.routes[0]
  r.branches=[{id:'b1',from:id('C'),stops:[]}]
  const s=stopAt(pt(0,48),'F');p.stops.push(s);r.branches[0].stops=[s.id]
  const start:EndRef={route:r.id,end:'start'},end:EndRef={route:r.id,end:'end'}
  assert.deepEqual(names(trimStops(p,start).ids),['A','B','C'])
  assert.equal(trimStops(p,start).limit,'branch')
  assert.deepEqual(names(trimStops(p,end).ids),['E','D','C'])
  assert.ok(!trimTo(p,end,id('B')),'not past the fork')
  assert.ok(trimTo(p,start,id('C')))
  assert.deepEqual(names(r.stops),['C','D','E'])
  assert.equal(r.branches[0].from,id('C'))
  const short=build([['A','B']])
  assert.deepEqual(short.names(trimStops(short.p,{route:short.p.routes[0].id,end:'end'}).ids),['B'])
  assert.equal(trimStops(short.p,{route:short.p.routes[0].id,end:'end'}).limit,'short')
})
test('a branch end trims back but keeps one station of its own',()=>{
  const {p,id,names}=build([['A','B','C']])
  const r=p.routes[0],extra=['F','G','H'].map((n,i)=>{const s=stopAt(pt(i*48,48),n);p.stops.push(s);return s.id})
  r.branches=[{id:'b1',from:id('B'),stops:extra}]
  const ref:EndRef={route:r.id,end:'end',branch:'b1'}
  assert.deepEqual(names(trimStops(p,ref).ids),['H','G','F'])
  assert.ok(trimTo(p,ref,extra[0]))
  assert.deepEqual(r.branches[0].stops,[extra[0]])
  assert.ok(!has(p,extra[2]))
})
test('moving the end onto another stop ends the route there',()=>{
  const {p,id,names}=build([['A','B','C'],['X','Y']])
  const ref:EndRef={route:p.routes[0].id,end:'end'}
  assert.equal(moveEnd(p,ref,{stop:id('Y')}),'')
  assert.deepEqual(names(p.routes[0].stops),['A','B','Y'])
  assert.ok(!has(p,id('C')))
  assert.equal(moveEnd(p,ref,{stop:id('A')}),'A route needs at least two stops')
  assert.equal(moveEnd(p,ref,{stop:id('Y')}),'unchanged')
})
test('moving the end to open map moves a stop of its own, or gives it a new one when shared',()=>{
  const {p,id,names}=build([['A','B','C'],['C','D']])
  const ref:EndRef={route:p.routes[0].id,end:'end'}
  assert.ok(shared(p,ref))
  const at=beside(p,ref)!
  assert.deepEqual(at,pt(96+24,0))
  assert.equal(moveEnd(p,ref,{at}),'')
  const end=p.stops.find(s=>s.id===p.routes[0].stops.at(-1))!
  assert.notEqual(end.id,id('C'))
  assert.equal(end.name,'C')
  assert.deepEqual([end.x,end.y],[120,0])
  assert.deepEqual(names(p.routes[1].stops),['C','D'])
  assert.ok(!shared(p,ref))
  assert.equal(moveEnd(p,ref,{at:pt(200,200)}),'')
  assert.deepEqual([end.x,end.y],[200,200])
  assert.equal(p.stops.filter(s=>s.id===end.id).length,1)
  assert.ok(isProject(p))
})
test('a stop that leaves a route stops being skipped by it, and its Route view forgets it',()=>{
  const {p,id}=build([['A','B','C'],['B','C','D']])
  const r=p.routes[0]
  r.skipped=[id('C')]
  p.routeViews={[r.id]:{hiddenStops:[id('C')]} as NonNullable<Project['routeViews']>[string]}
  assert.ok(trimTo(p,{route:r.id,end:'end'},id('B')))
  assert.equal(r.skipped,undefined)
  assert.equal(p.routeViews[r.id].hiddenStops,undefined)
  assert.ok(has(p,id('C')))
})

test('bring to front and send to back restack routes without reordering the list',()=>{
  const p=blank('T')
  const [a,b,c]=[0,1,2].map(n=>{const r=newRoute(n);r.name='R'+n;p.routes.push(r);return r})
  assert.deepEqual(drawOrder(p.routes),[a,b,c])
  restack(p,a,'front')
  assert.deepEqual(drawOrder(p.routes),[b,c,a])
  assert.deepEqual(p.routes,[a,b,c])
  assert.equal(a.layer,1);assert.equal(b.layer,undefined)
  restack(p,c,'back')
  assert.deepEqual(drawOrder(p.routes),[c,b,a])
  restack(p,a,'back')
  assert.deepEqual(drawOrder(p.routes),[a,c,b])
  // Layers stay compact: repeated moves don't grow them.
  for(let i=0;i<20;i++){restack(p,b,'front');restack(p,c,'front')}
  assert.ok(p.routes.every(r=>Math.abs(r.layer||0)<=2))
  assert.deepEqual(drawOrder(p.routes),[a,b,c])
  assert.ok(isProject(p))
  b.layer=1.5;assert.ok(!isProject(p))
  b.layer=1e6;assert.ok(!isProject(p))
})
