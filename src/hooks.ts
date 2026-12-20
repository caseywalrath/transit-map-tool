// Calls from a module into one that sits above it (ultimately app.ts), bound once at startup with
// bind(). Calling through here keeps the modules free of import cycles.
import type {Group} from './features.ts'
import type {Editor} from './state.ts'
type Hooks={
  refreshBar():void
  draw(flash?:string):void
  closeMenu():void
  render(flash?:string):void
  changed(flash?:string):void
  checkpoint():void
  save():boolean
  cancel():void
  closeEditor():void
  editable(group:Group):boolean
  inspect(title:string,body:string,options:Editor):void
  swapPanel(open:()=>void):void
  styleSettings():void
  baseSettings():void
}
const h={} as Hooks
export function bind(fns:Partial<Hooks>){Object.assign(h,fns)}
export const refreshBar=()=>h.refreshBar()
export const draw=(flash?:string)=>h.draw(flash)
export const closeMenu=()=>h.closeMenu()
export const render=(flash?:string)=>h.render(flash)
export const changed=(flash?:string)=>h.changed(flash)
export const checkpoint=()=>h.checkpoint()
export const save=()=>h.save()
export const cancel=()=>h.cancel()
export const closeEditor=()=>h.closeEditor()
export const editable=(group:Group)=>h.editable(group)
export const inspect=(title:string,body:string,options:Editor)=>h.inspect(title,body,options)
export const swapPanel=(open:()=>void)=>h.swapPanel(open)
export const styleSettings=()=>h.styleSettings()
export const baseSettings=()=>h.baseSettings()
