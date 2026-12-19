// Drawing for the fixed map styles: paper textures, line treatments, stop and
// badge shapes, and frame ornaments. Everything is plain SVG, so it exports as drawn.
import {type XY,pt,plus,minus,scale,length,unit,textColor} from './model.ts'
import {mix,fillOf,fonts,type MapTheme} from './styles.ts'
import {rounded,coord} from './geometry.ts'

export type Box={x:number,y:number,w:number,h:number}
const fixed=(n:number)=>Math.round(n*100)/100

// Deterministic noise, so a map looks the same every time it is drawn.
function hash(n:number){const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)}
function smooth(t:number,seed:number){
  const i=Math.floor(t),f=t-i,u=f*f*(3-2*f)
  return (hash(i+seed*57.3)*(1-u)+hash(i+1+seed*57.3)*u)*2-1
}

// A polyline through the same corners rounded() draws, so later passes keep the bend radius.
export function roundPoints(points:XY[],radius:number){
  if(points.length<3)return points
  const out:XY[]=[points[0]]
  for(let i=1;i<points.length-1;i++){
    const q=points[i],a=minus(points[i-1],q),b=minus(points[i+1],q)
    const r=Math.min(radius,length(a)/2,length(b)/2)
    if(r<.5){out.push(q);continue}
    const from=plus(q,scale(unit(a),r)),to=plus(q,scale(unit(b),r))
    for(let k=0;k<=6;k++){
      const t=k/6,s=1-t
      out.push(pt(s*s*from.x+2*s*t*q.x+t*t*to.x,s*s*from.y+2*s*t*q.y+t*t*to.y))
    }
  }
  out.push(points.at(-1)!)
  return out
}
// Resample a line and push it gently side to side, like a hand-drawn stroke.
// The ends stay put so lines still meet their terminals.
export function wobble(points:XY[],amp:number,seed:number,step=8){
  if(points.length<2)return points
  const out:XY[]=[points[0]]
  let dist=0
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],span=length(minus(b,a))
    if(span<.01)continue
    const dir=unit(minus(b,a)),n=pt(-dir.y,dir.x),pieces=Math.max(1,Math.round(span/step))
    for(let k=1;k<=pieces;k++){
      const q=plus(a,scale(minus(b,a),k/pieces))
      dist+=span/pieces
      const last=i===points.length-1&&k===pieces
      out.push(last?q:plus(q,scale(n,amp*smooth(dist/26,seed))))
    }
  }
  return out
}
// Diagonals become stair steps, as on a pixel screen.
export function staircase(points:XY[],step:number){
  if(!points.length)return points
  const out:XY[]=[points[0]]
  for(let i=1;i<points.length;i++){
    const a=out.at(-1)!,b=points[i],dx=b.x-a.x,dy=b.y-a.y
    if(Math.abs(dx)<.5||Math.abs(dy)<.5){out.push(b);continue}
    const n=Math.max(1,Math.round(Math.max(Math.abs(dx),Math.abs(dy))/step))
    for(let k=0;k<n;k++){
      const last=out.at(-1)!
      out.push(pt(last.x+dx/n,last.y),pt(last.x+dx/n,last.y+dy/n))
    }
  }
  return out
}
const polyline=(q:XY[])=>q.length?'M'+q.map(coord).join('L'):''
// Lines on blueprint paper are all white, so each route takes its own dash pattern.
function monoDash(index:number,w:number){
  const patterns=['',`${w*3.2} ${w*1.6}`,`.01 ${w*1.9}`,`${w*4.5} ${w*1.5} .01 ${w*1.5}`,`${w*1.4} ${w*1.4}`,`${w*6} ${w*2}`,`${w*3} ${w*1.2} ${w*3} ${w*3}`]
  return patterns[index%patterns.length]
}
// Every drawn stroke of one route run.
export function routeInk(t:MapTheme,points:XY[],color:string,width:number,dash:string,index:number){
  const b=t.bespoke,line=b?.line
  const path=(d:string,stroke:string,w:number,extra='')=>`<path d="${d}" stroke="${stroke}" stroke-width="${fixed(w)}" ${extra}/>`
  const dashed=dash&&dash!=='none'?`stroke-dasharray="${dash}"`:''
  // The main stroke of each run is the track that vehicles follow.
  const track='class="track"'
  if(!b||!line)return path(rounded(points,t.radius),color,width,`${track} ${dashed}`)
  const d=()=>rounded(points,t.radius)
  switch(line){
    case 'glow':{
      const q=d()
      return path(q,color,width*3.4,`stroke-opacity=".12" ${dashed}`)+path(q,color,width*2,`stroke-opacity=".3" ${dashed}`)+
        path(q,color,width,`${track} ${dashed}`)+path(q,mix(color,'#ffffff',.72),Math.max(1.2,width*.3),dashed)
    }
    case 'gold':{
      const q=d()
      return path(q,b.gold||t.ink,width+5)+path(q,t.paper,width+1.8)+path(q,color,width,`${track} ${dashed}`)
    }
    case 'frost':{
      const q=d()
      return path(q,mix(color,'#ffffff',.62),width+4.5)+path(q,color,width,`${track} ${dashed}`)+path(q,'#ffffff',width*.26,`stroke-opacity=".85" ${dashed}`)
    }
    case 'mono':{
      const pattern=dashed?dash:monoDash(index,width)
      return path(d(),color,width,`${track} ${pattern?`stroke-dasharray="${pattern}"`:''}`)
    }
    case 'pixel':
      return path(polyline(staircase(points,Math.max(6,width*1.1))),color,width,`${track} stroke-linecap="square" stroke-linejoin="miter" shape-rendering="crispEdges" ${dashed}`)
    case 'wobble':
      return path(polyline(wobble(roundPoints(points,t.radius),1.1,index+1)),color,width,`${track} stroke-opacity=".93" ${dashed}`)
    case 'marker':{
      const q=roundPoints(points,t.radius)
      return path(polyline(q),'#8b8b96',width*.9,'transform="translate(2.6 3.2)" stroke-opacity=".3" stroke-dasharray="1.3 2.3" stroke-linecap="butt"')+
        path(polyline(wobble(q,1.4,index+1)),color,width,`${track} stroke-opacity=".9" ${dashed}`)+
        path(polyline(wobble(q,1.9,index+40)),color,width*.5,`stroke-opacity=".38" ${dashed}`)
    }
  }
}

