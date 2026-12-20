// Calls from a module into one that sits above it (ultimately app.ts), bound once at startup with
// bind(). Calling through here keeps the modules free of import cycles.
import type {XY} from './model.ts'
type Hooks={
  refreshBar():void
  flyTo(c1:XY,z1:number,dur?:number,at?:XY):void
}
const h={} as Hooks
export function bind(fns:Partial<Hooks>){Object.assign(h,fns)}
export const refreshBar=()=>h.refreshBar()
export const flyTo=(c1:XY,z1:number,dur?:number,at?:XY)=>h.flyTo(c1,z1,dur,at)
