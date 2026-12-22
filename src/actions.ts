// What each button, switch and field in the header, sidebar, menus and dialogs does, dispatched by
// its data-act or data-* attribute, and renaming the project in the header.
import {harborScenery,type Kind,type Group} from './features.ts'
import {moving} from './vehicles.ts'
import {gridSizes,themeFor,chooseStyle} from './styles.ts'
import {styleTransition,typeOut} from './ambient.ts'
import {updateRouteView,type RouteView,type Route,runsOn,toggleCap,type ServiceDay,setService,pt,plus,sample,blank,codeFrom,type Settings} from './model.ts'
import {showConnections} from './connections.ts'
import {type Tool,item} from './ui.ts'
import {stopName,rerollRoute} from './whimsy.ts'
import {phone} from './breakpoints.ts'
import {$,svg,dialog,menu,inspector,navigatorPanel,drawn,val,toast} from './dom.ts'
import {setDrawer} from './sheet.ts'
import {base,home,fitMap,flyTo,zoomBy} from './camera.ts'
import {simplifying,simplifyPanel,refreshSimplify,simplifyGrid} from './simplifyPanel.ts'
import {streetAdjust,startStreetAdjust,endStreetAdjust,syncStreetFields} from './streetAdjust.ts'
import {modal,showHelp} from './modal.ts'
import {exportDialog} from './exportDialog.ts'
import {save,checkpoint,changed,historyChange,openProject,downloadProject,saveCopy,openList,filePrompt} from './projects.ts'
import {closeMenu,projectMenu,hideTip,popup} from './menus.ts'
import {barMenu} from './bar.ts'
import {cancel,finish,extend,addBranch,use,segmentAt,segmentList} from './drawing.ts'
import {hasStop} from './branches.ts'
import {type EndRef,trimTo,moveEnd,beside} from './routeEnds.ts'
import {detachBend} from './junctions.ts'
import {arrowCandidates} from './diagram.ts'
import {usualLengths} from './shaping.ts'
import {editService,detachNote,editBranch,dropBranch,backToList,syncCodeLink,editStop,copyLabel,edit,remove,duplicate,swapPanel,editFeature,dropVertex,refresh,runStraighten,toggleSwap,toggleTransfer} from './editors.ts'
import {changeView,selectedMode,setSelectedMode,modeSettings,styleSettings,styleGallery,customizeSettings,baseSettings,insetSettings,newFeature,changeGroup,legendHome,toggleLegend} from './panels.ts'
import {picked,afterMulti,openMulti,arrange,mergeStops,deleteSelection,stopPicking} from './multiSelect.ts'
import {viewDock,viewPanel,showViewPanel} from './viewDock.ts'
import {contextAction} from './context.ts'
import {editor,prefix,p,shape,defaultView,v,tool,multi,undo,camera,ctx,terrain,route,stop,chosenZone,single,setTyping,setRolling,setP,setCorner,setShowVertices,setV,setSel,setBendRoute,setNextBend,setLast,setLastRouteView,pending,showVertices,d,sel,nextBend,redo} from './state.ts'
import {draw,render,resetPanel} from './hooks.ts'

