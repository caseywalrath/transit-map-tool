// Selecting several items: shift-click, picking by touch and area selection, the panel of shared settings and
// arrangement, merging stops, deleting them together and the outline drawn around each.
import {hasStop,allStops} from './branches.ts'
import {presets,canEdit,type Feature} from './features.ts'
import {type Font,fonts} from './styles.ts'
import {type Pattern,patterns,dropEmptyBranches,swapKey,bounds,modes,runsOn,setServiceDay,type ServiceDay,pt,scale,plus,minus,mean,removeStop,removeRoute,type Route,type Note,type Zone,type XY,type Stop} from './model.ts'
import {coord} from './geometry.ts'
import {esc} from './render.ts'
import {serviceControls,item,options,linePicker} from './ui.ts'
import {resolve} from './contextMenu.ts'
import {accent} from './tokens.ts'
import {inspector} from './dom.ts'
import {checkpoint,changed} from './projects.ts'
import {plural} from './bar.ts'
import {gridPoint} from './drawing.ts'
import {closeEditor,backToList,inspect,editStop,edit,swapPanel} from './editors.ts'
import {editor,p,v,multi,camera,terrain,stop,chosenZone,type Target,setSel,setMulti,setPicking,picking,d,sel} from './state.ts'
import {render} from './hooks.ts'