// Station marks. Single-route stops draw at radius about 7, interchanges about 11.
const hexPoints=(r:number)=>[0,1,2,3,4,5].map(k=>coord(pt(r*Math.cos(Math.PI/3*k+Math.PI/6),r*Math.sin(Math.PI/3*k+Math.PI/6)))).join(' ')
export function shapedStop(t:MapTheme,color:string):string|undefined{
  const fill=fillOf(t)
  switch(t.stop){
    case 'hex':return `<polygon points="${hexPoints(7.6)}" fill="${fill}" stroke="${color}" stroke-width="2.6"/>`
    case 'cross':return `<circle r="4.8" fill="${t.paper}" stroke="${t.ink}" stroke-width="1.8"/><path d="M-10 0H-4.8M4.8 0H10M0 -10V-4.8M0 4.8V10" stroke="${t.ink}" stroke-width="1.5"/>`
    case 'diamond':return `<rect x="-5.4" y="-5.4" width="10.8" height="10.8" transform="rotate(45)" fill="${t.paper}" stroke="${t.bespoke?.gold||t.ink}" stroke-width="2.4"/>`
    case 'block':return `<rect x="-5" y="-5" width="10" height="10" fill="${t.ink}" shape-rendering="crispEdges"/>`
    case 'snow':return `<circle r="7.6" fill="white" stroke="${color}" stroke-width="2"/><g stroke="${color}" stroke-width="1.4" stroke-linecap="round">${[0,60,120].map(a=>`<path transform="rotate(${a})" d="M0 -5V5M-1.7 -3.6 0 -2.2 1.7 -3.6M-1.7 3.6 0 2.2 1.7 3.6"/>`).join('')}</g>`
    case 'petal':return `<g fill="white" stroke="${color}" stroke-width="1.5">${[0,72,144,216,288].map(a=>`<ellipse transform="rotate(${a})" cy="-4.3" rx="3.1" ry="4.6"/>`).join('')}</g><circle r="2.3" fill="#f2b84b"/>`
    case 'town':return `<circle r="4.6" fill="${fill}" stroke="${t.ink}" stroke-width="1.6"/><circle r="1.5" fill="${t.ink}"/>`
    case 'pumpkin':return `<ellipse rx="8.2" ry="6.8" fill="#ff7518" stroke="#3a1600" stroke-width="1.6"/><path d="M-3 -6.3Q-5 0 -3 6.5M3 -6.3Q5 0 3 6.5" stroke="#b9470a" stroke-width="1.2" fill="none"/><path d="M0 -6.6Q.6 -9.6 2.8 -10.4" stroke="#5c8a1e" stroke-width="2.1" fill="none" stroke-linecap="round"/>`
  }
}
export function shapedInterchange(t:MapTheme):string|undefined{
  const fill=fillOf(t),ink=t.ink
  switch(t.stop){
    case 'hex':return `<polygon points="${hexPoints(11.8)}" fill="${fill}" stroke="${ink}" stroke-width="3"/>`
    case 'diamond':return `<rect x="-8.5" y="-8.5" width="17" height="17" transform="rotate(45)" fill="${t.paper}" stroke="${t.bespoke?.gold||ink}" stroke-width="3"/>`
    case 'block':return `<rect x="-10" y="-10" width="20" height="20" fill="${fill}" stroke="${ink}" stroke-width="3.4" shape-rendering="crispEdges"/>`
    case 'town':{
      const accent=t.bespoke?.accent||ink
      return `<circle r="9.5" fill="${fill}" stroke="${ink}" stroke-width="2.2"/><circle r="5.8" fill="none" stroke="${accent}" stroke-width="1.4"/><circle r="2" fill="${accent}"/>`
    }
    case 'cross':return `<circle r="9.5" fill="${t.paper}" stroke="${ink}" stroke-width="2.6"/><path d="M-15 0H-9.5M9.5 0H15M0 -15V-9.5M0 9.5V15" stroke="${ink}" stroke-width="2"/>`
  }
}
// The interchange capsule over shared lanes keeps square ends for angular styles.
export const squareEnds=(t:MapTheme)=>['square','block','hex','cross','diamond'].includes(t.stop)

