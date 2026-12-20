import {presets,canEdit,harborScenery,type Kind,type Group} from './features.ts'
import {scenery,vertices} from './scenery.ts'
import {moving,traffic} from './vehicles.ts'
import {flourish} from './flourish.ts'
import {gridSizes,themeFor,chooseStyle} from './styles.ts'
import {paperArt,ornament,furniture,furnitureInfo} from './bespoke.ts'
import {ambient,styleTransition,typeOut} from './ambient.ts'
import {runsOn,type ServiceDay,setService,pt,plus,sample,corridorDemo,blank,codeFrom,type Settings} from './model.ts'
import {layout} from './geometry.ts'
import {insetSourceHits,insetArt,artwork,grid,tileLayer,fontFaces} from './render.ts'
import {btn,sep,side,tools,type Tool} from './ui.ts'
import {stopName,rerollRoute,delay} from './whimsy.ts'
import {resolve} from './contextMenu.ts'
import {phone,coarse,reducedMotion} from './breakpoints.ts'
import {accent} from './tokens.ts'
import {getPref,setPref} from './storage.ts'
import {$,svg,dialog,menu,inspector,navigatorPanel,drawn,toast,val} from './dom.ts'
import {editor,prefix,p,shape,pending,corner,showVertices,defaultView,v,d,tool,sel,active,front,zoneDraft,nextBend,multi,undo,redo,camera,space,ctx,terrain,route,stop,chosenZone,single,setTyping,setRolling,setP,setCorner,setShowVertices,setV,setD,setSel,setBendRoute,setNextBend,setLast,setLastRouteView} from './state.ts'
import {setDrawer} from './sheet.ts'
import {base,barCover,extent,setExtent,syncFit,home,fitMap,resize,restTimer,camTransform,flyTo,zoomBy} from './camera.ts'
import {simplifying,simplifyPanel,refreshSimplify,centreHandle,installSimplify} from './simplifyPanel.ts'
import {streetAdjust,setStreetAdjust,startStreetAdjust,endStreetAdjust,syncStreetFields,installStreetAdjust} from './streetAdjust.ts'
import {modal,showHelp} from './modal.ts'
import {exportDialog} from './exportDialog.ts'
import {save,checkpoint,changed,historyChange,openProject,downloadProject,saveCopy,openList,filePrompt} from './projects.ts'
import {closeMenu,projectMenu,hideTip} from './menus.ts'
import {barMenu,extendHandles,refreshBar,syncThemeColor} from './bar.ts'
import {preview,cancel,finish,extend,use,segmentAt} from './drawing.ts'
import {closeEditor,backToList,inspect,editRoute,syncCodeLink,editStop,copyLabel,editable,edit,remove,duplicate,swapPanel,editFeature,dropVertex,refresh,runStraighten,toggleSwap,toggleTransfer,installEditors} from './editors.ts'
import {changeView,selectedMode,setSelectedMode,modeSettings,styleSettings,baseSettings,insetSettings,newFeature,changeGroup,legendHome,toggleLegend,legendSettings} from './panels.ts'
import {picked,selectionSummary,afterMulti,openMulti,arrange,mergeStops,deleteSelection,multiOverlay} from './multiSelect.ts'
import {viewDock,viewPanel,syncGrid,showViewPanel} from './viewDock.ts'
import {contextAction} from './context.ts'
import {labelHandle,installInput,installInsetDrag} from './input.ts'
import {bind} from './hooks.ts'

bind({resetPanel,mirrorCaret,legendSettings,toggleLegend,editRoute,editStop,editFeature,refreshBar,draw,selectionSummary,edit,render,cancel,closeEditor,editable,inspect,swapPanel,styleSettings,baseSettings})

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
installInput()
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

installInsetDrag()
// Offline use of the published site. Local development (plain http) and the single-file copy,
// which has no manifest, skip it.
if('serviceWorker' in navigator&&location.protocol==='https:'&&document.querySelector('link[rel="manifest"]'))navigator.serviceWorker.register('sw.js').catch(()=>{})