// Multi-select: shift+click toggles an item, shift+drag selects an area.
const groupKinds=new Set(['stop','label','route','note','zone','zoneLabel','feature','geoLabel'])
export function selectable(t:Target){
  if(!groupKinds.has(t.kind))return
  const o=resolve(p,t)
  if(!o||o.type==='feature'&&o.obj.locked)return
  return o.obj.id
}
export function picked(){
  const ids=[...multi]
  return {
    stops:ids.map(stop).filter((s):s is Stop=>!!s),
    routes:ids.map(id=>p.routes.find(r=>r.id===id)).filter((r):r is Route=>!!r),
    notes:ids.map(id=>p.notes.find(n=>n.id===id)).filter((n):n is Note=>!!n),
    zones:ids.map(chosenZone).filter((z):z is Zone=>!!z),
    features:ids.map(terrain).filter((f):f is Feature=>!!f&&!f.locked)
  }
}
export function selectionSummary(){
  const g=picked(),bends=g.stops.filter(s=>s.bend).length
  return [[g.stops.length-bends,'stop'],[bends,'bend'],[g.routes.length,'route'],[g.notes.length,'label'],[g.zones.length,'zone'],[g.features.length,'shape']]
    .filter(([n])=>n).map(([n,w])=>plural(n as number,w as string)).join(' · ')
}
export function toggleMulti(id:string){
  const current=sel&&selectable({...sel,i:0})
  if(!multi.size&&current&&current!==id)multi.add(current)
  if(multi.has(id))multi.delete(id);else multi.add(id)
  afterMulti()
}
// Touch has no Shift key: Select more in the press-and-hold menu starts picking, where each tap adds
// or removes an item and a drag on open map selects an area. Done, Escape, a tap on open map or
// another tool ends it and keeps the selection.
export function startPicking(){setPicking(true);render()}
export function stopPicking(){if(!picking)return;setPicking(false);render()}
// A tap while picking: the single selected item is let go, any other joins or leaves the group.
export function pick(id:string){
  if(!multi.size&&sel&&selectable({...sel,i:0})===id){
    if(editor)backToList();else{setSel(undefined);render()}
    return
  }
  toggleMulti(id)
}
export function afterMulti(){
  if(multi.size>1){openMulti();return}
  const only=[...multi][0]
  multi.clear()
  if(only)edit(only)
  else if(editor)backToList()
  else render()
}
function multiBody(){
  const g=picked(),points=g.stops.length+g.notes.length,stations=g.stops.filter(s=>!s.bend).length
  const same=<T,>(list:T[],f:(k:T)=>unknown)=>list.every(k=>f(k)===f(list[0]))?f(list[0]):undefined
  let body=`<p class="hint">${esc(selectionSummary())}. Drag any of them to move them together.</p>`
  if(points>1)body+=`<label>Arrange</label><div class="quick">${item('multi-align-h','align-h','Align horizontally')}${item('multi-align-v','align-v','Align vertically')}${points>2?item('multi-distribute','distribute','Distribute evenly'):''}</div>${stations>1?item('multi-merge','merge','Merge into one station'):''}`
  if(g.routes.length){
    const mode=same(g.routes,r=>r.mode) as string|undefined,freq=same(g.routes,r=>r.frequency) as string|undefined
    body+=`<hr><label>Mode<select name="mmode">${mode?'':'<option value="" selected>Mixed</option>'}${options(modes,mode||'')}</select></label>
      <label>Frequency (min)<input name="mfreq" type="number" min="1" max="1440" value="${esc(freq??'')}" placeholder="Mixed"></label>
      ${linePicker('mpattern',same(g.routes,r=>r.pattern??'') as Pattern|undefined,'currentColor')}
      <div class="quick">${item('multi-show','eye','Show routes')}${item('multi-hide','hide','Hide routes')}</div>`
  }
  const scheduled=[...g.routes,...g.zones.filter(z=>z.type==='Microtransit')]
  if(scheduled.length)body+=serviceControls(scheduled)
  if(g.notes.length){
    const size=same(g.notes,n=>n.size) as number|undefined
    body+=`<hr><div class="row typeRow"><label>Size<input name="msize" type="number" min="8" max="96" value="${size??''}" placeholder="Mixed"></label>
      <label>Font<select name="mfont"><option value="" selected>Unchanged</option>${options(['Map default',...Object.keys(fonts)],'')}</select></label></div>`
  }
  if(g.features.length)body+=`<hr><div class="quick">${item('multi-lock','locked','Lock shapes')}${item('multi-hide-shapes','hide','Hide shapes')}</div>`
  return body
}
export function openMulti(){
  if(multi.size<2){multi.clear();return}
  const keep=new Set(multi)
  inspect(plural(keep.size,'item')+' selected','',{live:true,reopen:openMulti,back:()=>{multi.clear();render()},apply:(fd,t)=>{
    const g=picked()
    if(t.name==='mmode'&&t.value)g.routes.forEach(r=>r.mode=t.value)
    if(t.name==='mpattern')g.routes.forEach(r=>{if(patterns.includes(t.value as Pattern))r.pattern=t.value as Pattern;else delete r.pattern})
    if(t.name==='mfreq'&&t.value)g.routes.forEach(r=>r.frequency=t.value)
    if(t.name==='days')[...g.routes,...g.zones.filter(z=>z.type==='Microtransit')].forEach(r=>setServiceDay(r,t.value as ServiceDay,t.checked))
    if(t.name==='msize'&&Number(t.value)>=8&&Number(t.value)<=96)g.notes.forEach(n=>n.size=Number(t.value))
    if(t.name==='mfont'&&t.value)g.notes.forEach(n=>n.font=t.value==='Map default'?undefined:t.value as Font)
  }})
  setMulti(keep)
  inspector.querySelector('.panelBody')!.innerHTML=multiBody()
  inspector.querySelectorAll<HTMLInputElement>('[data-mixed]').forEach(input=>input.indeterminate=true)
  render()
}
export function arrange(act:string){
  const g=picked(),points:XY[]=[...g.stops,...g.notes]
  if(points.length<2)return
  checkpoint()
  if(act==='multi-align-h'||act==='multi-align-v'){
    const axis=act==='multi-align-h'?'y':'x',at=gridPoint(mean(points))[axis]
    for(const q of points)q[axis]=at
  }else{
    const b=bounds(points),axis=b.w>=b.h?'x':'y'
    const list=[...points].sort((u,w)=>u[axis]-w[axis]),a=pt(list[0].x,list[0].y),z=list.at(-1)!
    list.forEach((q,i)=>Object.assign(q,plus(a,scale(minus(z,a),i/(list.length-1)))))
  }
  changed();swapPanel(openMulti)
}
// Merged stops become one station at their average position, served by every route that served any of them.
export function mergeStops(list:Stop[]){
  const routesAt=(s:Stop)=>p.routes.filter(r=>hasStop(r,s.id)).length
  const keep=list.reduce((best,s)=>routesAt(s)>routesAt(best)?s:best)
  const gone=new Set(list.filter(s=>s!==keep).map(s=>s.id))
  checkpoint()
  Object.assign(keep,gridPoint(mean(list)))
  const swap=(id:string)=>gone.has(id)?keep.id:id
  for(const r of p.routes){
    r.stops=r.stops.map(swap).filter((id,i,a)=>!i||id!==a[i-1])
    if(r.loop&&r.stops.length>1&&r.stops[0]===r.stops.at(-1))r.stops.pop()
    for(const b of r.branches||[]){b.from=swap(b.from);b.stops=b.stops.map(swap).filter((id,i,a)=>id!==b.from&&(!i||id!==a[i-1]))}
    if(r.branches)dropEmptyBranches(p,r)
    if(r.skipped)r.skipped=[...new Set(r.skipped.map(swap))].filter(id=>hasStop(r,id))
  }
  if(p.transfers){
    p.transfers=p.transfers.map(([a,b])=>[swap(a),swap(b)] as [string,string])
    p.transfers=p.transfers.filter(([a,b],i,all)=>a!==b&&all.findIndex(t=>swapKey(...t)===swapKey(a,b))===i)
  }
  p.stops=p.stops.filter(s=>!gone.has(s.id))
  for(const id of gone)multi.delete(id)
  changed(keep.id)
  if(multi.size>1)swapPanel(openMulti);else{multi.clear();editStop(keep)}
}
export function deleteSelection(){
  const g=picked()
  if(!multi.size)return
  checkpoint()
  for(const r of g.routes)removeRoute(p,r)
  for(const s of g.stops)removeStop(p,s.id)
  const ids=new Set(multi)
  p.notes=p.notes.filter(n=>!ids.has(n.id));p.zones=p.zones.filter(z=>!ids.has(z.id))
  p.features=p.features.filter(f=>f.locked||!ids.has(f.id))
  multi.clear();setSel(undefined)
  if(editor)closeEditor()
  changed()
}
export function collectGroup(ids:Iterable<string>){
  const refs=new Set<XY>()
  for(const id of ids){
    const s=stop(id),r=p.routes.find(k=>k.id===id),n=p.notes.find(k=>k.id===id),z=chosenZone(id),f=terrain(id)
    if(s)refs.add(s)
    if(r)for(const k of allStops(r))refs.add(stop(k)!)
    if(n)refs.add(n)
    if(z)z.points.forEach(q=>refs.add(q))
    if(f&&!f.locked)f.points.forEach(q=>refs.add(q))
  }
  return [...refs].map(ref=>[ref,pt(ref.x,ref.y)] as [XY,XY])
}
export function selectArea(a:XY,b:XY,add:boolean){
  const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),y0=Math.min(a.y,b.y),y1=Math.max(a.y,b.y)
  const inside=(q:XY)=>q.x>=x0&&q.x<=x1&&q.y>=y0&&q.y<=y1
  if(!add)multi.clear()
  else if(!multi.size&&sel){const current=selectable({...sel,i:0});if(current)multi.add(current)}
  if(canEdit(p,'transit'))for(const s of d.stops.values())if(inside(s)&&(s.bend||(d.counts.get(s.id)||0)>0))multi.add(s.id)
  if(canEdit(p,'labels'))for(const n of p.notes)if(inside(n))multi.add(n.id)
  if(canEdit(p,'zones'))for(const z of p.zones)if(z.visible&&runsOn(z,v.serviceDay)&&z.points.every(inside))multi.add(z.id)
  if(canEdit(p,'base'))for(const f of p.features)if(f.visible&&!f.locked&&f.points.every(inside))multi.add(f.id)
  afterMulti()
}
export function multiOverlay(){
  if(multi.size<2)return ''
  const c=accent,u=1/camera.scale
  let body=''
  for(const id of multi){
    const s=d.stops.get(id),track=d.tracks.get(id),n=p.notes.find(k=>k.id===id),z=chosenZone(id),f=terrain(id)
    if(s)body+=`<circle cx="${s.x}" cy="${s.y}" r="16" fill="${c}" fill-opacity=".12" stroke="${c}" stroke-width="1.5" stroke-dasharray="4 3"/>`
    else if(track)body+=`<path d="M${track.map(coord).join('L')}" fill="none" stroke="${c}" stroke-opacity=".24" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>`
    else if(n){
      const w=n.symbol?n.size*2.6:n.text.length*n.size*.56+12,h=n.symbol?n.size*2.6:n.size+10,cy=n.symbol?n.y:n.y-n.size*.35
      body+=`<rect x="${n.x-w/2}" y="${cy-h/2}" width="${w}" height="${h}" rx="6" fill="${c}" fill-opacity=".1" stroke="${c}" stroke-width="${1.5*u}" stroke-dasharray="${4*u} ${3*u}"/>`
    }
    else if(z||f){
      const pts=(z||f)!.points.map(coord).join(' '),area=z||f&&presets[f.kind].area
      body+=`<${area?'polygon':'polyline'} points="${pts}" fill="none" stroke="${c}" stroke-width="${3*u}" stroke-dasharray="${6*u} ${4*u}"/>`
    }
  }
  return body
}
