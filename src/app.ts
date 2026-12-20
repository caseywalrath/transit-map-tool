import {presets,canEdit,minimum,harborScenery,type Kind,type Feature,type Group} from './features.ts'
import {scenery,vertices} from './scenery.ts'
import {moving,traffic,poke} from './vehicles.ts'
import {flourish} from './flourish.ts'
import {gridName,gridNames,gridIndex,gridSizes,themeFor,chooseStyle} from './styles.ts'
import {paperArt,ornament,furniture,furnitureInfo} from './bespoke.ts'
import {ambient,styleTransition,typeOut} from './ambient.ts'
import {runsOn,type ServiceDay,setService,pt,scale,plus,minus,mean,length,clamp,sample,corridorDemo,blank,anchorFor,codeFrom,type Settings,type Note,type XY,type Inset} from './model.ts'
import {layout,snap} from './geometry.ts'
import {resizeInset,resizeInsetSource,zoomInset} from './insets.ts'
import {insetSourceHits,insetArt,artwork,grid,tileLayer,fontFaces,badgeOffset} from './render.ts'
import {icon,btn,sep,side,tools,type Tool} from './ui.ts'
import {stopName,rerollRoute,delay} from './whimsy.ts'
import {contextMenu,resolve,type Draft,type MenuTarget} from './contextMenu.ts'
import {narrow,phone,coarse,reducedMotion} from './breakpoints.ts'
import {accent} from './tokens.ts'
import {getPref,setPref} from './storage.ts'
import {$,svg,dialog,menu,inspector,navigatorPanel,drawn,mac,bendKey,toast,val} from './dom.ts'
import {type Target,drag,setDrag,editor,prefix,p,shape,pending,corner,showVertices,defaultView,v,d,tool,sel,active,front,zoneDraft,nextBend,multi,undo,redo,camera,space,ctx,last,menuAt,pressTimer,terrain,route,stop,chosenZone,single,setTyping,setRolling,setP,setCorner,setShowVertices,setDeferredPoints,setV,setD,setTool,setSel,setBendRoute,setNextBend,setSpace,setCtx,setLast,setMenuAt,setPressTimer,setLastRouteView} from './state.ts'
import {hushed,setDrawer} from './sheet.ts'
import {base,barCover,extent,setExtent,syncFit,home,fitMap,resize,place,restTimer,camTransform,moved,stopMotion,zoomAt,zoom,flyTo,zoomBy,fling} from './camera.ts'
import {simplifying,simplifyPanel,refreshSimplify,centreHandle,compare,installSimplify} from './simplifyPanel.ts'
import {streetAdjust,setStreetAdjust,startStreetAdjust,endStreetAdjust,syncStreetFields,zoomStreet,installStreetAdjust} from './streetAdjust.ts'
import {modal,showHelp} from './modal.ts'
import {exportDialog} from './exportDialog.ts'
import {save,checkpoint,changed,historyChange,openProject,downloadProject,saveCopy,openList,filePrompt} from './projects.ts'
import {closeMenu,dismissMenu,asSheet,setHeldOpen,projectMenu,hideTip} from './menus.ts'
import {barMenu,extendHandles,refreshBar,syncThemeColor} from './bar.ts'
import {touchInput,setTouchInput,reach,gridPoint,preview,cancel,finish,extend,use,segmentAt,placeStop,previewStroke,commitStroke,insertBend,addStopOnRoute} from './drawing.ts'
import {closeEditor,backToList,inspect,editRoute,syncCodeLink,editStop,editNote,copyLabel,editable,owner,edit,remove,duplicate,swapPanel,editFeature,setRange,dropVertex,syncCorner,refresh,runStraighten,toggleSwap,toggleTransfer,reorder,installEditors} from './editors.ts'
import {changeView,setting,selectedMode,setSelectedMode,modeSettings,styleSettings,baseSettings,insetSettings,newFeature,changeGroup,legendHome,toggleLegend,legendSettings} from './panels.ts'
import {selectable,picked,selectionSummary,toggleMulti,afterMulti,openMulti,arrange,mergeStops,deleteSelection,collectGroup,selectArea,multiOverlay} from './multiSelect.ts'
import {bind} from './hooks.ts'

bind({mirrorCaret,legendSettings,toggleLegend,editRoute,editStop,editFeature,refreshBar,draw,selectionSummary,edit,render,cancel,closeEditor,editable,inspect,swapPanel,styleSettings,baseSettings})

