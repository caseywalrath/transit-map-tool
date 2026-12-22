import {test,expect} from '@playwright/test'
import {openApp,watchErrors,isPhone} from './helpers.ts'

test.beforeEach(({},info)=>{test.skip(isPhone(info),'The phone pill has its own test')})

test('a map edit shows the undo pill, and the map menu leads with Undo and Redo',async({page})=>{
  const errors=watchErrors(page)
  await openApp(page)
  await page.waitForTimeout(350)
  const id=await page.locator('#canvas text.label',{hasText:'Maple St'}).first().getAttribute('data-id')
  const box=(await page.locator(`#canvas g[data-kind="stop"][data-id="${id}"]`).first().boundingBox())!
  const s={x:box.x+box.width/2,y:box.y+box.height/2}
  await page.mouse.click(s.x,s.y)
  await page.mouse.move(s.x,s.y);await page.mouse.down()
  for(let k=1;k<=5;k++)await page.mouse.move(s.x,s.y+k*10)
  await page.mouse.up()
  const pill=page.locator('.undoPill')
  await expect(pill).toBeVisible()
  await expect(pill).toContainText('Moved Maple St')
  // Open map, away from every line and label.
  const canvas=(await page.locator('#canvas').boundingBox())!
  await page.mouse.click(canvas.x+90,canvas.y+60,{button:'right'})
  const first=page.locator('#menu .item').first()
  await expect(first).toContainText('Undo moved Maple St')
  await first.click()
  await expect(pill).toContainText('Undid · Moved Maple St')
  await page.mouse.click(canvas.x+90,canvas.y+60,{button:'right'})
  await expect(page.locator('#menu .item',{hasText:'Redo moved Maple St'})).toBeVisible()
  // Camera and grid controls live in their own panels, not the map menu.
  await expect(page.locator('#menu .item',{hasText:/Zoom|Center|Fit map|grid|Layers/})).toHaveCount(0)
  await expect(page.locator('#menu .item',{hasText:'Add Stop'})).toBeVisible()
  expect(errors).toEqual([])
})
