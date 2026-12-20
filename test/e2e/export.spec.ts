import {test,expect} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {openApp} from './helpers.ts'

async function exportAs(page:import('@playwright/test').Page,format:'svg'|'png'){
  await page.locator('#header [data-act="export"]').click()
  const dialog=page.locator('#dialog')
  await expect(dialog.getByRole('heading',{name:'Export map'})).toBeVisible()
  await dialog.getByLabel('File format').selectOption(format)
  const download=page.waitForEvent('download')
  await dialog.getByRole('button',{name:'Export',exact:true}).click()
  const file=await download
  return {name:file.suggestedFilename(),bytes:await readFile((await file.path())!)}
}

test('exports an SVG with no editor variables',async({page})=>{
  await openApp(page)
  const {name,bytes}=await exportAs(page,'svg')
  const text=bytes.toString('utf8')
  expect(name).toMatch(/\.svg$/)
  expect(text).toContain('<svg')
  expect(text).not.toContain('var(--')
})

test('exports a non-empty PNG',async({page})=>{
  await openApp(page)
  const {name,bytes}=await exportAs(page,'png')
  expect(name).toMatch(/\.png$/)
  expect(bytes.length).toBeGreaterThan(1000)
  expect([...bytes.subarray(1,4)].map(c=>String.fromCharCode(c)).join('')).toBe('PNG')
})
