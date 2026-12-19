import {presets,type Feature} from './features.ts'
import {mean,minus,pt,plus,scale,length,unit,type XY,type Project} from './model.ts'
import {fonts,mix,themeFor,type MapTheme} from './styles.ts'
import {coord} from './geometry.ts'
import {esc} from './render.ts'

export function featurePath(f:Feature,midpoints?:XY[]){
  const a=f.points,n=a.length,closed=presets[f.kind].area&&n>2
  if(!n)return ''
  if(!f.curve||n<3)return 'M'+a.map(coord).join('L')+(closed?'Z':'')
  const point=(i:number)=>a[closed?(n+i)%n:Math.max(0,Math.min(i,n-1))]
  const tension=f.curve/100
  // Round polygon corners inside their edges, even on the closing seam.
  if(closed&&!['Lake','Coast'].includes(f.kind)){
    return a.map((q,i)=>{
      const prev=minus(point(i-1),q),next=minus(point(i+1),q)
      const r=Math.min(48*tension,length(prev)/2,length(next)/2)
      return (i?'L':'M')+coord(plus(q,scale(unit(prev),r)))+'Q'+coord(q)+' '+coord(plus(q,scale(unit(next),r)))
    }).join('')+'Z'
  }
  // Interpolate through water and line vertices. Bound tangents on short spans.
  let path='M'+coord(a[0])
  for(let i=0;i<n-(closed?0:1);i++){
    const b=point(i),c=point(i+1),span=length(minus(c,b))
    function control(q:XY,v:XY){return plus(q,scale(unit(v),tension*Math.min(span*.46,length(v)/6)))}
    const u=control(b,minus(c,point(i-1))),v=control(c,minus(b,point(i+2)))
    if(midpoints)midpoints.push(scale(plus(plus(b,c),scale(plus(u,v),3)),1/8))
    path+='C'+coord(u)+' '+coord(v)+' '+coord(c)
  }
  return path+(closed?'Z':'')
}

// Under a fixed style the basemap takes the style's own colors.
function bespokeColor(f:Feature,t:MapTheme){
  const b=t.bespoke!
  if(['River','Lake','Stream','Coast'].includes(f.kind))return b.water
  if(f.kind==='Park')return b.park
  if(f.kind==='Highway')return mix(t.ink,t.paper,.7)
  if(f.kind==='Road'||f.kind==='Path')return mix(t.ink,t.paper,.8)
  if(f.kind==='Boundary')return mix(t.ink,t.paper,.45)
  return mix(t.ink,t.paper,.84)
}
// Fixed styles can draw parks as many small trees and still water as ruled ripples.
function fillPattern(f:Feature,t:MapTheme,color:string){
  const b=t.bespoke
  if(!b||!presets[f.kind].area||!f.filled)return ''
  const id=`terrain-fill-${f.id}`,ink=mix(t.ink,color,.25)
  if(b.forest&&f.kind==='Park'){
    // A loose clump of round-topped trees, each with a short trunk and a shaded side.
    const tree=(x:number,y:number,r:number)=>`<path d="M${x} ${y+r*.7}V${y+r*1.9}" stroke="${ink}" stroke-width=".9" stroke-linecap="round"/><path d="M${x-r} ${y}a${r} ${r*1.08} 0 1 1 ${r*2} 0q0 ${r*.95} ${-r} ${r*.95}t${-r} ${-r*.95}z" fill="${color}" stroke="${ink}" stroke-width=".9"/><path d="M${x+r*.35} ${y-r*.55}q${r*.45} ${r*.4} ${r*.25} ${r*1.05}" fill="none" stroke="${ink}" stroke-width=".6"/>`
    return `<defs><pattern id="${id}" width="30" height="26" patternUnits="userSpaceOnUse"><rect width="30" height="26" fill="${color}"/>${tree(5,6,4.2)}${tree(15.5,4.5,3.6)}${tree(24.5,7,4)}${tree(10,18.5,3.8)}${tree(21,19.5,4.3)}</pattern></defs>`
  }
  if(b.hatch&&['Lake','Coast'].includes(f.kind))
    return `<defs><pattern id="${id}" width="22" height="9" patternUnits="userSpaceOnUse"><rect width="22" height="9" fill="${color}"/><path d="M2 4.5q2.5 -2 5 0t5 0" fill="none" stroke="${ink}" stroke-width=".7" stroke-linecap="round"/></pattern></defs>`
  return ''
}
function ornaments(f:Feature,t:MapTheme,base=f.color){
  if(!f.decoration||t.bespoke?.forest&&f.kind==='Park')return ''
  const color=t.bespoke?mix(base,t.ink,.28):mix(f.color,t.dark?t.paper:f.kind==='Park'?'#13a468':'#389ddb',t.dark?.45:.36)
  const group=(q:XY,d:string,fill='none')=>`<path transform="translate(${coord(q)})" d="${d}" fill="${fill}" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`
  if(f.kind==='Park'){
    const q=plus(mean(f.points),f.markOffset||pt())
    return group(q,'M-7 10V-3m-7 6 7-14 7 14z M8 11V2M3 6l5-10 5 10z',color)
  }
  if(f.width<14)return ''
  const marks=f.points.length>8?[1,f.points.length-3]:[Math.floor(f.points.length/2)]
  return marks.map(i=>group(f.points[i],'M-15 -3q5 -4 10 0t10 0t10 0M-10 4q5 -4 10 0t10 0')).join('')
}

