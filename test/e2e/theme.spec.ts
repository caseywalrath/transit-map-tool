import {test,expect} from '@playwright/test'
import {openApp,openMapOptions} from './helpers.ts'

test('dark mode toggles the root class and the theme-color',async({page},info)=>{
  await openApp(page)
  const themeColor=()=>page.locator('meta[name="theme-color"]').getAttribute('content')
  const header=()=>page.locator('#header').evaluate(el=>getComputedStyle(el).backgroundColor)
  const html=page.locator('html')
  await expect(html).not.toHaveClass(/\bdark\b/)
  const light=await themeColor()
  await openMapOptions(page,info)
  await page.getByRole('switch',{name:'Dark mode'}).click()
  await expect(html).toHaveClass(/\bdark\b/)
  await expect.poll(async()=>(await themeColor())===(await header())).toBe(true)
  const dark=await themeColor()
  expect(dark).not.toBe(light)
})
