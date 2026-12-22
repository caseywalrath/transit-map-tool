// Editor state shared by the modules under src/: the open project, the view, the drawing, the tool,
// the selection, history and the open editor panel. Other modules read these as live bindings and
// change them only through the setters at the end, as an imported binding cannot be assigned.
import {prepare,type Feature} from './features.ts'
import {isProject,sample,pt,type Branch,type Project,type Settings,type Route,type Zone,type XY} from './model.ts'
import {layout,type Drawing} from './geometry.ts'
import type {Camera,Selection} from './render.ts'
import type {Tool} from './ui.ts'
import type {ShapeTarget} from './shaping.ts'
import type {EndRef} from './routeEnds.ts'
export type Editor={
  id?:string, inset?:number|null, source?:boolean, accent?:string, submit?:string, focus?:string,
  apply?:(data:FormData,field:HTMLInputElement)=>void, commit?:(data:FormData)=>void,
  preview?:()=>string, reopen?:()=>void, live?:boolean, back?:()=>void,
  // A panel that previews on the map puts the map back here when it closes without its submit.
  discard?:()=>void, guide?:()=>string,
  // A long panel that opens the phone sheet at full height.
  tall?:boolean,
  // A page within an item's settings (a branch, Stop service), which reopens itself after undo.
  sub?:boolean,branch?:string
}
export let editor:Editor|undefined,typing:HTMLElement|undefined
// Set while the dice change a name, so a badge that follows the name keeps its number.
export let rolling=false
export const prefix='transit-map-v1:'
export const activeKey='transit-current-v1'
export let persistent=true
function initial(){
  try{
    const raw=localStorage.getItem(prefix+localStorage.getItem(activeKey))
    if(raw){const saved=JSON.parse(raw);if(isProject(saved))return saved as Project}
  }catch{persistent=false}
  return sample()
}
export let p=prepare(initial())
export let shape:Feature|undefined,pending:Route|undefined,corner=-1,showVertices=true
export let deferredPoints:XY[]=[]
export const defaultView=():Settings=>({view:'network',routeId:'',layout:'drawn',sx:1,sy:1})
export let v=defaultView(),d:Drawing=layout(p,v)
export let tool:Tool='pointer',sel:Selection|undefined,active='',front=false,zoneDraft:Zone|undefined
export let bendRoute='',nextBend=false,batching=false
// The branch the line tool draws: an existing branch being extended, or one started by Add branch that
// joins its route with the first stop placed.
export let activeBranch='',branchDraft:Branch|undefined
// Several selected items, by object id. One item uses sel instead.
export let multi=new Set<string>()
// Picking several items by touch, where there is no Shift key: each tap adds or removes one.
export let picking=false
export let undo:Project[]=[],redo:Project[]=[]
export let camera:Camera={center:pt(504,312),w:0,h:0,scale:1}
export let space=false
export let saveTimer=0
// An open context menu: its target, the map point and the screen point it was opened at.
type Context={t?:Target,q:XY,x:number,y:number}
export let ctx:Context|undefined,last:Context|undefined,menuAt=-Infinity,pressTimer=0
export function obj(id:string){
  return terrain(id)||p.routes.find(r=>r.id===id)||p.stops.find(s=>s.id===id)||p.notes.find(n=>n.id===id)||p.zones.find(z=>z.id===id)
}
export function terrain(id:string){return p.features.find(f=>f.id===id)}
export function route(id=active){return pending?.id===id?pending:p.routes.find(r=>r.id===id)}
export function stop(id:string){return p.stops.find(s=>s.id===id)}
export function chosenZone(id:string){return p.zones.find(z=>z.id===id)}
export const single=()=>v.view==='route'
// The last route view, so the Route view tab returns to the same route and layout.
export let lastRouteView:Settings|undefined
export type Target=Selection & {i:number}
type Drag={inset?:number,source?:boolean,start:XY,client:XY,center:XY,moving:boolean,pan:boolean,target?:Target,original?:XY,marquee?:boolean,group?:[XY,XY][],dismiss?:boolean,shaping?:ShapeTarget,end?:EndRef,badge?:{pos:XY,from:XY,out:XY}}
export let drag:Drag|undefined
export const setEditor=(x:Editor|undefined)=>editor=x
export const setTyping=(x:HTMLElement|undefined)=>typing=x
export const setRolling=(x:boolean)=>rolling=x
export const setPersistent=(x:boolean)=>persistent=x
export const setP=(x:Project)=>p=x
export const setShape=(x:Feature|undefined)=>shape=x
export const setPending=(x:Route|undefined)=>pending=x
export const setCorner=(x:number)=>corner=x
export const setShowVertices=(x:boolean)=>showVertices=x
export const setDeferredPoints=(x:XY[])=>deferredPoints=x
export const setV=(x:Settings)=>v=x
export const setD=(x:Drawing)=>d=x
export const setTool=(x:Tool)=>tool=x
export const setSel=(x:Selection|undefined)=>sel=x
export const setActive=(x:string)=>active=x
export const setFront=(x:boolean)=>front=x
export const setZoneDraft=(x:Zone|undefined)=>zoneDraft=x
export const setBendRoute=(x:string)=>bendRoute=x
export const setNextBend=(x:boolean)=>nextBend=x
export const setBatching=(x:boolean)=>batching=x
export const setMulti=(x:Set<string>)=>multi=x
export const setPicking=(x:boolean)=>picking=x
export const setUndo=(x:Project[])=>undo=x
export const setRedo=(x:Project[])=>redo=x
export const setSpace=(x:boolean)=>space=x
export const setCtx=(x:Context|undefined)=>ctx=x
export const setLast=(x:Context|undefined)=>last=x
export const setMenuAt=(x:number)=>menuAt=x
export const setPressTimer=(x:number)=>pressTimer=x
export const setLastRouteView=(x:Settings|undefined)=>lastRouteView=x
export const setSaveTimer=(x:number)=>saveTimer=x
export const setDrag=(x:Drag|undefined)=>drag=x
export const setActiveBranch=(x:string)=>activeBranch=x
export const setBranchDraft=(x:Branch|undefined)=>branchDraft=x
