// The editor's entry point: binds the late calls in hooks.ts, renders the sidebar list, the header and
// the map, installs the listeners in order and starts up. Shared state lives in state.ts.
import {presets,canEdit} from './features.ts'
import {scenery,vertices} from './scenery.ts'
import {moving,traffic} from './vehicles.ts'
import {flourish} from './flourish.ts'
import {themeFor} from './styles.ts'
import {paperArt,ornament,furniture,furnitureInfo} from './bespoke.ts'
import {ambient} from './ambient.ts'
import {layout} from './geometry.ts'
import {insetSourceHits,insetArt,artwork,grid,tileLayer,fontFaces} from './render.ts'
import {btn,sep,side,tools} from './ui.ts'
import {delay} from './whimsy.ts'
import {resolve} from './contextMenu.ts'
import {phone,coarse,reducedMotion} from './breakpoints.ts'
import {accent} from './tokens.ts'
import {getPref,setPref} from './storage.ts'
import {$,svg,inspector,navigatorPanel,toast} from './dom.ts'
import {editor,p,shape,pending,corner,showVertices,v,d,tool,sel,active,front,zoneDraft,nextBend,multi,camera,space,terrain,route,single,setD,setV} from './state.ts'
import {viewSettings} from './model.ts'
import {barCover,extent,setExtent,syncFit,fitMap,resize,restTimer,camTransform} from './camera.ts'
import {simplifying,centreHandle,installSimplify} from './simplifyPanel.ts'
import {streetAdjust,setStreetAdjust,installStreetAdjust} from './streetAdjust.ts'
import {save} from './projects.ts'
import {extendHandles,refreshBar,syncThemeColor} from './bar.ts'
import {preview,cancel} from './drawing.ts'
import {backToList,closeEditor,editRoute,editStop,editable,edit,swapPanel,editFeature,installEditors} from './editors.ts'
import {baseSettings,toggleLegend,legendSettings} from './panels.ts'
import {selectionSummary,multiOverlay} from './multiSelect.ts'
import {syncGrid} from './viewDock.ts'
import {explore} from './diorama.ts'
import {labelHandle,installInput,installInsetDrag} from './input.ts'
import {installActions,installProjectName} from './actions.ts'
import {bind} from './hooks.ts'

bind({backToList,resetPanel,mirrorCaret,legendSettings,toggleLegend,editRoute,editStop,editFeature,refreshBar,draw,selectionSummary,edit,render,cancel,closeEditor,editable,swapPanel,baseSettings})

document.head.appendChild(document.createElement("style")).textContent=fontFaces()
function resetPanel(){
  if(editor)return
  const scroll=navigatorPanel.querySelector('.scroll')?.scrollTop||0
  navigatorPanel.innerHTML=side(p,v,sel?.id||(tool==='line'?active:''),d.fallback)
  navigatorPanel.querySelector('.scroll')!.scrollTop=scroll
}
let handlesFor=''
function render(flash?:string){
  document.documentElement.classList.toggle('dark',!!p.dark)
  syncThemeColor()
  $('workspace').style.background=themeFor(p).paper
  refreshBar()
  syncGrid()
  let guide=''
  if(tool==='line'&&route())guide=nextBend?'Click to place a bend':pending?'Click to place the first stop, or drag to draw':front?'Click or drag to extend the start':'Click to add stops, or drag to draw. Shift flips the bend.'
  if(tool==='zone')guide='Click to add corners. Click the first corner to close.'
  if(shape)guide=presets[shape.kind].area?'Click to add points. Click the first point to close.':'Click to add points. Press Enter to finish.'
  if(tool==='stop')guide='Click a line or the grid to place a stop'
  if(tool==='text')guide='Click to place or edit a label'
  if(tool==='bend')guide='Click or drag a line to add a bend'
  if(tool==='landmark')guide='Click to place a landmark'
  if(tool==='erase')guide='Click an item to erase'
  if(streetAdjust)guide='Drag to move the street map. Scroll or pinch to zoom it. Hold Space to move your view.'
  // Touch screens tap rather than click and have no Shift or Enter. The guide names the tool, as the bar shows icons alone.
  if(guide&&coarse())guide=forTouch(guide)
  if(guide&&tool!=='pointer'&&tool!=='terrain'&&!streetAdjust)guide=`<span><b>${tools[tool][0]}</b> ${guide}</span>`
  // Before a route or zone has its first point, the bar shows the tool pressed and the guide offers the exit.
  const drawing=tool==='line'&&!pending||tool==='zone'&&!!zoneDraft?.points.length||!!shape||tool==='bend'
  const custom=editor?.guide?.()
  $('guide').innerHTML=custom!==undefined?custom:guide&&!drawing?guide+btn('cancel','close','Exit tool  Esc'):guide
  $('attribution').innerHTML=p.street.on&&!single()?'<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>':''
  draw(flash)
  resetPanel()
}
const forTouch=(s:string)=>s.replace(' Shift flips the bend.','').replace(' Press Enter to finish.',' Tap Finish when done.')
  .replace('Scroll or pinch','Pinch').replace(' Hold Space to move your view.','').replace(/\bClick/g,'Tap').replace(/\bclick/g,'tap')
