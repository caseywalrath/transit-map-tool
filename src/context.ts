// Context menus on the map: what lies under the pointer, opening the menu by pointer, long press or
// keyboard, and carrying out its actions.
import {canEdit,minimum} from './features.ts'
import {pt,mean,clamp,type XY} from './model.ts'
import {contextMenu,resolve,type Draft,type MenuTarget} from './contextMenu.ts'
import {svg,menu,toast} from './dom.ts'
import {place,flyTo,zoomBy} from './camera.ts'
import {checkpoint,changed} from './projects.ts'
import {asSheet,hideTip} from './menus.ts'
import {gridPoint,use,placeStop,insertBend,addStopOnRoute,touchInput} from './drawing.ts'
import {startPicking} from './multiSelect.ts'
import {addVertex,addZoneVertex,closeEditor,editNote,editable,owner,dropVertex,refresh,runStraighten,toggleSwap,reorder} from './editors.ts'
import {legendHome} from './panels.ts'
import {editor,p,shape,tool,multi,undo,camera,terrain,route,stop,chosenZone,single,type Target,setCorner,setTool,setSel,setCtx,setDrag,pending,d,sel,zoneDraft,nextBend,last,pressTimer} from './state.ts'
import {render} from './hooks.ts'

export function pickAt(target:Element):Target|undefined{
  const el=target.closest<SVGElement>('[data-kind],[data-hit]')
  if(el?.dataset.hit)return {kind:'route',id:el.dataset.hit,i:0}
  if(el){
    const id=el.dataset.id!
    if(!single()&&!canEdit(p,owner(id)))return
    return {kind:el.dataset.kind!,id,i:Number(el.dataset.i)}
  }
}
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
export function openContext(t:Target|undefined,x:number,y:number,keyboard=false){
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
  const body=contextMenu(p,d,t,{single:single(),tool,draft,others,touch:touchInput})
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
export function keyboardMenu(){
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
export function contextAction(act:string,el:HTMLElement,keyboard:boolean){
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
    // A new route that starts at this stop, shared with the routes already through it.
    case 'ctx-route-from':
      if(!s)break
      use('line')
      if(tool==='line'&&pending)placeStop(pt(s.x,s.y),undefined,false,false)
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
    case 'ctx-select-more':startPicking();break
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
