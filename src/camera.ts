// The view onto the map: screen and map coordinates, zooming, eased flights, flicks, fitting the
// map and the Fit button's visibility.
import {pt,scale,plus,minus,length,clamp,type XY} from './model.ts'
import {layout} from './geometry.ts'
import {rescale} from './vehicles.ts'
import {reducedMotion,phone} from './breakpoints.ts'
import {$,svg} from './dom.ts'
import {p,v,camera,setD} from './state.ts'
import {closeMenu} from './menus.ts'
import {draw} from './hooks.ts'

export let base=1
// How far the toolbar reaches down over the top of the map, as it does on a phone, plus a little room.
export function barCover(){
  const box=svg.getBoundingClientRect(),bar=document.getElementById('bar')?.getBoundingClientRect()
  return bar?.height&&bar.bottom>box.top&&bar.top<box.top+box.height/3?Math.round(bar.bottom-box.top+6):0
}
// On a phone Fit shows only once it would help: when part of the network is out of view, or the map has
// been zoomed well out from its fitted size. extent is the network's stops in map units.
export let extent:{x:number,y:number,w:number,h:number}|undefined,fitScale=0
export const setExtent=(x:typeof extent)=>extent=x
export function syncFit(){
  let away=false
  if(extent){
    const {center,w,h,scale:s}=camera,at=(x:number,y:number)=>pt((x-center.x)*s+w/2,(y-center.y)*s+h/2)
    const a=at(extent.x,extent.y),b=at(extent.x+extent.w,extent.y+extent.h)
    // Clear of the toolbar over the top of the map and the controls at its foot.
    away=a.x<-4||b.x>w+4||a.y<barCover()||b.y>h-86||!!fitScale&&s<fitScale*.6
  }
  $('zoom').classList.toggle('away',away)
}
export function home(){stopMotion();camera.center=pt(504,312);camera.scale=base;draw()}
// Fits the whole map in view; smooth when the person asked for it, instant when a map opens. A map
// opening on a phone starts closer in, as the whole network fitted to a narrow screen is too small
// to read; Fit then shows the whole of it.
export const phoneOpenZoom=1.6
export function fitMap(smooth=false,opening=false){
  setD(layout(p,v))
  draw()
  for(const ends of svg.querySelectorAll('.riverEnds'))ends.remove()
  const boxes=[...svg.querySelectorAll<SVGGraphicsElement>('#art,#terrain,#insets .insetFrame,#insets .insetSource')].map(g=>g.getBBox()).filter(b=>b.width||b.height)
  if(!boxes.length){home();return}
  const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y))
  const box={x,y,width:Math.max(...boxes.map(b=>b.x+b.width))-x,height:Math.max(...boxes.map(b=>b.y+b.height))-y}
  const center=pt(box.x+box.width/2,box.y+box.height/2)
  const fit=clamp(Math.min((camera.w-70)/(box.width+38),(camera.h-170)/(box.height+26)),.02,2.1)
  fitScale=fit
  if(smooth){flyTo(center,fit,380);return}
  stopMotion();camera.center=center;camera.scale=opening&&phone()?Math.min(fit*phoneOpenZoom,2.1):fit
  draw()
}
export function resize(){
  const old=base
  camera.w=svg.clientWidth;camera.h=svg.clientHeight
  base=Math.max(.1,Math.min((camera.w-46)/1020,(camera.h-145)/625))
  camera.scale*=base/old
  closeMenu();draw()
}
export function place(e:{clientX:number,clientY:number}){
  const r=svg.getBoundingClientRect()
  return plus(camera.center,scale(pt(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2),1/camera.scale))
}
// Camera motion. While the view moves only the map's transform changes, which costs nothing;
// the full redraw (street tiles, the grid, handles sized to the zoom) follows once it rests.
export let restTimer=0,motion=0
let tween:{c0:XY,z0:number,c1:XY,z1:number,at?:XY,t0:number,dur:number}|undefined
const minScale=()=>Math.min(.04,base*.2),maxScale=()=>base*6
const still=reducedMotion
export function camTransform(){
  const {center,w,h,scale:z}=camera
  return `translate(${w/2} ${h/2}) scale(${z}) translate(${-center.x} ${-center.y})`
}
export function moved(){
  $('cam')?.setAttribute('transform',camTransform())
  rescale(camera.scale)
  syncFit()
  clearTimeout(restTimer);restTimer=window.setTimeout(()=>draw(),160)
}
export function stopMotion(){cancelAnimationFrame(motion);motion=0;tween=undefined}
// Zooms by a factor about a point at once, keeping that point under the cursor or fingers.
export function zoomAt(factor:number,at:XY){
  const z=clamp(camera.scale*factor,minScale(),maxScale())
  camera.center=plus(at,scale(minus(camera.center,at),camera.scale/z))
  camera.scale=z
}
export function zoom(factor:number,at=camera.center){stopMotion();zoomAt(factor,at);moved()}
// Eases the view to a center and scale. With a fixed point, that point stays put on screen throughout.
export function flyTo(c1:XY,z1:number,dur=300,at?:XY){
  z1=clamp(z1,minScale(),maxScale())
  if(still()){stopMotion();camera.center=c1;camera.scale=z1;draw();return}
  cancelAnimationFrame(motion)
  const t:NonNullable<typeof tween>={c0:camera.center,z0:camera.scale,c1,z1,at,t0:performance.now(),dur}
  tween=t
  const step=(now:number)=>{
    const k=Math.min(1,(now-t.t0)/t.dur),e=1-(1-k)**3
    camera.scale=t.z0*(t.z1/t.z0)**e
    camera.center=t.at?plus(t.at,scale(minus(t.c0,t.at),t.z0/camera.scale)):plus(t.c0,scale(minus(t.c1,t.c0),e))
    if(k<1){motion=requestAnimationFrame(step);moved()}
    else{motion=0;tween=undefined;draw()}
  }
  motion=requestAnimationFrame(step)
}
// A smooth zoom step about a point. Steps in quick succession, such as wheel clicks or presses of +, add up.
export function zoomBy(factor:number,at=camera.center){
  const z=clamp((tween?tween.z1:camera.scale)*factor,minScale(),maxScale())
  flyTo(plus(at,scale(minus(camera.center,at),camera.scale/z)),z,240,at)
}
// A flicked pan keeps gliding and slows down, as a scrolled page does.
export function fling(speed:XY){
  if(still()||length(speed)<.25)return
  stopMotion()
  let last=performance.now(),v=speed
  const step=(now:number)=>{
    const dt=Math.min(32,now-last);last=now
    camera.center=minus(camera.center,scale(v,dt/camera.scale))
    v=scale(v,Math.exp(-dt/325));moved()
    motion=length(v)>.02?requestAnimationFrame(step):0
  }
  motion=requestAnimationFrame(step)
}