// Zoom out, zoom in and fit, as map apps offer them; on a phone pinching replaces the first two.
$('zoom').innerHTML=btn('in','add','Zoom in  +')+btn('out','minus','Zoom out  −')+sep+btn('fit','fit','Fit map  0')
// The part of the map a fixed style can decorate, in screen units: room is clear of the floating toolbar
// (which overlays the map on a phone) and of the controls at the bottom; frame also takes in the strip
// beside those controls, down to the foot of the map or, on a phone, to the collapsed sheet.
function clearRoom(w:number,h:number){
  const box=svg.getBoundingClientRect(),top=barCover()
  const floats=[$('zoom'),$('bottom')].map(e=>e.getBoundingClientRect()).filter(r=>r.height>0)
  const above=floats.length?Math.round(Math.min(...floats.map(r=>r.top))-box.top-6):h-66
  // On a phone the controls float 10px above the collapsed sheet.
  const foot=phone()&&floats.length?Math.min(h,Math.round(Math.max(...floats.map(r=>r.bottom))-box.top+10)):h
  return {room:{x:0,y:top,w,h:Math.max(160,above-top)},frame:{x:0,y:top,w,h:Math.max(160,foot-top)}}
}
function draw(flash?:string){
  setV(viewSettings(p,v))
  setD(layout(p,v))
  const spots=[...d.stops.values()]
  setExtent(spots.length&&!single()?{x:Math.min(...spots.map(q=>q.x)),y:Math.min(...spots.map(q=>q.y)),w:0,h:0}:undefined)
  if(extent){extent.w=Math.max(...spots.map(q=>q.x))-extent.x;extent.h=Math.max(...spots.map(q=>q.y))-extent.y}
  syncFit()
  if(streetAdjust&&(!p.street.on||single()))setStreetAdjust(undefined)
  svg.classList.toggle('adjustStreet',!!streetAdjust)
  svg.dataset.tool=space?'pan':tool
  const {center,w,h,scale:z}=camera
  const bg=single()||!p.street.on?'':tileLayer(p,camera)
  const f=sel&&terrain(sel.id),theme=themeFor(p)
  // A fixed style's paper and frame ornament: the paper fills the view, the ornament keeps to the screen corner.
  const paperLayer=theme.bespoke?paperArt(theme,{x:center.x-w/2/z,y:center.y-h/2/z,w:w/z,h:h/z},'paper',z):''
  // Furniture keeps to the screen and clear of the floating controls; on a small screen it is drawn smaller.
  const info=furnitureInfo(p,false),{room,frame}=theme.bespoke?clearRoom(w,h):{room:{x:0,y:0,w,h},frame:{x:0,y:0,w,h}}
  const u=Math.max(8,Math.min(11,Math.min(w,h*1.3)/52))
  const under=theme.bespoke&&!single()?`<g transform="translate(${center.x-w/2/z} ${center.y-h/2/z}) scale(${1/z})" pointer-events="none">${furniture(theme,room,u,info,'under')}</g>`:''
  const over=theme.bespoke&&!single()?furniture(theme,room,u,info,'over'):''
  svg.dataset.style=theme.bespoke?p.style||'':''
  if(theme.bespoke?.hover)svg.style.setProperty('--hover',theme.bespoke.hover);else svg.style.removeProperty('--hover')
  clearTimeout(restTimer)
  svg.innerHTML=`<g id="cam" transform="${camTransform()}">
    ${paperLayer}${bg}${under}${!single()&&tool==='pointer'&&!simplifying?insetSourceHits(p):''}<g id="terrain">${single()?'':scenery(p,true,showVertices?sel?.id:undefined)}</g>${p.dots?grid(p,camera):''}<g id="art">${artwork(p,v,d,sel,flash,true,tool==='bend'||tool==='line',{scale:z,box:{x:center.x-w/2/z,y:center.y-h/2/z,w:w/z,h:h/z}})}</g><g id="multi" pointer-events="none">${single()?'':multiOverlay()}</g><g id="vehicles" pointer-events="none"></g><g id="insets">${!single()&&p.insets?.length?insetArt(p,v,d,scenery(p),true,z,editor?.inset??undefined,editor?.source):''}</g><g id="draft" pointer-events="none"></g><g id="handles">${f&&showVertices&&f.visible&&!f.locked&&canEdit(p,'base')?vertices(f,z,corner):''}</g></g>${theme.bespoke?ornament(theme,frame,u,p.name):''}${over}`
  if(tool==='pointer'&&!single()){
    const selected=editor?.reopen===legendSettings?'legend':sel?.id
    if(selected||multi.size)for(const el of svg.querySelectorAll<SVGElement>('[data-kind][data-id],[data-hit]')){
      const id=el.dataset.id||el.dataset.hit!
      if(id===selected||multi.has(id))el.classList.add('movable')
    }
  }
  flourish(p,d)
  traffic(p,d,z)
  ambient(moving(p)&&!single()?theme.bespoke?.ambient:undefined,room.y)
  if(sel&&!f&&!single()&&tool==='pointer'&&canEdit(p,'labels'))labelHandle(sel.id)
  const picked=sel&&!single()&&tool==='pointer'&&canEdit(p,'transit')?resolve(p,{...sel,i:0}):undefined
  const handleKey=picked?.type==='route'?picked.obj.id:''
  if(picked?.type==='route')$('handles').insertAdjacentHTML('beforeend',extendHandles(picked.obj,handleKey!==handlesFor))
  handlesFor=handleKey
  if(simplifying)$('handles').insertAdjacentHTML('beforeend',centreHandle())
  preview()
  mirrorCaret()
  if(flash&&tool==='line'&&route()&&!reducedMotion()){
    const line=svg.querySelector<SVGPathElement>(`[data-kind="route"][data-id="${active}"] path:last-child`)
    const stop=d.stops.get(flash)
    if(line&&stop){
      const weight=Number(line.getAttribute('stroke-width'))
      if(line.getAttribute('stroke-dasharray')!=='none'){
        line.animate([{strokeWidth:weight*.75},{strokeWidth:weight*1.2},{strokeWidth:weight}],{duration:310})
        return
      }
      const pathLength=line.getTotalLength()
      const overshoot=Math.min(30,pathLength*.25)
      const stretch=front?-overshoot:overshoot
      line.animate([
        {strokeDasharray:`${pathLength} ${pathLength}`,strokeDashoffset:stretch+'px',strokeWidth:weight*.75},
        {strokeDasharray:`${pathLength} ${pathLength}`,strokeDashoffset:'0px',strokeWidth:weight*1.15,offset:.65},
        {strokeDasharray:`${pathLength} ${pathLength}`,strokeDashoffset:'0px',strokeWidth:weight}
      ],{duration:235,easing:'ease-out'})
    }
  }
}
// Listeners on the same element run in the order they were added, so the modules' listeners are
// installed here in a fixed order: street map adjustment and the Simplify center take a map press first.
installEditors()
installStreetAdjust()
installSimplify()
installActions()
installInput()
$('explore').onclick=()=>explore(p,v.serviceDay)
window.addEventListener('pagehide',save)
let tileFailed=false
svg.addEventListener('error',e=>{
  if(e.target instanceof SVGImageElement&&!tileFailed){
    tileFailed=true;toast(delay('the street map is not running. Check internet access.'))
  }
},true)
resize();save();render()
if(p.features.length||p.routes.length||p.notes.length||p.zones.length)document.fonts.ready.then(()=>fitMap(false,true))
new ResizeObserver(resize).observe(svg)
// iOS Safari ignores maximum-scale, so a pinch on the header, toolbar or sheet would zoom the page itself.
// Its gesture events are stopped everywhere; the map's own pinch reads touch events, which still arrive.
for(const type of ['gesturestart','gesturechange'])document.addEventListener(type,e=>e.preventDefault(),{passive:false})
coachGestures()
// The first time the editor opens on a touch screen, a card names the map gestures once.
function coachGestures(){
  if(!coarse()||getPref('gestureHint'))return;setPref('gestureHint','seen')
  const card=document.createElement('div')
  card.id='coach';card.setAttribute('role','status')
  card.innerHTML=`<div><b>Pinch</b> to zoom and move · <b>double-tap</b> to zoom in · <b>two-finger tap</b> to zoom out${phone()?'<small>More in the project menu, under Gestures &amp; tips</small>':''}</div><button type="button" class="button">Got it</button>`
  document.body.appendChild(card)
  let timer=0
  const close=()=>{clearTimeout(timer);svg.removeEventListener('pointerdown',close);card.classList.add('leaving');setTimeout(()=>card.remove(),200)}
  card.querySelector('button')!.addEventListener('click',close)
  // Using the map is as good as saying Got it, once there has been time to read the card.
  setTimeout(()=>svg.addEventListener('pointerdown',close),1500)
  timer=window.setTimeout(close,12000)
}