document.head.appendChild(document.createElement("style")).textContent=fontFaces()
const availableConnections=new Set<string>()
function resetPanel(){
  if(editor)return
  const scroll=navigatorPanel.querySelector('.scroll')?.scrollTop||0
  navigatorPanel.innerHTML=side(p,v,sel?.id||(tool==='line'?active:''),availableConnections)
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
$('zoom').innerHTML=btn('out','minus','Zoom out  −')+btn('in','add','Zoom in  +')+sep+btn('fit','fit','Fit map  0')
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
  availableConnections.clear()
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
    ${paperLayer}${bg}${under}${!single()&&tool==='pointer'&&!simplifying?insetSourceHits(p):''}<g id="terrain">${single()?'':scenery(p,true,showVertices?sel?.id:undefined)}</g>${p.dots?grid(p,camera):''}<g id="art">${artwork(p,v,d,sel,flash,true,tool==='bend'||tool==='line',availableConnections)}</g><g id="multi" pointer-events="none">${single()?'':multiOverlay()}</g><g id="vehicles" pointer-events="none"></g><g id="insets">${!single()&&p.insets?.length?insetArt(p,v,d,scenery(p),true,z,editor?.inset??undefined,editor?.source):''}</g><g id="draft" pointer-events="none"></g><g id="handles">${f&&showVertices&&f.visible&&!f.locked&&canEdit(p,'base')?vertices(f,z,corner):''}</g></g>${theme.bespoke?ornament(theme,frame,u,p.name):''}${over}`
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
installEditors()
function viewControls(id:string){
  return `<div class="view-head"><strong>Grid &amp; drawing</strong></div>
    <label for="${id}">Grid size <output for="${id}" data-grid-name></output></label>
    <input id="${id}" data-grid-size type="range" min="0" max="${gridSizes.length-1}" step="1">
    <div class="ticks" aria-hidden="true">${gridNames.map(()=>'<i></i>').join('')}</div>
    <div class="grid-ends" aria-hidden="true"><span>${gridNames[0]}</span><span>${gridNames.at(-1)}</span></div>`+
    setting('dots','grid','Show grid',p.dots)+setting('snap','magnet','Snap to grid',p.snap)+setting('angles','angles','Draw lines at 45°',!!p.angles)
}
// Keep the lower-right controls mounted during redraws so a drag keeps its pointer and focus.
$('bottom').innerHTML=`<div id="viewDock" class="float">
    <button id="viewButton" class="view-btn" data-act="view" aria-label="Grid &amp; drawing" aria-controls="viewPanel" aria-expanded="false">
      ${icon('sliders',17)}<span>Grid &amp; drawing</span>${icon('up',15)}
    </button>
    <div id="viewPanel" class="float" role="group" aria-label="Grid &amp; drawing" hidden>
      <div class="view-body">${viewControls('gridSize')}</div>
    </div>
  </div>${btn('help','help',coarse()?'Gestures':'Keyboard shortcuts  ?','float help','',20)}`
const viewDock=$('viewDock'),viewButton=$('viewButton'),viewPanel=$('viewPanel')
function syncGrid(){
  const name=gridName(p.grid)
  for(const field of document.querySelectorAll<HTMLInputElement>('[data-grid-size]')){
    field.value=String(gridIndex(p.grid))
    field.setAttribute('aria-valuetext',name)
  }
  for(const label of document.querySelectorAll('[data-grid-name]'))if(label.textContent!==name)label.textContent=name
  const states={dots:p.dots,snap:p.snap,labels:p.labels,codes:p.codes,vehicles:moving(p),street:p.street.on,legend:!!p.legend?.on,angles:!!p.angles}
  for(const [key,on] of Object.entries(states)){
    for(const button of document.querySelectorAll(`.switch[data-act="${key}"]`))button.setAttribute('aria-checked',String(on))
  }
}
function showViewPanel(open:boolean){
  viewPanel.hidden=!open
  viewButton.setAttribute('aria-expanded',String(open))
  if(open){
    setDrawer(false)
    $('gridSize').focus({preventScroll:true})
  }
}
installStreetAdjust()
installSimplify()
// A setting's whole row flips its switch, as in system settings, not only the small switch itself.
document.addEventListener('click',e=>{
  const at=e.target as HTMLElement
  if(at.closest('button,a,input,select,textarea,label,summary'))return
  const row=at.closest('.setting,.layerRow'),toggles=row?.querySelectorAll<HTMLButtonElement>('.switch')
  if(toggles?.length===1)toggles[0].click()
})
document.addEventListener('pointerdown',e=>{
  hideTip()
  if(!menu.contains(e.target as Node))closeMenu()
  if(!viewDock.contains(e.target as Node)&&!viewPanel.hidden)showViewPanel(false)
})
document.addEventListener('focusin',e=>{
  if(!viewDock.contains(e.target as Node)&&!viewPanel.hidden)showViewPanel(false)
})
document.addEventListener('click',e=>{
  const el=(e.target as HTMLElement).closest<HTMLElement>('[data-act]')
  if(!el)return
  const act=el.dataset.act!,id=el.closest<HTMLElement>('[data-id]')?.dataset.id||''
  const r=route(id),z=chosenZone(id)
  setLast(ctx)
  closeMenu()
  // Choosing the tool in use again puts it down and goes back to Select, as a phone has no Select button.
  if(act.startsWith('tool-')){const t=act.slice(5) as Tool;use(t===tool&&t!=='pointer'?'pointer':t);return}
  if(act.startsWith('ctx-')){contextAction(act,el,e.detail===0);return}
  if(['load','import'].includes(act))dialog.close()
  switch(act){
    case 'back':backToList();break
    case 'dismiss':dialog.close();break
    case 'sidebar':setDrawer(!drawn());break
    case 'open-settings':if(editor?.id===id)setDrawer(true);else edit(id);break
    case 'project':
      if(el.id==='projectTitle'&&e.detail===2)focusProjectName()
      else projectMenu(el)
      break
    case 'save-copy':saveCopy();break
    case 'bar-more':barMenu(el,id);break
    case 'deselect':
      if(editor)backToList()
      else{setSel(undefined);setCorner(-1);multi.clear();render()}
      break
    case 'reroll':{
      const field=inspector.querySelector<HTMLInputElement>('input[name=name]')
      if(!field)break
      const fd=new FormData(inspector),k=editor?.id?route(editor.id):pending
      field.value=k?rerollRoute(p,val(fd,'color'),val(fd,'mode'),field.value,k.id):stopName(p)
      setRolling(true);field.dispatchEvent(new Event('input',{bubbles:true}));setRolling(false)
      setTyping(undefined)
      break
    }
    case 'code-link':{
      const k=route(id)||pending
      if(!k)break
      if(!pending)checkpoint()
      k.autoCode=!k.autoCode
      if(k.autoCode){
        k.code=codeFrom(k.name)||k.code
        inspector.querySelector<HTMLInputElement>('input[name=code]')!.value=k.code
      }
      syncCodeLink(k)
      inspector.querySelector<HTMLElement>('.codeLink')?.focus({preventScroll:true})
      if(pending)render();else changed()
      break
    }
    case 'stop-label':{
      const s=stop(id)
      if(s){checkpoint();s.hidden=!s.hidden;if(!s.hidden)p.labels=true;refresh(id);changed()}
      break
    }
    case 'note-name':{
      const n=p.notes.find(k=>k.id===id)
      if(n){checkpoint();n.hidden=!n.hidden;refresh(id);changed()}
      break
    }
    case 'json':downloadProject();break
    case 'export':exportDialog();break
    case 'open':openList();break
    case 'load':openProject(JSON.parse(localStorage.getItem(prefix+id)!));break
    case 'sample':save();openProject(sample(),false);break
    case 'corridor':save();openProject(corridorDemo());break
    // A phone starts new maps on the Large grid, whose points are far enough apart to place with a finger.
    case 'new':save();openProject({...blank('Untitled map'),grid:phone()?36:24});focusProjectName();break
    case 'rename':focusProjectName();break
    case 'gtfs':case 'import':filePrompt(act==='gtfs');break
    case 'simplify':simplifyPanel();break
    case 'simplify-centre':if(simplifying){simplifying.run.resetCentre();refreshSimplify(simplifying,true)}break
    case 'clear':modal('Clear map?','<p>Remove all routes, stops, zones, labels and basemap features from this project?</p>','Clear map',()=>{
      checkpoint();cancel();setV(defaultView());setLastRouteView(undefined);setP({...blank(p.name),id:p.id,grid:p.grid,snap:p.snap,dots:p.dots,style:p.style,dark:p.dark,mods:p.mods,savedMods:p.savedMods,modeHierarchy:p.modeHierarchy,modeStyles:p.modeStyles,vehicles:p.vehicles});changed();home()
    });break
    case 'undo':historyChange(true);break
    case 'redo':historyChange(false);break
    case 'network':if(single())changeView();break
    case 'single':if(!single())changeView();break
    case 'isolate':changeView(id);break
    case 'flip-direction':
      v.flipped=!v.flipped
      render();fitMap()
      navigatorPanel.querySelector<HTMLButtonElement>('[data-act="flip-direction"]')?.focus({preventScroll:true})
      break
    case 'connections':v.connections=!v.connections;render();fitMap();break
    case 'reset-scale':v.sx=v.sy=1;render();fitMap();break
    case 'show-stop':setSel({kind:'stop',id});draw(id);flyTo(d.stops.get(id)!,Math.max(base,camera.scale),360);setDrawer(false);break
    case 'route-edit':case 'zone-edit':case 'route-more':case 'zone-more':
      if(act==='route-edit'&&multi.size>1){multi.clear()}
      edit(id);break
    case 'route-eye':case 'zone-eye':{
      const q=r||z
      if(q){checkpoint();q.visible=!q.visible;changed()}break
    }
    case 'reset-label':{
      const s=stop(id)
      if(s){checkpoint();s.label=pt(0,-23);s.auto=true;delete s.anchor;changed()}
      break
    }
    case 'from-stop':{const k=route(el.dataset.rid)!;extend(k,k.stops[0]===id&&k.stops.length>1);break}
    case 'extend':case 'prepend':if(r)extend(r,act==='prepend');break
    case 'vertices':cancel();setSel({id,kind:'zone'});render();break
    case 'duplicate':duplicate(id);break
    case 'copy-label':copyLabel(id);break
    case 'next-bend':setNextBend(!nextBend);render();break
    case 'bend-route':use('bend');setBendRoute(id);setSel({id,kind:'route'});render();break
    case 'make-bend':case 'make-stop':{
      const s=stop(id)!
      checkpoint();s.bend=act==='make-bend'
      if(!s.bend&&['Bend','_bend'].includes(s.name))s.name=stopName(p)
      editStop(s);changed();break
    }
    case 'add-inset':{
      checkpoint()
      const list=p.insets??=[]
      list.push({center:{...camera.center},frame:plus(camera.center,pt(75,-92)),width:260,height:184,zoom:2,visible:true})
      insetSettings(list.length-1);changed();break
    }
    case 'edit-inset':insetSettings(Number(el.dataset.index));break
    case 'drop-inset':checkpoint();p.insets!.splice(Number(el.dataset.index),1);baseSettings();changed();break
    case 'center-inset':checkpoint();p.insets![Number(el.dataset.index)].center={...camera.center};changed();break
    case 'basemap':baseSettings();break
    case 'terrain-snap':shape!.snap=!shape!.snap;render();break
    case 'terrain':newFeature(el.dataset.kind as Kind);break
    case 'layer-eye':case 'layer-lock':
      changeGroup(el.closest<HTMLElement>('[data-layer]')!.dataset.layer as Group,act==='layer-lock');break
    case 'feature-edit':editFeature(terrain(id)!);break
    case 'feature-lock':case 'feature-eye':{
      const f=terrain(id)!
      checkpoint()
      if(act==='feature-lock')f.locked=!f.locked
      else{f.visible=!f.visible;if(f.visible)p.scenery=true}
      swapPanel(baseSettings);changed();break
    }
    case 'raise':case 'lower':case 'reverse':{
      const f=terrain(id)!
      checkpoint()
      if(act==='reverse'){
        f.points.reverse()
        f.position=100-f.position
      }else{
        const i=p.features.indexOf(f)
        p.features.splice(i,1);p.features.splice(i+(act==='raise'?-1:1),0,f)
      }
      editFeature(f);break
    }
    case 'show-vertices':
      setShowVertices(!showVertices);setCorner(-1);el.setAttribute('aria-checked',String(showVertices));draw();break
    case 'drop-point':dropVertex(terrain(id)!);break
    case 'add-harbor':checkpoint();p.features=harborScenery();p.scenery=true;swapPanel(baseSettings);changed();break
    case 'vehicles':checkpoint();p.vehicles=!moving(p);changed();break
    case 'dark':case 'reset-style':
      checkpoint()
      // An older project could set the editor theme separately.
      if(act==='dark'){p.dark=!p.dark;delete (p as {darkUI?:boolean}).darkUI}
      else {delete p.mods;delete p.badgeScale;delete p.badgeDensity}
      swapPanel(styleSettings);changed();break
    case 'styles':styleSettings();break
    case 'mode-styles':setSelectedMode('Bus');modeSettings();break
    case 'edit-mode':{
      const mode=el.closest<HTMLElement>('[data-mode]')!.dataset.mode!
      setSelectedMode(mode===selectedMode?'':mode)
      swapPanel(modeSettings)
      const card=inspector.querySelector<HTMLElement>(`[data-mode="${mode}"]`)!
      card.querySelector('button')!.focus({preventScroll:true})
      card.scrollIntoView({block:'nearest'})
      break
    }
    case 'hierarchy':
      checkpoint();p.modeHierarchy=p.modeHierarchy===false
      swapPanel(modeSettings);changed();break
    case 'reset-mode':
      if(p.modeStyles?.[selectedMode]){
        checkpoint();delete p.modeStyles[selectedMode];swapPanel(modeSettings);changed()
      }
      break
    case 'style':{
      const key=el.dataset.style!
      if((p.style||'harbor')!==key){
        checkpoint();chooseStyle(p,key)
        swapPanel(styleSettings)
        changed()
        const b=themeFor(p).bespoke
        styleTransition(svg,b?.transition||'fade')
        if(b?.texture==='pixels')typeOut(svg)
      }
      break
    }
    case 'remove':remove(id);break
    case 'cancel':cancel();render();break
    case 'finish':finish();break
    case 'in':zoomBy(1.4);break
    case 'out':zoomBy(1/1.4);break
    case 'fit':fitMap(true);break
    case 'view':showViewPanel(viewPanel.hidden);break
    case 'snap':case 'dots':case 'labels':case 'scenery':case 'codes':
      checkpoint();p[act]=!p[act];changed();break
    case 'street':
      checkpoint();p.street.on=!p.street.on
      if(editor?.reopen===baseSettings){
        swapPanel(baseSettings)
        inspector.querySelector('.streetFields')?.scrollIntoView({block:'nearest'})
      }
      changed();break
    case 'street-home':home();break
    case 'street-adjust':startStreetAdjust();break
    case 'street-done':endStreetAdjust();break
    case 'street-revert':
      if(streetAdjust){checkpoint();Object.assign(p.street,streetAdjust.from);syncStreetFields();changed()}
      break
    case 'help':showHelp();break
    case 'legend':toggleLegend();break
    case 'legend-home':if(p.legend){checkpoint();Object.assign(p.legend,legendHome());changed()}break
    case 'angles':checkpoint();p.angles=!p.angles;if(!p.angles)delete p.angles;changed();break
    case 'straighten':if(r)runStraighten(r);break
    case 'link-transfer':case 'unlink-transfer':if(stop(id)&&el.dataset.to)toggleTransfer(id,el.dataset.to);break
    case 'multi-align-h':case 'multi-align-v':case 'multi-distribute':arrange(act);break
    case 'multi-merge':mergeStops(picked().stops.filter(s=>!s.bend));break
    case 'multi-delete':deleteSelection();break
    case 'multi-show':case 'multi-hide':{
      const g=picked();checkpoint();g.routes.forEach(k=>k.visible=act==='multi-show');changed();break
    }
    case 'multi-lock':case 'multi-hide-shapes':{
      const g=picked();checkpoint()
      g.features.forEach(f=>act==='multi-lock'?f.locked=true:f.visible=false)
      for(const f of g.features)multi.delete(f.id)
      changed();if(multi.size>1)swapPanel(openMulti);else afterMulti()
      break
    }
  }
})
document.addEventListener('input',e=>{
  const t=e.target as HTMLInputElement
  if(t.dataset.connection){
    const options=v.connectionOptions??=new Map()
    const prefs=options.get(v.routeId)??{hidden:new Set<string>(),labels:new Set<string>()}
    options.set(v.routeId,prefs)
    const id=t.dataset.connection
    if(t.name==='showConnection'){
      if(t.checked)prefs.hidden.delete(id)
      else prefs.hidden.add(id)
      t.closest('.connectionRow')!.querySelector<HTMLInputElement>('[name="labelConnection"]')!.disabled=!t.checked
    }else if(t.checked)prefs.labels.add(id)
    else prefs.labels.delete(id)
    fitMap()
    return
  }
  if(t.dataset.service){
    const r=route(t.dataset.service)!,s=stop(t.dataset.stop!)!
    const insert=!r.stops.includes(s.id)?segmentAt(s,r.id):undefined
    if(!insert&&!r.stops.includes(s.id))return
    checkpoint()
    if(insert)r.stops.splice(insert.index,0,s.id)
    setService(r,s.id,t.checked)
    changed(s.id)
  }
  if(t.dataset.swap&&inspector.dataset.id){toggleSwap(inspector.dataset.id,t.dataset.swap);return}
  if(t.hasAttribute('data-grid-size')){
    if(!t.dataset.adjusting){checkpoint();t.dataset.adjusting='true'}
    p.grid=gridSizes[Number(t.value)];changed()
  }
  if(t.id==='serviceDay'){
    v.serviceDay=(t.value||undefined) as ServiceDay|undefined
    const matches=p.routes.filter(r=>runsOn(r,v.serviceDay))
    if(single()&&!matches.some(r=>r.id===v.routeId)){
      if(matches.length)changeView(matches[0].id)
      else changeView()
    }else{
      const selected=sel&&(route(sel.id)||chosenZone(sel.id))
      if(selected&&!runsOn(selected,v.serviceDay))setSel(undefined)
      for(const id of multi){
        const item=route(id)||chosenZone(id)
        if(item&&!runsOn(item,v.serviceDay))multi.delete(id)
      }
      render()
    }
    $('serviceDay')?.focus({preventScroll:true})
  }
  if(t.id==='pickRoute')changeView(t.value)
  if(t.name==='layout'&&t.type==='radio'){
    v.layout=t.value as Settings['layout']
    fitMap();resetPanel()
    navigatorPanel.querySelector<HTMLInputElement>('input[name="layout"]:checked')?.focus({preventScroll:true})
  }
  if(t.id==='sx'||t.id==='sy'){
    const prev=v[t.id]
    v[t.id]=Number(t.value)/100
    camera.center[t.id==='sx'?'x':'y']*=v[t.id]/prev
    $(t.id+'Out').textContent=t.value+'%';draw()
  }
})
document.addEventListener('change',e=>{delete (e.target as HTMLElement).dataset.adjusting;setTyping(undefined)})
function labelObject(id:string){
  return stop(id)||chosenZone(id)||p.notes.find(n=>n.id===id)
}
function labelHandle(id:string){
  const label=svg.querySelector<SVGGraphicsElement>(`#art :is([data-kind=label],[data-kind=zoneLabel],[data-kind=note])[data-id="${id}"]`)
  if(!label)return
  const box=label.getBBox(),unit=1/camera.scale
  const pad=4*unit,left=box.x-pad,top=box.y-pad,w=box.width+2*pad,h=box.height+2*pad
  const x=box.x+box.width/2< -1?left:left+w,y=top+h
  const size=Number((label.getAttribute('font-size')||labelObject(id)?.size||14))
  $('handles').innerHTML=`<g transform="${label.getAttribute('transform')}">
    <rect x="${left}" y="${top}" width="${w}" height="${h}" rx="${3*unit}" fill="none" stroke="${accent}" stroke-width="${unit}" pointer-events="none"/>
    <g data-kind="size" data-id="${id}" data-i="${size}" transform="translate(${x} ${y})">
    <circle r="${11*unit}" fill="transparent"/><rect x="${-5*unit}" y="${-5*unit}" width="${10*unit}" height="${10*unit}" rx="${2*unit}" stroke="${accent}" stroke-width="${2*unit}" fill="white"/></g></g>`
}
function resizeLabel(t:Target,delta:XY){
  const item=labelObject(t.id)!
  const s=d.stops.get(t.id),z=chosenZone(t.id)
  const origin=s?plus(s,s.label):z?plus(mean(z.points),z.label):item as Note
  const radial=minus(drag!.start,origin)
  const size=Math.round(clamp(t.i*length(plus(radial,delta))/Math.max(1,length(radial)),8,96))
  if(s&&s.auto)Object.assign(item,{auto:false,label:s.label})
  item.size=size
  const field=inspector.querySelector<HTMLInputElement>('input[name=size]')
  if(field)field.value=String(size)
}
let lastLabelClick:{id:string,time:number}|undefined
const fingers=new Map<number,XY>()
let pinch=0,pinchMid=pt(0,0)
// A two-finger tap zooms out; it is a tap while both fingers go down and up quickly, barely moving.
let twoTap:{t:number,gap:number,mid:XY,moved:boolean}|undefined
// The last moments of a pan, for the speed of a flick; and the last tap on empty map, for a double tap.
let panTrail:{x:number,y:number,t:number}[]=[]
let emptyTap:{x:number,y:number,t:number}|undefined
// A press that misses (or lands only on a zone or basemap area) takes the nearest item within
// 8 px for a mouse or 22 px for a fingertip, so a line stays easy to hit however far out the view
// is zoomed. On touch the snapping and closing distances grow too.
for(const type of ['pointerdown','pointermove'] as const)svg.addEventListener(type,e=>{if(type==='pointerdown'||e.pointerType==='mouse')setTouchInput(e.pointerType!=='mouse')},{capture:true})
const broad=new Set(['feature','zone'])
function pick(e:MouseEvent){
  const direct=pickAt(e.target as Element)
  if(direct&&!broad.has(direct.kind))return direct
  for(const r of touchInput?[8,15,22]:[4,8])for(let a=0;a<8;a++){
    const el=document.elementFromPoint(e.clientX+r*Math.cos(a*Math.PI/4),e.clientY+r*Math.sin(a*Math.PI/4))
    const t=el&&svg.contains(el)?pickAt(el):undefined
    if(t&&!broad.has(t.kind))return t
  }
  return direct
}
function pickAt(target:Element):Target|undefined{
  const el=target.closest<SVGElement>('[data-kind],[data-hit]')
  if(el?.dataset.hit)return {kind:'route',id:el.dataset.hit,i:0}
  if(el){
    const id=el.dataset.id!
    if(!single()&&!canEdit(p,owner(id)))return
    return {kind:el.dataset.kind!,id,i:Number(el.dataset.i)}
  }
}
function dragPoint(t:Target):XY|undefined{
  const {kind,id,i}=t
  if(kind==='feature')return terrain(id)?.points[0]
  if(kind==='corner')return terrain(id)?.points[i]
  if(kind==='midpoint'||kind==='zoneMid')return pt()
  if(kind==='geoLabel')return terrain(id)?.label
  if(kind==='stop')return stop(id)
  if(kind==='size')return pt(i,0)
  if(kind==='label')return d.stops.get(id)?.label
  if(kind==='note')return p.notes.find(n=>n.id===id)
  if(kind==='vertex')return chosenZone(id)?.points[i]
  if(kind==='zoneLabel')return chosenZone(id)?.label
  if(kind==='badge')return badgeOffset(route(id)!,i,d)
  if(kind==='legend')return p.legend
}
function addVertex(t:Target,q:XY){
  const f=terrain(t.id)!
  const pos=f.snap?snap(q,p.grid):q
  f.points.splice(t.i,0,pos);t.kind='corner';setCorner(t.i);syncCorner(f)
  return pos
}
// Insert a zone corner at a + handle; the target becomes that corner so a drag keeps moving it.
function addZoneVertex(t:Target,q:XY){
  const z=chosenZone(t.id)!,pos=gridPoint(q)
  z.points.splice(t.i,0,pt(pos.x,pos.y));t.kind='vertex'
  return pt(pos.x,pos.y)
}
function moveAlong(f:Feature,q:XY){
  const path=document.querySelector<SVGPathElement>('#terrain-'+f.id)!
  const l=path.getTotalLength()
  if(!l)return
  let best=Infinity,at=0
  for(let step=l/64;step>.02;step/=8){
    const left=Math.max(0,at-step*8),right=best===Infinity?l:Math.min(l,at+step*8)
    for(let i=left;i<=right;i+=step){
      const dist=length(minus(path.getPointAtLength(i),q))
      if(dist<best){best=dist;at=i}
    }
  }
  const axis=minus(path.getPointAtLength(at+1),path.getPointAtLength(at-1)),delta=minus(q,path.getPointAtLength(at))
  f.position=clamp(at/l*100,0,100)
  f.label.y=clamp((delta.y*axis.x-delta.x*axis.y)/(length(axis)||1),-100,100)
  setRange('position',f.position);setRange('offset',f.label.y)
}
function fingerGap(){const [a,b]=[...fingers.values()];return length(minus(a,b))}

