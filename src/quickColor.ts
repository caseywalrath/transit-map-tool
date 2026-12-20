// On a phone, the peek bar's Color shortcut: the selection's base colors in a row of swatches over
// the map, above the peek bar. A swatch sets the settings' own color field, as a tap in the sheet
// would, and the panel stays open to compare colors until a tap elsewhere or Escape; More colors
// raises the sheet with the full picker open.
import {textColor} from './model.ts'
import {icon} from './ui.ts'
import {setTyping} from './state.ts'
import {refreshBar} from './hooks.ts'

let open:HTMLElement|undefined
export function quickColor(picker:HTMLElement,more:()=>void){
  if(open){closeQuickColor();return}
  const color=picker.querySelector<HTMLInputElement>('[name=color]')!
  const panel=document.createElement('div')
  panel.className='quickColor';panel.setAttribute('role','group')
  panel.setAttribute('aria-label',picker.querySelector('summary')?.childNodes[1]?.textContent?.trim()||'Color')
  const base=[...picker.querySelectorAll<HTMLElement>('.colors [data-color]:not(.tone)')].map(b=>b.dataset.color!)
  const swatches=()=>base.map(c=>{
    const picked=c.toLowerCase()===color.value.toLowerCase()
    return `<button type="button" data-color="${c}" style="background:${c};color:${textColor(c)}" aria-label="${c}" aria-pressed="${picked}" class="${picked?'picked':''}">${icon('check',16)}</button>`
  }).join('')
  panel.innerHTML=`<div class="colors quickSwatches">${swatches()}</div><button type="button" class="quickMore">${icon('add',14)}More colors</button>`
  panel.addEventListener('click',e=>{
    const b=(e.target as Element).closest<HTMLButtonElement>('button')
    if(!b)return
    if(b.classList.contains('quickMore')){
      closeQuickColor()
      more()
      return
    }
    if(!color.isConnected){closeQuickColor();return}
    color.value=b.dataset.color!
    color.dispatchEvent(new Event('input',{bubbles:true}))
    panel.querySelector('.quickSwatches')!.innerHTML=swatches()
  })
  document.body.append(panel)
  open=panel
  addEventListener('pointerdown',outside,true)
  addEventListener('keydown',escape,true)
}
// The shortcut that opened the panel toggles it itself.
function outside(e:PointerEvent){
  const t=e.target as Element
  if(!open?.contains(t)&&!t.closest?.('[data-peek=color]'))closeQuickColor()
}
function escape(e:KeyboardEvent){
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeQuickColor()}
}
export function closeQuickColor(){
  if(!open)return
  open.remove();open=undefined
  removeEventListener('pointerdown',outside,true)
  removeEventListener('keydown',escape,true)
  // The colors tried while the panel was open make one undo step, which the undo pill now names.
  setTyping(undefined)
  queueMicrotask(refreshBar)
}
