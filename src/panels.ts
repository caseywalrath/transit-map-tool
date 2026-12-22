// Map-wide panels in the sidebar (Map options, Style by mode, Layers, an inset and the legend), and
// switching between the network and Route view.
import {feature,type Kind,type Group} from './features.ts'
import {basePanel} from './baseUI.ts'
import {moving} from './vehicles.ts'
import {type ModeStyle,themes,themeFor} from './styles.ts'
import {phone} from './breakpoints.ts'
import {viewSettings,bounds,runsOn,pt,insetStyles,insetVisibility,laneGapNames} from './model.ts'
import {esc} from './render.ts'
import {modePanel,modePreview,styleCards,stylePicker,customizeFields,icon,item,toggle} from './ui.ts'
import {$,svg,inspector,toast,val} from './dom.ts'
import {fitMap} from './camera.ts'
import {streetAdjust,setStreetAdjust} from './streetAdjust.ts'
import {checkpoint,changed} from './projects.ts'
import {cancel} from './drawing.ts'
import {backToList,inspect,swapPanel} from './editors.ts'
import {editor,p,defaultView,v,camera,route,single,lastRouteView,setShape,setV,setTool,setActive,setLastRouteView,d,active} from './state.ts'
import {draw,render} from './hooks.ts'

export function changeView(id?:string){
  if(id&&!route(id))return
  if(!id&&single()){setLastRouteView(v);setV({...defaultView(),serviceDay:v.serviceDay});cancel();render();fitMap();return}
  const routes=p.routes.filter(r=>runsOn(r,v.serviceDay))
  const r=routes.find(r=>r.id===(id||lastRouteView?.routeId||active))||routes.find(r=>r.id===active)||routes[0]
  if(!r){toast(v.serviceDay?'No routes scheduled for this day.':'Add a route first');return}
  cancel();setActive(r.id)
  const last=single()?undefined:lastRouteView&&{layout:lastRouteView.layout,sx:lastRouteView.sx,sy:lastRouteView.sy,flipped:lastRouteView.flipped,connections:lastRouteView.connections}
  // On a phone, a route with no saved setup opens as a vertical diagram, which suits a portrait screen.
  const fresh=!p.routeViews?.[r.id]&&!single()&&phone()?{layout:'vertical' as const}:{}
  setV(viewSettings(p,{...v,...last,...fresh,view:'route',routeId:r.id}))
  render();fitMap()
}
export function setting(act:string,ic:string,name:string,enabled:boolean){
  return `<div class="setting">${icon(ic)}${name}${toggle(act,name,enabled)}</div>`
}
export let selectedMode='Bus'
export const setSelectedMode=(x:string)=>selectedMode=x
export function modeSettings(){
  inspect('Style by mode',modePanel(p,selectedMode),{back:styleSettings,reopen:modeSettings,live:true,tall:true,apply:fd=>{
    const styles=p.modeStyles??={}
    styles[selectedMode]={width:Number(fd.get('modeWidth')),stop:Number(fd.get('modeStop')),pattern:val(fd,'pattern') as ModeStyle['pattern'],badge:val(fd,'badge') as ModeStyle['badge']}
    inspector.querySelector('.mode-card [aria-expanded=true] .mode-preview')!.outerHTML=modePreview(p,selectedMode)
  }})
}
function styleApply(fd:FormData,t:HTMLInputElement){
  if(t.name==='stamp'){
    if(t.value==='draft'||t.value==='approved')p.stamp=t.value;else delete p.stamp
    return
  }
  const m=p.mods??={}
  if(p.dark&&t.name==='paper')m.nightPaper=t.value
  else if(p.dark&&t.name==='ink')m.nightInk=t.value
  else if(t.name==='palettePreset'){
    if(t.value)m.palette=[...themes[t.value].palette]
    else delete m.palette
  }else if(t.name==='badgeScale')p.badgeScale=Number(t.value)
  else if(t.name==='badgeEvery'){if(t.value==='fewer'||t.value==='one')p.badgeEvery=t.value;else delete p.badgeEvery}
  else if(t.name==='badgeMerge'){if(t.checked)p.badgeMerge=true;else delete p.badgeMerge}
  else if(t.name==='laneGap'){
    const n=Number(t.value)
    if(n)p.laneGap=n;else delete p.laneGap
    $('laneGapOut').textContent=laneGapNames[n];t.setAttribute('aria-valuetext',laneGapNames[n])
  }
  else if(t.name==='width'||t.name==='radius')m[t.name]=Number(t.value)
  else Object.assign(m,{[t.name]:t.value})
  const preview=document.createElement('div')
  preview.innerHTML=customizeFields(p)+stylePicker(p)
  const strip=inspector.querySelector('.paletteStrip'),fresh=preview.querySelector('.paletteStrip')
  if(strip&&fresh)strip.innerHTML=fresh.innerHTML
  inspector.querySelector('.styles')?.replaceChildren(...preview.querySelector('.styles')!.children)
}
export function styleSettings(){
  inspect('Map options',styleCards(p,!single(),moving(p),phone()),{reopen:styleSettings,live:true,tall:true,apply:styleApply})
}
// On a phone, Map style and Customize style are panels of their own, a step down from Map options.
export function styleGallery(){
  inspect('Map style',`<div class="presetPicker">${stylePicker(p)}</div>`,{back:styleSettings,reopen:styleGallery,live:true,tall:true,apply:styleApply})
}
export function customizeSettings(){
  if(themeFor(p).bespoke){styleSettings();return}
  inspect('Customize style',`<div class="customize">${customizeFields(p)}</div>`,{back:styleSettings,reopen:customizeSettings,live:true,tall:true,apply:styleApply})
}
export function baseSettings(){
  // Opening the panel cancels any tool, but an adjustment of the street map carries on.
  const adjusting=streetAdjust
  inspect('Layers',basePanel(p,!!adjusting),{reopen:baseSettings,live:true,tall:true,apply:(fd,t)=>{
    if(['lat','lon','z','opacity'].includes(t.name))p.street[t.name as 'lat']=Number(fd.get(t.name))
  }})
  if(adjusting){setStreetAdjust(adjusting);render()}
}
export function insetSettings(index:number,source=false){
  const inset=p.insets?.[index]
  if(!inset){baseSettings();return}
  source=source&&!!inset.showSource&&inset.visible
  const attr='data-index="'+index+'"'
  inspect('Inset '+(index+1),`<p>Drag an edge or corner to resize. Drag inside to move the frame. Middle-drag or Shift-drag to pan inside. Scroll to zoom.</p>
    <div class="fieldlabel" id="frameStyle">Frame style</div>
    <div class="insetStyles" role="radiogroup" aria-labelledby="frameStyle">
      ${insetStyles.map(style=>`<label><input type="radio" name="frameStyle" value="${style}" ${(inset.style??'Classic')===style?'checked':''}>
        <span class="frameSample ${style}" aria-hidden="true"></span>${style}</label>`).join('')}
    </div>
    <label class="checkline"><input type="checkbox" name="showSource" ${inset.showSource?'checked':''}>Show source area on map</label>
    <p class="hint" id="sourceHint" ${inset.showSource?'':'hidden'}>Click the dashed box. Drag inside to pan or drag a corner to zoom.</p>
    <table class="insetDetails"><thead><tr><th>Hide details</th><th>Inset</th><th>Main map</th></tr></thead>
      <tbody>${(['Stop labels','Route badges'] as const).map((name,row)=>`<tr><th scope="row">${name}</th>${['in inset','in source area on main map'].map((where,col)=>{
        const key=insetVisibility[row+col*2]
        return `<td><input type="checkbox" name="${key}" aria-label="Hide ${name.toLowerCase()} ${where}" ${inset[key]?'checked':''}></td>`
      }).join('')}</tr>`).join('')}</tbody>
    </table>
    <p class="hint">Main map changes apply only inside this inset’s source area.</p>
    ${item('center-inset','locate','Use current map center',attr)}
    <label class="checkline"><input type="checkbox" name="visible" ${inset.visible?'checked':''}>Show inset</label>
    ${item('drop-inset','trash','Delete inset',attr+' data-danger="true"')}`,{
    inset:index,source,live:true,back:baseSettings,reopen:()=>insetSettings(index,source),apply:fd=>{
      inset.visible=fd.has('visible')
      inset.showSource=fd.has('showSource')
      for(const key of insetVisibility)inset[key]=fd.has(key)
      $('sourceHint').hidden=!inset.showSource
      if(editor?.source&&(!inset.showSource||!inset.visible))editor.inset=null
      inset.style=insetStyles.find(style=>style===fd.get('frameStyle'))
    }
  })
  // Keep the panel open for comparisons. Clicking the current radio also clears selection.
  inspector.querySelector('.insetStyles')!.addEventListener('click',e=>{
    if(!(e.target instanceof HTMLInputElement)||editor?.inset!==index)return
    editor.inset=null
    if(e.target.value===(inset.style??'Classic'))draw()
  })
}
export function newFeature(kind:Kind){
  if(p.locked?.includes('base'))return
  cancel();setShape(feature(kind,1+p.features.filter(f=>f.kind===kind).length))
  setTool('terrain');svg.focus({preventScroll:true});render()
}
export function changeGroup(g:Group,lock:boolean){
  checkpoint()
  if(!lock&&g==='base')p.scenery=!p.scenery
  else{
    const list=lock?p.locked??=[]:p.hidden??=[]
    const i=list.indexOf(g)
    if(i<0)list.push(g)
    else list.splice(i,1)
  }
  swapPanel(baseSettings);changed()
}
// Legend: drawn on the map and in exports, moved by dragging.
export function legendHome(){
  const pts=[...d.stops.values()].filter(s=>!s.bend)
  if(!pts.length)return pt(camera.center.x-120,camera.center.y)
  const b=bounds(pts)
  return pt(b.x,b.y+b.h+70)
}
export function toggleLegend(){
  checkpoint()
  if(!p.legend)p.legend={on:true,...legendHome()}
  else p.legend.on=!p.legend.on
  if(!p.legend.on&&editor?.reopen===legendSettings)backToList()
  changed()
}
export function legendSettings(){
  const l=p.legend
  if(!l)return
  const check=(name:string,label:string,on:boolean)=>`<label class="checkline"><input type="checkbox" name="${name}" ${on?'checked':''}>${label}</label>`
  inspect('Legend',`<label>Title<input name="title" value="${esc(l.title??'Legend')}" maxlength="60" autocomplete="off" placeholder="No title"></label>
    ${check('byMode','Group routes by mode',l.byMode!==false)}${check('symbols','Show station symbols',l.symbols!==false)}${check('zones','Show service zones',l.zones!==false)}
    <p class="hint">Drag the legend on the map to move it. It is included in exports.</p><hr>
    ${item('legend-home','reset','Move below the map')}${item('legend','hide','Hide legend')}`,{live:true,reopen:legendSettings,apply:fd=>{
    l.title=val(fd,'title');l.byMode=fd.has('byMode');l.symbols=fd.has('symbols');l.zones=fd.has('zones')
  }})
}
