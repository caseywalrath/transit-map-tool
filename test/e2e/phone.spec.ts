import {test,expect} from '@playwright/test'
import {openApp,openProjectMenu,isPhone,routeEntries,swipeSheetUp} from './helpers.ts'

test.beforeEach(({},info)=>{test.skip(!isPhone(info),'Phone layout only')})

test('the bottom sheet rests as a peek bar and rises when swiped up, not when tapped',async({page})=>{
  await openApp(page)
  const grab=page.locator('#grab'),body=page.locator('body')
  await expect(page.locator('#sidebar')).toBeVisible()
  await expect(body).not.toHaveClass(/\bopened\b/)
  await expect(grab).toHaveAttribute('aria-label',/^Open panel/)
  const peek=(await page.locator('#sidebar').boundingBox())!.height
  expect(peek).toBeLessThan(120)
  await grab.tap()
  await page.waitForTimeout(300)
  await expect(body).not.toHaveClass(/\bopened\b/)
  await swipeSheetUp(page)
  await expect(body).toHaveClass(/\bopened\b/)
  await expect(grab).toHaveAttribute('aria-label',/panel$/)
  await expect(grab).not.toHaveAttribute('aria-label',/^Open panel/)
  await expect.poll(async()=>(await page.locator('#sidebar').boundingBox())!.height).toBeGreaterThan(peek+100)
})

test('the project menu opens as an action sheet',async({page})=>{
  await openApp(page)
  const menu=await openProjectMenu(page)
  await expect(menu).toHaveClass(/\bsheetMenu\b/)
  await expect(menu.locator('.menu-title')).toContainText('Harbor City')
})

test('an open panel closes with a swipe to the right or the browser Back',async({page})=>{
  await openApp(page)
  await swipeSheetUp(page)
  await page.waitForTimeout(400)
  const panel=page.locator('#inspector'),list=page.locator('#navigator')
  const open=async()=>{
    await routeEntries(page).first().locator('[data-act="route-edit"]').tap()
    await expect(panel).toBeVisible()
  }
  await open()
  const box=(await panel.boundingBox())!,y=box.y+40
  const cdp=await page.context().newCDPSession(page)
  const touch=(type:'touchStart'|'touchMove'|'touchEnd',x:number)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]})
  await touch('touchStart',40)
  for(let x=60;x<=box.width*.8;x+=30)await touch('touchMove',x)
  await touch('touchEnd',0)
  await expect(panel).toBeHidden()
  await expect(list).toBeVisible()
  // A tap just after a drag of the sheet is taken as the end of it, not a press.
  await page.waitForTimeout(400)
  await open()
  await page.goBack()
  await expect(panel).toBeHidden()
  await expect(list).toBeVisible()
  await expect(page.locator('#header')).toBeVisible()
})

test('Map style and Customize style open as panels of their own',async({page})=>{
  await openApp(page)
  await swipeSheetUp(page)
  await page.waitForTimeout(400)
  await page.locator('#navigator [data-act="styles"]').tap()
  const title=page.locator('#editorTitle')
  await expect(title).toHaveText('Map options')
  await expect(page.locator('#inspector details')).toHaveCount(0)
  await page.locator('[data-act="style-gallery"]').tap()
  await expect(title).toHaveText('Map style')
  await expect(page.locator('#inspector [data-style]').first()).toBeVisible()
  await expect(page.locator('#inspector [data-style="harbor"]')).toHaveAttribute('aria-pressed','true')
  await page.locator('#inspector [data-style="atlas"]').tap()
  await expect(page.locator('#inspector [data-style="atlas"]')).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('#inspector [data-style="harbor"]')).toHaveAttribute('aria-pressed','false')
  await page.locator('#inspector [data-act="back"]').first().tap()
  await expect(title).toHaveText('Map options')
  await page.locator('[data-act="customize-style"]').tap()
  await expect(title).toHaveText('Customize style')
  await expect(page.locator('#inspector input[name=width]')).toBeAttached()
})

test('tapping the map leaves the sheet at the peek bar',async({page})=>{
  await openApp(page)
  const body=page.locator('body'),peek=page.locator('#peekTitle')
  // A point on the first route (here a stop), in page coordinates.
  const at=await page.evaluate(()=>{
    const path=document.querySelector<SVGGeometryElement>('#canvas [data-kind="route"] path, #canvas path[data-kind="route"]')!
    const q=path.getPointAtLength(path.getTotalLength()/2).matrixTransform(path.getScreenCTM()!)
    return {x:q.x,y:q.y}
  })
  await page.touchscreen.tap(at.x,at.y)
  await expect(peek).toContainText('settings')
  await expect(body).not.toHaveClass(/\bopened\b/)
  // A second tap on the selected item leaves the sheet down too.
  await page.waitForTimeout(600)
  await page.touchscreen.tap(at.x,at.y)
  await page.waitForTimeout(300)
  await expect(body).not.toHaveClass(/\bopened\b/)
  await swipeSheetUp(page)
  await page.waitForTimeout(400)
  await expect(body).toHaveClass(/\bopened\b/)
  await expect(page.locator('#inspector')).toBeVisible()
})