installProjectName()

function mirrorCaret(){
  svg.querySelector('#textCaret')?.remove()
  const field=document.activeElement
  if(!(field instanceof HTMLInputElement)||!['name','text'].includes(field.name)||!inspector.contains(field)||!editor?.id)return
  const text=svg.querySelector<SVGTextElement>(`#art [data-kind=note][data-id="${editor.id}"] text,#art text:is([data-kind=label],[data-kind=zoneLabel])[data-id="${editor.id}"]`)
  if(!text||!text.getNumberOfChars())return
  const end=Math.min(field.selectionEnd??0,text.getNumberOfChars()),start=Math.min(field.selectionStart??end,end)
  const point=(i:number)=>i?text.getEndPositionOfChar(i-1):text.getStartPositionOfChar(0)
  const a=point(start),b=point(end),box=text.getBBox()
  text.insertAdjacentHTML('afterend',`<rect id="textCaret" pointer-events="none" transform="${text.getAttribute('transform')||''}" x="${a.x}" y="${box.y}" width="${Math.max(1.6,b.x-a.x)}" height="${box.height}" fill="${accent}" opacity="${start===end?1:.32}"/>`)
}
document.addEventListener('selectionchange',mirrorCaret)
inspector.addEventListener('focusout',()=>svg.querySelector('#textCaret')?.remove())

installInsetDrag()
// Offline use of the published site. Local development (plain http) and the single-file copy,
// which has no manifest, skip it.
if('serviceWorker' in navigator&&location.protocol==='https:'&&document.querySelector('link[rel="manifest"]'))navigator.serviceWorker.register('sw.js').catch(()=>{})
