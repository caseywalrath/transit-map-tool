// Calls from a module into one that sits above it (ultimately app.ts), bound once at startup with
// bind(). Calling through here keeps the modules free of import cycles.
import type {Group,Feature} from './features.ts'
import type {Route,Stop} from './model.ts'
import type {Editor} from './state.ts'
type Hooks={
  refreshBar():void
  draw(flash?:string):void
  selectionSummary():string
  render(flash?:string):void
  cancel():void
  closeEditor():void
  editable(group:Group):boolean
  inspect(title:string,body:string,options:Editor):void
  swapPanel(open:()=>void):void
  styleSettings():void
  baseSettings():void
  edit(id:string):void
  editRoute(exists?:Route):void
  editStop(s:Stop):void
  editFeature(f:Feature):void
  legendSettings():void
  toggleLegend():void
  mirrorCaret():void
  resetPanel():void
}
const h={} as Hooks
export function bind(fns:Partial<Hooks>){Object.assign(h,fns)}
export const refreshBar=()=>h.refreshBar()
export const draw=(flash?:string)=>h.draw(flash)
export const selectionSummary=()=>h.selectionSummary()
export const render=(flash?:string)=>h.render(flash)
export const cancel=()=>h.cancel()
export const closeEditor=()=>h.closeEditor()
export const editable=(group:Group)=>h.editable(group)
export const inspect=(title:string,body:string,options:Editor)=>h.inspect(title,body,options)
export const swapPanel=(open:()=>void)=>h.swapPanel(open)
export const styleSettings=()=>h.styleSettings()
export const baseSettings=()=>h.baseSettings()
export const edit=(id:string)=>h.edit(id)
export const editRoute=(exists?:Route)=>h.editRoute(exists)
export const editStop=(s:Stop)=>h.editStop(s)
export const editFeature=(f:Feature)=>h.editFeature(f)
export const legendSettings=()=>h.legendSettings()
export const toggleLegend=()=>h.toggleLegend()
export const mirrorCaret=()=>h.mirrorCaret()
export const resetPanel=()=>h.resetPanel()
