// Adjust street map: moving and zooming the street tiles under the network.
import {pt,scale,minus,mean,length,clamp,type Street,type XY} from './model.ts'
import {world,unworld} from './geometry.ts'
import {svg,inspector} from './dom.ts'
import {editor,p,tool,multi,camera,space,single,saveTimer,setSel,setSaveTimer} from './state.ts'
import {place} from './camera.ts'
import {save,checkpoint,changed} from './projects.ts'
import {closeMenu} from './menus.ts'
import {cancel,baseSettings,render,swapPanel,draw} from './hooks.ts'

export let streetAdjust:StreetAdjust|undefined
export const setStreetAdjust=(x:StreetAdjust|undefined)=>streetAdjust=x
// Adjust street map: dragging and pinching move and zoom the street map instead of the view.
// Space or the middle button still move the view.
type StreetAdjust={from:Street,wheel:number,history:number,fingers:Map<number,XY>,drag?:{client:XY,world:XY,moved:boolean},pinch?:number}
export function startStreetAdjust(){
  if(!p.street.on||single())return
  if(tool!=='pointer'){const adjusting=editor?.reopen===baseSettings;cancel();if(adjusting)baseSettings()}
  setSel(undefined);multi.clear()
  streetAdjust={from:{...p.street},wheel:0,history:-1,fingers:new Map()}
  refreshStreetPanel();render()
}
export function endStreetAdjust(){
  if(!streetAdjust)return
  streetAdjust=undefined
  refreshStreetPanel();render()
}
function refreshStreetPanel(){
  if(editor?.reopen===baseSettings)swapPanel(baseSettings)
}
export function syncStreetFields(){
  const round=(n:number,d:number)=>String(Math.round(n*10**d)/10**d)
  for(const [name,digits] of [['lat',5],['lon',5],['z',2]] as const){
    const field=inspector.querySelector<HTMLInputElement>(`.streetFields [name=${name}]`)
    if(field&&document.activeElement!==field)field.value=round(p.street[name],digits)
  }
}
function setStreet(q:XY,z:number){
  Object.assign(p.street,unworld(q,z),{z})
  syncStreetFields();draw()
}
export function zoomStreet(factor:number,q:XY){
  const {lat,lon,z}=p.street
  const next=clamp(z+Math.log2(factor),1,19),f=2**(next-z)
  const origin=minus(pt(504,312),world(lat,lon,z))
  const moved=minus(q,scale(minus(q,origin),f))
  setStreet(minus(pt(504,312),moved),next)
  clearTimeout(saveTimer);setSaveTimer(window.setTimeout(save,230))
}
const streetFingerGap=(a:StreetAdjust)=>{const [m,n]=[...a.fingers.values()];return m&&n?length(minus(m,n)):0}
function releaseStreet(e:PointerEvent){
  const a=streetAdjust
  if(!a||!a.fingers.has(e.pointerId))return
  e.stopImmediatePropagation()
  a.fingers.delete(e.pointerId)
  const moved=a.drag?.moved||a.pinch!==undefined
  if(a.fingers.size)return
  a.drag=undefined;a.pinch=undefined
  svg.dataset.tool=tool
  if(moved)changed()
}
// Its listeners on the map, installed by app.ts ahead of the map's own so they can take a press first.
export function installStreetAdjust(){
  svg.addEventListener('pointerdown',e=>{
    const a=streetAdjust
    if(!a||space||e.button!==0)return
    e.stopImmediatePropagation();e.preventDefault()
    closeMenu()
    if(inspector.contains(document.activeElement))svg.focus({preventScroll:true})
    svg.setPointerCapture(e.pointerId)
    const client=pt(e.clientX,e.clientY)
    a.fingers.set(e.pointerId,client)
    if(a.fingers.size>=2){a.pinch=streetFingerGap(a);a.drag=undefined;checkpoint();return}
    a.drag={client,world:world(p.street.lat,p.street.lon,p.street.z),moved:false}
  },{capture:true})
  svg.addEventListener('pointermove',e=>{
    const a=streetAdjust
    if(!a||!a.fingers.has(e.pointerId))return
    e.stopImmediatePropagation()
    const client=pt(e.clientX,e.clientY)
    a.fingers.set(e.pointerId,client)
    if(a.fingers.size>=2){
      const gap=streetFingerGap(a),mid=mean([...a.fingers.values()])
      if(gap&&a.pinch)zoomStreet(gap/a.pinch,place({clientX:mid.x,clientY:mid.y}))
      a.pinch=gap;return
    }
    const drag=a.drag
    if(!drag)return
    const delta=minus(client,drag.client)
    if(!drag.moved&&length(delta)<3)return
    if(!drag.moved){checkpoint();drag.moved=true;svg.dataset.tool='drag'}
    setStreet(minus(drag.world,scale(delta,1/camera.scale)),p.street.z)
  },{capture:true})
  svg.addEventListener('pointerup',releaseStreet,{capture:true})
  svg.addEventListener('pointercancel',releaseStreet,{capture:true})
}
