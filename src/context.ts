// Context menus on the map: what lies under the pointer, opening the menu by pointer, long press or
// keyboard, and carrying out its actions.
import {canEdit,minimum} from './features.ts'
import {pt,mean,clamp,toggleCap,setBadgeSpot,restack,type XY} from './model.ts'
import {contextMenu,resolve,type Draft,type MenuTarget} from './contextMenu.ts'
import {svg,menu,toast,mac} from './dom.ts'
import {place} from './camera.ts'
import {checkpoint,changed,historyChange} from './projects.ts'
import {asSheet,hideTip} from './menus.ts'
import {gridPoint,use,placeStop,insertBend,addStopOnRoute,segmentAt,lanesAt,touchInput} from './drawing.ts'
import {startPicking} from './multiSelect.ts'
import {editBranch,detachNote,addVertex,addZoneVertex,closeEditor,editNote,editable,owner,dropVertex,refresh,runStraighten,toggleSwap,reorder} from './editors.ts'
import {legendHome} from './panels.ts'
import {editor,p,v,shape,tool,multi,undo,redo,camera,terrain,route,stop,chosenZone,single,type Target,setCorner,setTool,setSel,setCtx,setDrag,pending,d,sel,zoneDraft,nextBend,last,pressTimer} from './state.ts'
import {render} from './hooks.ts'
import {placeSegmentLabels} from './segmentLabels.ts'
import {shapeTarget,shapeName,setShape,nudge,straightenFrom,bendAt,canBend,addBend,removeBend,setDetour} from './shaping.ts'
import {describeChange} from './changeLabel.ts'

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
  // In a shaped Route view a stop or an arrow has its own items.
  const shaping=single()&&!draft?shapeTarget(d,v,t):undefined
  // On a shaped diagram's line, a bend can be added where the menu opened.
  const lineSpot=single()&&!draft&&!shaping&&t?.kind==='route'?bendAt(d,v,place({clientX:x,clientY:y})):undefined
  // A route's badge in Route view can be hidden or put back in its usual place.
  const badgeHit=single()&&!draft&&t?.kind==='endBadge'?p.routes.find(k=>k.id===t!.id):undefined
  if(!o&&!legendHit&&!shaping&&!badgeHit)t=undefined
  // Select the item, as a click would, but keep the sidebar on the list until an action needs it.
  if(o&&t&&!editor?.submit&&!multi.has(o.obj.id)){
    if(editor?.id&&editor.id!==o!.obj.id)closeEditor()
    setSel(t);setCorner(t.kind==='corner'?t.i:-1)
    render()
  }
  const others=keyboard||draft||single()||legendHit?[]:underPointer(x,y,o?.obj.id)
  if((shaping||badgeHit)&&t){setSel(t);render()}
  const spot=badgeHit&&v.badges?.[badgeHit.id]
  const badgeMenu=badgeHit&&{id:badgeHit.id,moved:spot?.along!==undefined||spot?.across!==undefined}
  const shape=shaping&&{kind:shaping.kind,name:shapeName(p,shaping),turn:shaping.turn,len:shaping.len,min:shaping.min,max:shaping.max,saved:shaping.saved}
  const seg=o?.type==='route'&&t?.kind==='route'?segmentAt(place({clientX:x,clientY:y}),o.obj.id):undefined
  const branch=seg?.branch&&{id:seg.branch.id}
  // A route's menu acts on the end nearer the pointer, and swaps lanes only with the routes beside it there.
  const at=place({clientX:x,clientY:y})
  const end=o?.type==='route'?nearerEnd(o.obj.stops,at):undefined
  const lanes=o?.type==='route'&&t?.kind==='route'&&!keyboard?lanesAt(at,o.obj.id):undefined
  const history={undo:undo.length?describeChange(undo.at(-1)!,p)?.label??'last change':undefined,redo:redo.length?describeChange(p,redo.at(-1)!)?.label??'last change':undefined,mod:mac?'⌘':'Ctrl '}
  const body=contextMenu(p,d,t,{single:single(),tool,draft,others,touch:touchInput,shape,branch,history,addBend:lineSpot?canBend(d,lineSpot):undefined,badge:badgeMenu||undefined,end,lanes})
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
function nearerEnd(ids:string[],q:XY):'start'|'end'{
  const a=stop(ids[0]),b=stop(ids.at(-1)!)
  if(!a||!b)return 'end'
  return Math.hypot(a.x-q.x,a.y-q.y)<Math.hypot(b.x-q.x,b.y-q.y)?'start':'end'
}
function screenPoint(q:XY){
  const r=svg.getBoundingClientRect()
  return pt(clamp(r.left+r.width/2+(q.x-camera.center.x)*camera.scale,r.left+8,r.right-8),clamp(r.top+r.height/2+(q.y-camera.center.y)*camera.scale,r.top+8,r.bottom-8))
}
// Removes a bend from a shaped diagram, as one undo step.
export function dropDiagramBend(id:string){
  checkpoint()
  if(!removeBend(p,v,d,id)){undo.pop();return}
  setSel(undefined);changed()
}
// Shift F10 or the Menu key opens the menu for the selection, or for the middle of the map.
export function keyboardMenu(){
  const shaped=sel&&single()?shapeTarget(d,v,sel):undefined
  if(shaped){const at=screenPoint(shaped.pivot);openContext({i:0,...sel!} as Target,at.x,at.y,true);return}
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
// A label on the stretch of line under the point, between the stops on either side of it.
export function addSegmentLabel(q:XY,id:string){
  const seg=segmentAt(q,id)
  const leg=seg&&d.legs.find(l=>l.id===seg.leg)
  if(!seg||!leg)return
  const real=(k:string)=>!stop(k)?.bend
  let i=Math.min(seg.index,leg.stops.length-1)-1,j=Math.min(seg.index,leg.stops.length-1)
  while(i>0&&!real(leg.stops[i]))i--
  while(j<leg.stops.length-1&&!real(leg.stops[j]))j++
  const from=leg.stops[Math.max(0,i)],to=leg.stops[j]
  if(!from||!to||from===to)return
  editNote(seg.pos,undefined,false,{route:seg.r.id,from,to})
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
    case 'ctx-add-stop':addStopOnRoute(c.q,id);break
    case 'ctx-undo':case 'ctx-redo':historyChange(act==='ctx-undo');break
    case 'ctx-branch':{const b=r?.branches?.find(k=>k.id===el.dataset.branch);if(r&&b)editBranch(r,b);break}
    case 'ctx-add-label':if(editable('labels'))addSegmentLabel(c.q,id);break
    case 'ctx-add-bend':
      if(editable('transit')&&insertBend(c.q,{kind:'route',id,i:0}))changed()
      break
    case 'ctx-add-dbend':{
      const spot=bendAt(d,v,c.q)
      if(!spot||!canBend(d,spot))break
      checkpoint()
      const id=addBend(p,v,d,spot)
      if(id){setSel({kind:'dbend',id});changed()}
      break
    }
    case 'ctx-hide-badge':if(c.t?.kind==='endBadge'){checkpoint();setBadgeSpot(p,v,c.t.id,{...v.badges?.[c.t.id],hidden:true});setSel(undefined);changed()}break
    case 'ctx-reset-badge':if(c.t?.kind==='endBadge'){checkpoint();setBadgeSpot(p,v,c.t.id);changed(c.t.id)}break
    case 'ctx-remove-dbend':if(c.t?.kind==='dbend')dropDiagramBend(c.t.id);break
    case 'ctx-shape':case 'ctx-detour':case 'ctx-straighten-here':{
      const s=shapeTarget(d,v,c.t)
      if(!s)break
      checkpoint()
      if(act==='ctx-shape')setShape(p,v,s,nudge(v,s,el.dataset.way as 'left'))
      else if(act==='ctx-detour')setDetour(p,v,s,el.dataset.way as 'line')
      else straightenFrom(p,v,d,s)
      changed(c.t?.id)
      break
    }
    case 'ctx-cap':if(r){checkpoint();toggleCap(r,el.dataset.end as 'start'|'end');refresh(id);changed()}break
    case 'ctx-straighten':if(r)runStraighten(r);break
    case 'ctx-stack':if(r){checkpoint();restack(p,r,el.dataset.to==='back'?'back':'front');refresh(id);changed()}break
    case 'ctx-swap':if(r&&el.dataset.with)toggleSwap(r.id,el.dataset.with);break
    case 'ctx-legend-reset':if(p.legend){checkpoint();Object.assign(p.legend,legendHome());changed()}break
    case 'ctx-stop-label':
      if(s){checkpoint();s.hidden=!s.hidden;if(!s.hidden)p.labels=true;refresh(id);changed()}
      break
    case 'ctx-zone-vertex':
      if(z&&z.points.length>3){checkpoint();z.points.splice(i,1);changed()}
      break
    // Without a side set, the label is on whichever side it was placed; switching takes the other.
    case 'ctx-note-side':if(n?.on){
      checkpoint()
      const now=n.on.side||placeSegmentLabels(p,v,d).find(l=>l.note===n)?.side||'left'
      n.on.side=now==='left'?'right':'left';refresh(id);changed()
    }break
    case 'ctx-note-detach':if(n)detachNote(n);break
    case 'ctx-note-name':if(n){checkpoint();n.hidden=!n.hidden;refresh(id);changed()}break
    case 'ctx-order':if(f)reorder(f,el.dataset.to!);break
    case 'ctx-reverse':
      if(f){checkpoint();f.points.reverse();f.position=100-f.position;refresh(id);changed()}
      break
    case 'ctx-zone-add':if(z){checkpoint();addZoneVertex({kind:'zoneMid',id,i},c.q);changed()}break
    case 'ctx-add-vertex':if(f){checkpoint();addVertex({kind:'midpoint',id,i},c.q);changed()}break
    case 'ctx-drop-vertex':if(f){setCorner(i);dropVertex(f)}break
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
