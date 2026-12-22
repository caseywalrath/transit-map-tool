import { test } from 'node:test'
import assert from 'node:assert/strict'
import {pt,blank} from '../src/model.ts'
import {themeFor} from '../src/styles.ts'
import {routeInk,routeLayers} from '../src/bespoke.ts'

test('edgings wider than the line are drawn apart from it, and the whole ink is unchanged',()=>{
  const points=[pt(0,0),pt(100,0)]
  for(const key of ['deco','circuit','winter','cyberpunk','grandtour','sketch','harbor']){
    const p=blank('T');p.style=key
    const t=themeFor(p)
    const ink=routeLayers(t,points,'#c0392b',8,'none',0)
    assert.equal(routeInk(t,points,'#c0392b',8,'none',0),ink.under.join('')+ink.over,key)
    // The line itself, the track vehicles follow, is never in an under layer.
    assert.ok(ink.over.includes('class="track"'),key)
    assert.ok(ink.under.every(k=>!k.includes('class="track"')),key)
    assert.equal(ink.under.length>0,key!=='harbor',key)
  }
})
