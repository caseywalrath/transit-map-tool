// The editor's fixed page elements and small DOM helpers.
export const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id)! as T
export const svg=document.querySelector<SVGSVGElement>('#canvas')!
export const dialog=$<HTMLDialogElement>('dialog'),menu=$('menu'),input=$<HTMLInputElement>('file')
export const inspector=$<HTMLFormElement>('inspector'),navigatorPanel=$('navigator')
// Below 930px the sidebar is a drawer over the map, and below 740px a sheet at the bottom that
// rests as a slim peek bar. There a tap on the map only selects: the bar shows the item's actions
// and the map stays in view. Settings open from the bar's Settings button, the item's name in the
// bar, a second tap (above 740px), or the sheet itself. "opened" means the drawer is out, or the sheet is raised.
export const sheet=$('sidebar'),grab=$('grab'),peekLabel=$('peekTitle')
export const drawn=()=>document.body.classList.contains('opened')
export const mac=/Mac|iPhone|iPad/.test(navigator.platform)
// Alt, or Ctrl (Cmd on Mac, where Ctrl+click opens the context menu), makes the next click a bend.
export const bendKey=(e:MouseEvent)=>e.altKey||(mac?e.metaKey:e.ctrlKey)
let toastTimer=0
export function toast(message:string){
  $('toast').textContent=message
  clearTimeout(toastTimer)
  toastTimer=window.setTimeout(()=>$('toast').textContent='',2600)
}
export const val=(f:FormData,key:string)=>String(f.get(key)||'').trim()
