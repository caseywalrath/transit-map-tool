// Drawing on the map with the tools: routes stop by stop, stops on lines,
// bends, zones and basemap shapes, the preview under the pointer, and leaving a tool.
import {minimum,insertFeature} from './features.ts'
import {drawFeature,vertices} from './scenery.ts'
import {modeStyle,dashArray,lineColor,themeFor} from './styles.ts'
import {rayPoint} from './straighten.ts'
import {runsOn,pt,minus,uid,length,stopAt,palette,type Route,type Branch,type XY,type Stop} from './model.ts'
import {isLoop,hasStop,allStops} from './branches.ts'
import {rounded,nearest,snap,elbow,coord} from './geometry.ts'
import type {Segment} from './corridors.ts'
import {drawZone,type Selection} from './render.ts'
import type {Tool} from './ui.ts'
import {stopName} from './whimsy.ts'
import {joinableBend} from './junctions.ts'
import {accent} from './tokens.ts'
import {$,svg,toast} from './dom.ts'
import {type Target,activeBranch,branchDraft,setActiveBranch,setBranchDraft,editor,p,shape,pending,v,d,tool,front,zoneDraft,bendRoute,nextBend,multi,camera,drag,route,stop,single,
  setShape,setPending,setCorner,setShowVertices,setDeferredPoints,setTool,setSel,setActive,setFront,setZoneDraft,setBendRoute,setNextBend,setBatching,setPicking} from './state.ts'
import {setDrawer} from './sheet.ts'
import {closeMenu} from './menus.ts'
import {setStreetAdjust} from './streetAdjust.ts'
import {checkpoint,changed} from './projects.ts'
import {render,closeEditor,editable,editRoute,editStop,editFeature} from './hooks.ts'

