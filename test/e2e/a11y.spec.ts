import {test,expect,type Page,type TestInfo} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {openApp,settle,openMapOptions,raiseSheet,isPhone} from './helpers.ts'

// Route badges draw bold text on the route's own color. textColor() keeps white text while it reaches
// WHITE_TEXT (2.4:1), a deliberate choice below WCAG's 3:1 for bold text, so badges are checked against that. Every other
// serious or critical violation fails the test.
const boldBadgeMinimum=2.4
const allowed=(f:{rule:string,selector:string,ratio?:number})=>
  f.rule==='color-contrast'&&/\.badge$/.test(f.selector)&&f.ratio!==undefined&&f.ratio>=boldBadgeMinimum

async function scan(page:Page,label:string){
  await settle(page)
  const results=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa']).analyze()
  const found=results.violations.filter(v=>v.impact==='serious'||v.impact==='critical').flatMap(v=>v.nodes.map(n=>({rule:v.id,selector:n.target.join(' '),impact:v.impact,html:n.html.slice(0,120),ratio:(n.any[0]?.data as {contrastRatio?:number}|undefined)?.contrastRatio})))
  if(process.env.AXE_LIST)console.log(label,JSON.stringify(found.map(f=>[f.rule,f.selector])))
  const fresh=found.filter(f=>!allowed(f))
  expect(fresh,label+' has new serious or critical accessibility violations').toEqual([])
}

const setDark=async(page:Page,info:TestInfo)=>{
  await openMapOptions(page,info)
  await page.getByRole('switch',{name:'Dark mode'}).click()
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  await expect(page.locator('#canvas [data-kind="route"]').first()).toBeAttached()
}

test('main screen, light',async({page},info)=>{
  await openApp(page)
  await scan(page,'main screen')
  if(isPhone(info)){await raiseSheet(page,info);await scan(page,'main screen with the sheet raised')}
})
test('main screen, dark',async({page},info)=>{
  await openApp(page)
  await setDark(page,info)
  await scan(page,'dark main screen')
})
test('route settings',async({page},info)=>{
  await openApp(page)
  await raiseSheet(page,info)
  await page.locator('#navigator [data-act="route-edit"]').first().click()
  await expect(page.locator('#inspector')).toBeVisible()
  await scan(page,'route settings')
})
test('export dialog',async({page})=>{
  await openApp(page)
  await page.locator('#header [data-act="export"]').click()
  await expect(page.locator('#dialog')).toBeVisible()
  await scan(page,'export dialog')
})
