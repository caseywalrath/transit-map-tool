import {test,expect,type Page} from '@playwright/test'
import {openApp,watchErrors,newProject,chooseDrawRoute,finishDrawing,isPhone} from './helpers.ts'

test.beforeEach(({},info)=>{test.skip(isPhone(info),'Placing bends with Alt and a mouse')})

// The new project: the stored one that is not the demo.
const stored=(page:Page)=>page.evaluate(()=>{
  const all=Object.keys(localStorage).filter(k=>k.startsWith('transit-map-v1:')).map(k=>JSON.parse(localStorage.getItem(k)!))
  return all.find(x=>x?.name!=='Harbor City')
})
async function at(page:Page,fx:number,fy:number){
  const box=(await page.locator('#canvas').boundingBox())!
  return {x:box.x+box.width*fx,y:box.y+box.height*fy}
}
async function draw(page:Page,points:[number,number,boolean?][]){
  await chooseDrawRoute(page,false)
  for(const [fx,fy,bend] of points){
    const q=await at(page,fx,fy)
    if(bend)await page.keyboard.down('Alt')
    await page.mouse.click(q.x,q.y)
    if(bend)await page.keyboard.up('Alt')
  }
  await finishDrawing(page)
}

async function drag(page:Page,from:{x:number,y:number},to:{x:number,y:number}){
  await page.mouse.move(from.x,from.y);await page.mouse.down()
  for(let k=1;k<=8;k++)await page.mouse.move(from.x+(to.x-from.x)*k/8,from.y+(to.y-from.y)*k/8)
  await page.mouse.up()
}

test('a bend placed on another route’s bend makes a junction, and its menu detaches a route',async({page})=>{
  const errors=watchErrors(page)
  await openApp(page)
  await newProject(page)
  await draw(page,[[.3,.3],[.5,.5,true],[.7,.5]])
  await draw(page,[[.3,.7],[.5,.5,true],[.7,.6]])
  await expect.poll(async()=>(await stored(page))?.routes?.length).toBe(2)
  const shared=async()=>{
    const p=await stored(page),[a,b]=p.routes
    return a.stops.filter((id:string)=>b.stops.includes(id)).length
  }
  await expect.poll(shared).toBe(1)
  // Select a route so its bends show, then open the junction's menu.
  const line=await at(page,.6,.5)
  await page.mouse.click(line.x,line.y)
  const j=await at(page,.5,.5)
  await page.mouse.click(j.x,j.y,{button:'right'})
  await expect(page.locator('#menu .menu-title')).toContainText('Junction')
  await page.locator('#menu .item',{hasText:/^Detach /}).first().click()
  await expect.poll(shared).toBe(0)
  // The detached bend is selected: drag it away, then back onto the junction, where it joins again.
  // It already stands clear of the junction, so the detaching shows.
  const p=await stored(page),own=p.stops.find((s:{apart?:boolean})=>s.apart)
  const box=(await page.locator(`#canvas g[data-kind="stop"][data-id="${own.id}"]`).boundingBox())!
  const mine={x:box.x+box.width/2,y:box.y+box.height/2}
  expect(Math.hypot(mine.x-j.x,mine.y-j.y)).toBeGreaterThan(20)
  const away=await at(page,.55,.38)
  await drag(page,mine,away)
  await expect.poll(shared).toBe(0)
  await drag(page,away,j)
  await expect.poll(shared).toBe(1)
  // Alt-drag on the junction pulls one route off it.
  await page.keyboard.down('Alt')
  await drag(page,j,away)
  await page.keyboard.up('Alt')
  await expect.poll(shared).toBe(0)
  expect(errors).toEqual([])
})