export let touchInput=false
export const setTouchInput=(x:boolean)=>touchInput=x
export const reach=(px:number)=>touchInput?Math.round(px*1.7):px
export function gridPoint(q:XY){return snap(q,p.snap?p.grid:0)}
function nearStop(q:XY){
  return [...d.stops.values()].filter(s=>!s.bend).find(s=>length(minus(s,q))*camera.scale<reach(13)||length(minus(s,gridPoint(q)))<.01)
}
// Another route's bend near q that a new bend on r would join, making a junction.
function nearBend(q:XY,r?:Route){
  return joinableBend(p,gridPoint(q),reach(13)/camera.scale,undefined,r)
}
// Where a dragged bend goes: onto a bend it would join when close to one, otherwise the grid point.
// One it started close to, such as the junction it was just detached from, takes it back only once it has
// been out of reach, or has come at least halfway closer.
let leaving:{id:string,from:Map<string,number>}|undefined
export const forgetBend=()=>{leaving=undefined}
export function bendSpot(id:string,q:XY){
  const within=reach(13)/camera.scale
  if(leaving?.id!==id){
    const s=stop(id)!
    leaving={id,from:new Map(p.stops.filter(k=>k.bend&&k.id!==id).map(k=>[k.id,length(minus(k,s))] as const).filter(([,n])=>n<=within))}
  }
  for(const k of leaving.from.keys()){const s=stop(k);if(!s||length(minus(s,q))>within)leaving.from.delete(k)}
  const near=joinableBend(p,q,within,id),start=near&&leaving.from.get(near.id)
  return near&&(start===undefined||length(minus(near,q))<=start/2&&start>.01)?pt(near.x,near.y):gridPoint(q)
}
// Whether the bend just dragged may join the bend it was let go on.
export const mayJoin=(id:string)=>!((leaving?.from.get(id)??1)<=.01)
// The stop list the line tool adds to: the main line, or the branch being drawn.
export function drawnBranch(r=route()){
  if(!r)return
  return branchDraft&&branchDraft.id===activeBranch?branchDraft:r.branches?.find(b=>b.id===activeBranch)
}
export function endStop(){
  const r=route()
  if(!r)return
  const b=drawnBranch(r)
  if(b)return stop(b.stops.at(-1)||b.from)
  return stop(front?r.stops[0]:r.stops.at(-1)!)
}
// Starts drawing a new branch of r from one of its stops; it joins the route with its first stop.
export function addBranch(r:Route,from:string,parent?:string){
  if(!editable('transit'))return
  if(isLoop(r)){toast('A loop route can’t have branches');return}
  if(!runsOn(r,v.serviceDay))v.serviceDay=undefined
  cancel();setActive(r.id);setFront(false);setTool('line')
  const b:Branch={id:uid().slice(0,8),from,stops:[]}
  if(parent)b.parent=parent
  setBranchDraft(b);setActiveBranch(b.id)
  toast('Drawing a branch. Place its stops, then press Done.')
  render()
}
// Where a segment's stops live: the main line's list, or its branch's, which starts after the fork stop.
export function segmentList(seg:{r:Route,branch?:Branch,index:number}){
  return seg.branch?{list:seg.branch.stops,at:seg.index-1}:{list:seg.r.stops,at:seg.index}
}
export function preview(q?:XY,flip=false,alt=false){
  const g=$('draft')
  if(!g)return
  let body=editor?.preview?.()||''
  if(shape){
    const points=[...shape.points,...q?[shape.snap?snap(q,p.grid):q]:[]]
    const draft={...shape,points}
    body=drawFeature(draft,themeFor(p))+vertices(draft,camera.scale,-1,true)
  }
  if(tool==='zone'&&zoneDraft){
    const points=[...zoneDraft.points,...q?[gridPoint(q)]:[]]
    body=drawZone(points,zoneDraft.color)+points.map(point=>`<circle cx="${point.x}" cy="${point.y}" r="6" fill="white" stroke="${zoneDraft!.color}" stroke-width="3"/>`).join('')
  }
  if(q&&(tool==='line'||tool==='stop')){
    const bend=tool==='line'&&(nextBend||alt)
    const a=endStop(),near=bend?tool==='line'&&nearBend(q,route()):nearStop(q)
    const b=near||(tool==='line'&&p.angles&&a?rayPoint(a,q,p.snap?p.grid:0):gridPoint(q)),color=tool==='line'&&route()?lineColor(p,route()!):accent
    if(a&&tool==='line'){
      const style=modeStyle(p,route()!.mode),theme=themeFor(p),width=theme.width*style.width/100
      body+=`<path d="${rounded([a,...elbow(a,b,flip!==front),b],theme.radius)}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dashArray(style.pattern,width)}" fill="none" stroke-linecap="round" opacity=".55"/>`
    }
    body+=`<g transform="translate(${coord(b)})"><circle r="15" fill="${color}" opacity=".22"/>${bend?`<rect x="-5" y="-5" width="10" height="10" transform="rotate(45)" fill="white" stroke="${accent}" stroke-width="2.5"/>`:`<circle r="7" fill="white" stroke="${color}" stroke-width="3"/>`}</g>`
  }
  if(tool==='bend'&&q&&!drag){
    const segment=segmentAt(q,bendRoute)
    if(segment&&length(minus(q,segment.pos))*camera.scale<reach(18))body+=`<g transform="translate(${coord(gridPoint(segment.pos))})"><rect x="-5" y="-5" width="10" height="10" transform="rotate(45)" fill="white" stroke="${accent}" stroke-width="2.5"/></g>`
  }
  g.innerHTML=body
}
export function cancel(){
  closeEditor()
  setShape(undefined);setCorner(-1);setShowVertices(true);setPending(undefined);setDeferredPoints([])
  setStreetAdjust(undefined)
  setZoneDraft(undefined);setSel(undefined);setNextBend(false);setBendRoute('');setTool('pointer');setFront(false);closeMenu();multi.clear()
  setActiveBranch('');setBranchDraft(undefined)
  setDrawer(false)
}
export function finish(){
  if(shape){
    if(shape.points.length<minimum(shape.kind)){toast('Add more points to finish');return}
    const f=shape;cancel();checkpoint();p.scenery=true;insertFeature(p,f)
    editFeature(f);changed();return
  }
  if(tool==='zone'&&zoneDraft){
    if(zoneDraft.points.length<3){toast('Place at least three corners');return}
    const z=zoneDraft;cancel();checkpoint();p.zones.push(z);setSel({id:z.id,kind:'zone'});changed();return
  }
  cancel();render()
}
export function extend(r:Route,start=false,branch=''){
  if(!editable('transit'))return
  if(!runsOn(r,v.serviceDay))v.serviceDay=undefined
  cancel();setActive(r.id);setFront(start&&!branch);setTool('line');setActiveBranch(branch)
  if(!r.visible){checkpoint();r.visible=true;changed()}
  else render()
}
export function use(t:Tool){
  if(single()&&t!=='pointer')return
  if(t!=='pointer')setPicking(false)
  if(['line','bend','stop'].includes(t)&&!editable('transit')||t==='zone'&&!editable('zones')||['text','landmark'].includes(t)&&!editable('labels'))return
  if(editor&&t==='pointer'&&!pending){
    setTool(t);render();return
  }
  cancel()
  if(t==='line'){
    editRoute()
    setTool('line');setDrawer(false)
    svg.focus({preventScroll:true});render();return
  }
  if(t==='zone')setZoneDraft({id:uid(),color:palette[(4+p.zones.length)%palette.length],name:'Zone '+(p.zones.length+1),type:'Microtransit',points:[],visible:true,label:pt()})
  setTool(t);render()
}
type Match={r:Route,branch?:Branch,leg:string,index:number,pos:XY}
export function segmentAt(q:XY,id?:string){
  let best=Infinity,match:Match|undefined
  for(const edges of d.segments.values()){
    for(const s of edges){
      if(id&&id!==s.r.id||!p.routes.includes(s.r))continue
      const pos=nearest(q,s.a,s.b),dist=length(minus(pos,q))
      if(dist<best&&(id||dist*camera.scale<reach(13))){best=dist;match={r:s.r,branch:s.branch,leg:s.leg,index:s.index,pos}}
    }
  }
  return match
}
// The other routes running alongside a route's line at a point: those whose stretch on the same
// line overlaps it there.
export function lanesAt(q:XY,id:string){
  let best=Infinity,edge:Segment|undefined
  for(const s of d.segments.values())for(const e of s){
    if(e.r.id!==id)continue
    const dist=length(minus(nearest(q,e.a,e.b),q))
    if(dist<best){best=dist;edge=e}
  }
  if(!edge)return []
  const at=nearest(q,edge.a,edge.b),t=at.x*edge.axis.x+at.y*edge.axis.y
  return [...new Set(edge.peers.filter(e=>e.r.id!==id&&e.lo<=t+.5&&e.hi>=t-.5).map(e=>e.r.id))]
}
// Every route whose line runs through a point, so a stop placed on a shared
// corridor is served by each route there rather than only the nearest one.
function segmentsThrough(q:XY,at:XY,first:Match){
  const list=[first]
  for(const edges of d.segments.values()){
    if(!edges.length||edges[0].r===first.r||!p.routes.includes(edges[0].r))continue
    let best=Infinity,match:Match|undefined
    for(const s of edges){
      const pos=nearest(at,s.a,s.b),dist=Math.min(length(minus(pos,at)),length(minus(nearest(q,s.a,s.b),q)))
      if(dist<best){best=dist;match={r:s.r,branch:s.branch,leg:s.leg,index:s.index,pos}}
    }
    if(match&&best<1&&!list.some(m=>m.r===match!.r))list.push(match)
  }
  return list
}
function insertOnRoutes(s:Stop,q:XY,first:Match){
  for(const seg of segmentsThrough(q,s,first)){
    if(hasStop(seg.r,s.id))continue
    if(allStops(seg.r).some(k=>length(minus(stop(k)!,s))<.01))continue
    const {list,at}=segmentList(seg)
    list.splice(at,0,s.id)
  }
}
export function placeStop(q:XY,target:Selection|undefined,bend:boolean,reverse:boolean){
  const r=route()
  // A bend placed on another route's bend shares it: the two routes meet in a junction there.
  const old=bend&&tool==='line'?nearBend(q,r):nearStop(q)
  if(tool==='stop'&&old){editStop(stop(old.id)!);return}
  const segment=tool==='stop'?segmentAt(q,target?.kind==='route'?target.id:undefined):undefined
  const branch=tool==='line'&&r?drawnBranch(r):undefined
  // A branch never runs back over its route.
  if(branch&&old&&(hasStop(r!,old.id)||old.id===branch.from)){toast('A branch can’t return to its route');return}
  // Clicking the far end of the route closes it into a loop.
  if(tool==='line'&&r&&!branch&&old&&!pending&&r.stops.length>2&&!r.loop&&!r.branches?.length&&old.id===(front?r.stops.at(-1):r.stops[0])){
    checkpoint();r.loop=true;cancel();setSel({kind:'route',id:r.id});toast('Loop closed');changed();return
  }
  const anchor=tool==='line'&&r&&p.angles?endStop():undefined
  const point=old||(anchor?rayPoint(anchor,q,p.snap?p.grid:0):gridPoint(segment?.pos||q))
  const s=old||stopAt(point,stopName(p))
  if(!old&&bend&&tool==='line'){s.bend=true;s.name='Bend'}
  if(tool==='line'&&r){
    const a=endStop()
    if(a&&(a.id===s.id||length(minus(s,a))<.01))return
    setNextBend(false)
    checkpoint()
    if(pending){p.routes.push(pending);setPending(undefined);closeEditor()}
    if(branch&&branch===branchDraft){(r.branches??=[]).push(branch);setBranchDraft(undefined)}
    const add=(id:string)=>branch?branch.stops.push(id):front?r.stops.unshift(id):r.stops.push(id)
    if(a&&reverse){
      const b=elbow(a,s,!front||!!branch)[0]
      if(b){
        const join=joinableBend(p,b,.01,undefined,r)
        if(join)add(join.id)
        else{const via=stopAt(b,'Bend');via.bend=true;p.stops.push(via);add(via.id)}
      }
    }
    add(s.id)
  }else{
    checkpoint()
    if(segment)insertOnRoutes(s,segment.pos,segment)
  }
  if(!old)p.stops.push(s)
  changed(s.id)
}
export function insertBend(q:XY,t?:Target,dest?:XY){
  const seg=segmentAt(q,bendRoute||(t?.kind==='route'?t.id:undefined))
  if(!seg||length(minus(seg.pos,q))*camera.scale>Math.max(reach(17),14*camera.scale))return
  const pos=gridPoint(dest||seg.pos)
  const {list,at}=segmentList(seg),line=seg.branch?[seg.branch.from,...list]:list
  if(!dest&&[seg.index-1,seg.index%line.length].some(i=>length(minus(stop(line[i])!,pos))<.01)){
    toast('Choose a point between stops or drag the line');return
  }
  // A click onto another route's bend joins it; a drag places a new bend that may join one when dropped.
  const join=dest?undefined:joinableBend(p,pos,reach(13)/camera.scale,undefined,seg.r)
  checkpoint()
  const s=join||{...stopAt(pos,'Bend'),bend:true}
  if(!join)p.stops.push(s)
  list.splice(at,0,s.id)
  setSel({kind:'stop',id:s.id})
  return s
}
export function addStopOnRoute(q:XY,id:string){
  if(!editable('transit'))return
  const seg=segmentAt(q,id)
  if(!seg)return
  const pos=gridPoint(seg.pos)
  if(allStops(seg.r).some(k=>length(minus(stop(k)!,pos))<.01)){toast('Choose a point between stops');return}
  const old=p.stops.find(s=>!s.bend&&length(minus(s,pos))<.01)
  checkpoint()
  const s=old||stopAt(pos,stopName(p))
  if(!old)p.stops.push(s)
  insertOnRoutes(s,seg.pos,seg)
  editStop(s);changed(s.id)
}
