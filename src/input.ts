// Pointer, touch, wheel and keyboard input on the map: picking what is under the pointer, dragging,
// panning, pinching, marquee selection, clicks for each tool, the label size handle and inset frames.
import {branchOrder} from './branches.ts'
import {presets,canEdit,type Feature} from './features.ts'
import {poke} from './vehicles.ts'
import {pt,scale,plus,minus,mean,length,clamp,anchorFor,setBadgeSpot,type Note,type XY,type Inset} from './model.ts'
import {endBadges,spotFor} from './badges.ts'
import {snap} from './geometry.ts'
import {dragAlong} from './segmentLabels.ts'
import {shapeTarget,shapeAt,setShape,describe,nudge,bendAt,canBend,addBend,type ShapeTarget} from './shaping.ts'
import {resizeInset,resizeInsetSource,zoomInset} from './insets.ts'
import {tools} from './ui.ts'
import {delay} from './whimsy.ts'
import {narrow,phone} from './breakpoints.ts'
import {accent} from './tokens.ts'
import {$,svg,dialog,menu,inspector,mac,bendKey,toast} from './dom.ts'
import {hushed,fromMap,setDrawer} from './sheet.ts'
import {fitMap,place,moved,stopMotion,zoomAt,zoom,zoomBy,fling} from './camera.ts'
import {simplifying,compare} from './simplifyPanel.ts'
import {streetAdjust,endStreetAdjust,zoomStreet} from './streetAdjust.ts'
import {showHelp} from './modal.ts'
import {save,checkpoint,changed,historyChange} from './projects.ts'
import {closeMenu,dismissMenu,setHeldOpen} from './menus.ts'
import {touchInput,setTouchInput,reach,gridPoint,bendSpot,forgetBend,mayJoin,preview,cancel,finish,extend,use,placeStop,insertBend,endStop,segmentAt} from './drawing.ts'
import {openLeg,addVertex,addZoneVertex,closeEditor,backToList,editStop,editNote,copyLabel,editable,edit,remove,duplicate,setRange,dropVertex} from './editors.ts'
import {insetSettings,legendSettings} from './panels.ts'
import {selectable,toggleMulti,deleteSelection,collectGroup,selectArea,pick as pickItem,stopPicking} from './multiSelect.ts'
import {viewDock,viewButton,viewPanel,showViewPanel} from './viewDock.ts'
import {endRef,endCandidate,endPreview,applyEnd} from './endDrag.ts'
import {isJunction,bendUsers,detachBend,joinableBend,joinBends} from './junctions.ts'
import {nearest} from './geometry.ts'
import {pickAt,openContext,keyboardMenu,dropDiagramBend} from './context.ts'
import {editor,p,v,shape,tool,multi,picking,undo,camera,space,terrain,route,stop,chosenZone,single,type Target,drag,setCorner,setDeferredPoints,setSel,setSpace,setMenuAt,setPressTimer,setDrag,corner,d,sel,zoneDraft,nextBend,menuAt,pressTimer} from './state.ts'
import {draw,render,mirrorCaret,resetPanel} from './hooks.ts'

