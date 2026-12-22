import { test } from 'node:test'
import assert from 'node:assert/strict'
import {blank,pt,plus,sample,corridorDemo,isProject,newRoute,stopAt,viewSettings,setBadgeSpot,removeRoute,type Project} from '../src/model.ts'
import {prepare} from '../src/features.ts'
import {layout,badgeWidth} from '../src/geometry.ts'
import {joinCodes,placeBadges,endBadges,spotFor,type BadgeView} from '../src/badges.ts'
import {themes} from '../src/styles.ts'
const settings={view:'network' as const,routeId:'',layout:'drawn' as const,sx:1,sy:1}
const place=(p:Project,view:BadgeView)=>placeBadges(p,settings,layout(p,settings),view)
const rect=(b:{r:{code:string},pos:{x:number,y:number}})=>{const w=badgeWidth(sample(),b.r as never)+4;return {x:b.pos.x-w/2,y:b.pos.y-15,w,h:30}}
const overlaps=(a:ReturnType<typeof rect>,b:ReturnType<typeof rect>)=>a.x<b.x+b.w-.5&&a.x+a.w>b.x+.5&&a.y<b.y+b.h-.5&&a.y+a.h>b.y+.5

test('every visible route gets a badge on its line, clear of stops and other badges',()=>{
  for(const p of [sample(),corridorDemo()]){
    const badges=place(p,{scale:1})
    for(const r of p.routes)assert.ok(badges.some(b=>b.r.id===r.id),`${r.name} has no badge`)
    const d=layout(p,settings)
    for(const b of badges){
      const box=rect(b)
      for(const s of d.stops.values())if(!s.bend&&d.counts.get(s.id))
        assert.ok(s.x<box.x-12||s.x>box.x+box.w+12||s.y<box.y-12||s.y>box.y+box.h+12,`${b.r.code} covers ${s.name}`)
    }
    badges.forEach((a,i)=>badges.slice(i+1).forEach(b=>assert.ok(!overlaps(rect(a),rect(b)),`${a.r.code} and ${b.r.code} overlap`)))
  }
})
test('zooming in adds badges and zooming out thins them',()=>{
  const p=sample()
  const far=place(p,{scale:.4}).length,near=place(p,{scale:2.5}).length
  assert.ok(near>far,`${near} badges zoomed in, ${far} zoomed out`)
})
test('placement is the same for the same view, and panning keeps badges where they were',()=>{
  const p=sample()
  const a={scale:1.5,box:{x:0,y:0,w:700,h:500}},b={...a,box:{x:60,y:40,w:700,h:500}}
  assert.deepEqual(place(p,a),place(p,a))
  const one=place(p,a),two=place(p,b)
  const inner=(q:{x:number,y:number})=>q.x>120&&q.x<640&&q.y>100&&q.y<440
  const key=(x:{r:{id:string},pos:{x:number,y:number}})=>x.r.id+'@'+x.pos.x.toFixed(2)+','+x.pos.y.toFixed(2)
  const kept=new Set(two.map(key))
  for(const x of one.filter(x=>inner(x.pos)))assert.ok(kept.has(key(x)),`${x.r.code} moved when panning`)
  for(const x of one)assert.ok(x.pos.x>=0&&x.pos.x<=700&&x.pos.y>=0&&x.pos.y<=500)
})
test('a route seen only in a corner of the view still shows a badge there',()=>{
  const p=sample(),r=p.routes[0],box={x:7*24,y:9*24,w:220,h:180}
  const badges=place(p,{scale:1,box})
  assert.ok(badges.some(b=>b.r.id===r.id))
})
test('the map and route switches hide badges',()=>{
  const p=sample()
  p.routes[0].hideCode=true
  assert.ok(!place(p,{scale:1}).some(b=>b.r.id===p.routes[0].id))
  p.codes=false
  assert.equal(place(p,{scale:1}).length,0)
})
test('routes on a shared corridor stack their badges at one slot',()=>{
  const p=blank('Trunk')
  p.stops=[pt(0,0),pt(480,0)].map((q,i)=>stopAt(q,'S'+i))
  p.routes=[0,1,2].map(i=>({...newRoute(i),stops:p.stops.map(s=>s.id)}))
  const badges=place(p,{scale:1})
  assert.equal(new Set(badges.map(b=>b.r.id)).size,3)
  const firsts=p.routes.map(r=>badges.find(b=>b.r.id===r.id)!)
  assert.equal(new Set(firsts.map(b=>b.pos.x.toFixed(2))).size,1)
  firsts.forEach((a,i)=>firsts.slice(i+1).forEach(b=>assert.ok(!overlaps(rect(a),rect(b)))))
})
test('opening an older project drops end-of-line badge positions and the badge density',()=>{
  const p=sample() as Project&{badgeDensity?:number}
  p.badgeDensity=3
  for(const r of p.routes)Object.assign(r,{badges:[pt(-34,0),pt(34,0)]})
  const saved=JSON.parse(JSON.stringify(p))
  assert.ok(isProject(saved))
  const opened=prepare(saved)
  assert.ok(!('badgeDensity' in opened)&&opened.routes.every(r=>!('badges' in r)))
  assert.ok(isProject(opened))
})
const routeView=(p:Project,id:string,layout:'drawn'|'horizontal'|'vertical',flipped=false)=>({view:'route' as const,routeId:id,layout,sx:1,sy:1,flipped})
test('Route view shows one badge, before the first stop in reading order',()=>{
  const p=sample(),r=p.routes[0]
  for(const flipped of [false,true]){
    const h=routeView(p,r.id,'horizontal',flipped),dh=layout(p,h),b=endBadges(p,h,dh)[0]!
    const xs=[...dh.stops.values()].filter(s=>!s.bend).map(s=>s.x)
    assert.ok(b.pos.x<Math.min(...xs)&&Math.abs(b.pos.y-b.from.y)<1e-6,'left of the first stop, on the line')
    assert.equal(placeBadges(p,h,dh,{scale:1}).length,0)
    const vv=routeView(p,r.id,'vertical',flipped),dv=layout(p,vv),c=endBadges(p,vv,dv)[0]!
    const ys=[...dv.stops.values()].filter(s=>!s.bend).map(s=>s.y)
    assert.ok(c.pos.y<Math.min(...ys)&&Math.abs(c.pos.x-c.from.x)<1e-6,'above the first stop, on the line')
  }
})
test('Route view flips the badge with the diagram, and the drawn layout keeps it off labels and the line',()=>{
  const p=sample(),r=p.routes[0]
  const plain=layout(p,routeView(p,r.id,'horizontal')),flipped=layout(p,routeView(p,r.id,'horizontal',true))
  const first=(d:typeof plain)=>[...d.stops.values()].filter(s=>!s.bend).reduce((a,b)=>b.x<a.x?b:a)
  assert.notEqual(first(plain).id,first(flipped).id)
  for(const route of p.routes){
    const v=routeView(p,route.id,'drawn'),d=layout(p,v),b=endBadges(p,v,d)[0]!
    const start=d.stops.get(route.stops[0])!
    assert.ok(Math.abs(b.from.x-start.x)<1e-6&&Math.abs(b.from.y-start.y)<1e-6)
    const label=plus(start,start.label)
    assert.ok(!(label.x>b.box.x&&label.x<b.box.x+b.box.w&&label.y>b.box.y&&label.y<b.box.y+b.box.h),`${route.code} covers its first label`)
  }
})
test('Route view badge follows the switches and a loop keeps it at its first stop',()=>{
  const p=sample(),r=p.routes[0],v=routeView(p,r.id,'drawn')
  r.hideCode=true;assert.equal(endBadges(p,v,layout(p,v))[0],undefined);r.hideCode=false
  p.codes=false;assert.equal(endBadges(p,v,layout(p,v))[0],undefined);p.codes=true
  r.loop=true
  const d=layout(p,v),b=endBadges(p,v,d)[0]!,s=d.stops.get(r.stops[0])!
  assert.ok(Math.abs(b.from.x-s.x)<1e-6&&Math.abs(b.from.y-s.y)<1e-6)
})
test('Route view artwork draws the end badge in every style without repeated attributes',async()=>{
  Object.assign(globalThis,{FONT_DATA:'',EXTRA_FONTS:{}})
  const {artwork}=await import('../src/render.ts')
  for(const key of Object.keys(themes)){
    const p=sample();p.style=key as typeof p.style
    const v={...routeView(p,p.routes[0].id,'horizontal'),connections:true}
    const art=artwork(p,v,layout(p,v))
    assert.equal((art.match(/class="routeBadge endBadge"/g)||[]).length,1,key)
    assert.ok(!art.includes('NaN'),key)
    for(const tag of art.match(/<[a-zA-Z][^<>]*>/g)||[]){
      const names=[...tag.matchAll(/\s([a-zA-Z:-]+)="/g)].map(m=>m[1])
      assert.equal(new Set(names).size,names.length,`${key}: ${tag.slice(0,120)}`)
    }
  }
})
test('a Route view badge can be moved, follows its end when flipped, and can be hidden',()=>{
  const p=sample(),r=p.routes[0],v=routeView(p,r.id,'horizontal')
  const at=(view=viewSettings(p,v))=>endBadges(p,view,layout(p,view))[0]
  const usual=at()!
  // Moved up and a little out: saved as an offset from the line's end.
  const target=plus(usual.pos,pt(-10,-40))
  setBadgeSpot(p,v,r.id,spotFor(usual,target))
  const moved=at()!
  assert.ok(moved.moved&&Math.abs(moved.pos.x-target.x)<.1&&Math.abs(moved.pos.y-target.y)<.1)
  assert.ok(isProject(JSON.parse(JSON.stringify(p))),'the saved spot passes validation')
  // Flipped, the badge moves to the new first stop and keeps its offset from it.
  const flipped=at(viewSettings(p,{...v,flipped:true}))!
  assert.ok(Math.abs(flipped.pos.x-flipped.from.x-(moved.pos.x-moved.from.x))<.1&&Math.abs(flipped.pos.y-flipped.from.y+40)<.1,'same offset from the new end')
  setBadgeSpot(p,v,r.id,{...viewSettings(p,v).badges![r.id],hidden:true})
  assert.equal(at(),undefined)
  setBadgeSpot(p,v,r.id)
  assert.deepEqual(at()!.pos,usual.pos,'reset returns it to its usual place')
  assert.equal(p.routeViews?.[r.id]?.badges,undefined)
  // Removing a route forgets its badge in other routes' views.
  const other=p.routes[1]
  setBadgeSpot(p,routeView(p,r.id,'drawn'),other.id,{hidden:true})
  removeRoute(p,other)
  assert.equal(p.routeViews?.[r.id]?.badges,undefined)
  // Out-of-range or unknown entries are rejected.
  const bad=JSON.parse(JSON.stringify(p));bad.routeViews[r.id].badges={[r.id]:{along:1e6}}
  assert.ok(!isProject(bad))
})
test('Badge frequency thins badges but keeps one on every route',()=>{
  const p=sample(),count=()=>{const list=place(p,{scale:2});for(const r of p.routes)assert.ok(list.some(b=>b.r.id===r.id),r.name);return list.length}
  const normal=count()
  p.badgeEvery='fewer';const fewer=count()
  p.badgeEvery='one';const one=count()
  assert.ok(normal>fewer&&fewer>=one,`${normal}, ${fewer}, ${one}`)
  assert.equal(one,p.routes.length)
  assert.ok(isProject(p))
  assert.ok(!isProject({...p,badgeEvery:'never'} as never))
})
test('Combine badges joins same-color routes on shared track into one badge',()=>{
  const p=blank('T'),ids=[0,300,600].map((x,i)=>{const s=stopAt(pt(x,0),'S'+i);p.stops.push(s);return s.id})
  const codes=['BRT-S','BRT-N','35']
  codes.forEach((code,i)=>{const r=newRoute(i);r.code=code;r.color=i<2?'#0cbb83':'#9056ee';r.customColor=true;r.stops=[...ids];p.routes.push(r)})
  assert.ok(place(p,{scale:1}).every(b=>!b.r.code.includes('·')))
  p.badgeMerge=true
  const list=place(p,{scale:1})
  assert.ok(list.some(b=>b.r.code==='BRT-N · S'))
  assert.ok(!list.some(b=>b.r.code==='BRT-N'||b.r.code==='BRT-S'))
  assert.ok(list.some(b=>b.r.code==='35'),'another color keeps its own')
  list.forEach((a,i)=>list.slice(i+1).forEach(b=>assert.ok(!overlaps(rect(a),rect(b)))))
  assert.equal(joinCodes(['10','2','1']),'1 · 2 · 10')
  assert.equal(joinCodes(['A','A-B']),'A · A-B')
})
