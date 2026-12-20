import {test,expect} from '@playwright/test'
import {openApp,openProjectMenu,isPhone} from './helpers.ts'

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
