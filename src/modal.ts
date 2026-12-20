// The modal dialog: a form with a title, a body and a submit button, and the help it shows.
import {esc} from './render.ts'
import {btn,help,gestures} from './ui.ts'
import {coarse} from './breakpoints.ts'
import {dialog} from './dom.ts'
import {closeMenu} from './hooks.ts'

let modalSave:(data:FormData)=>void
export function modal(title:string,body:string,submit:string,fn:(fd:FormData)=>void){
  closeMenu()
  modalSave=fn
  dialog.innerHTML=`<form><div class="modalhead"><h2>${esc(title)}</h2>${btn('dismiss','close','Close','','type="button"',20)}</div>${body}
    <div class="actions">
    ${submit?'<button type="button" class="button outline" data-act="dismiss">Cancel</button>':''}
    <button type="submit" class="button primary">${esc(submit||'Done')}</button></div></form>`
  dialog.showModal()
  const box=dialog.querySelector<HTMLInputElement>('input[name="name"]')
  if(box){box.focus();box.select()}
}
dialog.addEventListener('submit',e=>{
  e.preventDefault()
  const form=e.target as HTMLFormElement
  for(const el of form.querySelectorAll<HTMLInputElement>('input[required]')){
    if(!el.value.trim()){el.value='';el.reportValidity();return}
  }
  const fd=new FormData(form)
  dialog.close();modalSave(fd)
})
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()})
// Touch screens get their gestures instead of keyboard shortcuts.
export function showHelp(){
  if(coarse())modal('Gestures',gestures,'',()=>{})
  else modal('Keyboard shortcuts',help,'',()=>{})
}