// A route badge centred on 0,0. Returns the shape and the color and offset for its code.
export function badgeShape(t:MapTheme,w:number,h:number,color:string,index:number,outline=''){
  const rect=(extra='')=>`<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="${t.badge}" fill="${color}" ${extra}/>`
  const edge=outline?`stroke="${outline}" stroke-width="2"`:''
  switch(t.bespoke?.badge){
    case 'chip':{
      const c=h*.32,x=w/2,y=h/2
      return {shape:`<polygon points="${-x+c},${-y} ${x},${-y} ${x},${y-c} ${x-c},${y} ${-x},${y} ${-x},${-y+c}" fill="${color}" ${edge}/>`,text:textColor(color),dy:0}
    }
    case 'outline':
      return {shape:`<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="${t.badge}" fill="${fillOf(t)}" stroke="${color}" stroke-width="2.2"/>`,text:color,dy:0}
    case 'pixel':
      return {shape:`<rect x="${-w/2+3}" y="${-h/2+3}" width="${w}" height="${h}" fill="${mix(color,'#000000',.55)}" shape-rendering="crispEdges"/><rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="${color}" shape-rendering="crispEdges"/>`,text:textColor(color),dy:0}
    case 'shapes':{
      const s=Math.max(w,h)
      if(index%3===0)return {shape:`<circle r="${s/2+1}" fill="${color}" ${edge}/>`,text:textColor(color),dy:0}
      if(index%3===1)return {shape:`<rect x="${-s/2}" y="${-s/2}" width="${s}" height="${s}" fill="${color}" ${edge}/>`,text:textColor(color),dy:0}
      const side=s*1.55,top=-side*.6
      return {shape:`<polygon points="0,${fixed(top)} ${fixed(side/2)},${fixed(top+side*.866)} ${fixed(-side/2)},${fixed(top+side*.866)}" fill="${color}" ${edge}/>`,text:textColor(color),dy:s*.16}
    }
  }
  return {shape:rect(edge),text:textColor(color),dy:0}
}