export function drawFeature(f:Feature,t:MapTheme,edit=false,selected=false){
  if(f.points.length<2)return ''
  const area=presets[f.kind].area,path=featurePath(f)
  const night=f.kind==='Park'?'#104d44':['River','Lake','Stream','Coast'].includes(f.kind)?'#0d457a':t.paper
  const own=t.bespoke&&bespokeColor(f,t)
  const color=own||(t.dark?mix(mix(f.color,night,.66),t.paper,.45):f.color)
  const outline=own?(area&&f.filled?own:mix(own,t.ink,.25)):t.dark?mix(f.outline,t.paper,.4):f.outline
  const pattern=fillPattern(f,t,color)
  const fill=pattern?`url(#terrain-fill-${f.id})`:area&&f.filled?color:'none'
  const width=area&&!f.filled?Math.max(1,f.width):f.width
  const opacity=f.kind==='District'||f.kind==='Polygon'?.36:1
  const dash=f.dashed?`stroke-dasharray="${Math.max(5,3*width)} ${Math.max(4,2*width)}"`:''
  const hit=edit?`<path d="${path}" stroke="transparent" fill="none" stroke-width="${Math.max(14,width)}"/>`:''
  const highlight=selected?`<path pointer-events="none" d="${path}" stroke="#9169ff" stroke-dasharray="5 4" fill="none" stroke-width="1.6" vector-effect="non-scaling-stroke"/>`:''
  const ray=(a:XY,b:XY)=>'M'+coord(a)+'L'+coord(plus(a,scale(unit(minus(a,b)),50000)))
  const a=f.points
  const ends=f.extend?`<path class="riverEnds" d="${ray(a[0],a[1])+ray(a.at(-1)!,a.at(-2)!)}" fill="none" stroke="${color}" stroke-width="${width}" ${dash}/>`:''
  const stripe=f.kind==='Highway'&&!f.dashed?`<path d="${path}" stroke="${t.paper}" stroke-width="${width*.23}" fill="none"/>`:''
  const id='terrain-'+f.id
  const labelColor=t.bespoke?mix(t.ink,t.paper,.3):t.dark?mix(f.labelColor,'#ffffff',.64):f.labelColor
  const label=f.text?`<text data-kind="geoLabel" data-id="${f.id}" transform="translate(${coord(f.follow?pt():plus(mean(f.points),f.label))})"
    font-family="${fonts[f.font||t.font]}" font-weight="${f.bold===false?450:f.bold?800:650}" font-size="${f.size||13}" text-anchor="middle"
    fill="${labelColor}" letter-spacing=".8" ${f.kind==='River'?'font-style="italic"':''} dy="${f.follow?f.label.y+(f.size||13)*.34:0}">${f.follow?`<textPath href="#${id}" startOffset="${f.position}%">${esc(f.text)}</textPath>`:esc(f.text)}</text>`:''
  return `<g stroke-linecap="round" stroke-linejoin="round" ${edit?'':'pointer-events="none"'}>
    <g data-kind="feature" data-id="${f.id}" opacity="${f.opacity/100}">
      ${pattern}${ends}${hit}<path id="${id}" d="${path}" fill="${fill}" fill-opacity="${opacity}" stroke="${area?outline:color}" stroke-width="${width}" ${dash}/>
      ${stripe}${ornaments(f,t,color)}
    </g>${highlight}${label}</g>`
}
export function scenery(p:Project,editing=false,id=''){
  if(!p.scenery)return ''
  const t=themeFor(p)
  return p.features.slice().reverse().filter(f=>f.visible&&(editing||f.exported))
    .map(f=>drawFeature(f,t,editing&&!f.locked&&!p.locked?.includes('base'),id===f.id)).join('')
}

export function vertices(f:Feature,z:number,chosen=-1,preview=false){
  const pts=f.points
  const mark=(q:XY,i:number,add=false)=>{
    const on=chosen===i&&!add
    return `<g data-kind="${add?'midpoint':'corner'}" data-id="${f.id}" data-i="${i}" transform="translate(${coord(q)}) scale(${1/z})">
      <circle r="11" fill="transparent"/><circle r="${add?5:6}" stroke="#7751ea" stroke-width="${add?1.6:2.4}" fill="${on?'#7751ea':'white'}"/>
      ${add?'<path d="M-3 0H3 M0 -3V3" stroke="#7751ea" stroke-width="1.5"/>':''}</g>`
  }
  const positions:XY[]=[]
  if(!preview)featurePath(f,positions)
  const mids=preview?'':pts.map((q,i)=>{
    const next=pts[i+1]||(presets[f.kind].area?pts[0]:undefined)
    if(!next||length(minus(q,next))*z<27)return ''
    return mark(positions[i]||mean([q,next]),i+1,true)
  }).join('')
  return mids+pts.map((q,i)=>mark(q,i)).join('')
}
