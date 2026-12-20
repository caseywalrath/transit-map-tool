// Drawing on the map with the tools: routes stop by stop or by a dragged stroke, stops on lines,
// bends, zones and basemap shapes, the preview under the pointer, and leaving a tool.
import {minimum,insertFeature} from './features.ts'
import {drawFeature,vertices} from './scenery.ts'
import {modeStyle,dashArray,lineColor,themeFor} from './styles.ts'
import {rayPoint} from './straighten.ts'
import {runsOn,pt,minus,uid,length,stopAt,palette,type Route,type XY,type Stop} from './model.ts'
import {rounded,nearest,snap,elbow,coord} from './geometry.ts'
import {drawZone,type Selection} from './render.ts'
import type {Tool} from './ui.ts'
import {stopName} from './whimsy.ts'
import {accent} from './tokens.ts'
import {$,svg,toast} from './dom.ts'
import {type Target,editor,p,shape,pending,v,d,tool,front,zoneDraft,bendRoute,nextBend,multi,camera,drag,route,stop,single,
  setShape,setPending,setCorner,setShowVertices,setDeferredPoints,setTool,setSel,setActive,setFront,setZoneDraft,setBendRoute,setNextBend,setBatching} from './state.ts'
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
function endStop(){
  const r=route()
  return r?stop(front?r.stops[0]:r.stops.at(-1)!):undefined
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
    const a=endStop(),near=!bend&&nearStop(q)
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
export function extend(r:Route,start=false){
  if(!editable('transit'))return
  if(!runsOn(r,v.serviceDay))v.serviceDay=undefined
  cancel();setActive(r.id);setFront(start);setTool('line')
  if(!r.visible){checkpoint();r.visible=true;changed()}
  else render()
}
export function use(t:Tool){
  if(single()&&t!=='pointer')return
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
export function segmentAt(q:XY,id?:string){
  let best=Infinity,match:{r:Route,index:number,pos:XY}|undefined
  for(const [rid,edges] of d.segments){
    if(id&&id!==rid)continue
    for(const s of edges){
      const pos=nearest(q,s.a,s.b),dist=length(minus(pos,q))
      if(dist<best&&(id||dist*camera.scale<reach(13))){best=dist;match={r:s.r,index:s.index,pos}}
    }
  }
  return match
}
// Every route whose line runs through a point, so a stop placed on a shared
// corridor is served by each route there rather than only the nearest one.
function segmentsThrough(q:XY,at:XY,first:{r:Route,index:number,pos:XY}){
  const list=[first]
  for(const [rid,edges] of d.segments){
    if(rid===first.r.id)continue
    let best=Infinity,match:{r:Route,index:number,pos:XY}|undefined
    for(const s of edges){
      const pos=nearest(at,s.a,s.b),dist=Math.min(length(minus(pos,at)),length(minus(nearest(q,s.a,s.b),q)))
      if(dist<best){best=dist;match={r:s.r,index:s.index,pos}}
    }
    if(match&&best<1)list.push(match)
  }
  return list
}
function insertOnRoutes(s:Stop,q:XY,first:{r:Route,index:number,pos:XY}){
  for(const seg of segmentsThrough(q,s,first)){
    if(seg.r.stops.includes(s.id))continue
    if(seg.r.stops.some(k=>length(minus(stop(k)!,s))<.01))continue
    seg.r.stops.splice(seg.index,0,s.id)
  }
}
export function placeStop(q:XY,target:Selection|undefined,bend:boolean,reverse:boolean){
  const old=bend&&tool==='line'?undefined:nearStop(q)
  if(tool==='stop'&&old){editStop(stop(old.id)!);return}
  const r=route()
  const segment=tool==='stop'?segmentAt(q,target?.kind==='route'?target.id:undefined):undefined
  // Clicking the far end of the route closes it into a loop.
  if(tool==='line'&&r&&old&&!pending&&r.stops.length>2&&!r.loop&&old.id===(front?r.stops.at(-1):r.stops[0])){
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
    if(a&&reverse){
      const b=elbow(a,s,!front)[0]
      if(b){const via=stopAt(b,'Bend');via.bend=true;p.stops.push(via);front?r.stops.unshift(via.id):r.stops.push(via.id)}
    }
    if(front)r.badges[0]=pt();else r.badges[1]=pt()
    front?r.stops.unshift(s.id):r.stops.push(s.id)
  }else{
    checkpoint()
    if(segment)insertOnRoutes(s,segment.pos,segment)
  }
  if(!old)p.stops.push(s)
  changed(s.id)
}
// Drag to draw: the stroke is a guide while held, then simplified into bends with a stop where it ends.
export function previewStroke(points:XY[]){
  const g=$('draft'),r=route()
  if(!g||!r)return
  const a=endStop(),line=[...a?[a]:[],...points]
  g.innerHTML=`<path d="M${line.map(coord).join('L')}" stroke="${lineColor(p,r)}" stroke-width="${3/camera.scale}" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".7"/>`
}
export function simplify(points:XY[],tolerance:number):XY[]{
  if(points.length<3)return points
  const a=points[0],b=points.at(-1)!
  let worst=0,at=0
  for(let i=1;i<points.length-1;i++){
    const dist=length(minus(points[i],nearest(points[i],a,b)))
    if(dist>worst){worst=dist;at=i}
  }
  if(worst<=tolerance)return [a,b]
  return [...simplify(points.slice(0,at+1),tolerance).slice(0,-1),...simplify(points.slice(at),tolerance)]
}
export function commitStroke(stroke:XY[]){
  const r=route()
  if(!r)return
  // A stroke that starts at the first stop extends the start of the route.
  const first=stop(r.stops[0]),last=stop(r.stops.at(-1)!),near=(s:Stop|undefined)=>!!s&&length(minus(s,stroke[0]))*camera.scale<reach(16)
  if(r.stops.length>1&&near(first)&&!near(last))setFront(true)
  else if(near(last))setFront(false)
  const tolerance=Math.max(10/camera.scale,p.snap?p.grid/2:0)
  const points=simplify(stroke,tolerance)
  // Without a route to extend, where the stroke begins is the first stop.
  const corners=endStop()?points.slice(1):points
  checkpoint();setBatching(true)
  try{
    corners.forEach((q,i)=>{
      const end=i===corners.length-1||!endStop()&&i===0
      placeStop(q,undefined,!end&&!nearStop(q),false)
    })
  }finally{setBatching(false)}
  setNextBend(false)
}
export function insertBend(q:XY,t?:Target,dest?:XY){
  const seg=segmentAt(q,bendRoute||(t?.kind==='route'?t.id:undefined))
  if(!seg||length(minus(seg.pos,q))*camera.scale>Math.max(reach(17),14*camera.scale))return
  const pos=gridPoint(dest||seg.pos)
  if(!dest&&[seg.index-1,seg.index%seg.r.stops.length].some(i=>length(minus(stop(seg.r.stops[i])!,pos))<.01)){
    toast('Choose a point between stops or drag the line');return
  }
  checkpoint()
  const s=stopAt(pos,'Bend')
  s.bend=true
  p.stops.push(s);seg.r.stops.splice(seg.index,0,s.id)
  setSel({kind:'stop',id:s.id})
  return s
}
export function addStopOnRoute(q:XY,id:string){
  if(!editable('transit'))return
  const seg=segmentAt(q,id)
  if(!seg)return
  const pos=gridPoint(seg.pos)
  if(seg.r.stops.some(k=>length(minus(stop(k)!,pos))<.01)){toast('Choose a point between stops');return}
  const old=p.stops.find(s=>!s.bend&&length(minus(s,pos))<.01)
  checkpoint()
  const s=old||stopAt(pos,stopName(p))
  if(!old)p.stops.push(s)
  insertOnRoutes(s,seg.pos,seg)
  editStop(s);changed(s.id)
}
// Multi-select: shift+click toggles an item, shift+drag selects an area.
