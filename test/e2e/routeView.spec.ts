import {test,expect,type Page} from '@playwright/test'
import {openApp,watchErrors,storedProject,isPhone,swipeSheetUp} from './helpers.ts'

// The centre of a stop on screen, found by its label.
async function stopAt(page:Page,name:string){
  const id=await page.locator('#canvas text.label',{hasText:name}).first().getAttribute('data-id')
  const box=(await page.locator(`#canvas g[data-kind="stop"][data-id="${id}"]`).first().boundingBox())!
  return {id:id!,x:box.x+box.width/2,y:box.y+box.height/2}
}
const routeNamed=async(page:Page,name:string)=>(await storedProject(page))!.project.routes.find((r:{name:string})=>r.name===name)
const settled=(page:Page)=>page.waitForTimeout(350)
async function openRouteView(page:Page,phone:boolean){
  if(phone){await swipeSheetUp(page);await settled(page)}
  await page.locator('#sidebar [data-act="single"]').click()
  await settled(page)
  if(phone)await page.locator('#grab').click()
}

test.describe('desktop',()=>{
  test.beforeEach(({},info)=>{test.skip(isPhone(info),'Pointer and context menu flows')})

  test('a Route view badge drags to a new place, hides from its menu and comes back from the switch',async({page})=>{
    const errors=watchErrors(page)
    await openApp(page);await settled(page)
    await openRouteView(page,false)
    await page.waitForTimeout(900)
    const badge=page.locator('#canvas .endBadge').first()
    const id=(await routeNamed(page,'Crosstown')).id
    const box=(await badge.boundingBox())!,x=box.x+box.width/2,y=box.y+box.height/2
    await page.mouse.move(x,y);await page.mouse.down()
    for(let k=1;k<=8;k++)await page.mouse.move(x+k*3,y-k*8)
    await page.mouse.up()
    const spot=()=>storedProject(page).then(s=>s?.project.routeViews?.[id]?.badges?.[id])
    await expect.poll(async()=>(await spot())?.along!==undefined).toBe(true)
    const after=(await badge.boundingBox())!
    expect(after.y).toBeLessThan(box.y-40)
    // Its menu puts it back, then hides it.
    await page.mouse.click(after.x+after.width/2,after.y+after.height/2,{button:'right'})
    await page.locator('#menu .item',{hasText:'Reset position'}).click()
    await expect.poll(spot).toBeUndefined()
    const back=(await badge.boundingBox())!
    expect(Math.abs(back.y-box.y)).toBeLessThan(2)
    await page.mouse.click(back.x+back.width/2,back.y+back.height/2,{button:'right'})
    await page.locator('#menu .item',{hasText:'Hide badge'}).click()
    await expect.poll(async()=>(await spot())?.hidden).toBe(true)
    await expect(page.locator('#canvas .endBadge')).toHaveCount(0)
    const toggle=page.locator('#sidebar [data-act="view-badges"]')
    await expect(toggle).toHaveAttribute('aria-checked','false')
    await toggle.click()
    await expect(page.locator('#canvas .endBadge')).toHaveCount(1)
    await expect.poll(spot).toBeUndefined()
    expect(errors).toEqual([])
  })

  test('a route end gets an arrow from the line’s context menu',async({page})=>{
    const errors=watchErrors(page)
    await openApp(page);await settled(page)
    const [a,b]=[await stopAt(page,'Museum'),await stopAt(page,'Central')]
    await page.mouse.click(a.x+(b.x-a.x)*.25,a.y+(b.y-a.y)*.25,{button:'right'})
    // The menu offers the arrow for the end nearer the pointer, named by its end stop.
    const cap=page.locator('#menu [data-act="ctx-cap"]')
    await expect(cap).toHaveCount(1)
    await expect(cap).toContainText(/^Arrow at /)
    const end=await cap.getAttribute('data-end') as 'start'|'end'
    await cap.click()
    await expect.poll(async()=>(await routeNamed(page,'Crosstown'))?.ends?.[end]).toBe('arrow')
    await expect(page.locator('#canvas .arrowCap, #canvas [class*="arrow"]').first()).toBeAttached()
    expect(errors).toEqual([])
  })

  test('Add branch draws a branch from a stop',async({page})=>{
    const errors=watchErrors(page)
    await openApp(page);await settled(page)
    const s=await stopAt(page,'East Park')
    await page.mouse.click(s.x,s.y,{button:'right'})
    await page.locator('#menu .item',{hasText:'Add branch'}).first().click()
    await page.mouse.click(s.x,s.y-90)
    await page.mouse.click(s.x+80,s.y-160)
    await page.keyboard.press('Enter')
    await expect.poll(async()=>(await routeNamed(page,'Crosstown'))?.branches?.length).toBe(1)
    await expect(page.locator('#canvas [data-branch]').first()).toBeAttached()
    expect(errors).toEqual([])
  })

  test('a second click on a branch opens its settings; Stop service is a page of its own',async({page})=>{
    const errors=watchErrors(page)
    await openApp(page);await settled(page)
    const s=await stopAt(page,'East Park')
    await page.mouse.click(s.x,s.y,{button:'right'})
    await page.locator('#menu .item',{hasText:'Add branch'}).first().click()
    await page.mouse.click(s.x,s.y-90)
    await page.mouse.click(s.x+80,s.y-160)
    await page.keyboard.press('Enter')
    await expect.poll(async()=>(await routeNamed(page,'Crosstown'))?.branches?.length).toBe(1)
    await page.keyboard.press('Escape');await page.keyboard.press('Escape')
    const title=page.locator('#editorTitle')
    // The first click on the branch opens the route, the second the branch.
    await page.mouse.click(s.x,s.y-45)
    await expect(title).toHaveText('Route settings')
    await page.mouse.click(s.x,s.y-45)
    await expect(title).toHaveText('Branch settings')
    await expect(page.locator('#inspector .branchMap')).toHaveAttribute('aria-label','Leaves Crosstown at East Park')
    const [a,b]=[await stopAt(page,'Museum'),await stopAt(page,'Central')]
    await page.mouse.click(a.x+(b.x-a.x)*.25,a.y+(b.y-a.y)*.25)
    await expect(title).toHaveText('Route settings')
    // The context menu on a branch offers its settings too.
    await page.mouse.click(s.x,s.y-45,{button:'right'})
    await page.locator('#menu .item',{hasText:'Branch settings'}).click()
    await expect(title).toHaveText('Branch settings')
    await page.locator('#inspector [data-act="back"]').first().click()
    await expect(title).toHaveText('Route settings')
    await expect(page.locator('#inspector details.serviceList')).toHaveCount(0)
    await page.locator('#inspector [data-act="stop-service"]').click()
    await expect(title).toHaveText('Stop service')
    await expect(page.locator('#inspector .service').first()).toBeVisible()
    await page.locator('#inspector [data-act="back"]').first().click()
    await expect(title).toHaveText('Route settings')
    expect(errors).toEqual([])
  })

  test('Route view combines routes, shows arrows, and is saved with the route',async({page})=>{
    const errors=watchErrors(page)
    await openApp(page);await settled(page)
    await openRouteView(page,false)
    await page.locator('.layout .segmented label:has(input[value=vertical])').click()
    await page.selectOption('#addRoute',{label:'HL · Harbor Line'})
    await page.locator('[data-act="all-arrows"]').click()
    await expect(page.locator('#canvas .arrowBadge').first()).toBeAttached()
    await expect(page.locator('.viewRoute')).toContainText('Harbor Line')
    const crosstown=await routeNamed(page,'Crosstown'),harbor=await routeNamed(page,'Harbor Line')
    const saved=()=>storedProject(page).then(s=>s?.project.routeViews?.[crosstown.id])
    await expect.poll(async()=>(await saved())?.arrows?.length).toBeGreaterThan(0)
    expect((await saved()).routes).toEqual([harbor.id])
    expect((await saved()).layout).toBe('vertical')
    expect(errors).toEqual([])
  })

  test('dragging a stop in a vertical Route view turns its stretch, in one undo step',async({page})=>{
    const errors=watchErrors(page)
    await openApp(page);await settled(page)
    await openRouteView(page,false)
    await page.locator('.layout .segmented label:has(input[value=vertical])').click()
    // The view refits with a short animation.
    await page.waitForTimeout(900)
    const s=await stopAt(page,'Maple St')
    await page.mouse.move(s.x,s.y);await page.mouse.down()
    for(let k=1;k<=10;k++)await page.mouse.move(s.x+k*13,s.y-k*7)
    await page.mouse.up()
    const id=(await routeNamed(page,'Crosstown')).id
    await expect.poll(async()=>(await storedProject(page))!.project.routeViews?.[id]?.shape?.[s.id]?.turn).toBe(-2)
    await expect(page.locator('#toast')).toContainText('90°')
    // The context menu offers the same changes without a drag.
    const moved=await stopAt(page,'Maple St')
    await page.mouse.click(moved.x,moved.y,{button:'right'})
    await expect(page.locator('#menu')).toContainText('Turn left')
    await page.locator('#menu .item',{hasText:'Straighten here'}).click()
    await expect.poll(async()=>(await storedProject(page))!.project.routeViews?.[id]?.shape).toBeUndefined()
    await page.keyboard.press('Control+z')
    await expect.poll(async()=>(await storedProject(page))!.project.routeViews?.[id]?.shape?.[s.id]?.turn).toBe(-2)
    expect(errors).toEqual([])
  })

  test('a double click adds a bend to a diagram; dragging it jogs the line; its menu removes it',async({page})=>{
    const errors=watchErrors(page)
    await openApp(page);await settled(page)
    await openRouteView(page,false)
    await page.locator('.layout .segmented label:has(input[value=horizontal])').click()
    await page.waitForTimeout(900)
    const [a,c]=[await stopAt(page,'Market St'),await stopAt(page,'Central')]
    await page.mouse.dblclick((a.x+c.x)/2,(a.y+c.y)/2)
    const handle=page.locator('#canvas [data-kind="dbend"]')
    await expect(handle).toHaveCount(1)
    const id=(await routeNamed(page,'Crosstown')).id
    const bends=async()=>{const shape=(await storedProject(page))!.project.routeViews?.[id]?.shape||{};return Object.values(shape).flatMap((t:any)=>t.bends||[]) as {turn:number,len:number}[]}
    await expect.poll(async()=>(await bends()).length).toBe(1)
    const box=(await handle.boundingBox())!,h={x:box.x+box.width/2,y:box.y+box.height/2}
    await page.mouse.move(h.x,h.y);await page.mouse.down()
    for(let k=1;k<=8;k++)await page.mouse.move(h.x+k*2,h.y-k*7)
    await page.mouse.up()
    await expect.poll(async()=>(await bends())[0]?.turn).not.toBe(0)
    const moved=(await handle.boundingBox())!
    await page.mouse.click(moved.x+moved.width/2,moved.y+moved.height/2,{button:'right'})
    await page.locator('#menu .item',{hasText:'Remove bend'}).click()
    await expect(handle).toHaveCount(0)
    await expect.poll(async()=>(await bends()).length).toBe(0)
    expect(errors).toEqual([])
  })

  test('Reset distances keeps turns and the view; Reset shape clears them',async({page})=>{
    const errors=watchErrors(page)
    await openApp(page);await settled(page)
    await openRouteView(page,false)
    await page.locator('.layout .segmented label:has(input[value=vertical])').click()
    await page.waitForTimeout(900)
    const s=await stopAt(page,'Maple St')
    await page.mouse.move(s.x,s.y);await page.mouse.down()
    for(let k=1;k<=10;k++)await page.mouse.move(s.x+k*16,s.y-k*7)
    await page.mouse.up()
    const id=(await routeNamed(page,'Crosstown')).id
    const turn=()=>storedProject(page).then(x=>x!.project.routeViews?.[id]?.shape?.[s.id])
    await expect.poll(async()=>(await turn())?.len).toBeGreaterThan(2)
    const saved=(await turn()).turn
    await page.locator('#sx').fill('150')
    await page.locator('[data-act="reset-menu"]').click()
    await page.locator('#menu [data-act="reset-distances"]').click()
    await expect.poll(async()=>(await turn())?.len).toBe(2)
    expect((await turn()).turn).toBe(saved)
    await expect(page.locator('#sxOut')).toHaveText('100%')
    await page.locator('[data-act="reset-menu"]').click()
    await expect(page.locator('#menu [data-act="reset-distances"]')).toBeDisabled()
    await page.locator('#menu [data-act="reset-shape"]').click()
    await expect.poll(async()=>await turn()).toBeUndefined()
    expect(errors).toEqual([])
  })

  test('a label added on a line follows it into Route view',async({page})=>{
    const errors=watchErrors(page)
    await openApp(page);await settled(page)
    const [a,b]=[await stopAt(page,'Museum'),await stopAt(page,'Central')]
    await page.mouse.click(a.x+(b.x-a.x)*.72,a.y+(b.y-a.y)*.72,{button:'right'})
    await page.locator('#menu .item',{hasText:'Add label here'}).click()
    await expect(page.locator('#inspector')).toContainText('On Crosstown')
    await page.keyboard.type('Every 10 min')
    await expect(page.locator('#canvas .segmentLabel')).toContainText('Every 10 min')
    const stored=()=>storedProject(page).then(s=>s?.project.notes.find((n:{text:string})=>n.text==='Every 10 min'))
    await expect.poll(async()=>(await stored())?.on?.route).toBeTruthy()
    const note=await stored()
    expect(note.on.route).toBe((await routeNamed(page,'Crosstown')).id)
    expect(note.italic).toBe(true)
    await page.locator('#inspector [data-act="detach-note"]').isVisible()
    await page.keyboard.press('Escape');await page.keyboard.press('Escape')
    await openRouteView(page,false)
    await expect(page.locator('#canvas .segmentLabel')).toContainText('Every 10 min')
    expect(errors).toEqual([])
  })
})

