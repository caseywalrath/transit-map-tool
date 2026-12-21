import {presets,type Feature} from './features.ts'
import {mean,minus,pt,plus,scale,length,unit,type XY,type Project} from './model.ts'
import {fonts,mix,themeFor,fillOf,type MapTheme} from './styles.ts'
import {coord} from './geometry.ts'
import {esc} from './render.ts'
import {peakField,mountainRanges,components,landmarkSpots,landmarks,hatchLines,seedOf,handBanks,penLifts} from './bespoke.ts'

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

// Points along an open line, following the same curve featurePath draws, so lines drawn beside it stay on it.
export function featureSamples(f:Feature){
  const a=f.points,n=a.length
  if(!f.curve||n<3)return a.flatMap((q,i)=>{
    if(!i)return [q]
    const b=a[i-1],k=Math.max(1,Math.round(length(minus(q,b))/8))
    return Array.from({length:k},(_,j)=>plus(b,scale(minus(q,b),(j+1)/k)))
  })
  const point=(i:number)=>a[Math.max(0,Math.min(i,n-1))],tension=f.curve/100,out:XY[]=[a[0]]
  for(let i=0;i<n-1;i++){
    const b=point(i),c=point(i+1),span=length(minus(c,b))
    const control=(q:XY,v:XY)=>plus(q,scale(unit(v),tension*Math.min(span*.46,length(v)/6)))
    const u=control(b,minus(c,point(i-1))),v=control(c,minus(b,point(i+2))),k=Math.max(2,Math.round(span/8))
    for(let j=1;j<=k;j++){
      const t=j/k,s=1-t
      out.push(pt(s*s*s*b.x+3*s*s*t*u.x+3*s*t*t*v.x+t*t*t*c.x,s*s*s*b.y+3*s*s*t*u.y+3*s*t*t*v.y+t*t*t*c.y))
    }
  }
  return out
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
const fixed=(n:number)=>Math.round(n*100)/100
// Fixed styles can draw parks as many small trees and still water as ruled ripples.
function fillPattern(f:Feature,t:MapTheme,color:string){
  const b=t.bespoke
  if(!b||!presets[f.kind].area||!f.filled)return ''
  const id=`terrain-fill-${f.id}`,ink=mix(t.ink,color,b.pencil?.45:.25)
  if(b.forest&&b.pencil&&f.kind==='Park'){
    // Seen from above: packed scalloped crowns, each shadowed on its lower right.
    const dark=mix(t.ink,color,.12)
    const crown=(x:number,y:number,r:number)=>{
      const lobes=7,turn=(x*13+y*7)%10/10,at=(i:number)=>{const a=(i/lobes+turn/lobes)*Math.PI*2;return `${fixed(x+Math.cos(a)*r)} ${fixed(y+Math.sin(a)*r)}`}
      let d=`M${at(0)}`
      for(let i=1;i<=lobes;i++)d+=`A${fixed(r*.48)} ${fixed(r*.48)} 0 0 1 ${at(i)}`
      return `<path d="${d}Z" fill="${color}" stroke="${dark}" stroke-width=".8"/><path d="M${fixed(x+r*.85)} ${fixed(y-r*.15)}A${r} ${r} 0 0 1 ${fixed(x-r*.15)} ${fixed(y+r*.85)}A${fixed(r*.78)} ${fixed(r*.78)} 0 0 0 ${fixed(x+r*.85)} ${fixed(y-r*.15)}Z" fill="${dark}"/>`
    }
    return `<defs><pattern id="${id}" width="32" height="28" patternUnits="userSpaceOnUse"><rect width="32" height="28" fill="${color}"/>${crown(6,6,4.6)}${crown(16.5,5,4)}${crown(26,7,4.6)}${crown(11,15,4.4)}${crown(21.5,15.5,4.8)}${crown(5.5,23,4)}${crown(16,23.5,3.8)}${crown(26.5,23,4.2)}</pattern></defs>`
  }
  if(b.forest&&f.kind==='Park'){
    // A loose clump of round-topped trees, each with a short trunk and a shaded side.
    const tree=(x:number,y:number,r:number)=>`<path d="M${x} ${y+r*.7}V${y+r*1.9}" stroke="${ink}" stroke-width=".9" stroke-linecap="round"/><path d="M${x-r} ${y}a${r} ${r*1.08} 0 1 1 ${r*2} 0q0 ${r*.95} ${-r} ${r*.95}t${-r} ${-r*.95}z" fill="${color}" stroke="${ink}" stroke-width=".9"/><path d="M${x+r*.35} ${y-r*.55}q${r*.45} ${r*.4} ${r*.25} ${r*1.05}" fill="none" stroke="${ink}" stroke-width=".6"/>`
    return `<defs><pattern id="${id}" width="30" height="26" patternUnits="userSpaceOnUse"><rect width="30" height="26" fill="${color}"/>${tree(5,6,4.2)}${tree(15.5,4.5,3.6)}${tree(24.5,7,4)}${tree(10,18.5,3.8)}${tree(21,19.5,4.3)}</pattern></defs>`
  }
  if(b.pour&&f.kind==='Park'){
    // A copper pour seen through the mask: a fine cross-hatch.
    const copper=mix(color,'#e8874f',.4)
    return `<defs><pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="${color}"/><path d="M0 0L8 8M8 0L0 8" stroke="${copper}" stroke-opacity=".55" stroke-width=".8"/></pattern></defs>`
  }
  if(b.stipple&&f.kind==='Park'){
    // Stippled green, as printed on a game board.
    const dot=mix(color,'#2f4a1c',.55)
    return `<defs><pattern id="${id}" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="${color}"/><circle cx="1.5" cy="1.5" r=".8" fill="${dot}" fill-opacity=".55"/><circle cx="5" cy="4.8" r=".7" fill="${dot}" fill-opacity=".55"/></pattern></defs>`
  }
  if(b.hatch==='light'&&['Lake','Coast'].includes(f.kind))
    return `<defs><pattern id="${id}" width="34" height="16" patternUnits="userSpaceOnUse"><rect width="34" height="16" fill="${color}"/><path d="M3 9q4 -3 8 0M19 3q4 -3 8 0" fill="none" stroke="${mix(color,'#ffffff',.6)}" stroke-width="1" stroke-linecap="round"/></pattern></defs>`
  if(b.hatch&&!b.pencil&&['Lake','Coast'].includes(f.kind))
    return `<defs><pattern id="${id}" width="22" height="9" patternUnits="userSpaceOnUse"><rect width="22" height="9" fill="${color}"/><path d="M2 4.5q2.5 -2 5 0t5 0" fill="none" stroke="${ink}" stroke-width=".7" stroke-linecap="round"/></pattern></defs>`
  return ''
}
// Old-map styles sail a ship on open water and set a sea serpent beside it.
function seafaring(f:Feature,t:MapTheme){
  const furniture=t.bespoke?.furniture
  if(!furniture?.includes('ships')||f.points.length<2)return ''
  let c:XY,k:number
  if(f.kind==='River'){
    // A ship sails a broad river about a third of the way along it.
    if(f.width<24)return ''
    // Ship and serpent keep to either side of the river's label, which sits at its middle.
    c=plus(f.points[Math.floor((f.points.length-1)*.2)],f.markOffset||pt());k=Math.min(1.3,f.width/32)
  }else{
    if((f.kind!=='Lake'&&f.kind!=='Coast')||f.points.length<3)return ''
    const xs=f.points.map(q=>q.x),ys=f.points.map(q=>q.y)
    const size=Math.min(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))
    if(size<70)return ''
    c=plus(mean(f.points),f.markOffset||pt());k=Math.min(1.6,Math.max(.8,size/220))
  }
  const ink=t.ink
  const ship=`<g transform="translate(${coord(c)}) scale(${k})" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">
    <path d="M-16 4H16L11 11H-11Z" fill="${mix(t.paper,ink,.25)}"/><path d="M-1 4V-22M7 4V-14" fill="none"/>
    <path d="M-1 -21Q-13 -12 -1 -3Z" fill="${t.paper}"/><path d="M0 -21Q11 -12 0 -3Z" fill="${t.paper}"/><path d="M7 -13Q15 -7 7 -1Z" fill="${t.paper}"/>
    <path d="M-1 -22L6 -24L-1 -26" fill="${t.bespoke?.accent||ink}" stroke="none"/><path d="M-22 15q4 -3 8 0t8 0M8 15q4 -3 8 0t8 0" fill="none" stroke-width="1"/></g>`
  const serpent=furniture.includes('dragons')||furniture.includes('title')?`<g transform="translate(${coord(f.kind==='River'?plus(f.points[Math.ceil((f.points.length-1)*.8)],f.markOffset||pt()):plus(c,pt(-60*k,34*k)))}) scale(${k})" fill="none" stroke="${ink}" stroke-width="1.4" stroke-linecap="round">
    <path d="M-30 6q5 -14 10 0M-14 6q5 -16 10 0M2 6q5 -14 10 0" stroke-width="3.2"/><path d="M12 6q4 -16 12 -14q5 1 4 5l-6 1" stroke-width="3"/><circle cx="23" cy="-6" r=".9" fill="${ink}" stroke="none"/>
    <path d="M-36 9q5 -3 10 0t10 0t10 0t10 0t10 0t10 0t10 0" stroke-width="1"/><path d="M-30 6l-6 -3l2 5" stroke-width="1.6"/></g>`:''
  return `<g pointer-events="none" opacity=".8">${ship}${serpent}</g>`
}
function ornaments(f:Feature,t:MapTheme,base=f.color){
  if(f.kind==='Lake'||f.kind==='Coast')return seafaring(f,t)
  if(f.kind==='River'&&t.bespoke?.furniture?.includes('ships'))return seafaring(f,t)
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

// Loose strokes across a shape, in the feature's color darkened toward the ink.
function scrawlFill(f:Feature,color:string,ink:string):[string,string]{
  const park=f.kind==='Park'
  return [color,`<path d="${hatchLines(f.points,park?-52:28,seedOf(f.id))}" fill="none" stroke="${mix(color,ink,park?.42:.38)}" stroke-opacity=".6" stroke-width="1.1"/>`]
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
  // Pencil styles draw the basemap as line work over the paper.
  let under='',over='',stroke=area?outline:color,main=width,mainDash=dash,mainFill=fill,line=stripe
  const pencil=t.bespoke?.pencil,ink=t.ink,water=['River','Lake','Stream','Coast'].includes(f.kind)
  const sketch=(d:string,w:number,o=.3)=>`<path d="${d}" fill="none" stroke="${ink}" stroke-width="${w}" stroke-opacity="${o}" transform="translate(.9 .6)"/>`
  if(pencil){
    if(water&&!area){
      // A river is two inked banks with the water between.
      const banks=ends?ends.replace('class="riverEnds"','class="riverEnds" data-banks="1"').replace(`stroke="${color}" stroke-width="${width}"`,`stroke="${ink}" stroke-width="${width+1.8}"`):''
      under=banks+sketch(path,width+1.8,.22)+`<path d="${path}" fill="none" stroke="${ink}" stroke-width="${width+1.8}"/>`
    }else if(water){
      // Shores carry contour lines that fade out into open water.
      const ring=(d:number,k:number)=>`<path d="${path}" fill="none" stroke="${mix(ink,color,k)}" stroke-width="${d*2}"/><path d="${path}" fill="none" stroke="${color}" stroke-width="${d*2-1.3}"/>`
      over=`<clipPath id="${id}-clip"><path d="${path}"/></clipPath><g clip-path="url(#${id}-clip)">${ring(17,.82)}${ring(10.5,.66)}${ring(5,.4)}</g>`+
        sketch(path,1,.25)+`<path d="${path}" fill="none" stroke="${ink}" stroke-width="1.1"/>`
      stroke='none'
    }else if(f.kind==='Highway'){under=`<path d="${path}" fill="none" stroke="${ink}" stroke-width="4.4"/>`;stroke=fillOf(t);main=2.4;line=''}
    else if(f.kind==='Road'){stroke=mix(ink,t.paper,.35);main=1.2}
    else if(f.kind==='Path'){stroke=mix(ink,t.paper,.3);main=1;mainDash='stroke-dasharray="4 3"'}
    else if(f.kind==='Boundary'){stroke=mix(ink,t.paper,.25);main=1.1;mainDash='stroke-dasharray="9 3 2 3"'}
  }
  if(t.bespoke?.scrawl&&['River','Highway'].includes(f.kind)&&f.points.length>1){
    // Drawn by hand: a river is water between two inked banks; a highway is two pen lines with bare paper between.
    const highway=f.kind==='Highway',edge=highway?mix(ink,t.paper,.12):mix(ink,color,.35),w=Math.max(4,width)
    over=`<path d="${handBanks(featureSamples(f),w,seedOf(f.id))}" fill="none" stroke="${edge}" stroke-width="${highway?1.4:1.2}" stroke-dasharray="${penLifts(seedOf(f.id))}"/>`
    // An extended river runs on past the map; its banks run on with it, straight.
    if(f.extend){
      const bank=(q:XY,b:XY)=>{const d=unit(minus(q,b)),n=pt(-d.y*w/2,d.x*w/2);return [1,-1].map(k=>ray(plus(q,scale(n,k)),plus(b,scale(n,k)))).join('')}
      over+=`<path class="riverEnds" data-banks="1" d="${bank(a[0],a[1])+bank(a.at(-1)!,a.at(-2)!)}" fill="none" stroke="${edge}" stroke-width="${highway?1.4:1.2}"/>`
    }
    if(highway){stroke=t.paper;line=''}
  }
  if(t.bespoke?.scrawl&&area&&f.filled&&['Park','Lake','Coast'].includes(f.kind)){
    // Colored in by hand: a pale wash and loose hatching that slip off the outline, inside an outline drawn twice.
    const [wash,hatching]=scrawlFill(f,color,ink)
    under=`<clipPath id="${id}-scrawl"><path d="${path}" transform="translate(2.2 1.6)"/></clipPath>`+
      `<path d="${path}" transform="translate(2.2 1.6)" fill="${wash}" fill-opacity=".55" stroke="none"/><g clip-path="url(#${id}-scrawl)">${hatching}</g>`
    over=`<path d="${path}" fill="none" stroke="${stroke}" stroke-width="1" stroke-opacity=".5" transform="translate(1.3 -.9)"/>`
    mainFill='none';main=1.5
  }
  if(f.kind==='Mountains'){
    // Mountains are drawn as peaks; under a pencil style the area itself is left as bare paper.
    const hills=t.bespoke?.hills
    if(pencil||hills||t.bespoke?.scrawl){mainFill='transparent';stroke='none'}
    const style=t.bespoke?.scrawl?{ink,paper:fillOf(t),shade:0,line:1.1,form:'doodle' as const}:hills?{ink,paper:mix(t.paper,'#b8955a',.3),shade:0,line:.9,form:'hill' as const}:pencil?{ink,paper:fillOf(t),shade:.92,line:.8}:{ink:mix(color,t.dark?'#ffffff':'#4d3d2a',.62),paper:color,shade:.4,line:.8}
    over+=peakField(f.points,style,style.form==='doodle'?1.25:1)
  }
  const labelColor=t.bespoke?mix(t.ink,t.paper,.3):t.dark?mix(f.labelColor,'#ffffff',.64):f.labelColor
  const label=f.text?`<text data-kind="geoLabel" data-id="${f.id}" transform="translate(${coord(f.follow?pt():plus(mean(f.points),f.label))})"
    font-family="${fonts[f.font||t.font]}" font-weight="${f.bold===false?450:f.bold?800:650}" font-size="${f.size||13}" text-anchor="middle"
    fill="${labelColor}" letter-spacing=".8" ${f.kind==='River'?'font-style="italic"':''} dy="${f.follow?f.label.y+(f.size||13)*.34:0}">${f.follow?`<textPath href="#${id}" startOffset="${f.position}%">${esc(f.text)}</textPath>`:esc(f.text)}</text>`:''
  return `<g stroke-linecap="round" stroke-linejoin="round" ${edit?'':'pointer-events="none"'}>
    <g data-kind="feature" data-id="${f.id}" opacity="${f.opacity/100}">
      ${pattern}${under}${ends}${hit}<path id="${id}" d="${path}" fill="${mainFill}" fill-opacity="${opacity}" stroke="${stroke}" stroke-width="${main}" ${mainDash}/>
      ${line}${over}${ornaments(f,t,color)}
    </g>${highlight}${label}</g>`
}
export function scenery(p:Project,editing=false,id=''){
  if(!p.scenery)return ''
  const t=themeFor(p)
  // A style with mountain ranges raises them on open ground, unless the map has mountains of its own.
  // Landmarks take their ground first, and the ranges leave it clear.
  const spots=t.bespoke?.furniture?.includes('landmarks')?landmarkSpots(p):[]
  const ranges=t.bespoke?.furniture?.includes('ranges')&&!p.features.some(f=>f.kind==='Mountains'&&f.visible)?`<g pointer-events="none" class="ranges">${mountainRanges(p,t,spots.map(s=>s.box))}</g>`:''
  const sights=spots.length?`<g pointer-events="none" class="landmarks">${landmarks(spots,t)}</g>`:''
  const parts=t.bespoke?.furniture?.includes('components')?`<g class="components">${components(p,t)}</g>`:''
  return ranges+sights+parts+p.features.slice().reverse().filter(f=>f.visible&&(editing||f.exported))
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
