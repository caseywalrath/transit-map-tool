import {type Project} from './model.ts'
import {type Feature,type Group,type Kind,minimum,presets} from './features.ts'
import {esc} from './render.ts'
import {btn,field,icon,item,typeForm,toggle} from './ui.ts'

const mini:Record<Kind,string>={
  River:'<path d="M-2 6C9 2 13 26 31 16" stroke="#73bef6" stroke-width="7"/>',
  Stream:'<path d="M-2 16C14 25 13 -1 30 6M9 16L4 7" stroke="#58a6eb" stroke-width="3"/>',
  Lake:'<path fill="#80cafa" d="M5 6C14 7 13 -1 21 4S30 19 18 18 12 25 5 20 -1 5 5 6"/>',
  Coast:'<path fill="#b1e3fe" stroke="#6cb6ee" stroke-width="2" d="M0 6L11 12Q16 15 20 10T30 6V26H-4Z"/>',
  Park:'<path fill="#49ba8b" d="M9 1L1 17H17ZM20 7L13 19H27Z"/><path d="M9 15v6M20 16v5" stroke="#22906c" stroke-width="2.4"/>',
  Mountains:'<path d="M0 21L9 5L14 13L19 7L29 21Z" fill="#f4efe4" stroke="#6b5a44" stroke-width="2" stroke-linejoin="round"/><path d="M9 5L14 13L12 21H7Z" fill="#6b5a44"/>',
  District:'<path fill="#d9c6ff" stroke="#ab89f0" stroke-width="2" d="M4 4H17L25 11V20H4Z"/>',
  Road:'<path d="M-2 19H8L21 5H31M8 19V-2" stroke="#a6b2c7" stroke-width="4.5"/>',
  Highway:'<path d="M-2 21L31 2" stroke="#f3b74f" stroke-width="9"/><path d="M-2 21L31 2" stroke="white" stroke-width="2"/>',
  Boundary:'<path d="M1 19L14 6L27 16" stroke="#9680c2" stroke-width="3.2" stroke-dasharray="4 4"/>',
  Path:'<path d="M1 18L10 6L20 14L27 4" stroke="#768cb7" stroke-width="3"/>',
  Polygon:'<path d="M3 13L10 3L25 7L20 20H7Z" fill="#fac6da" stroke="#e98cac" stroke-width="2"/>'
}
export function glyph(k:Kind){
  return `<svg width="28" height="24" viewBox="0 0 28 24" fill="none" stroke-linejoin="round">${mini[k]}</svg>`
}
const tool=(k:Kind,disabled:boolean)=>`<button type="button" data-act="terrain" data-kind="${k}" ${disabled?'disabled':''}>${glyph(k)}${k}</button>`
const action=(a:string,i:string,name:string,extra='')=>btn(a,i,name,'tiny','type="button" '+extra,16)
const layerNames={labels:'Labels & landmarks',transit:'Routes & stops',zones:'Service zones',base:'Basemap'}
export function basePanel(p:Project,adjusting=false){
  const locked=p.locked?.includes('base')||false
  const layer=(g:Group,ic:string)=>{
    const name=layerNames[g],on=g==='base'?p.scenery:!p.hidden?.includes(g),lock=p.locked?.includes(g)
    return `<div class="layerRow" data-layer="${g}">${icon(ic,17)}<strong>${name}</strong>
    ${action('layer-lock',lock?'locked':'unlocked',(lock?'Unlock ':'Lock ')+name)}
    ${action('layer-eye',on?'eye':'hide',(on?'Hide ':'Show ')+name)}</div>`
  }
  const row=(f:Feature)=>`<div class="layerRow subLayer" data-id="${f.id}">
    <button type="button" data-act="feature-edit" ${locked||f.locked?'disabled':''} title="${esc(f.name)}">${glyph(f.kind)}<span>${esc(f.name)}</span></button>
    ${action('feature-lock',f.locked?'locked':'unlocked',(f.locked?'Unlock ':'Lock ')+f.name,locked?'disabled':'')}
    ${action('feature-eye',f.visible?'eye':'hide',(f.visible?'Hide ':'Show ')+f.name)}</div>`
  return `<div class="terrainHeader">Draw features</div>
    <div class="terrainGrid">${(Object.keys(presets).filter(k=>k!=='Coast') as Kind[]).map(k=>tool(k,locked)).join('')}</div>
    ${locked?'<p>Unlock Basemap to draw or edit.</p>':''}
    <hr><div class="terrainHeader">Insets</div>
    ${(p.insets||[]).map((i,n)=>item('edit-inset','map','Inset '+(n+1)+(i.visible?'':' · Hidden'),`data-index="${n}"`)).join('')}
    ${item('add-inset','add','Add inset')}
    <hr><div class="terrainHeader">Layers</div>
    ${layer('labels','text')}${layer('transit','line')}${layer('zones','zone')}${layer('base','layers')}
    <div class="baseList ${p.scenery?'':'off'}">${p.features.map(row).join('')}</div>
    ${!p.features.length?item('add-harbor','add','Add Harbor City scenery',locked?'disabled':''):''}
    <div class="layerRow street">${icon('map',17)}<strong>Street map</strong>${toggle('street','Street map',p.street.on)}</div>
    ${p.street.on?streetForm(p,adjusting):'<p class="hint">OpenStreetMap tiles under the network, as a drawing reference. They need internet access and stay out of exports.</p>'}`
}
function streetForm(p:Project,adjusting=false){
  const {lat,lon,z,opacity}=p.street
  const number=(title:string,name:string,value:number,attr:string)=>`<label>${title}<input name="${name}" type="number" value="${value}" required ${attr}></label>`
  const round=(n:number,d:number)=>Math.round(n*10**d)/10**d
  return `<div class="streetFields">
    <div class="streetActions">${item(adjusting?'street-done':'street-adjust',adjusting?'check':'move',adjusting?'Done adjusting':'Adjust position',`aria-pressed="${adjusting}"`)}</div>
    ${adjusting?'':'<p class="hint">Drag and zoom the street map to line it up with your routes.</p>'}
    ${slider('Opacity','opacity',opacity,100,10)}
    <details class="exact"><summary>Exact location</summary>
    <div class="row equal">${number('Latitude','lat',round(lat,5),'step="any" min="-85" max="85"')}${number('Longitude','lon',round(lon,5),'step="any" min="-180" max="180"')}</div>
    <div class="row equal">${number('Map zoom','z',round(z,2),'step="any" min="1" max="19"')}<div class="go">${item('street-home','locate','Go to location')}</div></div></details>
    <p class="hint">Tiles need internet access and stay out of exports.</p></div>`
}
export const colorField=(title:string,name:string,c:string)=>`<label class="colorField"><input type="color" name="${name}" value="${c}" aria-label="${esc(title)}">${title}</label>`
export const slider=(title:string,name:string,n:number,max=100,min=0,suffix='%')=>`<label>${title}<output>${n}${suffix}</output><input type="range" name="${name}" min="${min}" max="${max}" value="${n}" step="${name==='width'?.5:1}" data-unit="${suffix}"></label>`
const check=(title:string,name:string,on:boolean)=>`<label class="checkline"><input type="checkbox" name="${name}" ${on?'checked':''}>${title}</label>`
export function featureForm(f:Feature,p:Project){
  const i=p.features.indexOf(f),area=presets[f.kind].area
  return `<div class="quick">
    ${item('raise','up','Move up',i===0?'disabled':'')}${item('lower','down','Move down',i===p.features.length-1?'disabled':'')}
    ${item('reverse','reverse','Reverse path')}</div>
    <div class="setting vertexSwitch">${icon('waypoints',16)}Show vertices${toggle('show-vertices','Show vertices',true)}</div>
    ${field('Layer name','name',f.name,80)}
    <div class="row">${colorField(area?'Fill':'Color','color',f.color)}${area?colorField('Outline','outline',f.outline):''}</div>
    ${slider('Opacity','opacity',f.opacity)}${slider(area?'Outline width':'Width','width',f.width,area?24:180,area?0:1,'')}
    ${slider('Curvature','curve',f.curve)}
    ${area?check('Fill area','filled',f.filled):''}${check('Dashed '+(area?'outline':'line'),'dashed',f.dashed)}
    ${['River','Park'].includes(f.kind)?check(f.kind==='Park'?'Tree symbol':'Wave symbols','decoration',f.decoration):''}
    ${['River','Stream'].includes(f.kind)?check('Extend to map edges','extend',!!f.extend):''}
    ${check('Snap vertices to grid','geoSnap',f.snap)}${check('Include in exports','exported',f.exported)}
    <hr><label>Map label<input name="text" autocomplete="off" maxlength="120" placeholder="Optional" value="${esc(f.text)}"></label>
    ${check('Follow path','follow',f.follow)}
    <div id="followFields" ${f.follow?'':'hidden'}>${slider('Along path','position',f.position)}${slider('Offset','offset',Math.round(f.label.y),100,-100,'')}</div>
    ${colorField('Label color','labelColor',f.labelColor)}${typeForm(f,13)}
    <hr>${item('drop-point','minus','Remove selected vertex',f.points.length>minimum(f.kind)?'':'disabled')}
    <p>Drag a point to reshape. Select + to add a vertex.</p>`
}
