import {expect,type Page,type TestInfo} from '@playwright/test'

export const isPhone=(info:TestInfo)=>info.project.name==='phone'

/** Collects page errors and console errors so a test can assert there were none. */
export function watchErrors(page:Page){
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push('pageerror: '+e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text())})
  return errors
}

/** Opens the app and waits for the first render. Each test's context starts with empty storage. */
export async function openApp(page:Page,url='/'){
  await page.goto(url)
  await expect(page.locator('#header')).toBeVisible()
  await expect(page.locator('#canvas [data-kind="route"]').first()).toBeAttached()
}

export const projectName=(page:Page)=>page.locator('#projectTitle')
export const routeEntries=(page:Page)=>page.locator('#navigator .entry:has([data-act="route-edit"])')
export const canvasRoutes=(page:Page)=>page.locator('#canvas [data-kind="route"]')

/** Opens the project menu (the brand button) and returns the menu locator. */
export async function openProjectMenu(page:Page){
  await page.getByRole('button',{name:'Project menu'}).first().click()
  const menu=page.locator('#menu')
  await expect(menu.locator('.item').first()).toBeVisible()
  return menu
}

/** Picks an item from the open project menu by its visible label. */
export async function chooseMenuItem(page:Page,label:string){
  await page.locator('#menu .item',{hasText:label}).click()
}

/** Starts a blank project so drawing happens on an empty map. */
export async function newProject(page:Page){
  await openProjectMenu(page)
  await chooseMenuItem(page,'New')
  await expect(canvasRoutes(page)).toHaveCount(0)
  // The new project's name field takes focus for renaming; leave it.
  await page.keyboard.press('Escape')
}

/** Picks the Draw route tool: keyboard shortcut on desktop, the bar button on touch screens. */
export async function chooseDrawRoute(page:Page,phone:boolean){
  if(phone)await page.getByRole('button',{name:/^Draw route/}).click()
  else await page.keyboard.press('l')
  await expect(page.getByRole('button',{name:/^Draw route/})).toHaveAttribute('aria-pressed','true')
}

/** Clicks points on the canvas given as fractions of its visible box. */
export async function clickCanvas(page:Page,points:[number,number][]){
  const box=(await page.locator('#canvas').boundingBox())!
  for(const [fx,fy] of points)await page.mouse.click(box.x+box.width*fx,box.y+box.height*fy)
}

/** Presses the bar's Done/Finish action. */
export async function finishDrawing(page:Page){
  await page.locator('#bar [data-act="finish"]').click()
}

/** Reads the project stored on this device under the `transit-map-v1:` prefix. */
export async function storedProject(page:Page){
  return page.evaluate(()=>{
    const key=Object.keys(localStorage).find(k=>k.startsWith('transit-map-v1:'))
    return key?{key,project:JSON.parse(localStorage.getItem(key)!)}:undefined
  })
}

/** Swipes the phone's sheet up from its handle, the only touch that raises it. */
export async function swipeSheetUp(page:Page){
  const box=(await page.locator('#grab').boundingBox())!,x=box.x+box.width/2,y=box.y+box.height/2
  const cdp=await page.context().newCDPSession(page)
  const touch=(type:'touchStart'|'touchMove'|'touchEnd',ty=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:ty}]})
  await touch('touchStart',y)
  for(let k=1;k<=8;k++)await touch('touchMove',y-k*30)
  await touch('touchEnd')
  await cdp.detach()
}

/** On a phone the sidebar rests as a peek bar; raises it so its controls can be used. */
export async function raiseSheet(page:Page,info:TestInfo){
  if(!isPhone(info))return
  if(!(await page.locator('body').evaluate(b=>b.classList.contains('opened'))))await swipeSheetUp(page)
  await expect(page.locator('body')).toHaveClass(/\bopened\b/)
  // A tap just after a drag of the sheet is taken as the end of it, not a press.
  await page.waitForTimeout(400)
}

/** Opens the Map options panel from the sidebar footer. */
export async function openMapOptions(page:Page,info:TestInfo){
  await raiseSheet(page,info)
  await page.getByRole('button',{name:/^Map options/}).click()
  await expect(page.getByRole('switch',{name:'Dark mode'})).toBeVisible()
}

/** Waits for finite CSS animations and transitions to finish, so measurements such as contrast are stable. */
export async function settle(page:Page){
  await page.waitForFunction(()=>document.getAnimations().every(a=>a.effect?.getTiming().iterations===Infinity||a.playState==='finished'||a.playState==='idle'))
}