test.describe('phone',()=>{
  test.beforeEach(({},info)=>{test.skip(!isPhone(info),'Touch flows')})

  test('Route view opens vertical, and a selected stop turns with one finger',async({page})=>{
    const errors=watchErrors(page)
    await openApp(page);await settled(page)
    await openRouteView(page,true)
    const id=(await routeNamed(page,'Crosstown')).id
    const s=await stopAt(page,'East Park')
    // An unselected stop pans; a tap selects it, and then a drag turns its stretch.
    await page.touchscreen.tap(s.x,s.y)
    await settled(page)
    const cdp=await page.context().newCDPSession(page)
    const touch=(type:'touchStart'|'touchMove'|'touchEnd',x=0,y=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]})
    const at=await stopAt(page,'East Park')
    await touch('touchStart',at.x,at.y)
    for(let k=1;k<=10;k++)await touch('touchMove',at.x+k*10,at.y-k*6)
    await touch('touchEnd')
    await expect.poll(async()=>(await storedProject(page))!.project.routeViews?.[id]?.shape?.[s.id]).toBeTruthy()
    // Press and hold offers the same changes as a sheet.
    const held=await stopAt(page,'East Park')
    await touch('touchStart',held.x,held.y);await page.waitForTimeout(700);await touch('touchEnd')
    await expect(page.locator('#menu')).toContainText('Straighten here')
    expect(errors).toEqual([])
  })
})
