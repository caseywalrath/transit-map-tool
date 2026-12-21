import {test,expect} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {zipSync,strToU8} from 'fflate'
import {openApp,openProjectMenu,routeEntries,watchErrors,settle} from './helpers.ts'
import {branching} from '../fixtures/branching.ts'

const feed=()=>Buffer.from(zipSync(Object.fromEntries(Object.entries(branching()).map(([k,v])=>[k,strToU8(v)]))))

test('a GTFS route with branches can be split into separate routes before it imports',async({page})=>{
  const errors=watchErrors(page)
  await openApp(page)
  const menu=await openProjectMenu(page)
  const chooser=page.waitForEvent('filechooser')
  await menu.getByText('Import GTFS').click()
  await (await chooser).setFiles({name:'Federal BRT.zip',mimeType:'application/zip',buffer:feed()})
  const dialog=page.locator('dialog')
  await expect(dialog.getByRole('heading',{name:'Arrange patterns'})).toBeVisible()
  await expect(dialog.locator('select')).toHaveCount(3)
  await settle(page)
  const axe=await new AxeBuilder({page}).include('dialog').withTags(['wcag2a','wcag2aa']).analyze()
  expect(axe.violations.filter(v=>v.impact==='serious'||v.impact==='critical').flatMap(v=>v.nodes.map(n=>v.id+' '+n.target.join(' ')+' '+JSON.stringify(n.any[0]?.data)))).toEqual([])
  await dialog.getByLabel('Route for US 36 Station – Englewood Ave').selectOption({label:'Route 2'})
  await dialog.getByLabel('Route for Wagon Road – Englewood Ave').selectOption({label:'Route 2'})
  await dialog.getByRole('button',{name:'Import'}).click()
  await expect(page.locator('#toast')).toContainText('Imported 2 routes with 1 branch')
  await expect(routeEntries(page)).toHaveCount(2)
  expect(errors).toEqual([])
})