// Context menus
function drafting():Draft|undefined{
  if(shape)return {kind:'shape',obj:shape,ready:shape.points.length>=minimum(shape.kind),undo:shape.points.length>0}
  if(tool==='zone'&&zoneDraft)return {kind:'zone',obj:zoneDraft,ready:zoneDraft.points.length>=3,undo:zoneDraft.points.length>0}
  const r=tool==='line'?route():undefined
  if(r)return {kind:'route',obj:r,ready:!pending,undo:!pending&&undo.length>0,bend:nextBend}
}
// Everything editable under the pointer, so stacked routes and shapes stay reachable.
function underPointer(x:number,y:number,skip=''):MenuTarget[]{
  const seen=new Set([skip]),list:MenuTarget[]=[]
  for(const el of document.elementsFromPoint(x,y)){
    if(!svg.contains(el))continue
    const t=pickAt(el),o=t&&resolve(p,t)
    if(!o||seen.has(o.obj.id))continue
    seen.add(o.obj.id);list.push({kind:o.type,id:o.obj.id,i:0})
  }
  return list.slice(0,4)
}
function openContext(t:Target|undefined,x:number,y:number,keyboard=false){
  clearTimeout(pressTimer);setDrag(undefined);hideTip()
  const draft=drafting()
  const o=t&&!single()&&!draft?resolve(p,t):undefined
  const legendHit=t?.kind==='legend'&&!single()&&!draft
  if(!o&&!legendHit)t=undefined
  // Select the item, as a click would, but keep the sidebar on the list until an action needs it.
  if(o&&t&&!editor?.submit&&!multi.has(o.obj.id)){
    if(editor?.id&&editor.id!==o!.obj.id)closeEditor()
    setSel(t);setCorner(t.kind==='corner'?t.i:-1)
    render()
  }
  const others=keyboard||draft||single()||legendHit?[]:underPointer(x,y,o?.obj.id)
  const body=contextMenu(p,d,t,{single:single(),tool,draft,others})
  menu.className='ctx';menu.setAttribute('role','menu');menu.setAttribute('aria-label',o?'Item actions':'Map actions')
  menu.tabIndex=-1;menu.innerHTML=body
  setCtx({t,q:place({clientX:x,clientY:y}),x,y})
  if(asSheet(o||legendHit?'':'Map')){menu.focus({preventScroll:true});return}
  const mw=menu.offsetWidth,mh=menu.offsetHeight
  const left=clamp(x+mw>innerWidth-8?x-mw:x,8,innerWidth-mw-8),top=clamp(y+mh>innerHeight-8?y-mh:y,8,innerHeight-mh-8)
  menu.style.left=left+'px';menu.style.top=top+'px'
  menu.style.transformOrigin=`${x>left+mw/2?'right':'left'} ${y>top+mh/2?'bottom':'top'}`
  setCtx({t,q:place({clientX:x,clientY:y}),x,y})
  const first=menu.querySelector<HTMLButtonElement>('button:enabled')
  if(keyboard&&first)first.focus({preventScroll:true})
  else menu.focus({preventScroll:true})
}
function screenPoint(q:XY){
  const r=svg.getBoundingClientRect()
  return pt(clamp(r.left+r.width/2+(q.x-camera.center.x)*camera.scale,r.left+8,r.right-8),clamp(r.top+r.height/2+(q.y-camera.center.y)*camera.scale,r.top+8,r.bottom-8))
}
// Shift F10 or the Menu key opens the menu for the selection, or for the middle of the map.
function keyboardMenu(){
  const t=sel&&!single()?{i:0,...sel} as Target:undefined
  const o=t&&resolve(p,t)
  let q=camera.center
  if(o?.type==='stop')q=o.obj
  if(o?.type==='note')q=o.obj
  if(o?.type==='zone')q=mean(o.obj.points)
  if(o?.type==='feature')q=t!.kind==='corner'?o.obj.points[t!.i]:mean(o.obj.points)
  if(o?.type==='route'){const s=d.segments.get(o.obj.id)?.[0];if(s)q=mean([s.a,s.b])}
  const at=screenPoint(q)
  openContext(o?t:undefined,at.x,at.y,true)
}
function contextAction(act:string,el:HTMLElement,keyboard:boolean){
  const c=last
  if(!c)return
  const id=el.closest<HTMLElement>('[data-id]')?.dataset.id||'',i=Number(el.dataset.i)
  const f=terrain(id),s=stop(id),r=route(id),z=chosenZone(id),n=p.notes.find(k=>k.id===id)
  switch(act){
    case 'ctx-pick':openContext({kind:el.dataset.target!,id,i:0},c.x,c.y,keyboard);break
    case 'ctx-route':
      use('line')
      if(tool==='line'&&pending)placeStop(c.q,undefined,false,false)
      break
    case 'ctx-zone':
      use('zone')
      if(zoneDraft){zoneDraft.points.push(gridPoint(c.q));render()}
      break
    case 'ctx-stop':
      // Place one stop as the Add stop tool would, on a nearby line or the grid, then return to selecting.
      if(!editable('transit'))break
      use('pointer');setTool('stop')
      placeStop(c.q,undefined,false,false)
      setTool('pointer');render()
      break
    case 'ctx-label':case 'ctx-landmark':
      if(editable('labels'))editNote(gridPoint(c.q),undefined,act==='ctx-landmark')
      break
    case 'ctx-center':flyTo(c.q,camera.scale,300);break
    case 'ctx-zoom-in':zoomBy(1.5,c.q);break
    case 'ctx-zoom-out':zoomBy(1/1.5,c.q);break
    case 'ctx-add-stop':addStopOnRoute(c.q,id);break
    case 'ctx-add-bend':
      if(editable('transit')&&insertBend(c.q,{kind:'route',id,i:0}))changed()
      break
    case 'ctx-straighten':if(r)runStraighten(r);break
    case 'ctx-swap':if(r&&el.dataset.with)toggleSwap(r.id,el.dataset.with);break
    case 'ctx-legend-reset':if(p.legend){checkpoint();Object.assign(p.legend,legendHome());changed()}break
    case 'ctx-badges':
      if(r){checkpoint();const show=r.hideCode||!p.codes;r.hideCode=!show;if(show)p.codes=true;refresh(id);changed()}
      break
    case 'ctx-reset-badge':if(r){checkpoint();r.badges[i]=pt();changed()}break
    case 'ctx-stop-label':
      if(s){checkpoint();s.hidden=!s.hidden;if(!s.hidden)p.labels=true;refresh(id);changed()}
      break
    case 'ctx-zone-vertex':
      if(z&&z.points.length>3){checkpoint();z.points.splice(i,1);changed()}
      break
    case 'ctx-note-name':if(n){checkpoint();n.hidden=!n.hidden;refresh(id);changed()}break
    case 'ctx-order':if(f)reorder(f,el.dataset.to!);break
    case 'ctx-reverse':
      if(f){checkpoint();f.points.reverse();f.position=100-f.position;refresh(id);changed()}
      break
    case 'ctx-zone-add':if(z){checkpoint();addZoneVertex({kind:'zoneMid',id,i},c.q);changed()}break
    case 'ctx-add-vertex':if(f){checkpoint();addVertex({kind:'midpoint',id,i},c.q);changed()}break
    case 'ctx-drop-vertex':if(f){setCorner(i);dropVertex(f)}break
    case 'ctx-export':if(f){checkpoint();f.exported=!f.exported;refresh(id);changed()}break
    case 'ctx-feature-lock':case 'ctx-feature-hide':{
      if(!f)break
      const lock=act==='ctx-feature-lock'
      checkpoint()
      if(lock)f.locked=true
      else f.visible=false
      if(editor?.id===id)closeEditor()
      setSel(undefined);setCorner(-1);refresh(id)
      toast(`${f.name} ${lock?'locked':'hidden'}. Find it in Layers.`)
      changed();break
    }
  }
}
// On a narrow screen the sidebar, a menu or the view panel covers part of the map, and a tap
// meant to put it away often lands on another object. The first press on the map only closes
// what is open; it can still pan or pinch, but it selects, edits and places nothing.
function drawerOpen(){
  return narrow()&&
    (document.body.classList.contains('opened')||!!menu.childElementCount||!viewPanel.hidden)
}
let dismissedAt=-1e9
svg.addEventListener('pointerdown',e=>{
  const dismiss=!fingers.size&&drawerOpen()
  // A tap on a moving vehicle makes it jump; the tap still does whatever it would have done.
  if(!fingers.size&&e.button===0)poke(place(e))
  stopMotion()
  setDrawer(false)
  if(inspector.contains(document.activeElement)||viewDock.contains(document.activeElement))svg.focus({preventScroll:true})
  clearTimeout(pressTimer)
  // Control-click opens the context menu on a Mac.
  if(e.button===2||mac&&e.ctrlKey&&e.pointerType==='mouse')return
  e.preventDefault()
  svg.setPointerCapture(e.pointerId)
  const client=pt(e.clientX,e.clientY)
  fingers.set(e.pointerId,client)
  if(fingers.size>=2){
    pinch=fingerGap();pinchMid=mean([...fingers.values()]);setDrag(undefined);emptyTap=undefined
    twoTap=fingers.size===2?{t:performance.now(),gap:pinch,mid:pinchMid,moved:false}:undefined
    return
  }
  panTrail=[]
  if(dismiss){
    closeMenu();showViewPanel(false);dismissedAt=performance.now()
    setDrag({start:place(e),client,center:camera.center,moving:false,pan:true,dismiss:true})
    return
  }
  const target=pick(e)
  // Decide at pointerdown. Only a completed click can select a new drag target.
  const frame=tool==='pointer'&&!editor?.submit&&(e.target as Element).closest<SVGElement>('[data-inset]')
  const inset=frame?Number(frame.dataset.inset):undefined
  const selected=target&&(target.kind==='legend'?editor?.reopen===legendSettings:target.id===sel?.id)
  const movable=tool==='pointer'&&e.button===0&&!space&&!e.shiftKey&&!single()&&!editor?.submit
  const member=movable&&target&&multi.size>1?selectable(target):undefined
  const moveRoute=target?.kind==='route'&&canEdit(p,'transit')
  const moveZone=target?.kind==='zone'||(target?.kind==='zoneLabel'&&!e.altKey)
  const group=member&&multi.has(member)?collectGroup(multi):
    movable&&selected&&target&&(moveRoute||moveZone)?collectGroup([target.id]):undefined
  const original=group?place(e):selected&&target?dragPoint(target):undefined
  const marquee=e.shiftKey&&e.button===0&&tool==='pointer'&&!target&&inset===undefined&&!space&&!single()
  const unselectedBend=tool==='bend'&&target?.kind==='stop'&&!!stop(target.id)?.bend&&!selected
  const pan=!marquee&&(e.button===1||space||single()||unselectedBend||tool==='pointer'&&(!original||!!editor?.submit))
  setDrag({inset,source:!!frame&&frame.hasAttribute('data-source'),finishStroke:e.shiftKey,start:place(e),client,center:camera.center,moving:false,pan,target,original:original&&pt(original.x,original.y),marquee,group})
  // Press and hold stands in for a right-click on touch screens.
  if(e.pointerType!=='mouse')setPressTimer(window.setTimeout(()=>{
    if(!drag||drag.moving||fingers.size!==1)return
    fingers.clear();setMenuAt(performance.now());setHeldOpen(true);openContext(target,client.x,client.y)
  },550))
})
svg.addEventListener('pointermove',e=>{
  const client=pt(e.clientX,e.clientY)
  if(fingers.has(e.pointerId))fingers.set(e.pointerId,client)
  if(fingers.size>=2){
    // The map follows the fingers: it zooms about their midpoint and pans as that point moves.
    const dist=fingerGap(),mid=mean([...fingers.values()])
    if(dist&&pinch){
      stopMotion()
      zoomAt(dist/pinch,place({clientX:pinchMid.x,clientY:pinchMid.y}))
      camera.center=minus(camera.center,scale(minus(mid,pinchMid),1/camera.scale))
      moved()
    }
    if(twoTap&&(Math.abs(dist-twoTap.gap)>12||length(minus(mid,twoTap.mid))>12))twoTap.moved=true
    pinch=dist;pinchMid=mid;return
  }
  const q=place(e)
  if(!drag){preview(q,e.shiftKey,bendKey(e));return}
  const delta=minus(client,drag.client)
  if(!drag.moving&&length(delta)<4)return
  const t=drag.target
  clearTimeout(pressTimer)
  if(!drag.moving){
    if(drag.group)checkpoint()
    else if(!drag.pan&&tool==='pointer'&&t&&drag.original){
      if(editor?.id&&editor.id!==t.id)closeEditor()
      checkpoint();setSel(t)
      if(t.kind==='midpoint')drag.original=addVertex(t,drag.start)
      if(t.kind==='zoneMid')drag.original=addZoneVertex(t,drag.start)
      if(t.kind==='corner')setCorner(t.i)
      else setCorner(-1)
    }
    if(!drag.pan&&tool==='bend'){
      if(t?.kind==='stop'&&stop(t.id)?.bend){
        checkpoint();setSel(t)
      }else{
        const s=insertBend(drag.start,t,q)
        if(!s){drag.pan=true}
        else drag.target={kind:'stop',id:s.id,i:0}
        draw()
      }
    }
    if(!drag.pan&&tool==='line'&&route())drag.stroke=[drag.start]
    drag.moving=true
  }
  if(drag.stroke){
    if(length(minus(q,drag.stroke.at(-1)!))*camera.scale>=3)drag.stroke.push(q)
    previewStroke(drag.stroke);return
  }
  if(drag.marquee){
    const a=drag.start,u=1/camera.scale
    $('draft').innerHTML=`<rect x="${Math.min(a.x,q.x)}" y="${Math.min(a.y,q.y)}" width="${Math.abs(q.x-a.x)}" height="${Math.abs(q.y-a.y)}" fill="${accent}" fill-opacity=".08" stroke="${accent}" stroke-width="${1.5*u}" stroke-dasharray="${5*u} ${4*u}"/>`
    return
  }
  if(drag.pan){
    camera.center=minus(drag.center,scale(delta,1/camera.scale));moved();svg.dataset.tool='drag'
    const now=performance.now()
    panTrail.push({x:client.x,y:client.y,t:now});while(panTrail.length>3&&panTrail[0].t<now-100)panTrail.shift()
  }else if(drag.group){
    const step=snap(minus(q,drag.start),p.snap?p.grid:0)
    for(const [ref,from] of drag.group)Object.assign(ref,plus(from,step))
    draw()
  }else if(tool==='bend'&&drag.target){
    Object.assign(stop(drag.target.id)!,gridPoint(q));draw()
  }else if(tool==='pointer'&&t&&drag.original){
    const dest=plus(drag.original,minus(q,drag.start))
    const loc=['stop','vertex','note'].includes(t.kind)?gridPoint(dest):dest
    const f=terrain(t.id)
    if(f&&t.kind==='feature'){
      const delta=minus(f.snap?snap(dest,p.grid):dest,f.points[0])
      f.points=f.points.map(point=>plus(point,delta))
    }
    else if(f&&t.kind==='corner')f.points[t.i]=f.snap?snap(dest,p.grid):dest
    else if(f&&t.kind==='geoLabel'&&f.follow)moveAlong(f,q)
    else if(t.kind==='size')resizeLabel(t,minus(q,drag.start))
    else if(t.kind==='badge')route(t.id)!.badges[t.i]=loc
    else if(t.kind==='label'){
      const s=stop(t.id)!
      s.anchor??=anchorFor(drag.original)
      s.auto=false;s.label=loc
    }
    else Object.assign(dragPoint(t)!,loc)
    draw()
  }else preview(q,e.shiftKey,bendKey(e))
})
svg.addEventListener('pointercancel',e=>{clearTimeout(pressTimer);fingers.delete(e.pointerId);setDrag(undefined)})
svg.addEventListener('pointerleave',()=>{if(!drag)preview()})
svg.addEventListener('pointerup',e=>{
  clearTimeout(pressTimer)
  const two=fingers.size===2
  fingers.delete(e.pointerId)
  if(two&&twoTap){
    const tap=twoTap;twoTap=undefined
    if(!tap.moved&&performance.now()-tap.t<300)zoomBy(.5,place({clientX:tap.mid.x,clientY:tap.mid.y}))
  }
  const prev=drag;setDrag(undefined)
  if(!prev)return
  const t=prev.target
  svg.dataset.tool=space?'pan':tool
  if(prev.moving&&prev.pan&&e.pointerType!=='mouse'){
    const a=panTrail[0],b=panTrail.at(-1),now=performance.now()
    if(a&&b&&b.t>a.t&&now-b.t<60)fling(pt((b.x-a.x)/(b.t-a.t),(b.y-a.y)/(b.t-a.t)))
  }
  if(prev.dismiss)return
  // A double tap or double click on empty map zooms in there.
  if(!t&&!prev.moving&&(tool==='pointer'||single())&&!space&&e.button===0){
    const now=performance.now(),last=emptyTap
    emptyTap={x:e.clientX,y:e.clientY,t:now}
    if(last&&now-last.t<320&&Math.hypot(e.clientX-last.x,e.clientY-last.y)<30){emptyTap=undefined;$('draft').innerHTML='';zoomBy(2,place(e));return}
  }else emptyTap=undefined
  if(prev.marquee){
    $('draft').innerHTML=''
    if(prev.moving)selectArea(prev.start,place(e),e.ctrlKey||e.metaKey)
    return
  }
  if(prev.moving&&prev.pan)return
  if(prev.stroke){prev.stroke.push(place(e));commitStroke(prev.stroke);if(prev.finishStroke||e.shiftKey)finish();return}
  if(prev.moving&&(tool==='pointer'||tool==='bend')){changed(t?.kind==='stop'?t.id:undefined);return}
  if(space||e.button===1)return
  if(prev.inset!==undefined){insetSettings(prev.inset,prev.source);return}
  const q=place(e)
  if(single()){
    setSel(t);draw(t?.id);return
  }
  switch(tool){
    case 'pointer':{
      if(editor?.submit)break
      if(t&&['label','note','zoneLabel','geoLabel'].includes(t.kind)&&!e.shiftKey){
        const now=performance.now()
        const again=lastLabelClick?.id===t.id&&now-lastLabelClick.time<550
        lastLabelClick={id:t.id,time:now}
        if(again&&editor?.id===t.id){
          setDrawer(true)
          const field=inspector.querySelector<HTMLInputElement>(t.kind==='geoLabel'?'[name=text]':'[name=name]')
          field?.focus({preventScroll:true});field?.select();mirrorCaret()
          lastLabelClick=undefined
          break
        }
      }else lastLabelClick=undefined
      const member=e.shiftKey&&t?selectable(t):undefined
      if(member){toggleMulti(member);break}
      if(t?.kind==='extend'){const k=route(t.id);if(k)extend(k,t.i===0);break}
      if(t?.kind==='zoneMid'){checkpoint();addZoneVertex(t,q);changed()}
      else if(t?.kind==='corner'||t?.kind==='midpoint'){
        if(t.kind==='midpoint'){checkpoint();addVertex(t,q);changed()}
        else {setCorner(t.i);draw()}
      }
      else if(t&&editor?.id===t.id)setDrawer(true)
      else if(t){multi.clear();hushed(()=>edit(t.id))}
      else if(multi.size){multi.clear();if(editor)backToList();else render()}
      else if(editor?.id||editor?.inset!==undefined)backToList()
      else{setSel(undefined);draw();resetPanel()}
      break
    }
    case 'landmark':editNote(gridPoint(q),undefined,true);break
    case 'bend':{
      if(t?.kind==='stop'&&stop(t.id)?.bend)editStop(stop(t.id)!)
      else if(insertBend(q,t))changed()
      break
    }
    case 'text':
      if(t&&['label','stop','note','badge','zoneLabel'].includes(t.kind))edit(t.id)
      else editNote(gridPoint(q))
      break
    case 'erase':
      if(t?.kind==='label'){checkpoint();stop(t.id)!.hidden=true;changed()}
      else if(t?.kind==='badge'){checkpoint();route(t.id)!.hideCode=true;changed()}
      else if(t)remove(t.id)
      break
    case 'line':case 'stop':hushed(()=>placeStop(q,t,nextBend||bendKey(e),e.shiftKey));break
    case 'terrain':{
      if(!shape)return
      const pts=shape.points,point=shape.snap?snap(q,p.grid):q
      if(presets[shape.kind].area&&pts.length>=3&&length(minus(pts[0],q))*camera.scale<reach(15))finish()
      else if(!pts.length||length(minus(pts.at(-1)!,point))>1){pts.push(point);setDeferredPoints([]);render()}
      break
    }
    case 'zone':{
      if(!zoneDraft)return
      const pts=zoneDraft.points,point=gridPoint(q)
      if(pts.length>=3&&length(minus(pts[0],q))*camera.scale<reach(15))finish()
      else if(!pts.length||length(minus(pts.at(-1)!,point))>1){pts.push(point);setDeferredPoints([]);render()}
      break
    }
  }
})
svg.addEventListener('dblclick',e=>{
  // A tap that only closed a drawer is not half of a double tap.
  if(performance.now()-dismissedAt<800){e.preventDefault();return}
  const t=pick(e)
  if(tool==='line'||tool==='zone'||tool==='terrain')finish()
  else if((tool==='pointer'||tool==='bend')&&t?.kind==='route'&&!single()&&!space&&editable('transit')){
    // Double-clicking a route adds a bend where it was clicked.
    if(insertBend(place(e),t))changed()
  }
  else if(editor?.id&&tool==='pointer'&&!single()){
    const field=inspector.querySelector<HTMLInputElement>(terrain(editor.id)?'[name=text]':'[name=name]')
    field?.focus({preventScroll:true});field?.select();mirrorCaret()
  }
  e.preventDefault()
})
svg.addEventListener('contextmenu',e=>{
  e.preventDefault()
  // A key press or a long touch already opened the menu.
  if(performance.now()-menuAt<600||drag?.moving||drag?.dismiss)return
  openContext(pick(e),e.clientX,e.clientY)
})
let lastInsetZoom:{inset:Inset,time:number,history:number}|undefined
svg.addEventListener('wheel',e=>{
  e.preventDefault();closeMenu()
  if(insetDrag)return
  // Lines and pages become pixels. A mouse wheel click glides; a trackpad follows the fingers.
  const dy=e.deltaY*(e.deltaMode===1?40:e.deltaMode===2?800:1)
  const factor=Math.exp(-clamp(dy,-150,150)*(e.ctrlKey?.01:.0019))
  const click=!e.ctrlKey&&(e.deltaMode!==0||Math.abs(dy)>=60)
  if(streetAdjust&&!space){
    if(streetAdjust.history!==undo.length||e.timeStamp-streetAdjust.wheel>400)checkpoint()
    streetAdjust.wheel=e.timeStamp;streetAdjust.history=undo.length
    zoomStreet(factor,place(e));return
  }
  const frame=(e.target as Element).closest<SVGElement>('[data-inset]')
  if(!frame||frame.hasAttribute('data-source')||editor?.source||editor?.inset!==Number(frame.dataset.inset)||space||simplifying){if(click)zoomBy(factor,place(e));else zoom(factor,place(e));return}
  const inset=p.insets![Number(frame.dataset.inset)]
  const next=zoomInset(inset,place(e),factor)
  if(next.zoom===inset.zoom)return
  if(lastInsetZoom?.inset!==inset||lastInsetZoom.history!==undo.length||e.timeStamp-lastInsetZoom.time>400)checkpoint()
  lastInsetZoom={inset,time:e.timeStamp,history:undo.length}
  Object.assign(inset,next);changed()
},{passive:false})
window.addEventListener('keydown',e=>{
  if(menu.childElementCount&&e.key==='Escape'){e.preventDefault();dismissMenu();return}
  if(streetAdjust&&e.key==='Escape'&&!dialog.open){e.preventDefault();endStreetAdjust();return}
  if(!viewPanel.hidden&&e.key==='Escape'){
    e.preventDefault();showViewPanel(false);viewButton.focus({preventScroll:true});return
  }
  if(viewDock.contains(e.target as Node)&&(e.key===' '||e.key==='Enter'))return
  if(!dialog.open&&editor&&e.key==='Escape'){e.preventDefault();backToList();return}
  if(simplifying&&!dialog.open&&e.key.toLowerCase()==='c'&&!e.ctrlKey&&!e.metaKey){e.preventDefault();if(!e.repeat)compare(true);return}
  if(dialog.open||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return
  const key=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey
  if((key==='contextmenu'||e.shiftKey&&key==='f10')&&(e.target===svg||e.target===document.body)){
    e.preventDefault();setMenuAt(performance.now());keyboardMenu();return
  }
  if(inspector.contains(e.target as Node)&&(key===' '||key==='enter'))return
  if(ctrl){
    if(['s','z','y','d'].includes(key))e.preventDefault()
    if(key==='s')toast(save()?'Saved on this device':delay('the depot is full. Download the project instead.'))
    if(key==='z'||key==='y')historyChange(key==='z'&&!e.shiftKey)
    if(key==='d'&&sel&&!single()){
      if((stop(sel.id)&&!stop(sel.id)?.bend)||sel.kind==='zoneLabel')copyLabel(sel.id)
      else duplicate(sel.id)
    }
    return
  }
  if(key===' '){e.preventDefault();setSpace(true);svg.dataset.tool='pan';return}
  if(key==='escape'){cancel();render();return}
  if(key==='enter'&&['terrain','zone','line'].includes(tool)){e.preventDefault();finish();return}
  if(key==='delete'||key==='backspace'){
    e.preventDefault()
    if(tool==='line'||tool==='zone'||tool==='terrain')historyChange(true)
    else if(multi.size>1&&!single())deleteSelection()
    else if(sel&&terrain(sel.id)&&corner>=0)dropVertex(terrain(sel.id)!) 
    else if(sel&&!single()){closeMenu();remove(sel.id)}
    return
  }
  if(key==='0')fitMap(true)
  if(key==='+'||key==='=')zoomBy(1.4)
  if(key==='-')zoomBy(1/1.4)
  if(key==='?')showHelp()
  const selected=(Object.keys(tools) as (keyof typeof tools)[]).find(t=>tools[t][1].toLowerCase()===key)
  if(selected&&!e.repeat)use(selected)
})
function release(){setSpace(false);svg.dataset.tool=tool}
window.addEventListener('keyup',e=>{if(e.key===' ')release();if(e.key.toLowerCase()==='c')compare(false)})
window.addEventListener('blur',release)
window.addEventListener('pagehide',save)
let tileFailed=false
svg.addEventListener('error',e=>{
  if(e.target instanceof SVGImageElement&&!tileFailed){
    tileFailed=true;toast(delay('the street map is not running. Check internet access.'))
  }
},true)
resize();save();render()
if(p.features.length||p.routes.length||p.notes.length||p.zones.length)document.fonts.ready.then(()=>fitMap())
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

function focusProjectName(){
  const field=$<HTMLInputElement>('projectName')
  $('projectTitle').hidden=true
  field.hidden=false
  field.focus();field.select()
}
$('header').addEventListener('focusout',e=>{
  const field=e.target
  if(!(field instanceof HTMLInputElement)||field.id!=='projectName')return
  const name=field.value.trim()
  if(name&&name!==p.name){checkpoint();p.name=name;save()}
  field.value=p.name
  field.hidden=true
  const title=$('projectTitle')
  title.querySelector('span')!.textContent=p.name
  title.hidden=false
  $('header').querySelector<HTMLButtonElement>('.hRight [data-act=undo]')!.disabled=!undo.length
  $('header').querySelector<HTMLButtonElement>('.hRight [data-act=redo]')!.disabled=!redo.length
})
$('header').addEventListener('keydown',e=>{
  const field=e.target
  if(!(field instanceof HTMLInputElement)||field.id!=='projectName')return
  e.stopPropagation()
  if(e.key==='Escape')field.value=p.name
  if(e.key==='Escape'||e.key==='Enter')field.blur()
})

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

let insetDrag:{index:number,origin:Inset,start:XY,source:boolean,pan:boolean,edge?:string,moved:boolean,pointer:number}|undefined
svg.addEventListener('pointerdown',e=>{
  const frame=(e.target as Element).closest<SVGElement>('[data-inset]')
  if(!frame||!(e.button===1||tool==='pointer'&&e.button===0&&!space)||simplifying)return
  const index=Number(frame.dataset.inset)
  const source=frame.hasAttribute('data-source')
  if(editor?.inset!==index||!!editor.source!==source||source&&(e.button!==0||e.shiftKey))return
  const inset=p.insets![index]
  e.preventDefault();e.stopImmediatePropagation();svg.setPointerCapture(e.pointerId)
  insetDrag={index,source,start:place(e),origin:{...inset},edge:(e.target as SVGElement).dataset.edge,pan:e.button===1||e.shiftKey,moved:false,pointer:e.pointerId}
  svg.style.cursor=insetDrag.pan?'grabbing':insetDrag.edge?insetDrag.edge+'-resize':'move'
},true)
svg.addEventListener('pointermove',e=>{
  const drag=insetDrag
  if(!drag||drag.pointer!==e.pointerId)return
  e.stopImmediatePropagation()
  const delta=minus(place(e),drag.start)
  if(!drag.moved&&length(delta)*camera.scale<3)return
  if(!drag.moved){checkpoint();drag.moved=true}
  const inset=p.insets![drag.index]
  if(drag.source&&drag.edge)Object.assign(inset,resizeInsetSource(drag.origin,drag.edge,delta))
  else if(drag.source)inset.center=plus(drag.origin.center,delta)
  else if(drag.pan)inset.center=minus(drag.origin.center,scale(delta,1/inset.zoom))
  else if(drag.edge)Object.assign(inset,resizeInset(drag.origin,drag.edge,delta))
  else inset.frame=plus(drag.origin.frame,delta)
  draw()
},true)
function releaseInset(e:PointerEvent){
  if(!insetDrag||insetDrag.pointer!==e.pointerId)return
  e.stopImmediatePropagation()
  const {moved}=insetDrag
  insetDrag=undefined
  svg.style.removeProperty('cursor')
  if(moved)changed()
}
svg.addEventListener('pointerup',releaseInset,true)
svg.addEventListener('pointercancel',releaseInset,true)
// Offline use of the published site. Local development (plain http) and the single-file copy,
// which has no manifest, skip it.
if('serviceWorker' in navigator&&location.protocol==='https:'&&document.querySelector('link[rel="manifest"]'))navigator.serviceWorker.register('sw.js').catch(()=>{})
