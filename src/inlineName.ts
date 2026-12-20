// On a phone a new label or landmark leaves the settings sheet down, so its name is typed in a
// field that floats under the bar. Each keystroke goes to the settings' own name field, as typing
// there would; Done, Enter, Escape or a tap elsewhere puts the floating field away.
import {$} from './dom.ts'
import {icon} from './ui.ts'
import {setTyping} from './state.ts'
import {refreshBar} from './hooks.ts'

let open:HTMLFormElement|undefined
export function nameInline(field:HTMLInputElement,label:string){
  closeInlineName()
  const form=document.createElement('form')
  form.className='inlineName'
  form.innerHTML=`<input type="text" enterkeyhint="done" autocomplete="off" maxlength="${field.maxLength>0?field.maxLength:120}"><button type="submit" class="button primary">${icon('check',18)}Done</button>`
  const input=form.querySelector('input')!
  input.value=field.value;input.setAttribute('aria-label',label)
  form.style.top=Math.round($('bar').getBoundingClientRect().bottom+8)+'px'
  input.addEventListener('input',()=>{
    if(!field.isConnected){closeInlineName();return}
    field.value=input.value
    field.dispatchEvent(new Event('input',{bubbles:true}))
  })
  form.addEventListener('submit',e=>{e.preventDefault();closeInlineName()})
  input.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeInlineName()}})
  form.addEventListener('focusout',e=>{if(!form.contains(e.relatedTarget as Node|null))closeInlineName()})
  document.body.append(form)
  open=form
  input.focus({preventScroll:true});input.select()
}
export function closeInlineName(){
  const form=open
  if(!form)return
  open=undefined
  form.remove()
  // The next edit starts its own undo step, as leaving the settings' field would.
  setTyping(undefined)
  // The undo pill can now name the rename.
  queueMicrotask(refreshBar)
}
