// The Simplify network panel: its form, the preview on the map, the compression center handle,
// hold-to-compare and Apply.
import {SimplifyRun,presets as simplifyPresets,presetOf,runsOff,type SimplifySettings,type RunStats,type Lines} from './pipeline.ts'
import {slider} from './baseUI.ts'
import {type Project,type XY} from './model.ts'
import {coord} from './geometry.ts'
import type {Camera} from './render.ts'
import {icon} from './ui.ts'
import {accent} from './tokens.ts'
import {$,svg,inspector,toast} from './dom.ts'
import {p,camera,setP} from './state.ts'
import {fitMap,place} from './camera.ts'
import {checkpoint,changed} from './projects.ts'
import {closeEditor,editable,inspect} from './editors.ts'
import {styleSettings} from './panels.ts'
import {render} from './hooks.ts'

// Whole-network simplification in the sidebar. Every change reruns the steps
// from the map as it was when the panel opened and shows the result on the map.
// Apply keeps the result as one undo step; closing any other way puts the
// original back.
type Simplifying={source:Project,run:SimplifyRun,settings:SimplifySettings,camera:Camera,
  stats?:RunStats,handle?:{at:XY,ring:XY[]},timer:number,frame:number,slow:boolean,busy:boolean,
  comparing?:Camera,drag?:{at:XY,carry:(q:XY)=>XY},dragged?:boolean}
