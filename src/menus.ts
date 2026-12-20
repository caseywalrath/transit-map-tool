// Popup menus and context menus: opening one as a popup or, on a phone, as an action sheet, its
// keyboard and swipe handling and closing it; the project menu; and tooltips.
import {clamp} from './model.ts'
import {esc} from './render.ts'
import {item} from './ui.ts'
import {phone} from './breakpoints.ts'
import {$,svg,dialog,menu} from './dom.ts'
import {p,ctx,setCtx} from './state.ts'

let tipTimer=0
export function closeMenu(){menu.innerHTML='';menu.className='';menu.removeAttribute('role');setCtx(undefined);hideTip()}
// Escape returns focus to the popup's button, or to the map after a map menu.
export function dismissMenu(){
  // The header redraws on each change, so look the button up again by its action.
  const act=popFrom?.dataset.act
  const from=ctx||!popFrom?undefined:popFrom.isConnected?popFrom:act?document.querySelector<HTMLElement>(`header [data-act="${act}"]`)??undefined:undefined
  closeMenu();popFrom=undefined
  ;(from??svg).focus({preventScroll:true})
}
// The button that opened a popup menu takes focus back when it closes.
let popFrom:HTMLElement|undefined
// On a phone every menu is an action sheet: it rises from the bottom at full width, names what it
// acts on, dims the map and closes with a tap outside or a swipe down.
export function asSheet(title=''){
  if(!phone())return false
  menu.classList.add('sheetMenu')
  if(title&&!menu.querySelector('.menu-title'))menu.insertAdjacentHTML('afterbegin',`<div class="menu-title sheetTitle" role="presentation"><strong>${esc(title)}</strong></div>`)
  menu.style.left=menu.style.top=menu.style.transformOrigin=''
  return true
}
// The finger that held a long press is still down when the sheet appears beneath it; lifting it
// must not choose the row it lands on.
let heldOpen=false
export const setHeldOpen=(x:boolean)=>heldOpen=x
document.addEventListener('pointerdown',()=>{heldOpen=false},{capture:true})
menu.addEventListener('click',e=>{if(heldOpen){heldOpen=false;e.stopPropagation();e.preventDefault()}},{capture:true})
let menuSwipe:{y:number,dy:number,t:number}|undefined
menu.addEventListener('touchstart',e=>{
  menuSwipe=menu.classList.contains('sheetMenu')&&menu.scrollTop<=0?{y:e.touches[0].clientY,dy:0,t:performance.now()}:undefined
},{passive:true})
menu.addEventListener('touchmove',e=>{
  if(!menuSwipe)return
  menuSwipe.dy=Math.max(0,e.touches[0].clientY-menuSwipe.y)
  menu.style.transform=menuSwipe.dy?`translateY(${menuSwipe.dy}px)`:''
},{passive:true})
menu.addEventListener('touchend',()=>{
  const swipe=menuSwipe;menuSwipe=undefined
  if(!swipe)return
  menu.style.transform=''
  if(swipe.dy>70||swipe.dy>24&&swipe.dy/(performance.now()-swipe.t)>.5)dismissMenu()
})
export function popup(body:string,target:HTMLElement,title=''){
  popFrom=target
  const rect=target.getBoundingClientRect()
  const x=rect.left,y=rect.bottom+6
  menu.className='';menu.removeAttribute('role')
  menu.innerHTML=body
  if(asSheet(title))return
  const mw=menu.offsetWidth,mh=menu.offsetHeight
  menu.style.left=clamp(x,8,innerWidth-mw-8)+'px'
  menu.style.top=clamp(y+mh>innerHeight-8?rect.top-mh-6:y,8,innerHeight-mh-8)+'px'
}
export function projectMenu(el:HTMLElement){
  popup(item('rename','edit','Rename project')+item('save-copy','copy','Save a copy')+'<hr>'+item('new','new','New project')+item('open','folder','Open project')+item('sample','reset','Open demo copy')+item('corridor','branch','Shared routes demo')+item('metro','strip','Metro city demo')+'<hr>'+
    item('json','json','Download project')+item('gtfs','map','Import GTFS')+'<hr>'+
    // On a phone the help button gives way to this.
    (phone()?item('help','help','Gestures & tips')+'<hr>':'')+item('clear','trash','Clear map','data-danger="true"'),el,p.name)
}
export function hideTip(){clearTimeout(tipTimer);$('tip').textContent=''}
document.addEventListener('pointerover',e=>{
  hideTip()
  const b=(e.target as HTMLElement).closest<HTMLElement>('[data-tip]')
  if(!b||dialog.open||e.pointerType==='touch'||b.hasAttribute('disabled'))return
  tipTimer=window.setTimeout(()=>{
    if(!b.isConnected)return
    const xy=b.getBoundingClientRect(),tip=$('tip')
    tip.textContent=b.dataset.tip!
    tip.style.left=clamp(xy.left+(xy.width-tip.offsetWidth)/2,5,innerWidth-tip.offsetWidth-5)+'px'
    tip.style.top=(xy.bottom+45<innerHeight?xy.bottom+7:xy.top-37)+'px'
  },520)
})
// Arrow keys move through the menu. Other keys close it and keep their usual meaning.
menu.addEventListener('keydown',e=>{
  if(!menu.childElementCount)return
  const items=[...menu.querySelectorAll<HTMLButtonElement>('button:enabled')]
  const at=items.indexOf(document.activeElement as HTMLButtonElement)
  const move=(to:number)=>{e.preventDefault();e.stopPropagation();items[(to+items.length)%items.length]?.focus()}
  if(e.key==='ArrowDown')move(at+1)
  else if(e.key==='ArrowUp')move(at<0?-1:at-1)
  else if(e.key==='Home')move(0)
  else if(e.key==='End')move(-1)
  else if(e.key==='Escape'||e.key==='Tab'){e.preventDefault();e.stopPropagation();dismissMenu()}
  else if(e.key==='Enter'||e.key===' ')e.stopPropagation()
  else if(!['Shift','Control','Alt','Meta'].includes(e.key)){closeMenu();svg.focus({preventScroll:true})}
})
menu.addEventListener('contextmenu',e=>e.preventDefault())
