import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,blank,newRoute} from '../src/model.ts'
import {stopName,routeName,rerollRoute,recolorName,remodeName,delay} from '../src/whimsy.ts'

// A repeatable stand-in for Math.random.
const seeded=(n:number)=>()=>{n=(n*16807)%2147483647;return (n-1)/2147483646}

test('New stops get distinct names in keeping with the style',()=>{
  const p=sample(),random=seeded(7)
  const names=new Set(p.stops.map(s=>s.name))
  for(let i=0;i<60;i++){
    const name=stopName(p,random)
    assert.ok(!names.has(name),name)
    assert.ok(/^[A-Z][A-Za-z ]+$/.test(name),name)
    names.add(name);p.stops.push({...p.stops[0],id:'n'+i,name})
  }
  const shire=blank('x');shire.style='rohan'
  for(let i=0;i<20;i++)assert.match(stopName(shire,random),/^([A-Z][a-z]+ )?[A-Z][a-z]+$/)
})
test('Routes are named for their color and keep clear of names in use',()=>{
  const p=blank('x')
  assert.equal(routeName(p,'#f34652'),'Cherry Line')
  assert.equal(routeName(p,'#f04050','Bus'),'Cherry Bus')
  p.routes.push({...newRoute(0),name:'Cherry Line'})
  assert.equal(routeName(p,'#f34652'),'Ruby Line')
  for(let i=0;i<20;i++){
    const next=rerollRoute(p,'#3076f6','Ferry','Cobalt Ferry',undefined,seeded(i+1))
    assert.notEqual(next,'Cobalt Ferry')
    assert.match(next,/^(Cobalt|Harbor|Bluebell|Sapphire) (Ferry|Clipper|Crossing)$/)
  }
})
test('A color name follows a new color or mode; a written name stays',()=>{
  const p=blank('x')
  assert.equal(recolorName(p,'Cherry Line','#3076f6','Rail'),'Cobalt Line')
  assert.equal(recolorName(p,'Ruby Line','#f34652','Rail'),'Ruby Line')
  assert.equal(recolorName(p,'Airport Express','#3076f6','Rail'),'Airport Express')
  assert.equal(remodeName('Cherry Line','Rail','Bus'),'Cherry Bus')
  assert.equal(remodeName('Cherry Express','Rail','Ferry'),'Cherry Clipper')
  assert.equal(remodeName('Downtown Line','Rail','Bus'),'Downtown Line')
})
test('Failures read as service disruptions with the plain cause',()=>{
  assert.equal(delay('Could not read locations.geojson.',()=>0),'Signal failure: could not read locations.geojson.')
  assert.equal(delay('GTFS feed missing stops.txt',()=>0),'Signal failure: GTFS feed missing stops.txt')
})
test('Vehicles ease into each station, wait, and never run backward',async()=>{
  Object.assign(globalThis,{window:{matchMedia:()=>({matches:false})}})
  const {travelled}=await import('../src/vehicles.ts')
  const marks=[0,100,250,300],run=6,wait=.7,end=run+wait*2
  let was=0
  const waits=new Map<number,number>()
  for(let i=0;i<=2000;i++){
    const t=end*i/2000,x=travelled(marks,t,run,wait)
    assert.ok(x>=was-1e-9&&x<=300+1e-9,`${t}: ${x}`)
    if(Math.abs(x-was)<1e-9&&marks.includes(x))waits.set(x,(waits.get(x)||0)+end/2000)
    was=x
  }
  assert.equal(travelled(marks,end,run,wait),300)
  assert.ok(Math.abs(waits.get(100)!-wait)<.02&&Math.abs(waits.get(250)!-wait)<.02)
  // Each stretch takes time in proportion to its length.
  assert.ok(Math.abs(travelled(marks,2,run,wait)-100)<1e-9)
})