export let simplifying:Simplifying|undefined
const sliderKeys=['detail','outskirts','core','gaps','runs'] as const
export function simplifyPanel(){
  // Reopening starts again from the original map, not from the preview.
  if(simplifying)closeEditor()
  if(!editable('transit')||!p.routes.length)return
  const state:Simplifying={source:p,run:new SimplifyRun(p),settings:{...simplifyPresets.geographic,detail:100,thin:false,close:false},camera:{...camera},timer:0,frame:0,slow:true,busy:false}
  inspect('Simplify network',simplifyBody(state.settings),{submit:'Apply',back:styleSettings,
    apply:(_,t)=>{
      if(t.name==='preset'){Object.assign(state.settings,simplifyPresets[t.value]);state.slow=true}
      else readSimplify(state)
      if(t.name==='lines')state.slow=true
      syncSimplify(state)
      refreshSimplify(state,t.type!=='range',t.name==='preset'||t.name==='lines')
    },
    commit:()=>applySimplify(state),
    discard:()=>{
      clearTimeout(state.timer);cancelAnimationFrame(state.frame)
      if(simplifying===state)simplifying=undefined
      setP(state.source);Object.assign(camera,state.camera)
    },
    guide:()=>simplifyGuide(state)})
  simplifying=state
  syncSimplify(state)
}
function simplifyBody(s:SimplifySettings){
  const choices=(name:string,list:[string,string][])=>`<div class="segmented" role="radiogroup" aria-label="${name==='preset'?'Start from':'Lines'}">${list.map(([value,label])=>
    `<label><input type="radio" name="${name}" value="${value}">${label}</label>`).join('')}</div>`
  const head=(n:number,title:string,id:string)=>`<div class="stepHead"><span>${n}</span><h3>${title}</h3><em id="${id}"></em></div>`
  return `<p class="caption">Start from</p>${choices('preset',[['geographic','Geographic'],['tidy','Tidy'],['diagram','Diagram'],['poster','Poster']])}
    <hr>${head(1,'Stops','simplifyStops')}
    ${slider('Stop detail','detail',s.detail)}
    <label class="checkline"><input type="checkbox" name="thin">Remove shape points that barely change the line</label>
    <hr>${head(2,'Compress space','simplifyArea')}
    ${slider('Compress outskirts','outskirts',s.outskirts)}
    ${slider('Core size','core',s.core)}
    <p class="hint">The core keeps its size and space shrinks further out. Drag ◎ on the map to move the center.</p>
    <button type="button" class="link" data-act="simplify-centre">${icon('locate',15)}Center on the busiest stops</button>
    ${slider('Even out empty gaps','gaps',s.gaps)}
    <p class="hint">Shrinks empty bands between corridors and keeps horizontal and vertical lines straight.</p>
    ${slider('Longest run','runs',s.runs,runsOff,2,'×')}
    <p class="hint">Shortens runs out to outlying places to this many typical stop gaps. Runs inside loops stay.</p>
    <hr>${head(3,'Lines','simplifyLines')}
    ${choices('lines',[['geo','Geographic'],['straight','45° lines'],['grid','Grid']])}
    <label class="checkline"><input type="checkbox" name="close">Close empty rows and columns</label>
    <p class="hint">45° lines keep each stop near its place; Grid routes every line through a coarse grid for a diagram look. Compressed or straightened maps turn the street map off, as it no longer lines up.</p>
    <button type="button" class="button outline compare" data-compare>${icon('eye',16)}Hold to compare with the original</button>`
}
function readSimplify(state:Simplifying){
  const s=state.settings,field=(name:string)=>inspector.querySelector<HTMLInputElement>(`[name="${name}"]`)!
  for(const k of sliderKeys)s[k]=Number(field(k).value)
  s.thin=field('thin').checked;s.close=field('close').checked
  s.lines=(inspector.querySelector<HTMLInputElement>('[name="lines"]:checked')?.value||'straight') as Lines
}
// Put the settings into the form: sliders, outputs, checks and both choice rows.
function originalMap(s:SimplifySettings){
  return s.detail===100&&!s.thin&&!s.outskirts&&!s.gaps&&s.runs>=runsOff&&s.lines==='geo'
}
function syncSimplify(state:Simplifying){
  const s=state.settings,preset=presetOf(s)||''
  const original=originalMap(s)
  for(const button of inspector.querySelectorAll<HTMLButtonElement>('[data-compare],button[type=submit]'))button.disabled=original
  for(const k of sliderKeys){
    const input=inspector.querySelector<HTMLInputElement>(`[name="${k}"]`)!
    input.value=String(s[k])
    input.parentElement!.querySelector('output')!.textContent=k==='runs'?(s.runs>=runsOff?'Off':s.runs+'×'):s[k]+'%'
  }
  inspector.querySelector<HTMLInputElement>('[name="thin"]')!.checked=s.thin
  const close=inspector.querySelector<HTMLInputElement>('[name="close"]')!
  close.checked=s.close;close.disabled=s.lines==='geo'
  close.parentElement!.classList.toggle('off',s.lines==='geo')
  inspector.querySelector<HTMLInputElement>('[name="core"]')!.disabled=!s.outskirts
  inspector.querySelector<HTMLButtonElement>('[data-act="simplify-centre"]')!.disabled=!s.outskirts
  for(const input of inspector.querySelectorAll<HTMLInputElement>('.segmented input')){
    input.checked=input.value===(input.name==='preset'?preset:s.lines)
    input.parentElement!.classList.toggle('on',input.checked)
  }
}
// Show the result for the current settings. A layout that took long last time
// waits until the slider is let go; until then the stops show where the
// compression puts them, at the scale the layout will use.
export function refreshSimplify(state:Simplifying,full:boolean,refit=false){
  // Slider and handle moves wait for the next frame, so a slow redraw shows only the latest value.
  cancelAnimationFrame(state.frame)
  if(originalMap(state.settings)){
    clearTimeout(state.timer)
    state.busy=false;state.stats=undefined;state.handle=undefined;state.comparing=undefined
    setP(state.source);Object.assign(camera,state.camera)
    for(const id of ['simplifyStops','simplifyArea','simplifyLines'])$(id).textContent=''
    render()
    return
  }
  if(!full){state.frame=requestAnimationFrame(()=>updateSimplify(state,false,false));return}
  updateSimplify(state,true,refit)
}
function updateSimplify(state:Simplifying,full:boolean,refit:boolean){
  clearTimeout(state.timer)
  if(simplifying&&simplifying!==state)return
  const ready=state.run.ready(state.settings)
  if(ready||!state.slow){showSimplify(state,full||!state.slow||ready,refit);return}
  showSimplify(state,false,refit)
  if(!full)return
  state.busy=true;render()
  state.timer=window.setTimeout(()=>{state.busy=false;showSimplify(state,true,refit)},30)
}
function showSimplify(state:Simplifying,lines:boolean,refit:boolean){
  if(simplifying!==state)return
  const {project,stats}=state.run.run(state.settings,lines)
  if(lines&&state.settings.lines!=='geo')state.slow=stats.ms>120
  state.stats=stats
  state.handle={at:state.run.centreOnMap(),ring:state.run.coreOnMap()}
  if(state.comparing)return
  setP(project)
  render()
  if(refit)fitMap()
  simplifyStats(state)
}
function simplifyStats(state:Simplifying){
  const st=state.stats,set=(id:string,text:string)=>{const el=document.getElementById(id);if(el)el.textContent=text}
  if(!st)return
  set('simplifyStops',`${st.kept} of ${st.total} kept`)
  set('simplifyArea',st.area<-.005?`area −${Math.round(-st.area*100)}%`:'')
  set('simplifyLines',state.busy||st.partial&&state.settings.lines!=='geo'?'laying out…':state.settings.lines==='geo'?'':
    `${Math.round(st.ms)} ms`+(st.failed?` · ${st.failed} not on grid`:''))
}
function simplifyGuide(state:Simplifying){
  if(state.comparing)return '<b>Showing the original map</b><span class="muted">Release to return to the preview</span>'
  const st=state.stats
  if(!st)return ''
  const area=st.area<-.005?` · space −${Math.round(-st.area*100)}%`:''
  return `<b>Preview</b><span class="muted">${st.kept} of ${st.total} stops${area}</span>${state.busy?'<span>Laying out lines…</span>':''}<span class="muted">Hold C to compare</span>`
}
// The compression center on the map, with the edge of the core drawn around it.
export function centreHandle(){
  const st=simplifying
  if(!st?.handle||st.comparing||st.settings.outskirts<=0)return ''
  const at=st.drag?.at||st.handle.at,z=camera.scale
  return `<path d="M${st.handle.ring.map(coord).join('L')}Z" fill="none" stroke="${accent}" stroke-width="${1.6/z}" stroke-dasharray="${6/z} ${6/z}" opacity=".65" pointer-events="none"/>
    <g data-kind="simplifyCentre" transform="translate(${coord(at)}) scale(${1/z})" style="cursor:move" role="button" aria-label="Compression center"><title>Drag to move the compression center</title>
    <circle r="18" fill="transparent"/><circle r="11" fill="white" stroke="${accent}" stroke-width="3"/><circle r="3.5" fill="${accent}"/></g>`
}
export function compare(on:boolean){
  const st=simplifying
  if(!st||originalMap(st.settings)||!!st.comparing===on)return
  if(on){st.comparing={...camera};setP(st.source);render();fitMap();return}
  Object.assign(camera,st.comparing);st.comparing=undefined
  setP(st.run.run(st.settings,!st.stats?.partial).project)
  render()
}
function applySimplify(state:Simplifying){
  if(originalMap(state.settings))return
  const {project,stats}=state.run.run(state.settings,true)
  setP(state.source);checkpoint();setP(project)
  changed();fitMap()
  const s=state.settings,squeezed=s.outskirts||s.gaps||s.runs<runsOff
  toast(`Kept ${stats.kept} of ${stats.total} stops`+(squeezed?' · space compressed':'')+(s.lines==='straight'?' · lines straightened':s.lines==='grid'?' · schematic layout':''))
}
// Its listeners on the sidebar and the map, installed by app.ts in order with the map's own.
export function installSimplify(){
  inspector.addEventListener('change',e=>{
    const t=e.target as HTMLInputElement
    if(simplifying&&t.type==='range')refreshSimplify(simplifying,true)
  })
  inspector.addEventListener('pointerdown',e=>{if((e.target as HTMLElement).closest('[data-compare]'))compare(true)})
  for(const type of ['pointerup','pointerleave','pointercancel'])inspector.addEventListener(type,e=>{if((e.target as HTMLElement).closest?.('[data-compare]'))compare(false)})
  // Dragging the compression center. These run before the map's own handlers.
  svg.addEventListener('pointerdown',e=>{
    const st=simplifying
    if(!st||e.button!==0||!(e.target as Element).closest?.('[data-kind="simplifyCentre"]'))return
    e.stopImmediatePropagation();e.preventDefault()
    svg.setPointerCapture(e.pointerId)
    st.drag={at:place(e),carry:st.run.fromMap()}
  },{capture:true})
  svg.addEventListener('pointermove',e=>{
    const st=simplifying
    if(!st?.drag)return
    e.stopImmediatePropagation()
    st.drag.at=place(e);st.dragged=true
    st.run.centre=st.drag.carry(st.drag.at)
    refreshSimplify(st,false)
  },{capture:true})
  svg.addEventListener('pointerup',e=>{
    const st=simplifying
    if(!st?.drag)return
    e.stopImmediatePropagation()
    st.drag=undefined
    if(st.dragged){st.dragged=false;refreshSimplify(st,true)}
  },{capture:true})
}
