import {test,expect} from '@playwright/test'
import {openApp,openProjectMenu,isPhone,routeEntries} from './helpers.ts'

test.beforeEach(({},info)=>{test.skip(!isPhone(info),'Phone layout only')})

test('the bottom sheet rests as a peek bar and rises when its handle is tapped',async({page})=>{
  await openApp(page)
  const grab=page.locator('#grab'),body=page.locator('body')
  await expect(page.locator('#sidebar')).toBeVisible()
  await expect(body).not.toHaveClass(/\bopened\b/)
  await expect(grab).toHaveAttribute('aria-label',/^Open panel/)
  const peek=(await page.locator('#sidebar').boundingBox())!.height
  expect(peek).toBeLessThan(120)
  await grab.tap()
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
  await page.locator('#grab').tap()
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
  await page.locator('#grab').tap()
  await page.locator('#navigator [data-act="styles"]').tap()
  const title=page.locator('#editorTitle')
  await expect(title).toHaveText('Map options')
  await expect(page.locator('#inspector details')).toHaveCount(0)
  await page.locator('[data-act="style-gallery"]').tap()
  await expect(title).toHaveText('Map style')
  await expect(page.locator('#inspector [data-style="harbor"]')).toBeVisible()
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
  await page.locator('#grab').tap()
  await expect(body).toHaveClass(/\bopened\b/)
  await expect(page.locator('#inspector')).toBeVisible()
})