// A small noise tile, drawn once per color, gives paper its grain.
const tiles=new Map<string,string>()
function noiseTile(color:string,grain:number,blotches:number,seed:number){
  const key=color+grain+blotches+seed
  if(tiles.has(key))return tiles.get(key)!
  if(typeof document==='undefined')return ''
  const size=256,canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const g=canvas.getContext('2d')
  if(!g)return ''
  const [r,gr,b]=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16))
  // Soft blotches first, wrapped at the edges so the tile repeats without seams.
  for(let i=0;i<blotches;i++){
    const x=hash(i*3+seed)*size,y=hash(i*3+1+seed)*size,rad=size*(.12+hash(i*3+2+seed)*.2)
    for(const ox of [-size,0,size])for(const oy of [-size,0,size]){
      const grad=g.createRadialGradient(x+ox,y+oy,0,x+ox,y+oy,rad)
      grad.addColorStop(0,`rgba(${r},${gr},${b},.08)`);grad.addColorStop(1,`rgba(${r},${gr},${b},0)`)
      g.fillStyle=grad;g.fillRect(0,0,size,size)
    }
  }
  const image=g.getImageData(0,0,size,size),data=image.data
  for(let i=0;i<data.length;i+=4){
    const n=hash(i*.25+seed*91)
    if(n<grain){
      const a=data[i+3]/255,add=(1-n/grain)*.26
      data[i]=r;data[i+1]=gr;data[i+2]=b;data[i+3]=Math.min(255,(a+add)*255)
    }
  }
  g.putImageData(image,0,0)
  const url=canvas.toDataURL('image/png')
  tiles.set(key,url)
  return url
}
// The paper texture and edge shading under everything else, filling box.
// scale is screen pixels per map unit, to keep fine patterns from turning to noise.
export function paperArt(t:MapTheme,box:Box,id:string,view=1){
  const b=t.bespoke
  if(!b)return ''
  const {x,y,w,h}=box
  const fillRect=(fill:string,extra='')=>`<rect x="${fixed(x)}" y="${fixed(y)}" width="${fixed(w)}" height="${fixed(h)}" fill="${fill}" pointer-events="none" ${extra}/>`
  const pattern=(size:number,body:string,name='p')=>`<pattern id="${id}-${name}" width="${size}" height="${size}" patternUnits="userSpaceOnUse">${body}</pattern>`
  const step=(size:number)=>size*(view*size<7?5:1)
  let defs='',layers=''
  switch(b.texture){
    case 'grain':case 'fine':case 'fog':{
      const fog=b.texture==='fog',fine=b.texture==='fine'
      const url=fine?noiseTile(mix(t.ink,t.paper,.3),.32,0,5):noiseTile(fog?'#6b3fa6':mix(t.ink,'#7a4a1e',.4),fog?.25:.5,fog?12:9,fog?7:3)
      if(url){const s=fine?200:fog?300:256;defs+=pattern(s,`<image href="${url}" width="${s}" height="${s}"/>`);layers+=fillRect(`url(#${id}-p)`)}
      break
    }
    case 'neon':{
      const s=step(40)
      defs+=pattern(s,`<path d="M0 0H${s}" stroke="#ff2a6d" stroke-opacity=".2" stroke-width="${fixed(Math.max(.8,1/view))}"/><path d="M0 0V${s}" stroke="#05d9e8" stroke-opacity=".16" stroke-width="${fixed(Math.max(.8,1/view))}"/>`)
      defs+=`<radialGradient id="${id}-glow" cx=".5" cy=".9" r=".9"><stop offset="0" stop-color="#4a1a7a" stop-opacity=".55"/><stop offset="1" stop-color="#4a1a7a" stop-opacity="0"/></radialGradient>`
      layers+=fillRect(`url(#${id}-glow)`)+fillRect(`url(#${id}-p)`)
      break
    }
    case 'blueprint':{
      const minor=step(12),major=minor*5,line=(n:number)=>fixed(Math.max(n,.6/view))
      defs+=pattern(minor,`<path d="M0 0H${minor}M0 0V${minor}" stroke="#ffffff" stroke-opacity=".08" stroke-width="${line(.5)}"/>`,'minor')
      defs+=pattern(major,`<path d="M0 0H${major}M0 0V${major}" stroke="#ffffff" stroke-opacity=".2" stroke-width="${line(.9)}"/>`,'major')
      layers+=fillRect(`url(#${id}-minor)`)+fillRect(`url(#${id}-major)`)
      break
    }
    case 'pixels':{
      const s=step(8)
      defs+=pattern(s*2,`<rect width="${s}" height="${s}" fill="#ffffff" fill-opacity=".028"/><rect x="${s}" y="${s}" width="${s}" height="${s}" fill="#ffffff" fill-opacity=".028"/>`)
      defs+=pattern(4,`<rect width="4" height="1.6" fill="#000000" fill-opacity=".22"/>`,'scan')
      layers+=fillRect(`url(#${id}-p)`)+(view>=.7?fillRect(`url(#${id}-scan)`):'')
      break
    }
    case 'stars':{
      const s=150,stars=Array.from({length:14},(_,i)=>`<circle cx="${fixed(hash(i*2+5)*s)}" cy="${fixed(hash(i*2+6)*s)}" r="${fixed(.5+hash(i+40)*1.1)}" fill="${i%3?'#f3e6c4':'#d4af37'}" fill-opacity="${fixed(.25+hash(i+80)*.45)}"/>`).join('')
      defs+=pattern(s,stars)
      layers+=fillRect(`url(#${id}-p)`)
      break
    }
    case 'dots':{
      const s=step(18)
      defs+=pattern(s,`<circle cx="${s/2}" cy="${s/2}" r="${fixed(Math.max(.9,1.1/view))}" fill="#c4c4d0"/>`)
      layers+=fillRect(`url(#${id}-p)`)
      break
    }
    case 'snow':{
      const s=170,flakes=Array.from({length:16},(_,i)=>{
        const cx=fixed(hash(i*2+11)*s),cy=fixed(hash(i*2+12)*s),r=fixed(1+hash(i+60)*2.6)
        return i%4?`<circle cx="${cx}" cy="${cy}" r="${fixed(+r*.6)}" fill="#c9deef"/>`:
          `<g transform="translate(${cx} ${cy})" stroke="#c4d9ec" stroke-width=".9" stroke-linecap="round">${[0,60,120].map(a=>`<path transform="rotate(${a})" d="M0 -${+r*1.8}V${+r*1.8}"/>`).join('')}</g>`
      }).join('')
      defs+=pattern(s,flakes)
      layers+=fillRect(`url(#${id}-p)`)
      break
    }
    case 'petals':{
      const s=230,petals=Array.from({length:9},(_,i)=>`<ellipse transform="translate(${fixed(hash(i*2+21)*s)} ${fixed(hash(i*2+22)*s)}) rotate(${Math.round(hash(i+90)*360)})" rx="${fixed(2.4+hash(i+30)*1.6)}" ry="${fixed(4+hash(i+31)*2.4)}" fill="${i%2?'#f9c9d6':'#fbd9e2'}" fill-opacity=".85"/>`).join('')
      defs+=pattern(s,petals)
      layers+=fillRect(`url(#${id}-p)`)
      break
    }
  }
  if(b.vignette){
    defs+=`<radialGradient id="${id}-edge" cx=".5" cy=".5" r=".72"><stop offset=".55" stop-color="${b.vignette}" stop-opacity="0"/><stop offset="1" stop-color="${b.vignette}" stop-opacity="${b.dark?.7:.42}"/></radialGradient>`
    layers+=fillRect(`url(#${id}-edge)`)
  }
  return `<defs>${defs}</defs><g pointer-events="none">${layers}</g>`
}

