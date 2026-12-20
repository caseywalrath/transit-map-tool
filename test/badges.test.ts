import { test } from 'node:test'
import assert from 'node:assert/strict'
import {blank,pt,sample,corridorDemo,isProject,newRoute,stopAt,type Project} from '../src/model.ts'
import {prepare} from '../src/features.ts'
import {layout,badgeWidth} from '../src/geometry.ts'
import {placeBadges,type BadgeView} from '../src/badges.ts'
const settings={view:'network' as const,routeId:'',layout:'drawn' as const,sx:1,sy:1}
const place=(p:Project,view:BadgeView)=>placeBadges(p,settings,layout(p,settings),view)
const rect=(b:{r:{code:string},pos:{x:number,y:number}})=>{const w=badgeWidth(b.r as never)+4;return {x:b.pos.x-w/2,y:b.pos.y-15,w,h:30}}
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