function focusProjectName(){
  const field=$<HTMLInputElement>('projectName')
  $('projectTitle').hidden=true
  field.hidden=false
  field.focus();field.select()
}
// Document-wide listeners for the buttons, switches and fields that carry a data-act or a data-* hook,
// installed by app.ts in their place among the others.
// A change to how Route view shows the route: saved with the project as one undo step.
function viewChange(change:Partial<RouteView>,refit=false){
  checkpoint()
  updateRouteView(p,v,change)
  changed()
  if(refit)fitMap()
}
function toggleArrow(id:string){
  const list=v.arrows||[]
  viewChange({arrows:list.includes(id)?list.filter(k=>k!==id):[...list,id]})
}
export function installActions(){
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
        viewChange({flipped:!v.flipped},true)
        navigatorPanel.querySelector<HTMLButtonElement>('[data-act="flip-direction"]')?.focus({preventScroll:true})
        break
      // The switch shows every badge in this Route view, or hides them all; moved badges keep their place.
      case 'view-badges':{
        const ids=[v.routeId,...(v.routeIds||[])],hide=ids.some(k=>!v.badges?.[k]?.hidden),badges={...v.badges}
        for(const k of ids){const {hidden:_,...rest}=badges[k]||{};badges[k]=hide?{...rest,hidden:true}:rest;if(!Object.keys(badges[k]).length)delete badges[k]}
        viewChange({badges})
        navigatorPanel.querySelector<HTMLButtonElement>('[data-act="view-badges"]')?.focus({preventScroll:true})
        break
      }
      case 'connections':viewChange({connections:!showConnections(v)},true);break
      case 'drop-view-route':viewChange({routes:(v.routeIds||[]).filter(k=>k!==id)},true);break
      case 'all-chips':viewChange({arrows:undefined});break
      case 'all-arrows':{const set=[v.routeId,...(v.routeIds||[])].map(k=>route(k)).filter((k):k is Route=>!!k);viewChange({arrows:arrowCandidates(p,v,set).map(k=>k.id)});break}
      case 'chip-arrow':toggleArrow(el.dataset.route!);break
      case 'detach-note':{const n=p.notes.find(k=>k.id===(inspector.dataset.id||''));if(n)detachNote(n);break}
      // One Reset: distances keep turns and bends; the whole shape goes back to the usual layout.
      case 'reset-menu':{
        const shaped=!!v.shape&&Object.keys(v.shape).length>0||!!v.arrowShapes&&Object.keys(v.arrowShapes).length>0||!!v.detours
        const spaced=v.sx!==1||v.sy!==1||!!usualLengths(v,d)
        popup(`<div role="menu" aria-label="Reset">${item('reset-distances','extend','Reset distances',spaced?'':'disabled')}${item('reset-shape','reset','Reset shape',shaped?'':'disabled')}</div>`,el,'Reset')
        break
      }
      case 'reset-shape':closeMenu();viewChange({shape:undefined,arrowShapes:undefined,detours:undefined},true);break
      case 'reset-distances':{
        closeMenu()
        const lengths=usualLengths(v,d)
        // The map stays where it is: the view keeps its centre as the spacing changes.
        camera.center=pt(camera.center.x/v.sx,camera.center.y/v.sy);v.sx=v.sy=1
        if(lengths)viewChange(lengths);else draw()
        resetPanel()
        break
      }
      case 'show-stop':setSel({kind:'stop',id});draw(id);flyTo(d.stops.get(id)!,Math.max(base,camera.scale),360);setDrawer(false);break
      case 'route-edit':case 'zone-edit':case 'route-more':case 'zone-more':
        if(act==='route-edit'&&multi.size>1){multi.clear()}
        edit(id);break
      case 'view-stop-eye':{
        const list=[...(v.hiddenStops||[])],i=list.indexOf(id)
        if(i<0)list.push(id);else list.splice(i,1)
        viewChange({hiddenStops:list},v.layout!=='drawn');break
      }
      case 'route-eye':case 'zone-eye':{
        const q=r||z
        if(q){checkpoint();q.visible=!q.visible;changed()}break
      }
      case 'reset-label':{
        const s=stop(id)
        if(s){checkpoint();s.label=pt(0,-23);s.auto=true;delete s.anchor;changed()}
        break
      }
      case 'from-stop':{const k=route(el.dataset.rid)!;if(el.dataset.branch)extend(k,false,el.dataset.branch);else extend(k,k.stops[0]===id&&k.stops.length>1);break}
      case 'end-here':case 'detach-end':{
        const ref:EndRef={route:el.dataset.rid||'',end:el.dataset.end==='start'?'start':'end',branch:el.dataset.branch}
        const at=act==='detach-end'?beside(p,ref):undefined
        if(act==='detach-end'&&!at)break
        checkpoint()
        const why=at?moveEnd(p,ref,{at}):trimTo(p,ref,id)?'':'This route can’t end there'
        changed()
        if(why)toast(why)
        break
      }
      case 'detach-bend':{
        checkpoint()
        const own=detachBend(p,el.dataset.rid||'',id)
        changed()
        if(own){setSel({kind:'stop',id:own.id});draw();toast(`Detached ${route(el.dataset.rid)?.name||'the route'}. Drag its bend to place it.`)}
        break
      }
      case 'stop-service':{const k=route(inspector.dataset.id||'');if(k)editService(k);break}
      case 'edit-branch':{const k=route(inspector.dataset.id||''),b=k?.branches?.find(x=>x.id===el.dataset.branch);if(k&&b)editBranch(k,b);break}
      case 'drop-branch':{const k=route(inspector.dataset.id||'');if(k&&el.dataset.branch)dropBranch(k,el.dataset.branch);break}
      case 'add-branch':{
        const k=route(el.dataset.rid)
        if(!k)break
        const parent=k.stops.includes(id)?undefined:k.branches?.find(b=>b.stops.includes(id))?.id
        addBranch(k,id,parent);break
      }
      case 'cap-start':case 'cap-end':if(r){checkpoint();toggleCap(r,act==='cap-start'?'start':'end');refresh(r.id);changed()}break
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
        else {delete p.mods;delete p.badgeScale;delete p.badgeEvery;delete p.badgeMerge;delete p.laneGap}
        swapPanel(editor?.reopen??styleSettings);changed();break
      case 'styles':styleSettings();break
      case 'style-gallery':styleGallery();break
      case 'customize-style':customizeSettings();break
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
          swapPanel(editor?.reopen??styleSettings)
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
        if(simplifying&&act==='snap'){simplifyGrid(simplifying,{snap:!p.snap});break}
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
      case 'pick-done':stopPicking();break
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
    if(t.dataset.service){
      const r=route(t.dataset.service)!,s=stop(t.dataset.stop!)!
      const insert=!hasStop(r,s.id)?segmentAt(s,r.id):undefined
      if(!insert&&!hasStop(r,s.id))return
      checkpoint()
      if(insert){const {list,at}=segmentList(insert);list.splice(at,0,s.id)}
      setService(r,s.id,t.checked)
      changed(s.id)
    }
    if(t.dataset.swap&&inspector.dataset.id){toggleSwap(inspector.dataset.id,t.dataset.swap);return}
    if(t.hasAttribute('data-grid-size')&&simplifying)simplifyGrid(simplifying,{grid:gridSizes[Number(t.value)]})
    else if(t.hasAttribute('data-grid-size')){
      if(!t.dataset.adjusting){checkpoint();t.dataset.adjusting='true'}
      p.grid=gridSizes[Number(t.value)];changed()
    }
    if(t.name==='serviceDay'&&t.type==='radio'){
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
      document.querySelector<HTMLInputElement>('[name=serviceDay]:checked')?.focus({preventScroll:true})
    }
    if(t.id==='pickRoute')changeView(t.value)
    if(t.id==='addRoute'&&t.value){
      const ids=[...(v.routeIds||[]),t.value]
      viewChange({routes:ids},true)
      if(d.fallback)toast(d.fallback)
    }
    if(t.dataset.conn){
      const on=t.value==='arrow',list=(v.arrows||[]).filter(k=>k!==t.dataset.conn)
      viewChange({arrows:on?[...list,t.dataset.conn]:list})
    }
    if(t.name==='layout'&&t.type==='radio'){
      v.layout=t.value as Settings['layout']
      viewChange({layout:v.layout},true);resetPanel()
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
}
// Renaming the project in place in the header.
export function installProjectName(){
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
}
