import {test,expect,type Page,type TestInfo} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {openApp,settle,openMapOptions,raiseSheet,isPhone} from './helpers.ts'

// Known violations that styles.css owns (color is being reworked elsewhere). Each entry is a rule id and a
// selector axe reports; anything not listed here fails the test.
const badgeReason='Demo route badges draw white text on the route color (sample data); contrast depends on styles.css and route palette'
const allowed:{rule:string,selector:string,reason:string}[]=[
  {rule:'color-contrast',selector:'button[data-act="single"]',reason:'Inactive Route view tab text color in styles.css (light theme)'},
  ...['Harbor Line','Park Line','Airport Link','East Loop'].map(name=>({rule:'color-contrast',selector:`button[aria-label="Edit ${name}"] > .badge`,reason:badgeReason}))
]

async function scan(page:Page,label:string){
  await settle(page)
  const results=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa']).analyze()
  const found=results.violations.filter(v=>v.impact==='serious'||v.impact==='critical').flatMap(v=>v.nodes.map(n=>({rule:v.id,selector:n.target.join(' '),impact:v.impact,html:n.html.slice(0,120)})))
  if(process.env.AXE_LIST)console.log(label,JSON.stringify(found.map(f=>[f.rule,f.selector])))
  const fresh=found.filter(f=>!allowed.some(a=>a.rule===f.rule&&a.selector===f.selector))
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