// Stops in clear view between the bar and the sheet, in page coordinates, farthest apart first.
async function visibleStops(page:import('@playwright/test').Page){
  return page.evaluate(()=>{
    const top=document.getElementById('bar')!.getBoundingClientRect().bottom+30
    const bottom=document.getElementById('sidebar')!.getBoundingClientRect().top-30
    const seen=new Set<string>(),list:{id:string,x:number,y:number}[]=[]
    for(const g of document.querySelectorAll<SVGGElement>('#canvas [data-kind="stop"]')){
      const id=g.dataset.id!,r=g.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2
      if(seen.has(id)||x<30||x>innerWidth-30||y<top||y>bottom)continue
      seen.add(id);list.push({id,x,y})
    }
    return list
  })
}
async function touches(page:import('@playwright/test').Page){
  const cdp=await page.context().newCDPSession(page)
  return (type:'touchStart'|'touchMove'|'touchEnd',x=0,y=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]})
}

test('Select more in the press-and-hold menu picks several items by tapping',async({page})=>{
  await openApp(page)
  const stops=await visibleStops(page)
  expect(stops.length).toBeGreaterThan(1)
  const [a,b]=[stops[0],stops.at(-1)!]
  const touch=await touches(page)
  await touch('touchStart',a.x,a.y);await page.waitForTimeout(700);await touch('touchEnd')
  await page.locator('#menu [data-act="ctx-select-more"]').click()
  const bar=page.locator('#bar')
  await expect(bar).toContainText('1 item')
  await expect(bar).toContainText('Tap to add more')
  await page.waitForTimeout(400)
  await page.touchscreen.tap(b.x,b.y)
  await expect(bar).toContainText('2 items')
  await expect(page.locator('body')).not.toHaveClass(/\bopened\b/)
  await bar.locator('[data-act="pick-done"]').click()
  await expect(bar).toContainText('2 items selected')
  await expect(bar.locator('[data-act="pick-done"]')).toHaveCount(0)
})

test('a new label is named in a field over the map',async({page})=>{
  await openApp(page)
  await page.locator('#bar [data-act="tool-text"]').click()
  const box=(await page.locator('#canvas').boundingBox())!
  const bottom=(await page.locator('#sidebar').boundingBox())!.y
  // Open map away from the routes: try a few spots until one adds a label.
  const field=page.locator('.inlineName input')
  for(const [fx,fy] of [[.12,.2],[.88,.2],[.12,.8],[.88,.8],[.5,.5]]){
    await page.touchscreen.tap(box.x+box.width*fx,Math.min(box.y+box.height*fy,bottom-40))
    if(await field.isVisible())break
    await page.waitForTimeout(400)
  }
  await expect(field).toBeFocused()
  await expect(page.locator('body')).not.toHaveClass(/\bopened\b/)
  await field.fill('Pier 39')
  await field.press('Enter')
  await expect(field).toHaveCount(0)
  await expect(page.locator('#peekTitle')).toContainText('Pier 39')
  await expect(page.locator('#canvas')).toContainText('Pier 39')
})

test('a small wobble on a selected stop does not move it',async({page})=>{
  await openApp(page)
  const [s]=await visibleStops(page)
  await page.touchscreen.tap(s.x,s.y)
  await expect(page.locator('#peekTitle')).toContainText('Stop settings')
  await page.waitForTimeout(400)
  const where=()=>page.locator(`#canvas [data-kind="stop"][data-id="${s.id}"]`).first().getAttribute('transform')
  const before=await where()
  const touch=await touches(page)
  await touch('touchStart',s.x,s.y);await touch('touchMove',s.x+4,s.y+3);await touch('touchMove',s.x+6,s.y+5);await touch('touchEnd')
  expect(await where()).toBe(before)
  await page.waitForTimeout(400)
  await touch('touchStart',s.x,s.y)
  for(let k=1;k<=6;k++)await touch('touchMove',s.x+k*8,s.y)
  await touch('touchEnd')
  expect(await where()).not.toBe(before)
})

