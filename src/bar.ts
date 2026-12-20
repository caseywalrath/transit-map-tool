// The header and its contextual action bar, which follows the selection, the drawing in progress
// or the view; the bar's More menu; the extend handles at a selected route's ends; and the
// browser's theme color.
import {minimum} from './features.ts'
import {lineColor} from './styles.ts'
import {runsOn,serves,pt,scale,plus,minus,unit,countStops,type Route} from './model.ts'
import {coord,isLoop} from './geometry.ts'
import {esc} from './render.ts'
import {icon,btn,item,sep,badge,header,toolRow,action} from './ui.ts'
import {resolve} from './contextMenu.ts'
import {narrow} from './breakpoints.ts'
import {accent} from './tokens.ts'
import {$,menu,drawn,mac} from './dom.ts'
import {editor,persistent,p,shape,pending,deferredPoints,v,d,tool,sel,front,zoneDraft,bendRoute,nextBend,multi,picking,undo,redo,route,stop,single} from './state.ts'
import {peekTitle} from './sheet.ts'
import {syncUndoPill} from './undoPill.ts'
import {streetAdjust} from './streetAdjust.ts'
import {popup} from './menus.ts'
import {selectionSummary} from './hooks.ts'

// The contextual action bar in the header. Its buttons follow the selection, the active drawing or the view.
type BarState={key:string,label:string,body:string,id?:string,accent?:string}
let barKey=''
// With settings tucked away in a drawer, the selection's name opens them.
const chip=(lead:string,name:string,sub='',settings=false,cls='')=>{
  const inner=`${lead}<strong>${esc(name)}</strong>${sub?`<small>${sub}</small>`:''}`,c='chip'+(cls?' '+cls:'')
  return settings?`<button type="button" class="${c}" data-act="open-settings" aria-label="${esc(name)} settings">${inner}</button>`:`<span class="${c}" aria-label="${esc(name)}">${inner}</span>`
}
const dot=(color:string)=>`<span class="chipDot" style="background:${color}"></span>`
const swatch=(color:string)=>`<span class="chipZone" style="--c:${color}"></span>`
export const plural=(n:number,word:string)=>`${n} ${word}${n===1?'':'s'}`
const modKey=()=>mac?'⌘Z':'Ctrl Z'
const more=(label:string)=>btn('bar-more','more',label,'','aria-haspopup="menu"',18)
function barState():BarState{

  if(single()){
    const r=route(v.routeId)
    return {key:'single',label:'Route view',accent:r&&lineColor(p,r),
      body:(r?chip(badge({...r,color:lineColor(p,r)}),r.name,'Route view')+sep:'')+action('network','network','Back to network')}
  }
  if(streetAdjust)return {key:'street',label:'Adjusting street map',body:chip(icon('map',16),'Street map','Adjusting')+sep+
    action('street-revert','reset','Revert')+action('street-done','check','Done',{key:'Esc',cls:'outline'})}
  if(shape){
    const n=shape.points.length
    return {key:'shape',label:'Drawing '+shape.kind,body:chip(icon('layers',16),shape.name||shape.kind,plural(n,'point'))+sep+
      action('undo','undo','Undo point',{key:modKey(),extra:n?'':'disabled'})+
      action('terrain-snap','magnet','Snap',{cls:shape.snap?'on':'',extra:`aria-pressed="${shape.snap}"`})+sep+
      action('cancel','close','Discard',{key:'Esc'})+action('finish','check','Finish',{key:'↵',cls:'primary',extra:n<minimum(shape.kind)?'disabled':''})}
  }
  if(tool==='zone'&&zoneDraft?.points.length){
    const n=zoneDraft.points.length
    return {key:'zone-draft',label:'Drawing a zone',accent:zoneDraft.color,body:chip(swatch(zoneDraft.color),zoneDraft.name,plural(n,'corner'))+sep+
      action('undo','undo','Undo corner',{key:modKey(),extra:n?'':'disabled'})+sep+
      action('cancel','close','Discard',{key:'Esc'})+action('finish','check','Finish',{key:'↵',cls:'primary',extra:n<3?'disabled':''})}
  }
  if(tool==='line'&&route()&&!pending){
    const r=route()!,color=lineColor(p,r),n=countStops(p,r)
    const status=front?'Extending start':plural(n,'stop')
    return {key:'draw',label:'Drawing a route',accent:color,body:chip(dot(color),r.name,status)+sep+
      action('undo','undo','Undo point',{key:modKey(),extra:undo.length?'':'disabled'})+
      action('next-bend','bend','Bend next',{key:mac?'⌘ / Alt':'Ctrl / Alt',cls:nextBend?'on':'',extra:`aria-pressed="${nextBend}"`})+
      action('angles','angles','45° lines',{cls:p.angles?'on':'',extra:`aria-pressed="${!!p.angles}"`})+sep+
      action('finish','check','Done',{key:'↵',cls:'primary'})}
  }
  if(tool==='bend'){
    const r=bendRoute?route(bendRoute):undefined
    return {key:'bend',label:'Bend route',accent:r&&lineColor(p,r),body:chip(icon('bend',16),'Bend route',r?esc(r.name):'Any line')+sep+action('cancel','check','Done',{key:'Esc',cls:'outline'})}
  }
  const done=picking?action('pick-done','check','Done',{key:'Esc',cls:'outline'}):''
  if(multi.size>1&&tool==='pointer'){
    // While picking, Done takes room from the chip, so its name drops "selected".
    return {key:'multi',label:'Selection actions',body:chip(icon('select',16),plural(multi.size,'item')+(picking?'':' selected'),`<span>${selectionSummary()}</span>`,false,'multiChip')+sep+
      action('multi-delete','trash','Delete')+done}
  }
  if(picking&&tool==='pointer'){
    const one=!!sel&&!!resolve(p,{...sel,i:0})
    return {key:'picking',label:'Selecting items',body:chip(icon('select',16),one?'1 item':'Select',one?'Tap to add more':'Tap items or drag an area')+sep+done}
  }
  const o=sel&&tool==='pointer'?resolve(p,{...sel,i:0}):undefined
  if(o){
    const id=o.obj.id,open=editor?.id===id&&(!narrow()||drawn()),tap=!open&&narrow()
    if(o.type==='route'){
      const r=o.obj,color=lineColor(p,r)
      return {key:'route:'+id,id,label:'Route actions',accent:color,body:chip(badge({...r,color}),r.name,'',tap,'routeChip')+sep+
        (open||tap?'':action('route-edit','edit','Settings'))+
        action('extend','extend',r.stops.length?'Extend':'Draw route')+action('tool-stop','stop','Add stop')+
        action('bend-route','bend','Bend',{extra:r.stops.length<2?'disabled':''})+sep+
        action('isolate','strip','Route view')+more('More route actions')}
    }
    if(o.type==='stop'){
      const s=o.obj
      if(s.bend)return {key:'bend:'+id,id,label:'Bend actions',body:chip(icon('bend',16),'Bend','On a route')+sep+
        action('make-stop','stop','Make stop')+action('remove','trash','Delete')}
      const serving=p.routes.filter(r=>runsOn(r,v.serviceDay)&&r.stops.includes(s.id)&&serves(r,s))
      const ends=p.routes.filter(r=>runsOn(r,v.serviceDay)&&(r.stops[0]===s.id||r.stops.at(-1)===s.id))
      const badges=serving.slice(0,4).map(r=>badge({...r,color:lineColor(p,r)})).join('')
      return {key:'stop:'+id,id,label:'Stop actions',body:chip('<span class="chipStop"></span>',s.name,badges?`<span class="chipBadges">${badges}</span>`:'',tap)+sep+
        (open||tap?'':action('route-edit','edit','Settings'))+
        (ends.length&&(!open||ends.length===1)?action('from-stop','extend','Extend from here',{extra:`data-rid="${ends[0].id}"`}):'')+
        (open?'':action('stop-label',s.hidden?'eye':'hide',s.hidden?'Show label':'Hide label'))+
        (serving.length?action('make-bend','bend','Make bend'):'')+sep+more('More stop actions')}
    }
    if(o.type==='zone'){
      const z=o.obj
      return {key:'zone:'+id,id,label:'Zone actions',accent:z.color,body:chip(swatch(z.color),z.name,esc(z.type),tap)+sep+
        (open||tap?'':action('zone-edit','edit','Settings'))+action('duplicate','copy','Duplicate')+action('zone-eye','hide','Hide')+sep+more('More zone actions')}
    }
    if(o.type==='note'){
      const n=o.obj
      return {key:'note:'+id,id,label:n.symbol?'Landmark actions':'Label actions',accent:n.color,body:chip(icon(n.symbol?'landmark':'text',16),n.text||'Label',n.symbol?'Landmark':'Label',tap)+sep+
        (open||tap?'':action('route-edit','edit','Settings'))+action('duplicate','copy','Duplicate')+
        (n.symbol&&!open?action('note-name',n.hidden?'eye':'hide',n.hidden?'Show name':'Hide name'):'')+sep+more('More label actions')}
    }
    if(o.type==='feature'){
      const f=o.obj
      return {key:'feature:'+id,id,label:'Basemap actions',body:chip(icon('layers',16),f.name,esc(f.kind),tap&&!f.locked)+sep+
        (open||tap?'':action('feature-edit','edit','Settings'))+action('duplicate','copy','Duplicate')+sep+more('More basemap actions')}
    }
  }
  return {key:'idle',label:'Map tools',body:toolRow(tool)}
}
export function barMenu(el:HTMLElement,id:string){
  const o=resolve(p,{kind:sel?.kind||'route',id,i:0})
  if(!o)return
  const danger='data-danger="true"'
  const body={
    route:()=>item('duplicate','copy','Duplicate')+item('route-eye','hide','Hide route')+'<hr>'+item('remove','trash','Delete route',danger),
    stop:()=>item('reset-label','reset','Reset label position')+item('copy-label','copy','Duplicate label')+'<hr>'+item('remove','trash','Delete stop',danger),
    zone:()=>item('copy-label','copy','Duplicate label')+'<hr>'+item('remove','trash','Delete zone',danger),
    note:()=>item('remove','trash','Delete',danger),
    feature:()=>item('feature-eye','hide','Hide')+item('feature-lock','locked','Lock')+'<hr>'+item('remove','trash','Delete',danger),
  }[o.type]()
  popup(`<div data-id="${id}" role="menu" aria-label="More actions">${body}</div>`,el,o.type==='note'?o.obj.text||'Label':o.obj.name)
  menu.querySelector<HTMLButtonElement>('button')?.focus({preventScroll:true})
}
function renderHeader(undoable:boolean,redoable:boolean){
  const b=barState(),focused=document.activeElement?.closest<HTMLElement>('#header [data-act]')?.dataset.act
  const inBar=!!document.activeElement?.closest('#bar')
  const swap=b.key!==barKey
  barKey=b.key
  $('header').innerHTML=header(p,undoable,redoable,persistent,
    `<div id="bar" class="bar${b.accent?' tinted':''}${b.key==='idle'?' tools':b.key.startsWith('route:')?' route':''}" role="toolbar" aria-label="${esc(b.label)}" ${b.id?`data-id="${b.id}"`:''} ${b.accent?`style="--accent:${b.accent}"`:''}>${b.body}</div>`)
  const bar=$('bar')
  if(swap){
    ;[...bar.children].forEach((c,i)=>(c as HTMLElement).style.setProperty('--i',String(i)))
    bar.classList.add('swap')
    $('barStatus').textContent=b.key==='idle'?'':b.label
  }
  if(!focused)return
  // When the pressed button left with the old state, keep focus in the bar on its main action.
  const same=$('header').querySelector<HTMLElement>(`[data-act="${focused}"]:not(:disabled)`)
  const fallback=inBar?bar.querySelector<HTMLElement>('.primary:enabled')??bar.querySelector<HTMLElement>('button:enabled'):null
  ;(same??fallback)?.focus({preventScroll:true})
}
// Plus markers past each end of the selected route extend it from that end.
export function extendHandles(r:Route,enter:boolean){
  const ids=r.stops
  if(!ids.length||isLoop(r))return ''
  return [0,1].map(end=>{
    if(end&&ids.length<2&&r.stops.length)return ''
    const a=d.stops.get(end?ids.at(-1)!:ids[0]),b=d.stops.get(end?ids.at(-2)!:ids[1])
    if(!a)return ''
    const away=b?unit(minus(a,b)):pt(end?1:-1,0)
    const at=plus(a,scale(away,28))
    const name=stop(end?ids.at(-1)!:ids[0])?.name||''
    return `<g data-kind="extend" data-id="${r.id}" data-i="${end}" transform="translate(${coord(at)})" role="button" aria-label="Extend from ${esc(name)}"><title>Extend from ${esc(name)}</title>
      <g class="extendHandle${enter?' enter':''}"><circle r="16" fill="transparent"/><circle r="11" fill="${accent}" stroke="white" stroke-width="2.4"/><path d="M-4.6 0H4.6M0 -4.6V4.6" stroke="white" stroke-width="2.2" stroke-linecap="round"/></g></g>`
  }).join('')
}
export function refreshBar(){
  const draft=shape||zoneDraft
  renderHeader(draft?!!draft.points.length:!!undo.length,draft?!!deferredPoints.length:!!redo.length)
  peekTitle()
  syncUndoPill()
}
// The browser chrome on phones (theme-color) matches the header, light or dark.
let themed:boolean|undefined
export function syncThemeColor(){
  if(themed===!!p.dark)return
  themed=!!p.dark
  const meta=document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if(meta)meta.content=getComputedStyle($('header')).backgroundColor
}