function labelObject(id:string){
  return stop(id)||chosenZone(id)||p.notes.find(n=>n.id===id)
}
export function labelHandle(id:string){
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
let emptyTap:{x:number,y:number,t:number}|undefined,lineTap:{x:number,y:number,t:number}|undefined
// On touch, a tap on open map while drawing a route proposes the next stop; a second tap on it places it.
let candidate:XY|undefined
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
// The route at a junction whose drawn lane passes nearest q; the last of them when none is drawn.
function laneAt(q:XY,id:string){
  const users=bendUsers(p,id)
  let best=users.at(-1)!.id,dist=Infinity
  for(const leg of d.legs){
    if(!users.includes(leg.r))continue
    const track=d.tracks.get(leg.id)||[]
    for(let i=1;i<track.length;i++){const k=length(minus(nearest(q,track[i-1],track[i]),q));if(k<dist){dist=k;best=leg.r.id}}
  }
  return best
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
  if(kind==='legend')return p.legend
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
// One step of a shaping drag. The part of the diagram nearer the anchor stays put on screen, even when
// the diagram's origin moves, so the pointer keeps its place.
let lastTurn=''
function shapeDrag(s:ShapeTarget,t:Target,q:XY){
  const turn=shapeAt(d,v,s,q)
  if(!turn||turn.turn===s.turn&&turn.len===s.len)return
  setShape(p,v,s,turn);draw(t.id)
  const next=shapeTarget(d,v,t)
  if(next){
    const shift=minus(next.pivot,s.pivot)
    if(shift.x||shift.y){camera.center=plus(camera.center,shift);moved()}
    Object.assign(s,next)
  }
  const text=describe(turn,s.kind)
  if(text!==lastTurn){lastTurn=text;toast(text);navigator.vibrate?.(8)}
}
// A label on a stretch of line slides along it and switches sides as the pointer crosses the line.
// A mouse drag well away from the line detaches it; a finger never does.
function dragAnchored(n:Note,q:XY,loc:XY,mouse:boolean){
  const hit=dragAlong(p,d,n,q)
  if(!hit)return
  if(mouse&&hit.dist*camera.scale>90){delete n.on;Object.assign(n,loc);toast('Detached the label from its line');return}
  n.on!.t=hit.t;n.on!.side=hit.side
}
function fingerGap(){const [a,b]=[...fingers.values()];return length(minus(a,b))}

// On a narrow screen the sidebar, a menu or the view panel covers part of the map, and a tap
// meant to put it away often lands on another object. The first press on the map only closes
// what is open; it can still pan or pinch, but it selects, edits and places nothing.
function drawerOpen(){
  return narrow()&&
    (document.body.classList.contains('opened')||!!menu.childElementCount||!viewPanel.hidden)
}
let dismissedAt=-1e9
let lastInsetZoom:{inset:Inset,time:number,history:number}|undefined
function release(){setSpace(false);svg.dataset.tool=tool}
let insetDrag:{index:number,origin:Inset,start:XY,source:boolean,pan:boolean,edge?:string,moved:boolean,pointer:number}|undefined
function releaseInset(e:PointerEvent){
  if(!insetDrag||insetDrag.pointer!==e.pointerId)return
  e.stopImmediatePropagation()
  const {moved}=insetDrag
  insetDrag=undefined
  svg.style.removeProperty('cursor')
  if(moved)changed()
}
// The map's pointer, wheel and keyboard listeners, installed by app.ts in their place among the others.
export function installInput(){
  // A press that misses (or lands only on a zone or basemap area) takes the nearest item within
  // 8 px for a mouse or 22 px for a fingertip, so a line stays easy to hit however far out the view
  // is zoomed. On touch the snapping and closing distances grow too.
  for(const type of ['pointerdown','pointermove'] as const)svg.addEventListener(type,e=>{if(type==='pointerdown'||e.pointerType==='mouse')setTouchInput(e.pointerType!=='mouse')},{capture:true})
  svg.addEventListener('pointerdown',e=>{
    forgetBend()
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
      if(drag?.marquee)$('draft').innerHTML=''
      pinch=fingerGap();pinchMid=mean([...fingers.values()]);setDrag(undefined);emptyTap=undefined
      twoTap=fingers.size===2?{t:performance.now(),gap:pinch,mid:pinchMid,moved:false}:undefined
      return
    }
    panTrail=[]
    if(tool!=='line')candidate=undefined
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
    // While picking, one finger on open map draws the area; two still pan and zoom.
    const marquee=(e.shiftKey||picking)&&e.button===0&&tool==='pointer'&&!target&&inset===undefined&&!space&&!single()
    const unselectedBend=tool==='bend'&&target?.kind==='stop'&&!!stop(target.id)?.bend&&!selected
    // While drawing a route, the stop just placed can be dragged into place; any other drag pans the map.
    const last=tool==='line'&&e.button===0&&!space&&target?.kind==='stop'&&target.id===endStop()?.id?stop(target.id):undefined
    // In a horizontal or vertical Route view a mouse drags any stop, or an arrow's or loop's badge, to shape the
    // diagram; a finger needs the item selected first, so that one finger still pans.
    const shaping=single()&&e.button===0&&!space&&target&&(e.pointerType==='mouse'||target.id===sel?.id)?shapeTarget(d,v,target):undefined
    // Dragging a selected route's end handle moves the end; a click still extends from it.
    const endHandle=tool==='pointer'&&e.button===0&&!space&&!single()&&!editor?.submit&&target?.kind==='extend'&&canEdit(p,'transit')
    const end=endHandle&&route(target.id)?endRef(route(target.id)!,target.i):undefined
    // In Route view a route's badge drags to a new place; a finger needs it selected first.
    const badgeEl=single()&&e.button===0&&!space&&target?.kind==='endBadge'&&(e.pointerType==='mouse'||target.id===sel?.id)?
      svg.querySelector<SVGGElement>(`.endBadge[data-id="${CSS.escape(target.id)}"]`):undefined
    const placed=badgeEl?endBadges(p,v,d).find(b=>b.r.id===target!.id):undefined
    const shown=badgeEl?.getAttribute('transform')?.match(/translate\(([-\d.e]+),([-\d.e]+)\)/)
    const badge=placed&&shown?{pos:pt(Number(shown[1]),Number(shown[2])),from:placed.from,out:placed.out}:undefined
    const pan=!marquee&&!shaping&&!end&&!badge&&(e.button===1||space||single()||unselectedBend||tool==='pointer'&&(!original||!!editor?.submit)||tool==='line'&&!last)
    const start=last?pt(last.x,last.y):original
    setDrag({inset,source:!!frame&&frame.hasAttribute('data-source'),start:place(e),client,center:camera.center,moving:false,pan,target,original:start&&pt(start.x,start.y),marquee,group,shaping,end,badge})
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
    // A fingertip wobbles, so moving an item by touch waits for a clearer movement than a pan does.
    if(!drag.moving&&length(delta)<(drag.pan||e.pointerType==='mouse'?4:10))return
    let t=drag.target
    clearTimeout(pressTimer)
    if(!drag.moving){
      if(drag.group||drag.shaping||drag.badge)checkpoint()
      if(drag.shaping||drag.badge)setSel(t)
      else if(drag.group){/* checkpointed above */}
      else if(!drag.pan&&tool==='pointer'&&t&&drag.original){
        if(editor?.id&&editor.id!==t.id)closeEditor()
        checkpoint();setSel(t)
        // Alt-drag on a junction pulls one route off it: the one whose lane the press was on.
        if(t.kind==='stop'&&e.altKey&&isJunction(p,t.id)){
          const own=detachBend(p,laneAt(drag.start,t.id),t.id,stop(t.id))
          if(own){t={kind:'stop',id:own.id,i:0};drag.target=t;drag.original=pt(own.x,own.y);setSel(t)}
        }
        if(t.kind==='midpoint')drag.original=addVertex(t,drag.start)
        if(t.kind==='zoneMid')drag.original=addZoneVertex(t,drag.start)
        if(t.kind==='corner')setCorner(t.i)
        else setCorner(-1)
      }
      if(!drag.pan&&!drag.shaping&&tool==='bend'){
        if(t?.kind==='stop'&&stop(t.id)?.bend){
          checkpoint();setSel(t)
        }else{
          const s=insertBend(drag.start,t,q)
          if(!s){drag.pan=true}
          else drag.target={kind:'stop',id:s.id,i:0}
          draw()
        }
      }
      if(!drag.pan&&!drag.shaping&&tool==='line'&&drag.original)checkpoint()
      drag.moving=true
    }
    if(drag.marquee){
      const a=drag.start,u=1/camera.scale
      $('draft').innerHTML=`<rect x="${Math.min(a.x,q.x)}" y="${Math.min(a.y,q.y)}" width="${Math.abs(q.x-a.x)}" height="${Math.abs(q.y-a.y)}" fill="${accent}" fill-opacity=".08" stroke="${accent}" stroke-width="${1.5*u}" stroke-dasharray="${5*u} ${4*u}"/>`
      return
    }
    if(drag.end){$('draft').innerHTML=endPreview(drag.end,endCandidate(drag.end,q));svg.dataset.tool='drag';return}
    if(drag.shaping){shapeDrag(drag.shaping,t!,q);return}
    if(drag.badge&&t){setBadgeSpot(p,v,t.id,spotFor(drag.badge,plus(drag.badge.pos,minus(q,drag.start))));draw(t.id);return}
    if(drag.pan){
      camera.center=minus(drag.center,scale(delta,1/camera.scale));moved();svg.dataset.tool='drag'
      const now=performance.now()
      panTrail.push({x:client.x,y:client.y,t:now});while(panTrail.length>3&&panTrail[0].t<now-100)panTrail.shift()
    }else if(drag.group){
      const step=snap(minus(q,drag.start),p.snap?p.grid:0)
      for(const [ref,from] of drag.group)Object.assign(ref,plus(from,step))
      draw()
    }else if(tool==='line'&&t&&drag.original){
      const to=plus(drag.original,minus(q,drag.start))
      Object.assign(stop(t.id)!,stop(t.id)?.bend?bendSpot(t.id,to):gridPoint(to));candidate=undefined;draw()
    }else if(tool==='bend'&&drag.target){
      Object.assign(stop(drag.target.id)!,bendSpot(drag.target.id,q));draw()
    }else if(tool==='pointer'&&t&&drag.original){
      const dest=plus(drag.original,minus(q,drag.start))
      const loc=t.kind==='stop'&&stop(t.id)?.bend?bendSpot(t.id,dest):['stop','vertex','note'].includes(t.kind)?gridPoint(dest):dest
      const f=terrain(t.id)
      if(f&&t.kind==='feature'){
        const delta=minus(f.snap?snap(dest,p.grid):dest,f.points[0])
        f.points=f.points.map(point=>plus(point,delta))
      }
      else if(f&&t.kind==='corner')f.points[t.i]=f.snap?snap(dest,p.grid):dest
      else if(f&&t.kind==='geoLabel'&&f.follow)moveAlong(f,q)
      else if(t.kind==='size')resizeLabel(t,minus(q,drag.start))
      else if(t.kind==='label'){
        const s=stop(t.id)!
        s.anchor??=anchorFor(drag.original)
        s.auto=false;s.label=loc
      }
      else if(t.kind==='note'&&p.notes.find(n=>n.id===t.id)?.on)dragAnchored(p.notes.find(n=>n.id===t.id)!,q,loc,e.pointerType==='mouse')
      else Object.assign(dragPoint(t)!,loc)
      draw()
    }else preview(q,e.shiftKey,bendKey(e))
  })
  svg.addEventListener('pointercancel',e=>{clearTimeout(pressTimer);fingers.delete(e.pointerId);if(drag?.end)$('draft').innerHTML='';setDrag(undefined)})
  svg.addEventListener('pointerleave',e=>{if(!drag&&e.pointerType==='mouse')preview()})
  svg.addEventListener('pointerup',e=>fromMap(()=>{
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
      if(prev.moving)selectArea(prev.start,place(e),e.ctrlKey||e.metaKey||picking)
      return
    }
    if(prev.end&&prev.moving){$('draft').innerHTML='';applyEnd(prev.end,endCandidate(prev.end,place(e)));return}
    if(prev.moving&&prev.pan){candidate=undefined;return}
    if(prev.shaping){lastTurn='';if(prev.moving){changed(t?.id);return}}
    if(prev.badge&&prev.moving){changed(t?.id);return}
    if(prev.moving&&(tool==='pointer'||tool==='bend'||tool==='line')){
      // A bend let go on another route's bend joins it in a junction.
      const moved=t?.kind==='stop'?stop(t.id):undefined
      const onto=moved?.bend?joinableBend(p,moved,.01,moved.id):undefined
      if(onto&&mayJoin(onto.id)&&joinBends(p,moved!.id,onto.id)){setSel({kind:'stop',id:onto.id});changed(onto.id);return}
      changed(t?.kind==='stop'?t.id:undefined);return
    }
    if(space||e.button===1)return
    if(prev.inset!==undefined){insetSettings(prev.inset,prev.source);return}
    const q=place(e)
    if(single()){
      // In a shaped diagram, a double click or double tap on the line adds a bend there, selected,
      // ready to drag. The click is caught here, as the first one redraws the map.
      const now=performance.now(),last=lineTap
      lineTap=t?.kind==='route'&&d.straight?{x:e.clientX,y:e.clientY,t:now}:undefined
      if(lineTap&&last&&now-last.t<320&&Math.hypot(e.clientX-last.x,e.clientY-last.y)<30){
        lineTap=undefined
        const spot=bendAt(d,v,q)
        if(spot&&canBend(d,spot)){checkpoint();const id=addBend(p,v,d,spot);if(id){setSel({kind:'dbend',id});changed();return}}
        else toast('A bend needs a stretch longer than one step')
      }
      setSel(t);draw(t?.id);return
    }
    switch(tool){
      case 'pointer':{
        if(editor?.submit)break
        if(t&&['label','note','zoneLabel','geoLabel'].includes(t.kind)&&!e.shiftKey&&!picking){
          const now=performance.now()
          const again=lastLabelClick?.id===t.id&&now-lastLabelClick.time<550
          lastLabelClick={id:t.id,time:now}
          if(again&&editor?.id===t.id&&!phone()){
            setDrawer(true)
            const field=inspector.querySelector<HTMLInputElement>(t.kind==='geoLabel'?'[name=text]':'[name=name]')
            field?.focus({preventScroll:true});field?.select();mirrorCaret()
            lastLabelClick=undefined
            break
          }
        }else lastLabelClick=undefined
        const member=(e.shiftKey||picking)&&t?selectable(t):undefined
        if(member){if(picking)hushed(()=>pickItem(member));else toggleMulti(member);break}
        if(t?.kind==='extend'){const k=route(t.id);if(k)t.i>=2?extend(k,false,branchOrder(k)[t.i-2]?.id||''):extend(k,t.i===0);break}
        if(t?.kind==='zoneMid'){checkpoint();addZoneVertex(t,q);changed()}
        else if(t?.kind==='corner'||t?.kind==='midpoint'){
          if(t.kind==='midpoint'){checkpoint();addVertex(t,q);changed()}
          else {setCorner(t.i);draw()}
        }
        else if(t&&editor?.id===t.id){
          // A second click on a route opens the settings of the branch under the pointer.
          const r=t.kind==='route'?route(t.id):undefined,b=r&&segmentAt(q,r.id)?.branch
          let opened=false
          if(r)hushed(()=>{opened=openLeg(r,b)})
          if(!opened&&!phone())setDrawer(true)
        }
        else if(t){multi.clear();hushed(()=>edit(t.id))}
        else if(picking)stopPicking()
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
        if(t&&['label','stop','note','zoneLabel'].includes(t.kind))edit(t.id)
        else editNote(gridPoint(q))
        break
      case 'erase':
        if(t?.kind==='label'){checkpoint();stop(t.id)!.hidden=true;changed()}
        else if(t)remove(t.id)
        break
      case 'line':case 'stop':{
        // Touch: a tap on open map shows the next stop and its segment first; tapping that spot again places it.
        if(tool==='line'&&e.pointerType!=='mouse'&&!t&&route()){
          const near=candidate&&length(minus(q,candidate))*camera.scale<reach(22)
          if(!near){candidate=q;preview(q,false,nextBend);break}
          q.x=candidate!.x;q.y=candidate!.y
        }
        candidate=undefined
        hushed(()=>placeStop(q,t,nextBend||bendKey(e),e.shiftKey));break
      }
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
  }))
  svg.addEventListener('dblclick',e=>fromMap(()=>{
    // A tap that only closed a drawer is not half of a double tap.
    if(performance.now()-dismissedAt<800){e.preventDefault();return}
    const t=pick(e)
    if(tool==='line'||tool==='zone'||tool==='terrain')finish()
    else if((tool==='pointer'||tool==='bend')&&t?.kind==='route'&&!single()&&!space&&editable('transit')){
      // Double-clicking a route adds a bend where it was clicked.
      if(insertBend(place(e),t))changed()
    }
    else if(editor?.id&&tool==='pointer'&&!single()&&!phone()){
      const field=inspector.querySelector<HTMLInputElement>(terrain(editor.id)?'[name=text]':'[name=name]')
      field?.focus({preventScroll:true});field?.select();mirrorCaret()
    }
    e.preventDefault()
  }))
  svg.addEventListener('contextmenu',e=>{
    e.preventDefault()
    // A key press or a long touch already opened the menu.
    if(performance.now()-menuAt<600||drag?.moving||drag?.dismiss)return
    openContext(pick(e),e.clientX,e.clientY)
  })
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
    if(drag?.end&&e.key==='Escape'){e.preventDefault();setDrag(undefined);$('draft').innerHTML='';svg.dataset.tool=tool;return}
    if(menu.childElementCount&&e.key==='Escape'){e.preventDefault();dismissMenu();return}
    if(streetAdjust&&e.key==='Escape'&&!dialog.open){e.preventDefault();endStreetAdjust();return}
    if(!viewPanel.hidden&&e.key==='Escape'){
      e.preventDefault();showViewPanel(false);viewButton.focus({preventScroll:true});return
    }
    if(viewDock.contains(e.target as Node)&&(e.key===' '||e.key==='Enter'))return
    if(!dialog.open&&picking&&e.key==='Escape'){e.preventDefault();stopPicking();return}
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
      else if(sel?.kind==='dbend'&&single()){closeMenu();dropDiagramBend(sel.id)}
      else if(sel?.kind==='endBadge'&&single()){closeMenu();checkpoint();setBadgeSpot(p,v,sel.id,{...v.badges?.[sel.id],hidden:true});setSel(undefined);changed()}
      return
    }
    // Arrow keys shape the diagram at the selected stop or arrow, as its menu does.
    const way=({arrowleft:'left',arrowright:'right',arrowup:'longer',arrowdown:'shorter'} as const)[key as 'arrowleft']
    const shaping=way&&single()&&sel?shapeTarget(d,v,sel):undefined
    if(way&&shaping){e.preventDefault();checkpoint();setShape(p,v,shaping,nudge(v,shaping,way));changed(sel!.id);return}
    if(key==='0')fitMap(true)
    if(key==='+'||key==='=')zoomBy(1.4)
    if(key==='-')zoomBy(1/1.4)
    if(key==='?')showHelp()
    const selected=(Object.keys(tools) as (keyof typeof tools)[]).find(t=>tools[t][1].toLowerCase()===key)
    if(selected&&!e.repeat)use(selected)
  })
  window.addEventListener('keyup',e=>{if(e.key===' ')release();if(e.key.toLowerCase()==='c')compare(false)})
  window.addEventListener('blur',release)
}
// Moving, resizing and panning the inset being edited. These run before the map's own handlers.
export function installInsetDrag(){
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
  svg.addEventListener('pointerup',releaseInset,true)
  svg.addEventListener('pointercancel',releaseInset,true)
}
