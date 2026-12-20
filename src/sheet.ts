// The sidebar as a drawer on a narrow screen and as a bottom sheet on a phone: opening and closing,
// the sheet's heights and its drag, the peek bar's title and room for the on-screen keyboard.
import {clamp,pt,scale,plus} from './model.ts'
import {resolve} from './contextMenu.ts'
import {narrow,phone,phoneQuery} from './breakpoints.ts'
import {getPref,setPref} from './storage.ts'
import {$,svg,inspector,navigatorPanel,sheet,grab,peekLabel,drawn} from './dom.ts'
import {editor,p,d,sel,camera,terrain} from './state.ts'
import {flyTo} from './camera.ts'
import {refreshBar,backToList} from './hooks.ts'
import {icon} from './ui.ts'
import {closeInlineName,nameInline} from './inlineName.ts'
import {quickColor,closeQuickColor} from './quickColor.ts'

export let quiet=false,barStale=false
export function hushed(f:()=>void){const was=quiet;quiet=was||narrow();try{f()}finally{quiet=was}}
// On a phone the sheet is a swipe away, so nothing done on the map raises it: a tap selects,
// places or finishes, and the peek bar names the settings it leaves within reach.
export function fromMap(f:()=>void){
  if(!phone()){f();return}
  const was=quiet;quiet=true;try{f()}finally{quiet=was}
}
// The sheet reopens at the height last chosen, half or full.
let tall=false
tall=getPref('sheetHeight')==='full'
export function setDrawer(open:boolean){
  if(drawn()===open)return
  document.body.classList.toggle('opened',open)
  if(open){closeInlineName();closeQuickColor()}
  document.body.classList.toggle('sheetFull',open&&tall)
  syncSheet()
  if(open)queueMicrotask(reveal)
  // The bar offers Settings only while they are out of sight; redraw it once the state settles.
  if(barStale)return
  barStale=true
  queueMicrotask(()=>{barStale=false;refreshBar()})
}
// A long panel raises the phone sheet to full height once, when it first opens; a height dragged to
// while it is open stays, and leaving it returns the sheet to the height last chosen.
let raisedFor:string|undefined
export function raise(title:string|undefined){
  if(title===raisedFor)return
  raisedFor=title
  document.body.classList.toggle('sheetFull',drawn()&&(!!title||tall))
  syncSheet()
}
// On a phone the sidebar is a sheet with three heights: a peek bar naming what it holds, half the
// screen and nearly all of it. It moves by its handle, by the settings title, and by the content
// when that is scrolled to the top (down) or the sheet is not yet full (up). On release it coasts:
// it settles at the height nearest where its speed would carry it, and a clear flick always moves
// at least one height its way. A tap does not move it, so a touch meant for the map or a shortcut
// cannot raise it by mistake; the handle stays a button, and Enter or Space on it steps up.
function setSheet(full:boolean){
  tall=full
  setPref('sheetHeight',full?'full':'half')
  document.body.classList.toggle('sheetFull',full)
  syncSheet()
  if(!full)queueMicrotask(reveal)
}
// While the sheet peeks its content can be neither focused nor read aloud.
function syncSheet(){
  const peeking=phone()&&!drawn()
  navigatorPanel.inert=peeking;inspector.inert=peeking
  grab.setAttribute('aria-label',peeking?'Open panel: '+peekLabel.textContent:document.body.classList.contains('sheetFull')?'Shrink panel':'Expand panel')
}
phoneQuery.addEventListener('change',syncSheet)
export function peekTitle(){
  let text='Routes'
  if(editor){
    const head=inspector.querySelector('#editorTitle')?.textContent||''
    const o=sel?resolve(p,{...sel,i:0}):undefined
    const name=o?o.type==='note'?o.obj.text||'Label':o.obj.name:''
    text=name&&name!==head?name+' · '+head:head
  }
  if(peekLabel.textContent!==text){peekLabel.textContent=text;syncSheet()}
  peekActions()
}
// Shortcuts beside the peek title, so the commonest edits need no trip into the sheet: Rename
// types the selection's name over the map, as a new label's is, and Color, a dot in the current
// color, opens its swatches above the peek bar.
const peekActs=$('peekActs')
function nameField(){
  if(!phone()||!editor?.id||!sel)return
  return inspector.querySelector<HTMLInputElement>(terrain(editor.id)?'input[name=text]':'input[name=name]')??undefined
}
const colorPicker=()=>nameField()&&inspector.querySelector<HTMLElement>('.color-picker')||undefined
let shown=''
function peekActions(){
  const picker=colorPicker(),color=picker?.querySelector<HTMLInputElement>('[name=color]')?.value
  const html=(nameField()?`<button type="button" class="peekAct" data-peek="rename">${icon('edit',15)}Rename</button>`:'')+
    (color?`<button type="button" class="peekAct peekColor" data-peek="color" aria-label="Color" data-tip="Color"><i style="background:${color}"></i></button>`:'')
  if(html===shown)return
  shown=html
  peekActs.hidden=!html;peekActs.innerHTML=html
  sheet.classList.toggle('withActs',!!html);sheet.classList.toggle('withColor',!!color)
  if(!color)closeQuickColor()
}
peekActs.addEventListener('click',e=>{
  const act=(e.target as Element).closest<HTMLElement>('[data-peek]')?.dataset.peek
  const head=inspector.querySelector('#editorTitle')?.textContent||''
  if(act==='rename'){
    const field=nameField()
    if(field)nameInline(field,head.replace(/ settings$/,'')+' name')
  }
  const picker=colorPicker()
  if(act==='color'&&picker)quickColor(picker,()=>{
    setDrawer(true)
    picker.closest('details')!.open=true
    // More colors in the shortcut means the full range, so the sheet opens with it shown.
    if(!picker.classList.contains('more'))picker.querySelector<HTMLButtonElement>('[data-act=palette]')?.click()
    queueMicrotask(()=>picker.scrollIntoView({block:'nearest'}))
  })
})
function heights(){
  const peek=grab.offsetHeight||42
  return [peek,Math.min(innerHeight*.5,440),innerHeight-$('header').offsetHeight-64]
}
let settling=0
function settle(h:number,speed:number){
  const stops=heights(),[peek,,full]=stops
  // Where the sheet would coast to, decelerating as iOS scroll views do (rate .998 per millisecond).
  const aim=h+speed*.998/(1-.998)
  let target=stops.reduce((a,b)=>Math.abs(b-aim)<Math.abs(a-aim)?b:a)
  if(speed>.3&&target<=h+8)target=stops.find(s=>s>h+8)??full
  if(speed<-.3&&target>=h-8)target=[...stops].reverse().find(s=>s<h-8)??peek
  // A fast release carries its speed into the landing, with a slight overshoot.
  const fast=Math.abs(speed)>.6
  sheet.style.setProperty('--settle',fast
    ?`${Math.round(clamp(4*Math.abs(target-h)/Math.abs(speed),200,460))}ms cubic-bezier(.25,1.15,.4,1)`
    :'.3s cubic-bezier(.2,.9,.25,1)')
  clearTimeout(settling);settling=window.setTimeout(()=>sheet.style.removeProperty('--settle'),500)
  if(target===peek)setDrawer(false)
  else{setDrawer(true);setSheet(target===full)}
  sheet.classList.remove('dragging');sheet.style.height=''
}
function stepUp(){
  if(!drawn())setDrawer(true)
  else setSheet(!document.body.classList.contains('sheetFull'))
}
// One drag of the sheet: follows the finger and remembers its last moments for the flick speed.
function sheetDrag(y0:number){
  const h0=sheet.offsetHeight,[peek,,full]=heights(),trail=[{y:y0,t:performance.now()}]
  sheet.classList.add('dragging')
  return {
    move(y:number){
      sheet.style.height=Math.max(peek,Math.min(full+24,h0-(y-y0)))+'px'
      trail.push({y,t:performance.now()});while(trail.length>3&&trail[0].t<performance.now()-120)trail.shift()
    },
    end(){
      const a=trail[0],b=trail.at(-1)!
      settle(sheet.offsetHeight,b.t-a.t>0?(a.y-b.y)/(b.t-a.t):0)
    }
  }
}
// A row that scrolls sideways keeps a sideways swipe for itself.
function sideways(el:Element|null){
  for(;el&&el!==sheet;el=el.parentElement){
    const o=getComputedStyle(el).overflowX
    if((o==='auto'||o==='scroll')&&el.scrollWidth>el.clientWidth+1)return true
  }
  return false
}
// Swiping an open panel to the right steps back, as in a phone's own settings: the panel follows the
// finger over what it returns to (the list, or a plain sheet when it returns to another panel) and,
// released past a third of the way or with a flick, goes back; otherwise it springs home.
function swipeBack(x0:number){
  const width=inspector.offsetWidth||innerWidth,trail=[{x:x0,t:performance.now()}]
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches
  const toList=!editor?.back
  sheet.classList.add('swipingBack');if(toList)navigatorPanel.hidden=false
  let dx=0
  return {
    move(x:number){
      dx=Math.max(0,x-x0)
      if(!still)inspector.style.transform=`translateX(${dx}px)`
      trail.push({x,t:performance.now()});while(trail.length>3&&trail[0].t<performance.now()-120)trail.shift()
    },
    end(){
      const a=trail[0],b=trail.at(-1)!,speed=b.t-a.t>0?(b.x-a.x)/(b.t-a.t):0
      const back=dx>width/3||speed>.5
      const done=()=>{
        sheet.classList.remove('swipingBack','swipeSettle')
        inspector.style.transform=''
        if(toList&&!back)navigatorPanel.hidden=true
        if(back)backToList()
      }
      if(still||!dx){done();return}
      sheet.classList.add('swipeSettle')
      inspector.style.transform=back?`translateX(${width}px)`:''
      setTimeout(done,220)
    }
  }
}
// Touch: decide on the first clear movement whether the gesture moves the sheet or scrolls.
let swallowClick=-1e9
function scroller(el:Element|null){
  for(;el&&el!==sheet;el=el.parentElement){
    const o=getComputedStyle(el).overflowY
    if((o==='auto'||o==='scroll')&&el.scrollHeight>el.clientHeight+1)return el
  }
  return undefined
}
sheet.addEventListener('touchstart',e=>{
  if(!phone()||e.touches.length!==1)return
  const target=e.target as Element
  if(target.closest('input[type=range],select,textarea,input[type=color]'))return
  const t0=e.touches[0],handle=!!target.closest('#grab,.panelHead')
  let drag:ReturnType<typeof sheetDrag>|undefined,swipe:ReturnType<typeof swipeBack>|undefined,decided=false
  const move=(m:TouchEvent)=>{
    const t=m.touches[0],dx=t.clientX-t0.clientX,dy=t.clientY-t0.clientY
    if(!decided){
      if(Math.hypot(dx,dy)<7)return
      decided=true
      if(Math.abs(dx)>Math.abs(dy)){
        if(dx>0&&editor&&drawn()&&!sideways(target)){swipe=swipeBack(t0.clientX);return}
        return stop()
      }
      const box=scroller(target),full=document.body.classList.contains('sheetFull')&&drawn()
      const sheetMoves=handle||(dy>0?!box||box.scrollTop<=0:!full)
      if(!sheetMoves)return stop()
      drag=sheetDrag(t0.clientY)
    }
    if(drag){m.preventDefault();drag.move(t.clientY)}
    if(swipe){m.preventDefault();swipe.move(t.clientX)}
  }
  const stop=()=>{sheet.removeEventListener('touchmove',move);sheet.removeEventListener('touchend',end);sheet.removeEventListener('touchcancel',end)}
  const end=()=>{
    stop()
    if(drag){drag.end();swallowClick=performance.now()}
    if(swipe){swipe.end();swallowClick=performance.now()}
  }
  sheet.addEventListener('touchmove',move,{passive:false})
  sheet.addEventListener('touchend',end);sheet.addEventListener('touchcancel',end)
},{passive:true})
// A drag that ends over a button is not a press of it.
sheet.addEventListener('click',e=>{
  if(performance.now()-swallowClick<350){e.stopPropagation();e.preventDefault()}
},true)
// A mouse or pen drags by the handle and the settings title.
sheet.addEventListener('pointerdown',e=>{
  if(!phone()||e.pointerType==='touch'||e.button!==0)return
  const target=e.target as Element
  if(!target.closest('#grab,.panelHead')||target.closest('.panelHead button'))return
  e.preventDefault()
  const y0=e.clientY
  let drag:ReturnType<typeof sheetDrag>|undefined
  const move=(m:PointerEvent)=>{
    if(!drag&&Math.abs(m.clientY-y0)<6)return
    drag??=sheetDrag(y0)
    drag.move(m.clientY)
  }
  const up=()=>{
    removeEventListener('pointermove',move);removeEventListener('pointerup',up)
    if(drag){drag.end();swallowClick=performance.now()}
  }
  addEventListener('pointermove',move);addEventListener('pointerup',up)
})
// A keyboard press or a screen reader's activation has no pointer behind it (detail 0).
grab.addEventListener('click',e=>{if(phone()&&e.detail===0)stepUp()})
// The on-screen keyboard covers the bottom of the screen without resizing the page. On a phone the
// sheet rides on top of it, shortened to the space left, with the field being edited kept in view.
const viewport=window.visualViewport
function fitKeyboard(){
  if(!viewport)return
  const covered=phone()?Math.max(0,innerHeight-viewport.height-viewport.offsetTop):0,typing=covered>80
  const root=document.documentElement.style
  root.setProperty('--keyboard',typing?covered+'px':'0px');root.setProperty('--visible',viewport.height+'px')
  document.body.classList.toggle('typing',typing)
  const field=document.activeElement
  if(typing&&field instanceof HTMLElement&&sheet.contains(field))field.scrollIntoView({block:'nearest'})
}
viewport?.addEventListener('resize',fitKeyboard);viewport?.addEventListener('scroll',fitKeyboard)
sheet.addEventListener('focusin',()=>requestAnimationFrame(fitKeyboard))
// Keeps the selected stop or label in sight between the bar and the sheet.
function reveal(){
  if(!phone()||!drawn()||!sel)return
  const id=sel.id
  const q=sel.kind==='stop'?d.stops.get(id):sel.kind==='note'?p.notes.find(n=>n.id===id):undefined
  if(!q)return
  const r=svg.getBoundingClientRect(),top=$('bar').getBoundingClientRect().bottom+16,bottom=innerHeight-sheet.offsetHeight-24
  if(bottom-top<48)return
  const x=r.left+r.width/2+(q.x-camera.center.x)*camera.scale,y=r.top+r.height/2+(q.y-camera.center.y)*camera.scale
  const dx=x<r.left+24||x>r.right-24?x-(r.left+r.width/2):0
  const dy=y<top||y>bottom?y-(top+bottom)/2:0
  if(!dx&&!dy)return
  flyTo(plus(camera.center,scale(pt(dx,dy),1/camera.scale)),camera.scale,280)
}