// A compass rose, title block or gilt frame around the edge of box, sized by u.
export function ornament(t:MapTheme,box:Box,u:number,title:string){
  const b=t.bespoke
  if(!b?.ornament)return ''
  const {x,y,w,h}=box,ink=t.ink,font=`font-family="${fontStack(t)}"`
  if(b.ornament==='compass'){
    const r=u*3.2,cx=x+w-r-u*2.2,cy=y+r+u*2.2
    const star=(len:number,wide:number,turn:number,fill:string)=>[0,90,180,270].map(a=>
      `<path transform="rotate(${a+turn})" d="M0 ${-len}L${wide} 0L0 0Z" fill="${fill}"/><path transform="rotate(${a+turn})" d="M0 ${-len}L${-wide} 0L0 0Z" fill="${t.paper}" stroke="${fill}" stroke-width="${u*.06}"/>`).join('')
    return `<g pointer-events="none" transform="translate(${fixed(cx)} ${fixed(cy)})" opacity=".85">
      <circle r="${r}" fill="none" stroke="${ink}" stroke-width="${u*.08}"/><circle r="${r*.84}" fill="none" stroke="${ink}" stroke-width="${u*.05}" stroke-dasharray="${u*.12} ${u*.18}"/>
      ${star(r*.62,r*.09,45,mix(ink,t.paper,.35))}${star(r*1.02,r*.14,0,ink)}
      <text y="${-r-u*.45}" text-anchor="middle" font-size="${u*1.15}" ${font} fill="${ink}">N</text></g>`
  }
  if(b.ornament==='titleblock'){
    const bw=u*17,bh=u*6.2,bx=x+w-bw-u*1.6,by=y+u*1.6,line=`stroke="${ink}" stroke-width="${u*.07}"`,split=bx+bw*.6
    const date=new Date().toISOString().slice(0,10)
    return `<g pointer-events="none" ${font} fill="${ink}" style="text-transform:uppercase" letter-spacing="${u*.08}">
      <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="${t.paper}" fill-opacity=".85" ${line}/>
      <path d="M${bx} ${by+bh*.55}H${bx+bw}M${split} ${by+bh*.55}V${by+bh}" ${line}/>
      <text x="${bx+u*.7}" y="${by+bh*.38}" font-size="${u*1.25}">${escape(title.slice(0,24))}</text>
      <text x="${bx+u*.7}" y="${by+bh*.84}" font-size="${u*.72}" fill-opacity=".8">Transit map · NTS</text>
      <text x="${split+u*.6}" y="${by+bh*.84}" font-size="${u*.72}" fill-opacity=".8">${date}</text></g>`
  }
  if(b.ornament==='rule'){
    const i1=u*1.1,i2=u*1.55,rect=(i:number,stroke:string,width:number)=>`<rect x="${fixed(x+i)}" y="${fixed(y+i)}" width="${fixed(w-i*2)}" height="${fixed(h-i*2)}" stroke="${stroke}" stroke-width="${width}"/>`
    return `<g pointer-events="none" fill="none">${rect(i1,ink,u*.16)}${rect(i2,b.accent||ink,u*.07)}</g>`
  }
  const gold=b.gold||ink,i1=u*1.1,i2=u*1.7
  const corner=(cx:number,cy:number,turn:number)=>`<g transform="translate(${fixed(cx)} ${fixed(cy)}) rotate(${turn})">${[1.4,2.2,3].map(k=>`<path d="M${u*k} 0A${u*k} ${u*k} 0 0 1 0 ${u*k}" fill="none"/>`).join('')}<path d="M0 0L${u*3.4} ${u*3.4}"/></g>`
  return `<g pointer-events="none" fill="none" stroke="${gold}" stroke-width="${u*.09}">
    <rect x="${fixed(x+i1)}" y="${fixed(y+i1)}" width="${fixed(w-i1*2)}" height="${fixed(h-i1*2)}" stroke-width="${u*.16}"/>
    <rect x="${fixed(x+i2)}" y="${fixed(y+i2)}" width="${fixed(w-i2*2)}" height="${fixed(h-i2*2)}"/>
    ${corner(x+i2,y+i2,0)}${corner(x+w-i2,y+i2,90)}${corner(x+w-i2,y+h-i2,180)}${corner(x+i2,y+h-i2,270)}</g>`
}
const escape=(v:string)=>v.replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]!))
const fontStack=(t:MapTheme)=>fonts[t.font]
