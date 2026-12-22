import {test,expect} from '@playwright/test'
import {openApp,watchErrors,openProjectMenu,chooseMenuItem,projectName,newProject,chooseDrawRoute,clickCanvas,finishDrawing,canvasRoutes,routeEntries,storedProject,isPhone} from './helpers.ts'

test.describe('smoke',()=>{
  test('loads without errors and shows the main regions',async({page})=>{
    const errors=watchErrors(page)
    await openApp(page)
    await expect(page.locator('#header')).toBeVisible()
    await expect(page.locator('#canvas')).toBeVisible()
    await expect(page.locator('#sidebar')).toBeVisible()
    await expect(projectName(page)).toHaveText('Harbor City')
    expect(errors).toEqual([])
  })
  test('opens a demo project from the project menu',async({page})=>{
    const errors=watchErrors(page)
    await openApp(page)
    await openProjectMenu(page)
    await chooseMenuItem(page,'New')
    await expect(projectName(page)).not.toHaveText('Harbor City')
    await openProjectMenu(page)
    await chooseMenuItem(page,'Harbor City')
    await expect(projectName(page)).toHaveText('Harbor City')
    expect(errors).toEqual([])
  })
})

test.describe('drawing',()=>{
  test('draws a route, undoes it and redoes it',async({page},info)=>{
    test.skip(isPhone(info),'Drawing precision is covered on desktop')
    await openApp(page);await newProject(page)
    const stops=page.locator('#canvas [data-kind="stop"]')
    const undo=page.locator('#header [data-act="undo"]'),redo=page.locator('#header [data-act="redo"]')
    await chooseDrawRoute(page,false)
    await clickCanvas(page,[[.3,.3],[.5,.3],[.6,.5],[.7,.5]])
    await finishDrawing(page)
    await expect(routeEntries(page)).toHaveCount(1)
    await expect(canvasRoutes(page)).toHaveCount(1)
    await expect(stops).toHaveCount(4)
    // Each placed point is its own history step: undo takes back the last stop, redo returns it.
    await expect(undo).toBeEnabled()
    await page.keyboard.press('Control+z')
    await expect(stops).toHaveCount(3)
    await expect(redo).toBeEnabled()
    await redo.click()
    await expect(stops).toHaveCount(4)
    await undo.click()
    await expect(stops).toHaveCount(3)
    await expect(routeEntries(page)).toHaveCount(1)
  })
})

test.describe('persistence',()=>{
  test('keeps an edit across a reload',async({page})=>{
    await openApp(page)
    const before=await routeEntries(page).count()
    await projectName(page).dblclick()
    const field=page.getByRole('textbox',{name:'Project name'})
    await field.fill('Persisted map')
    await field.press('Enter')
    await expect(projectName(page)).toHaveText('Persisted map')
    await expect.poll(async()=>(await storedProject(page))?.project.name).toBe('Persisted map')
    expect((await storedProject(page))!.key).toMatch(/^transit-map-v1:/)
    await page.reload()
    await expect(projectName(page)).toHaveText('Persisted map')
    await expect(routeEntries(page)).toHaveCount(before)
  })
})

test.describe('storage keys',()=>{
  test('moves legacy preference keys under the transit-map-pref: prefix',async({page})=>{
    await page.addInitScript(()=>{
      if(sessionStorage.getItem('seeded'))return
      sessionStorage.setItem('seeded','1')
      localStorage.setItem('sheetHeight','full');localStorage.setItem('exportChoice','{}');localStorage.setItem('gestureHint','seen')
    })
    await openApp(page)
    const keys=await page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage.getItem(k)])))
    expect(keys['transit-map-pref:sheetHeight']).toBe('full')
    expect(keys['transit-map-pref:exportChoice']).toBe('{}')
    expect(keys['transit-map-pref:gestureHint']).toBe('seen')
    for(const old of ['sheetHeight','exportChoice','gestureHint'])expect(keys).not.toHaveProperty(old)
  })
})

test('Style by mode sets the badge of a mode, and undo restores it',async({page},info)=>{
  test.skip(isPhone(info),'Desktop flow')
  const errors=watchErrors(page)
  await openApp(page)
  await page.getByRole('button',{name:/^Map options/}).click()
  await page.getByRole('button',{name:/Style by mode/}).click()
  await expect(page.getByRole('radio',{name:'Outlined'})).toBeChecked()
  await page.getByRole('radio',{name:'Lined',exact:true}).check({force:true})
  const badge=async()=>((await storedProject(page))!.project as {modeStyles?:Record<string,{badge?:string}>}).modeStyles?.Bus?.badge
  await expect.poll(badge).toBe('Lined')
  await page.getByRole('button',{name:/^Undo/}).first().click()
  await expect.poll(badge).toBe(undefined)
  expect(errors).toEqual([])
})

test('a right-click opens the menu as soon as the page has loaded',async({page},info)=>{
  test.skip(isPhone(info),'Right-click')
  // A slowed clock keeps the click within the first moments after loading on any machine.
  await page.addInitScript(()=>{const now=performance.now.bind(performance);performance.now=()=>now()/1000})
  await openApp(page)
  const box=(await page.locator('#canvas').boundingBox())!
  await page.mouse.click(box.x+box.width/2,box.y+box.height/2,{button:'right'})
  await expect(page.locator('#menu .item').first()).toBeVisible()
})
