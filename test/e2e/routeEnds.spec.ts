import {test,expect,type Page} from '@playwright/test'
import {openApp,watchErrors,newProject,chooseDrawRoute,clickCanvas,finishDrawing,isPhone} from './helpers.ts'

test.beforeEach(({},info)=>{test.skip(isPhone(info),'Dragging a handle with a mouse')})

// The new project is the stored one with a single route; the demo project is stored too.
const routeStops=(page:Page)=>page.evaluate(()=>{
  const all=Object.keys(localStorage).filter(k=>k.startsWith('transit-map-v1:')).map(k=>JSON.parse(localStorage.getItem(k)!))
  return all.find(x=>x?.routes?.length===1)?.routes[0].stops.length
})
async function at(page:Page,fx:number,fy:number){
  const box=(await page.locator('#canvas').boundingBox())!
  return {x:box.x+box.width*fx,y:box.y+box.height*fy}
}

test('dragging a route’s end handle back along it trims the route, and End here trims from a stop',async({page})=>{
  const errors=watchErrors(page)
  await openApp(page)
  await newProject(page)
  await chooseDrawRoute(page,false)
  await clickCanvas(page,[[.3,.5],[.42,.5],[.54,.5],[.66,.5]])
  await finishDrawing(page)
  await expect.poll(()=>routeStops(page)).toBe(4)
  // Select the route so its end handles show.
  const line=await at(page,.48,.5)
  await page.mouse.click(line.x,line.y)
  const handle=page.locator('#canvas [data-kind="extend"][data-i="1"]')
  await expect(handle).toBeAttached()
  const box=(await handle.boundingBox())!,from={x:box.x+box.width/2,y:box.y+box.height/2}
  const to=await at(page,.54,.5)
  await page.mouse.move(from.x,from.y);await page.mouse.down()
  for(let k=1;k<=10;k++)await page.mouse.move(from.x+(to.x-from.x)*k/10,from.y+(to.y-from.y)*k/10)
  await expect(page.locator('#draft path').first()).toBeAttached()
  await page.mouse.up()
  await expect.poll(()=>routeStops(page)).toBe(3)
  await expect(page.locator('#bar')).not.toContainText('Extending')
  // Start here, from the second stop's menu.
  const second=await at(page,.42,.5)
  await page.mouse.click(second.x,second.y,{button:'right'})
  await page.locator('#menu .item',{hasText:/^Start .* here$/}).click()
  await expect.poll(()=>routeStops(page)).toBe(2)
  expect(errors).toEqual([])
})

test('dragging an arrow’s handle runs the line on without a stop, and back returns it',async({page},info)=>{
  const errors=watchErrors(page)
  await openApp(page)
  await newProject(page)
  await chooseDrawRoute(page,false)
  await clickCanvas(page,[[.3,.5],[.42,.5]])
  await finishDrawing(page)
  const line=await at(page,.39,.5)
  await page.mouse.click(line.x,line.y,{button:'right'})
  await page.locator('#menu .item',{hasText:/^Arrow at/}).click()
  await expect(page.locator('#art .arrowCap')).toHaveCount(1)
  const saved=()=>page.evaluate(()=>{
    const all=Object.keys(localStorage).filter(k=>k.startsWith('transit-map-v1:')).map(k=>JSON.parse(localStorage.getItem(k)!))
    const q=all.find(x=>x?.routes?.length===1)
    return q?.routes[0].stops.map((id:string)=>{const s=q.stops.find((k:{id:string})=>k.id===id);return {x:s.x,y:s.y,bend:!!s.bend}})
  })
  const drag=async(fx:number,fy:number,shot?:string)=>{
    const box=(await page.locator(`#canvas [data-kind="extend"][data-i="1"]`).boundingBox())!,to=await at(page,fx,fy)
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down()
    await page.mouse.move(to.x,to.y,{steps:10})
    await expect(page.locator('#draft path').first()).toBeAttached()
    if(shot)await page.screenshot({path:info.outputPath(shot)})
    await page.mouse.up()
  }
  await drag(.62,.5,'drag.png')
  await expect.poll(async()=>(await saved()).map((s:{bend:boolean})=>s.bend)).toEqual([false,false,true])
  const first=(await saved()).at(-1)
  await page.screenshot({path:info.outputPath('pulled.png')})
  // Longer, then shorter along its own line, then back onto the stop.
  await drag(.72,.5)
  await expect.poll(async()=>(await saved()).at(-1).x).toBeGreaterThan(first.x)
  await drag(.62,.5)
  await expect.poll(async()=>(await saved()).at(-1)).toEqual(first)
  await drag(.42,.5)
  await expect.poll(async()=>(await saved()).length).toBe(2)
  expect(errors).toEqual([])
})

test('Bring to front and Send to back change which crossing route is drawn on top',async({page})=>{
  const errors=watchErrors(page)
  await openApp(page)
  await newProject(page)
  await chooseDrawRoute(page,false)
  await clickCanvas(page,[[.3,.5],[.66,.5]])
  await finishDrawing(page)
  await page.keyboard.press('Escape')
  await chooseDrawRoute(page,false)
  await clickCanvas(page,[[.54,.3],[.54,.7]])
  await finishDrawing(page)
  await page.keyboard.press('Escape')
  const order=()=>page.locator('#canvas g[data-kind="route"]').evaluateAll(gs=>gs.map(g=>g.getAttribute('data-id')))
  await expect.poll(async()=>(await order()).length).toBe(2)
  const [first,second]=await order()
  const menu=async(fx:number,fy:number,label:string)=>{
    const q=await at(page,fx,fy)
    await page.mouse.click(q.x,q.y,{button:'right'})
    return page.locator('#menu .item',{hasText:label})
  }
  // A move that would change nothing is left out of the menu.
  await expect(await menu(.4,.5,'Send to back')).toHaveCount(0)
  await (await menu(.4,.5,'Bring to front')).click()
  await expect.poll(order).toEqual([second,first])
  await expect(await menu(.4,.5,'Bring to front')).toHaveCount(0)
  await expect(page.locator('#menu .item',{hasText:'Send to back'})).toBeEnabled()
  await page.keyboard.press('Escape')
  await (await menu(.54,.62,'Bring to front')).click()
  await expect.poll(order).toEqual([first,second])
  // The route list keeps its order.
  await expect.poll(()=>page.evaluate(()=>{
    const all=Object.keys(localStorage).filter(k=>k.startsWith('transit-map-v1:')).map(k=>JSON.parse(localStorage.getItem(k)!))
    return all.find(x=>x?.routes?.length===2)?.routes.map((r:{id:string})=>r.id)
  })).toEqual([first,second])
  expect(errors).toEqual([])
})