test('Rename on the peek bar renames the selection without raising the sheet',async({page})=>{
  await openApp(page)
  const [s]=await visibleStops(page)
  await page.touchscreen.tap(s.x,s.y)
  const rename=page.locator('#peekActs [data-peek="rename"]')
  await expect(rename).toBeVisible()
  await rename.tap()
  const field=page.locator('.inlineName input')
  await expect(field).toBeFocused()
  await field.fill('Museum of Art')
  await field.press('Enter')
  await expect(page.locator('#peekTitle')).toContainText('Museum of Art')
  await expect(page.locator('body')).not.toHaveClass(/\bopened\b/)
  // Raised, the sheet has its own name field, so the shortcut goes.
  await swipeSheetUp(page)
  await page.waitForTimeout(400)
  await expect(rename).toBeHidden()
})

test('Color on the peek bar recolors the selection over the map, in one undo step',async({page})=>{
  await openApp(page)
  // A stop has no color of its own, so it gets Rename alone.
  const [s]=await visibleStops(page)
  await page.touchscreen.tap(s.x,s.y)
  await expect(page.locator('#peekActs [data-peek="rename"]')).toBeVisible()
  await expect(page.locator('#peekActs [data-peek="color"]')).toHaveCount(0)
  await page.waitForTimeout(400)
  // A point on a route's line, clear of its stops.
  const at=await page.evaluate(()=>{
    for(const path of document.querySelectorAll<SVGGeometryElement>('#canvas [data-kind="route"] path, #canvas path[data-kind="route"]')){
      const L=path.getTotalLength()
      for(let f=.05;f<.95;f+=.05){
        const q=path.getPointAtLength(L*f).matrixTransform(path.getScreenCTM()!)
        const el=document.elementFromPoint(q.x,q.y)?.closest<HTMLElement>('[data-kind]')
        if(el?.dataset.kind==='route'&&q.y>300&&q.y<innerHeight-150)return {x:q.x,y:q.y}
      }
    }
  })
  await page.touchscreen.tap(at!.x,at!.y)
  const dot=page.locator('#peekActs [data-peek="color"] i')
  await expect(dot).toBeVisible()
  const before=await dot.evaluate(e=>getComputedStyle(e).backgroundColor)
  await page.locator('#peekActs [data-peek="color"]').tap()
  const swatches=page.locator('.quickColor [data-color]')
  await expect(swatches).toHaveCount(12)
  const others=swatches.locator(':scope:not(.picked)')
  await others.nth(0).tap()
  await others.nth(1).tap()
  await expect.poll(()=>dot.evaluate(e=>getComputedStyle(e).backgroundColor)).not.toBe(before)
  await expect(page.locator('body')).not.toHaveClass(/\bopened\b/)
  // A tap elsewhere puts the swatches away; the colors tried make one undo step.
  await page.locator('#header').tap({position:{x:200,y:20}})
  await expect(page.locator('.quickColor')).toHaveCount(0)
  await page.locator('#header [data-act="undo"]').tap()
  await expect.poll(()=>dot.evaluate(e=>getComputedStyle(e).backgroundColor)).toBe(before)
})

test('the peek bar opens from the keyboard',async({page})=>{
  await openApp(page)
  await page.locator('#grab').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('body')).toHaveClass(/\bopened\b/)
})

test('the undo pill names a move, undoes it and offers Redo, with the sheet left down',async({page})=>{
  await openApp(page)
  const [s]=await visibleStops(page)
  await page.touchscreen.tap(s.x,s.y)
  await page.waitForTimeout(400)
  const where=()=>page.locator(`#canvas [data-kind="stop"][data-id="${s.id}"]`).first().getAttribute('transform')
  const before=await where()
  const touch=await touches(page)
  await touch('touchStart',s.x,s.y)
  for(let k=1;k<=6;k++)await touch('touchMove',s.x+k*8,s.y)
  await touch('touchEnd')
  const pill=page.locator('.undoPill')
  await expect(pill).toBeVisible()
  await expect(pill).toContainText(/^Moved /)
  await pill.locator('[data-pill="undo"]').tap()
  await expect(pill).toContainText(/^Undid · Moved /)
  expect(await where()).toBe(before)
  await expect(page.locator('body')).not.toHaveClass(/\bopened\b/)
  await pill.locator('[data-pill="redo"]').tap()
  await expect(pill).toContainText(/^Moved /)
  expect(await where()).not.toBe(before)
  // A tap on the map means the moment has passed.
  const box=(await page.locator('#canvas').boundingBox())!
  await page.touchscreen.tap(box.x+20,box.y+40)
  await expect(pill).toBeHidden()
})
