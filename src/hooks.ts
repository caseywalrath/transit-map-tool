// Calls from a module into one that sits above it (ultimately app.ts), bound once at startup with
// bind(). Calling through here keeps the modules free of import cycles.
type Hooks={
  refreshBar():void
  draw(flash?:string):void
  closeMenu():void
}
const h={} as Hooks
export function bind(fns:Partial<Hooks>){Object.assign(h,fns)}
export const refreshBar=()=>h.refreshBar()
export const draw=(flash?:string)=>h.draw(flash)
export const closeMenu=()=>h.closeMenu()
