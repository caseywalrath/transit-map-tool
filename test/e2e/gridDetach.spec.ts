import {test,expect,type Page} from '@playwright/test'
import {openApp,watchErrors,storedProject,isPhone} from './helpers.ts'

type Stop={id:string,x:number,y:number,bend?:boolean,apart?:boolean}
const saved=async(page:Page)=>(await storedProject(page))!.project as {grid:number,stops:Stop[],routes:{id:string,name:string,stops:string[]}[]}
const settled=(page:Page)=>page.waitForTimeout(400)
async function centre(page:Page,id:string){
  const b=(await page.locator(`#canvas g[data-kind="stop"][data-id="${id}"]`).first().boundingBox())!
  return {x:b.x+b.width/2,y:b.y+b.height/2,zoom:b.width}
}
async function setRange(page:Page,selector:string,value:string){
  await page.locator(selector).evaluate((e,v)=>{
    (e as HTMLInputElement).value=v
    for(const type of ['input','change'])e.dispatchEvent(new Event(type,{bubbles:true}))
  },value)
}
test.beforeEach(({},info)=>{test.skip(isPhone(info),'Pointer and context menu flows')})

test('Simplify network keeps to the grid, follows a new grid size, and Cancel keeps that size only',async({page})=>{
  const errors=watchErrors(page)
  await openApp(page)
  await page.getByRole('button',{name:/^Map options/}).click()
  await page.locator('[data-act="simplify"]').click()
  await setRange(page,'[name="outskirts"]','40')
  await settled(page)
  await page.locator('[data-act="view"]').first().click()
  const size=await page.locator('#gridSize').inputValue()
  await setRange(page,'#gridSize',String(Number(size)-1))
  await settled(page)
  await expect(page.locator('[name="outskirts"]')).toHaveValue('40')
  await page.locator('#inspector').getByRole('button',{name:'Cancel'}).click()
  await settled(page)
  const back=await saved(page)
  expect(back.grid).toBeLessThan(24)
  expect(back.stops.every(s=>s.x%24===0&&s.y%24===0)).toBe(true)
  await page.locator('[data-act="simplify"]').click()
  await setRange(page,'[name="outskirts"]','40')
  await settled(page)
  await page.locator('#inspector button[type="submit"]').click()
  await settled(page)
  const done=await saved(page)
  expect(done.stops.every(s=>s.x%done.grid===0&&s.y%done.grid===0)).toBe(true)
  expect(done.stops.map(s=>s.x)).not.toEqual(back.stops.map(s=>s.x))
  expect(errors).toEqual([])
})

test('a detached route end goes off to the side of its line',async({page})=>{
  const errors=watchErrors(page)
  await openApp(page)
  await page.locator('#canvas text.label').first().waitFor()
  // Any stop where one route ends and another runs.
  const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('transit-map-v1:'+localStorage.getItem('transit-current-v1')!)!)) as Awaited<ReturnType<typeof saved>>
  const r=before.routes.find(k=>before.routes.some(o=>o!==k&&o.stops.includes(k.stops.at(-1)!)))
  test.skip(!r,'The sample map has no shared end')
  const id=r!.stops.at(-1)!,at=await centre(page,id)
  await page.mouse.click(at.x,at.y,{button:'right'})
  await page.locator(`[data-act="detach-end"][data-rid="${r!.id}"]`).first().click()
  await settled(page)
  const after=await saved(page),end=after.stops.find(s=>s.id===after.routes.find(k=>k.id===r!.id)!.stops.at(-1))!,old=after.stops.find(s=>s.id===id)!
  expect(end.id).not.toBe(id)
  expect(Math.hypot(end.x-old.x,end.y-old.y)).toBeGreaterThanOrEqual(24)
  expect(errors).toEqual([])
})
