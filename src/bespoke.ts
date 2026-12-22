// Drawing for the fixed map styles: paper textures, line treatments, stop and
// badge shapes, and frame ornaments. Everything is plain SVG, so it exports as drawn.
import {type XY,type Project,pt,plus,minus,scale,length,unit,textColor} from './model.ts'
import {mix,fillOf,fonts,lineColor,themeFor,type MapTheme,type BadgeKind} from './styles.ts'
import {rounded,coord} from './geometry.ts'

export type Box={x:number,y:number,w:number,h:number}
const fixed=(n:number)=>Math.round(n*100)/100

// Deterministic noise, so a map looks the same every time it is drawn.
function hash(n:number){const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)}
function smooth(t:number,seed:number){
  const i=Math.floor(t),f=t-i,u=f*f*(3-2*f)
  return (hash(i+seed*57.3)*(1-u)+hash(i+1+seed*57.3)*u)*2-1
}
// A stable number from an id, to seed hand-drawn marks so they look the same on every redraw.
export function seedOf(id:string){let n=7;for(const c of id)n=(n*31+c.charCodeAt(0))%9973;return n}

// A polyline through the same corners rounded() draws, so later passes keep the bend radius.
// radius may vary by corner index.
export function roundPoints(points:XY[],radius:number|((i:number)=>number)){
  if(points.length<3)return points
  const out:XY[]=[points[0]]
  for(let i=1;i<points.length-1;i++){
    const q=points[i],a=minus(points[i-1],q),b=minus(points[i+1],q)
    const r=Math.min(typeof radius==='number'?radius:radius(i),length(a)/2,length(b)/2)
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
// A line drawn by hand: corners turned with uneven radii (but exact at stations, so their marks stay
// on the line), and a sway of two frequencies that settles near stations, as a hand slows to hit a mark.
export function handLine(points:XY[],radius:number,amp:number,seed:number,stops:XY[]=[]){
  const atStop=(q:XY)=>stops.some(s=>length(minus(s,q))<1)
  const corner=(i:number)=>{
    if(atStop(points[i]))return radius
    const h=hash(seed*13.1+i*7.7)
    return radius*(h<.18?.3:.6+h*.65)
  }
  const q=roundPoints(points,corner),marks=stops.length?stops:[points[0],points.at(-1)!]
  if(q.length<2)return q
  const out:XY[]=[q[0]]
  let dist=0
  for(let i=1;i<q.length;i++){
    const a=q[i-1],b=q[i],span=length(minus(b,a))
    if(span<.01)continue
    const dir=unit(minus(b,a)),n=pt(-dir.y,dir.x),pieces=Math.max(1,Math.round(span/6))
    for(let k=1;k<=pieces;k++){
      const v=plus(a,scale(minus(b,a),k/pieces))
      dist+=span/pieces
      if(i===q.length-1&&k===pieces){out.push(v);break}
      const near=Math.min(...marks.map(m=>length(minus(m,v))))
      const settle=Math.min(1,near/22)
      out.push(plus(v,scale(n,amp*settle*(smooth(dist/26,seed)+.3*smooth(dist/7,seed+3)))))
    }
  }
  return out
}
// Loose parallel strokes across the bounds of a shape, at an angle in degrees, each bowing a little.
// Clip them to the shape. Seeded, so they stay put on every redraw.
export function hatchLines(points:XY[],angle:number,seed:number,step=6){
  const xs=points.map(q=>q.x),ys=points.map(q=>q.y),pad=40
  const x0=Math.min(...xs)-pad,x1=Math.max(...xs)+pad,y0=Math.min(...ys)-pad,y1=Math.max(...ys)+pad
  const cx=(x0+x1)/2,cy=(y0+y1)/2,reach=Math.hypot(x1-x0,y1-y0)/2
  const a=angle*Math.PI/180,dir=pt(Math.cos(a),Math.sin(a)),n=pt(-dir.y,dir.x)
  let d='',k=0
  for(let o=-reach;o<reach&&k<600;k++){
    const base=pt(cx+n.x*o,cy+n.y*o),a1=plus(base,scale(dir,-reach)),b1=plus(base,scale(dir,reach))
    const mid=plus(scale(plus(a1,b1),.5),scale(n,(hash(seed+k)-.5)*2.6))
    d+=`M${coord(a1)}Q${coord(mid)} ${coord(b1)}`
    o+=step+hash(seed+k+1000)*step*.4
  }
  return d
}
// A Doodle zone: a pale wash and two crossing sets of hatching that slip a little off the shape,
// inside a dashed outline drawn by hand, gone over twice.
export function scrawlZone(points:XY[],color:string,fill:number,id:string){
  const seed=seedOf(id),ring=[...points,points[0]],clip=`zone-scrawl-${id}`
  const shape='M'+points.map(coord).join('L')+'Z'
  const lines=(a:number,s:number)=>`<path d="${hatchLines(points,a,s,10)}" fill="none" stroke="${color}" stroke-opacity="${fixed(Math.min(.75,.25+fill))}" stroke-width="1.1" stroke-linecap="round"/>`
  const edge=(s:number,w:number,o:number)=>`<path d="${polyline(handLine(ring,0,1.6,s))}" fill="none" stroke="${color}" stroke-width="${w}" stroke-opacity="${o}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="9 5"/>`
  return `<clipPath id="${clip}"><path d="${shape}" transform="translate(2 1.5)"/></clipPath>`+
    `<path d="${shape}" transform="translate(2 1.5)" fill="${color}" fill-opacity="${fixed(fill*.6)}"/>`+
    `<g clip-path="url(#${clip})">${lines(35,seed)}${lines(-58,seed+300)}</g>`+
    `<path d="${shape}" fill="${color}" fill-opacity="0" stroke="none"/>`+edge(seed,2.4,1)+edge(seed+50,1,.45)
}
// The two edges of a band of the given width along a line, drawn by hand: each sways on its own and
// the pen lifts now and then, leaving a short gap. Returns path data for both.
export function handBanks(center:XY[],width:number,seed:number,amp=1.3){
  if(center.length<2)return ''
  const side=(k:number)=>center.map((v,i)=>{
    const a=center[Math.max(0,i-1)],b=center[Math.min(center.length-1,i+1)],d=length(minus(b,a))>.01?unit(minus(b,a)):pt(1,0)
    return plus(v,scale(pt(-d.y,d.x),k*width/2))
  })
  return polyline(handLine(side(1),0,amp,seed))+polyline(handLine(side(-1),0,amp,seed+17))
}
// A dash pattern of long strokes with short, uneven pen lifts between them.
export function penLifts(seed:number){
  return Array.from({length:8},(_,i)=>`${Math.round(60+hash(seed+i*2)*140)} ${(2+hash(seed+i*2+1)*4).toFixed(1)}`).join(' ')
}
// A filled stroke that presses harder through the middle and lifts at the ends, with a slight
// unevenness of pressure along the way.
export function penStroke(q:XY[],width:number,seed:number){
  if(q.length<2)return ''
  const at:number[]=[0]
  for(let i=1;i<q.length;i++)at.push(at[i-1]+length(minus(q[i],q[i-1])))
  const total=at.at(-1)!,ease=Math.max(1,Math.min(total/3,width*2.4))
  const half=(s:number)=>{
    const e=Math.min(1,Math.min(s,total-s)/ease),u=e*e*(3-2*e)
    return width/2*(.62+.38*u)*(1+.09*smooth(s/18,seed+5))
  }
  const left:XY[]=[],right:XY[]=[]
  q.forEach((v,i)=>{
    const a=q[Math.max(0,i-1)],b=q[Math.min(q.length-1,i+1)],d=length(minus(b,a))>.01?unit(minus(b,a)):pt(1,0)
    const n=pt(-d.y,d.x),h=half(at[i])
    left.push(plus(v,scale(n,h)));right.push(plus(v,scale(n,-h)))
  })
  const h0=fixed(half(0)),h1=fixed(half(total))
  return 'M'+left.map(coord).join('L')+`A${h1} ${h1} 0 0 0 `+coord(right.at(-1)!)+'L'+right.reverse().map(coord).join('L')+`A${h0} ${h0} 0 0 0 `+coord(left[0])+'Z'
}
// A closed outline gone round by hand: it starts somewhere seeded, drifts in and out, and carries on
// a little past where it began instead of closing neatly.
export function scribble(outline:XY[],seed:number,amp:number){
  const n=outline.length,c=scale(outline.reduce((a,v)=>plus(a,v),pt(0,0)),1/n)
  const start=Math.floor(hash(seed)*n),extra=Math.round(n*(.14+hash(seed+1)*.14))
  const out:XY[]=[]
  for(let k=0;k<=n+extra;k++){
    const v=outline[(start+k)%n],r=length(minus(v,c)),dir=r>.01?unit(minus(v,c)):pt(0,0)
    // Each pass drifts outward a little, so the overrun sits beside the start rather than on it.
    out.push(plus(v,scale(dir,amp*smooth(k/5,seed+2)+amp*1.6*k/n-amp*.5)))
  }
  return polyline(out)
}
const circleOutline=(r:number)=>Array.from({length:28},(_,i)=>pt(Math.cos(i/28*Math.PI*2)*r,Math.sin(i/28*Math.PI*2)*r))
// A capsule centred on 0,0, long along y.
function capsuleOutline(w:number,h:number){
  const r=w/2,flat=Math.max(0,h/2-r),out:XY[]=[]
  for(let i=0;i<=12;i++){const a=Math.PI+i/12*Math.PI;out.push(pt(Math.cos(a)*r,-flat+Math.sin(a)*r))}
  for(let k=1;k<4;k++)out.push(pt(r,-flat+2*flat*k/4))
  for(let i=0;i<=12;i++){const a=i/12*Math.PI;out.push(pt(Math.cos(a)*r,flat+Math.sin(a)*r))}
  for(let k=1;k<4;k++)out.push(pt(-r,flat-2*flat*k/4))
  return out
}
// A doodled station: a fill that misses the outline a little and a loop drawn round it by hand.
export function scribbleStop(t:MapTheme,seed:number,big=false){
  const r=big?10.5:6.8,fill=fillOf(t),dx=fixed(hash(seed+4)*2.4-1.2),dy=fixed(hash(seed+5)*2.4-1.2)
  const loop=`<path d="${scribble(circleOutline(r),seed,big?1.4:1.1)}" fill="none" stroke="${t.ink}" stroke-width="${big?2.8:2.4}" stroke-linecap="round" stroke-linejoin="round"/>`
  return `<circle cx="${dx}" cy="${dy}" r="${fixed(r*.92)}" fill="${fill}"/>`+loop+
    (big?`<path d="${scribble(circleOutline(r-1.2),seed+11,.8)}" fill="none" stroke="${t.ink}" stroke-opacity=".55" stroke-width="1.3" stroke-linecap="round"/>`:'')
}
export function scribbleCapsule(t:MapTheme,seed:number,w:number,h:number){
  const shape=capsuleOutline(w,h)
  return `<rect x="${-w/2+.8}" y="${-h/2+.6}" width="${w}" height="${h}" rx="${w/2}" fill="${fillOf(t)}"/>`+
    `<path d="${scribble(shape,seed,.9)}" fill="none" stroke="${t.ink}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`+
    `<path d="${scribble(capsuleOutline(w-2.4,h-2.4),seed+11,.8)}" fill="none" stroke="${t.ink}" stroke-opacity=".55" stroke-width="1.3" stroke-linecap="round"/>`
}
// Corners cut at 45°, as circuit traces turn: each corner is bevelled back by up to radius along both legs.
export function chamfer(points:XY[],radius:number){
  if(points.length<3)return points
  const out:XY[]=[points[0]]
  for(let i=1;i<points.length-1;i++){
    const q=points[i],a=minus(points[i-1],q),b=minus(points[i+1],q)
    const cut=Math.min(radius,length(a)/2,length(b)/2)
    const straight=Math.abs(unit(a).x*unit(b).y-unit(a).y*unit(b).x)<.02
    if(cut<.5||straight){out.push(q);continue}
    out.push(plus(q,scale(unit(a),cut)),plus(q,scale(unit(b),cut)))
  }
  out.push(points.at(-1)!)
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
// A line's ink in two parts: `under`, the casings, halos and pads wider than the line, bottom first, and `over`,
// the line itself. Drawing every route's `under` layers beneath all lines keeps one route's casing from
// covering the route beside it in a shared corridor, so the corridor reads as one cased band.
export type RouteInk={under:string[],over:string}
export function routeInk(t:MapTheme,points:XY[],color:string,width:number,dash:string,index:number,cars:CarContext={}){
  const ink=routeLayers(t,points,color,width,dash,index,cars)
  return ink.under.join('')+ink.over
}
export function routeLayers(t:MapTheme,points:XY[],color:string,width:number,dash:string,index:number,cars:CarContext={}):RouteInk{
  const b=t.bespoke,line=b?.line
  const path=(d:string,stroke:string,w:number,extra='')=>`<path d="${d}" stroke="${stroke}" stroke-width="${fixed(w)}" ${extra}/>`
  const dashed=dash&&dash!=='none'?`stroke-dasharray="${dash}"`:''
  // The main stroke of each run is the track that vehicles follow.
  const track='class="track"'
  const plain=(over:string):RouteInk=>({under:[],over})
  if(!b||!line)return plain(path(rounded(points,t.radius),color,width,`${track} ${dashed}`))
  const d=()=>rounded(points,t.radius)
  switch(line){
    case 'glow':{
      const q=d()
      return {under:[path(q,color,width*3.4,`stroke-opacity=".12" ${dashed}`),path(q,color,width*2,`stroke-opacity=".3" ${dashed}`)],
        over:path(q,color,width,`${track} ${dashed}`)+path(q,mix(color,'#ffffff',.72),Math.max(1.2,width*.3),dashed)}
    }
    case 'gold':{
      const q=d()
      return {under:[path(q,b.gold||t.ink,width+5),path(q,t.paper,width+1.8)],over:path(q,color,width,`${track} ${dashed}`)}
    }
    case 'frost':{
      const q=d()
      return {under:[path(q,mix(color,'#ffffff',.62),width+4.5)],
        over:path(q,color,width,`${track} ${dashed}`)+path(q,'#ffffff',width*.26,`stroke-opacity=".85" ${dashed}`)}
    }
    case 'mono':{
      const pattern=dashed?dash:monoDash(index,width)
      return plain(path(d(),color,width,`${track} ${pattern?`stroke-dasharray="${pattern}"`:''}`))
    }
    case 'pixel':
      return plain(path(polyline(staircase(points,Math.max(6,width*1.1))),color,width,`${track} stroke-linecap="square" stroke-linejoin="miter" shape-rendering="crispEdges" ${dashed}`))
    case 'wobble':
      return plain(path(polyline(wobble(roundPoints(points,t.radius),1.1,index+1)),color,width,`${track} stroke-opacity=".93" ${dashed}`))
    case 'cars':return carTrack(t,points,color,width,cars)
    case 'trace':{
      // Copper under solder mask: a pale mask halo, the bright trace and a polished centre line.
      const q=polyline(chamfer(points,t.radius))
      return {under:[path(q,mix(color,t.paper,.62),width+3.6,dashed)],
        over:path(q,color,width,`${track} ${dashed}`)+path(q,mix(color,'#ffffff',.55),Math.max(.8,width*.22),`stroke-opacity=".6" ${dashed}`)}
    }
    case 'marker':{
      // The track follows the hand-drawn line; the ink itself is a filled pen stroke that tapers
      // where the pen lands and lifts. Dashed lines keep a plain stroke so the dashes still show.
      const q=handLine(points,t.radius,1.5,index+1,cars.stops?.map(s=>s.at))
      const echo=handLine(points,t.radius,1.9,index+40,cars.stops?.map(s=>s.at))
      const shadow=path(polyline(roundPoints(points,t.radius)),'#8b8b96',width*.9,'transform="translate(2.6 3.2)" stroke-opacity=".3" stroke-dasharray="1.3 2.3" stroke-linecap="butt"')
      if(dashed)return {under:[shadow],over:path(polyline(q),color,width,`${track} stroke-opacity=".9" ${dashed}`)+path(polyline(echo),color,width*.5,`stroke-opacity=".38" ${dashed}`)}
      return {under:[shadow],over:path(polyline(q),color,width,`${track} stroke-opacity="0"`)+
        `<path d="${penStroke(q,width,index+1)}" fill="${color}" fill-opacity=".9" stroke="none"/>`+
        path(polyline(echo),color,width*.45,'stroke-opacity=".38"')}
    }
  }
  return plain(path(d(),color,width,`${track} ${dashed}`))
}

// Train-car track, as on a railway board game: each stretch between two stations holds a whole
// number of car spaces, outlined in ink. Spaces under a park or mountain take a dashed tunnel
// outline; spaces over water carry a small locomotive, as ferries do.
export type CarContext={stops?:{at:XY,clear:number}[],terrain?:(q:XY)=>'tunnel'|'ferry'|undefined}
export type CarSpace={a:number,b:number,kind?:'tunnel'|'ferry'}
const arcs=(q:XY[])=>q.reduce<number[]>((acc,v,i)=>{acc.push(i?acc[i-1]+length(minus(v,q[i-1])):0);return acc},[])
// The point and direction a distance s along a polyline.
function pointOn(q:XY[],acc:number[],s:number){
  let i=1
  while(i<q.length-1&&acc[i]<s)i++
  const span=acc[i]-acc[i-1]||1,k=Math.max(0,Math.min(1,(s-acc[i-1])/span))
  return {at:plus(q[i-1],scale(minus(q[i],q[i-1]),k)),dir:unit(minus(q[i],q[i-1]))}
}
function nearestArc(q:XY[],acc:number[],c:XY){
  let best=Infinity,s=0
  for(let i=1;i<q.length;i++){
    const a=q[i-1],d=minus(q[i],a),l=d.x*d.x+d.y*d.y
    const k=l?Math.max(0,Math.min(1,((c.x-a.x)*d.x+(c.y-a.y)*d.y)/l)):0
    const dist=length(minus(c,plus(a,scale(d,k))))
    if(dist<best){best=dist;s=acc[i-1]+k*Math.sqrt(l)}
  }
  return {s,dist:best}
}
// Car spaces along a route run, as distances along its rounded line. Stations cut the line,
// each keeping its clearance free; the spaces between fill the rest at about 3.3 widths each.
export function carLayout(points:XY[],radius:number,width:number,ctx:CarContext={}){
  const raw=roundPoints(points,radius),q=raw.filter((v,i)=>!i||length(minus(v,raw[i-1]))>.01)
  const acc=arcs(q),cars:CarSpace[]=[]
  if(q.length<2)return {q,acc,cars}
  const total=acc.at(-1)!,cuts=[{s:0,clear:0},{s:total,clear:0}]
  for(const stop of ctx.stops||[]){
    const n=nearestArc(q,acc,stop.at)
    if(n.dist<Math.max(26,width*2.4))cuts.push({s:n.s,clear:stop.clear})
  }
  // A station at the end of a run replaces the bare end, keeping its clearance.
  cuts.sort((a,b)=>a.s-b.s)
  for(let i=cuts.length-1;i>0;i--)if(cuts[i].s-cuts[i-1].s<.5){cuts[i-1].clear=Math.max(cuts[i-1].clear,cuts[i].clear);cuts.splice(i,1)}
  const pitch=width*3.3
  for(let i=1;i<cuts.length;i++){
    const from=cuts[i-1].s+cuts[i-1].clear,usable=cuts[i].s-cuts[i].clear-from
    if(usable<width*1.4)continue
    const n=Math.max(1,Math.round(usable/pitch)),step=usable/n,gap=Math.min(width*.62,step*.26)
    for(let k=0;k<n;k++){
      const a=from+k*step+gap/2,b=from+(k+1)*step-gap/2
      cars.push({a,b,kind:ctx.terrain?.(pointOn(q,acc,(a+b)/2).at)})
    }
  }
  return {q,acc,cars}
}
const across=(d:XY)=>pt(-d.y,d.x)
// The outline of one car space, bending with the line, half wide each side and extended by ext at both ends.
function carRing(q:XY[],acc:number[],a:number,b:number,half:number,ext=0){
  const s0=a-ext,s1=b+ext,start=pointOn(q,acc,s0),end=pointOn(q,acc,s1)
  const spine=[{at:start.at,n:across(start.dir)}]
  for(let i=1;i<q.length-1;i++)if(acc[i]>s0&&acc[i]<s1)spine.push({at:q[i],n:across(unit(plus(unit(minus(q[i],q[i-1])),unit(minus(q[i+1],q[i])))))})
  spine.push({at:end.at,n:across(end.dir)})
  const left=spine.map(v=>plus(v.at,scale(v.n,half))),right=spine.map(v=>minus(v.at,scale(v.n,half))).reverse()
  return 'M'+[...left,...right].map(P).join('L')+'Z'
}
// A side-on locomotive inside a car space, kept upright on the page.
function locomotive(at:XY,dir:XY,size:number){
  const n=across(dir),up=n.y>0?1:-1,k=size/6
  const box=([s0,s1,q0,q1]:number[])=>'M'+[[s0,q0],[s1,q0],[s1,q1],[s0,q1]].map(([s,v])=>P(plus(at,plus(scale(dir,s*k),scale(n,v*k*up))))).join('L')+'Z'
  return [[-5,-1.5,-3.2,1.7],[-1.5,4.2,-1.6,1.7],[2,3.3,-3.1,-1.6],[-4.6,-2.9,1.7,2.9],[-.6,1,1.7,2.9],[2.2,3.8,1.7,2.9]].map(box).join('')
}
function carTrack(t:MapTheme,points:XY[],color:string,width:number,ctx:CarContext):RouteInk{
  const {q,acc,cars}=carLayout(points,t.radius,width,ctx),half=width/2,cream=fillOf(t)
  let pad='',tunnel='',body='',engines=''
  cars.forEach((c,i)=>{
    pad+=carRing(q,acc,c.a,c.b,half+2.4,2.4)
    if(c.kind==='tunnel')tunnel+=carRing(q,acc,c.a,c.b,half+2.9,2.9)
    body+=carRing(q,acc,c.a,c.b,half)
    if(c.kind==='ferry'&&i%2===0){const m=pointOn(q,acc,(c.a+c.b)/2);engines+=locomotive(m.at,m.dir,half)}
  })
  // The invisible track keeps the line's shape for vehicles, with each space's extent along it.
  const spaces=cars.map(c=>r1(c.a)+','+r1(c.b)).join(' ')
  // The cream pad around the spaces goes under every route, so a neighbor's pad never covers these cars.
  return {under:pad?[`<path d="${pad}" fill="${cream}" fill-opacity=".8" stroke="none"/>`]:[],
    over:`<path d="${polyline(q)}" class="track" data-cars="${spaces}" stroke="${color}" stroke-width="${fixed(width)}" stroke-opacity="0"/>`+
    (tunnel?`<path d="${tunnel}" fill="${cream}" stroke="${t.ink}" stroke-width="1.2" stroke-dasharray="3 2.2" stroke-linejoin="round"/>`:'')+
    (body?`<path d="${body}" fill="${color}" stroke="${t.ink}" stroke-width="${fixed(Math.max(.9,width*.1))}" stroke-linejoin="round"/>`:'')+
    (engines?`<path d="${engines}" fill="${textColor(color)==='#fff'?cream:t.ink}" stroke="none"/>`:'')}
}

// Station marks. Single-route stops draw at radius about 7, interchanges about 11.
const hexPoints=(r:number)=>[0,1,2,3,4,5].map(k=>coord(pt(r*Math.cos(Math.PI/3*k+Math.PI/6),r*Math.sin(Math.PI/3*k+Math.PI/6)))).join(' ')
export function shapedStop(t:MapTheme,color:string,seed=0):string|undefined{
  const fill=fillOf(t)
  switch(t.stop){
    case 'scribble':return scribbleStop(t,seed)
    case 'hex':return `<polygon points="${hexPoints(7.6)}" fill="${fill}" stroke="${color}" stroke-width="2.6"/>`
    case 'cross':return `<circle r="4.8" fill="${t.paper}" stroke="${t.ink}" stroke-width="1.8"/><path d="M-10 0H-4.8M4.8 0H10M0 -10V-4.8M0 4.8V10" stroke="${t.ink}" stroke-width="1.5"/>`
    case 'diamond':return `<rect x="-5.4" y="-5.4" width="10.8" height="10.8" transform="rotate(45)" fill="${t.paper}" stroke="${t.bespoke?.gold||t.ink}" stroke-width="2.4"/>`
    case 'block':return `<rect x="-5" y="-5" width="10" height="10" fill="${t.ink}" shape-rendering="crispEdges"/>`
    case 'snow':return `<circle r="7.6" fill="white" stroke="${color}" stroke-width="2"/><g stroke="${color}" stroke-width="1.4" stroke-linecap="round">${[0,60,120].map(a=>`<path transform="rotate(${a})" d="M0 -5V5M-1.7 -3.6 0 -2.2 1.7 -3.6M-1.7 3.6 0 2.2 1.7 3.6"/>`).join('')}</g>`
    case 'petal':return `<g fill="white" stroke="${color}" stroke-width="1.5">${[0,72,144,216,288].map(a=>`<ellipse transform="rotate(${a})" cy="-4.3" rx="3.1" ry="4.6"/>`).join('')}</g><circle r="2.3" fill="#f2b84b"/>`
    case 'town':return `<circle r="4.6" fill="${fill}" stroke="${t.ink}" stroke-width="1.6"/><circle r="1.5" fill="${t.ink}"/>`
    case 'city':return cityMark(t,7.6)
    case 'via':{
      // A plated through-hole: a gold annular ring around a drilled hole.
      const gold=t.bespoke?.gold||t.ink
      return `<circle r="5.8" fill="${gold}" stroke="${mix(gold,'#000000',.4)}" stroke-width="1"/><circle r="2.4" fill="#06180f"/><path d="M-3.6 -2.2A4.2 4.2 0 0 1 1.8 -3.8" fill="none" stroke="#ffffff" stroke-opacity=".45" stroke-width=".9"/>`
    }
    case 'pumpkin':return `<ellipse rx="8.2" ry="6.8" fill="#ff7518" stroke="#3a1600" stroke-width="1.6"/><path d="M-3 -6.3Q-5 0 -3 6.5M3 -6.3Q5 0 3 6.5" stroke="#b9470a" stroke-width="1.2" fill="none"/><path d="M0 -6.6Q.6 -9.6 2.8 -10.4" stroke="#5c8a1e" stroke-width="2.1" fill="none" stroke-linecap="round"/>`
  }
}
export function shapedInterchange(t:MapTheme,seed=0):string|undefined{
  const fill=fillOf(t),ink=t.ink
  switch(t.stop){
    case 'scribble':return scribbleStop(t,seed,true)
    case 'hex':return `<polygon points="${hexPoints(11.8)}" fill="${fill}" stroke="${ink}" stroke-width="3"/>`
    case 'diamond':return `<rect x="-8.5" y="-8.5" width="17" height="17" transform="rotate(45)" fill="${t.paper}" stroke="${t.bespoke?.gold||ink}" stroke-width="3"/>`
    case 'block':return `<rect x="-10" y="-10" width="20" height="20" fill="${fill}" stroke="${ink}" stroke-width="3.4" shape-rendering="crispEdges"/>`
    case 'town':{
      const accent=t.bespoke?.accent||ink
      return `<circle r="9.5" fill="${fill}" stroke="${ink}" stroke-width="2.2"/><circle r="5.8" fill="none" stroke="${accent}" stroke-width="1.4"/><circle r="2" fill="${accent}"/>`
    }
    case 'city':return cityMark(t,10)
    case 'via':return chipPad(t,19,19)
    case 'cross':return `<circle r="9.5" fill="${t.paper}" stroke="${ink}" stroke-width="2.6"/><path d="M-15 0H-9.5M9.5 0H15M0 -15V-9.5M0 9.5V15" stroke="${ink}" stroke-width="2"/>`
  }
}
// A board-game city: a cream dot ringed in ink around a red core, on a pale pad that parts the track.
export function cityMark(t:MapTheme,r:number){
  const fill=fillOf(t)
  return `<circle r="${fixed(r+3)}" fill="${fill}" fill-opacity=".8"/><circle r="${fixed(r)}" fill="${fill}" stroke="${t.ink}" stroke-width="${fixed(1.2+r*.07)}"/><circle r="${fixed(r*.45)}" fill="${t.bespoke?.accent||t.ink}"/>`
}
// A square gold pad, centred on 0,0 and long along y, with a drilled hole and a lighter inner edge.
export function chipPad(t:MapTheme,wide:number,long:number){
  const gold=t.bespoke?.gold||t.ink,x=wide/2,y=long/2
  return `<rect x="${fixed(-x)}" y="${fixed(-y)}" width="${fixed(wide)}" height="${fixed(long)}" rx="1.6" fill="${gold}" stroke="${mix(gold,'#000000',.4)}" stroke-width="1.2"/>`+
    `<rect x="${fixed(-x+2)}" y="${fixed(-y+2)}" width="${fixed(wide-4)}" height="${fixed(long-4)}" rx="1" fill="none" stroke="#ffffff" stroke-opacity=".3" stroke-width=".8"/><circle r="${fixed(Math.min(3.4,wide*.18))}" fill="#06180f"/>`
}
// The interchange capsule over shared lanes keeps square ends for angular styles.
export const squareEnds=(t:MapTheme)=>['square','block','hex','cross','diamond'].includes(t.stop)

// A route badge centred on 0,0. Returns the shape and the color and offset for its code. An outlined
// badge is hollow, and a lined one has a line inside its edge.
export function badgeShape(t:MapTheme,w:number,h:number,color:string,index:number,outline='',kind:BadgeKind='Solid'){
  const edge=outline?`stroke="${outline}" stroke-width="2"`:'',k=h/26,style=t.bespoke?.badge
  const box=(inset:number,paint:string,radius=t.badge)=>`<rect x="${fixed(-w/2+inset)}" y="${fixed(-h/2+inset)}" width="${fixed(w-inset*2)}" height="${fixed(h-inset*2)}" rx="${fixed(Math.max(0,Math.min(radius,h/2)-inset))}" ${paint}/>`
  // The body in the route color, then its hollow center or inner line. The outline covers half its width.
  const body=(draw:(inset:number,paint:string)=>string,paint=edge,over='',dy=0)=>{
    const lap=paint?1:0,ink=textColor(color)
    const inner=kind==='Outlined'?draw((3+lap)*k,`fill="${fillOf(t)}"`):kind==='Lined'?draw((2.4+lap)*k,`fill="none" stroke="${ink}" stroke-width="${fixed(1.5*k)}"`):''
    return {shape:draw(0,`fill="${color}" ${paint}`)+inner+(kind==='Solid'?over:''),text:kind==='Outlined'?t.ink:ink,dy}
  }
  switch(style){
    case 'chip':
      return body((inset,paint)=>{
        const x=w/2-inset,y=h/2-inset,c=h*.32-inset*.586
        return `<polygon points="${[[-x+c,-y],[x,-y],[x,y-c],[x-c,y],[-x,y],[-x,-y+c]].map(q=>q.map(fixed).join()).join(' ')}" ${paint}/>`
      })
    case 'outline':
      return body(box)
    case 'ic':{
      // A chip package: a black body with tinned pins above and below, a pin-1 dot and the code in the route's color.
      const n=Math.max(2,Math.round(w/7)),pitch=w/n
      const pins=Array.from({length:n},(_,i)=>{const px=fixed(-w/2+(i+.5)*pitch-1.2);return `<rect x="${px}" y="${fixed(-h/2-3.2)}" width="2.4" height="3.6" fill="#c9cfd3"/><rect x="${px}" y="${fixed(h/2-.4)}" width="2.4" height="3.6" fill="#c9cfd3"/>`}).join('')
      const inner=kind==='Lined'?box(3.2*k,`fill="none" stroke="${color}" stroke-width="${fixed(1.4*k)}"`,2):kind==='Outlined'?box(1.2*k,`fill="${t.paper}" stroke="${color}" stroke-width="${fixed(2.4*k)}"`,2):`<circle cx="${fixed(-w/2+3.4)}" cy="${fixed(h/2-3.4)}" r="1.3" fill="#4a5256"/>`
      return {shape:`${pins}${box(0,'fill="#15181a" stroke="#3a4044" stroke-width="1"',1.5)}${inner}`,text:color,dy:0}
    }
    case 'car':
      // A painted train-car piece: the route color, an ink edge and a highlight along its top.
      return body((inset,paint)=>box(inset,paint,Math.min(4,h*.18)),`stroke="${t.ink}" stroke-width="1.4"`,
        `<path d="M${fixed(-w/2+4)} ${fixed(-h/2+2.8)}H${fixed(w/2-4)}" stroke="#ffffff" stroke-opacity=".45" stroke-width="1.5" stroke-linecap="round"/>`)
    case 'pixel':{
      const b=body((inset,paint)=>box(inset,paint+' shape-rendering="crispEdges"'),'')
      return {...b,shape:`<rect x="${-w/2+3}" y="${-h/2+3}" width="${w}" height="${h}" fill="${mix(color,'#000000',.55)}" shape-rendering="crispEdges"/>${b.shape}`}
    }
    case 'shapes':{
      // These shapes have room for the inner line without the extra width.
      const s=Math.max(kind==='Lined'?w-8*k:w,h)
      if(index%3===0)return body((inset,paint)=>`<circle r="${fixed(s/2+1-inset)}" ${paint}/>`)
      if(index%3===1)return body((inset,paint)=>`<rect x="${fixed(-s/2+inset)}" y="${fixed(-s/2+inset)}" width="${fixed(s-inset*2)}" height="${fixed(s-inset*2)}" ${paint}/>`)
      return body((inset,paint)=>{
        const side=s*1.55-inset*3.464,top=-s*.93+inset*2
        return `<polygon points="0,${fixed(top)} ${fixed(side/2)},${fixed(top+side*.866)} ${fixed(-side/2)},${fixed(top+side*.866)}" ${paint}/>`
      },edge,'',s*.16)
    }
  }
  return body(box)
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
      const url=fine?noiseTile(mix(t.ink,t.paper,.3),.32,0,5):noiseTile(fog?'#6b3fa6':mix(t.ink,'#7a4a1e',.4),fog?.25:b.grain??.5,fog?12:b.pencil?0:9,fog?7:3)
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
    case 'pcb':{
      // Solder mask over a ghost of inner-layer copper: a fine dot grid and faint traces ending in vias.
      const s=step(12),big=240
      defs+=pattern(s,`<circle cx="${s/2}" cy="${s/2}" r="${fixed(Math.max(.55,.7/view))}" fill="#7fbf98" fill-opacity=".14"/>`)
      const ghost=Array.from({length:7},(_,i)=>{
        const x=fixed(hash(i*3+1)*big),y=fixed(hash(i*3+2)*big),l=fixed(30+hash(i*3+3)*60),d=i%2?1:-1
        return `<path d="M${x} ${y}h${l}l${fixed(d*14)} ${fixed(d*14)}v${fixed(20+hash(i+50)*40)}" fill="none" stroke="#3f9466" stroke-opacity=".22" stroke-width="2.2" stroke-linejoin="round"/><circle cx="${x}" cy="${y}" r="3" fill="none" stroke="#3f9466" stroke-opacity=".3" stroke-width="1.6"/>`
      }).join('')
      defs+=pattern(big,ghost,'ghost')
      layers+=fillRect(`url(#${id}-ghost)`)+fillRect(`url(#${id}-p)`)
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
  if(b.ornament==='pcb'){
    // The board's routed edge in silkscreen, a plated mounting hole in each corner and two fiducial marks.
    const i1=u*1.1,gold=b.gold||ink,hole=(cx:number,cy:number)=>`<circle cx="${fixed(cx)}" cy="${fixed(cy)}" r="${fixed(u*2.1)}" fill="none" stroke="${ink}" stroke-opacity=".6" stroke-width="${fixed(u*.08)}"/><circle cx="${fixed(cx)}" cy="${fixed(cy)}" r="${fixed(u*1.35)}" fill="${gold}"/><circle cx="${fixed(cx)}" cy="${fixed(cy)}" r="${fixed(u*.8)}" fill="#06180f"/>`
    const fiducial=(cx:number,cy:number)=>`<circle cx="${fixed(cx)}" cy="${fixed(cy)}" r="${fixed(u*.95)}" fill="none" stroke="${ink}" stroke-opacity=".5" stroke-width="${fixed(u*.06)}"/><circle cx="${fixed(cx)}" cy="${fixed(cy)}" r="${fixed(u*.42)}" fill="${gold}"/>`
    const c=u*3.4
    return `<g pointer-events="none"><rect x="${fixed(x+i1)}" y="${fixed(y+i1)}" width="${fixed(w-i1*2)}" height="${fixed(h-i1*2)}" rx="${fixed(u*1.6)}" fill="none" stroke="${ink}" stroke-opacity=".75" stroke-width="${fixed(u*.13)}"/>
      ${hole(x+c,y+c)}${hole(x+w-c,y+c)}${hole(x+c,y+h-c)}${hole(x+w-c,y+h-c)}${fiducial(x+c+u*4.2,y+c)}${fiducial(x+w-c-u*4.2,y+c)}</g>`
  }
  if(b.ornament==='board'){
    // A game board's edge: a heavy rule and a fine one inside it, with scrolled corners.
    const i1=u*.9,i2=u*1.55,rect=(i:number,width:number)=>`<rect x="${fixed(x+i)}" y="${fixed(y+i)}" width="${fixed(w-i*2)}" height="${fixed(h-i*2)}" stroke-width="${fixed(width)}"/>`
    const k=u/12,corner=(cx:number,cy:number,sx:number,sy:number)=>`<path transform="translate(${fixed(cx)} ${fixed(cy)}) scale(${fixed(sx*k)} ${fixed(sy*k)})" d="M0 26C0 10 10 0 26 0M8 26C8 15 15 8 26 8M11 14a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M34 4C42 4 46 9 44 14M4 34C4 42 9 46 14 44" stroke-width="1.2"/>`
    const c=i2+u*.35
    return `<g pointer-events="none" fill="none" stroke="${ink}">${rect(i1,u*.2)}${rect(i2,u*.07)}${corner(x+c,y+c,1,1)}${corner(x+w-c,y+c,-1,1)}${corner(x+c,y+h-c,1,-1)}${corner(x+w-c,y+h-c,-1,-1)}</g>`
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

// Map furniture: decorations a fixed style adds around the map. The under layer sits
// beneath the routes, the over layer above them. Both are placed in the box, which is
// the screen in the editor and the frame in an export.
export type Ticket={from:string,to:string,name:string,color:string,cities:number,cars:number,points:number}
export type FurnitureInfo={title:string,stamp?:string,score:number,lines:number,exported:boolean,tickets?:Ticket[]}
// Points for a stretch of track by its length in cars, as railway board games score them.
export const ROUTE_POINTS=[0,1,2,4,7,10,15,18,21]
export const routePoints=(cars:number)=>cars<=8?ROUTE_POINTS[Math.max(0,cars)]:21+(cars-8)*3
// One destination ticket per route: terminus to terminus, its cars counted along the drawn track
// between stations and scored stretch by stretch.
export function tickets(p:Project):Ticket[]{
  const t=themeFor(p),at=new Map(p.stops.map(s=>[s.id,s])),pitch=t.width*3.3
  return p.routes.flatMap(r=>{
    const stops=r.stops.map(id=>at.get(id)).filter(s=>!!s)
    const cities=stops.filter(s=>!s.bend)
    if(cities.length<2)return []
    let cars=0,points=0,run=0
    for(let i=1;i<stops.length;i++){
      run+=length(minus(stops[i],stops[i-1]))
      if(stops[i].bend)continue
      const n=Math.max(1,Math.round((run-22)/pitch))
      cars+=n;points+=routePoints(n);run=0
    }
    return [{from:cities[0].name,to:cities.at(-1)!.name,name:r.name,color:lineColor(p,r),cities:cities.length,cars,points}]
  })
}
// The Miyamoto score gives points for every station and line on the map.
export const furnitureInfo=(p:Project,exported:boolean):FurnitureInfo=>
  ({title:p.name,stamp:p.stamp,score:p.stops.filter(s=>!s.bend).length*100+p.routes.length*1000,lines:p.routes.length,exported,
    tickets:themeFor(p).bespoke?.furniture?.includes('tickets')?tickets(p):undefined})
const ceil=(n:number)=>Math.ceil(n)
export function furnitureMargin(t:MapTheme,info:{stamp?:string}){
  const m={top:0,bottom:0,left:0,right:0},f=t.bespoke?.furniture||[]
  const at=(side:keyof typeof m,n:number)=>{m[side]=Math.max(m[side],n)}
  if(f.includes('cartouche'))at('bottom',7.5)
  if(f.includes('dragons'))at('bottom',4)
  if(f.includes('title'))at('top',6.5)
  if(f.includes('stamp')&&info.stamp)at('bottom',8)
  if(f.includes('score'))at('top',5)
  if(f.includes('start')){at('top',12);at('bottom',5)}
  if(f.includes('sideTitle'))at('left',11)
  if(f.includes('sunburst'))at('top',12)
  if(f.includes('icicles'))at('top',4.5)
  if(f.includes('cobwebs'))at('top',3)
  if(f.includes('tape'))at('top',6)
  if(f.includes('doodles'))at('bottom',7.5)
  if(f.includes('tickets'))at('right',27)
  if(f.includes('silkscreen'))at('bottom',9.5)
  return m
}
export function furniture(t:MapTheme,box:Box,u:number,info:FurnitureInfo,layer:'under'|'over'){
  const f=t.bespoke?.furniture
  if(!f?.length)return ''
  const {x,y,w,h}=box,ink=t.ink,b=t.bespoke!,font=`font-family="${fontStack(t)}"`
  const title=escape(info.title.slice(0,40)),cx=x+w/2
  let out=''
  const has=(k:typeof f[number])=>f.includes(k)
  // In an export the margin keeps the side title clear of the map, so it can sit above water and parks.
  if(has('sideTitle')&&(layer==='under')!==info.exported){
      // A poster-size title running up the left edge.
      // In the editor the title shares the screen with the map, so on a narrow screen it shrinks toward
      // a twentieth of the width; from about 600 wide up it keeps its poster size. Exports give it a margin.
      const narrow=info.exported?Infinity:w*.05+Math.max(0,w-600)*.25
      const size=Math.min(u*8,h*.86/Math.max(4,info.title.length*.62),narrow)
      out+=`<text transform="translate(${fixed(x+u*1.6+size*.78)} ${fixed(y+h-u*2.2)}) rotate(-90)" ${font} font-size="${fixed(size)}" font-weight="700" letter-spacing="${fixed(size*.04)}" fill="${t.palette[0]}" style="text-transform:uppercase">${title}</text>
        <rect x="${fixed(x+u*1.6+size*.95)}" y="${fixed(y+u*2.2)}" width="${fixed(size*.12)}" height="${fixed(Math.min(h*.3,size*6))}" fill="${ink}"/>
`
  }
  if(layer==='under'){
    if(has('sideTitle')){const r=info.exported?u*6:Math.min(u*6,w*.09);out+=`<circle cx="${fixed(x+w-r*.67)}" cy="${fixed(y+h-r*.67)}" r="${fixed(r)}" fill="${t.palette[2]||ink}" fill-opacity=".85"/>`}
    if(has('coffee')){
      const ox=x+w-u*10,oy=y+h-u*9,r=u*5
      out+=`<g fill="none" stroke="#8a5a2b" stroke-linecap="round"><circle cx="${fixed(ox)}" cy="${fixed(oy)}" r="${fixed(r)}" stroke-width="${fixed(u*.7)}" stroke-opacity=".16"/>
        <path d="M${fixed(ox-r*.92)} ${fixed(oy+r*.3)}A${fixed(r*.96)} ${fixed(r*.96)} 0 0 1 ${fixed(ox+r*.4)} ${fixed(oy-r*.88)}" stroke-width="${fixed(u*.3)}" stroke-opacity=".2"/>
        <circle cx="${fixed(ox+r*1.25)}" cy="${fixed(oy+r*.7)}" r="${fixed(u*.35)}" fill="#8a5a2b" fill-opacity=".14" stroke="none"/><circle cx="${fixed(ox+r*1.5)}" cy="${fixed(oy+r*.35)}" r="${fixed(u*.18)}" fill="#8a5a2b" fill-opacity=".14" stroke="none"/></g>`
    }
    if(has('doodles')){
      const ox=x+u*4,oy=y+h-u*6,s=u/10
      out+=`<g transform="translate(${fixed(ox)} ${fixed(oy)}) scale(${fixed(s)})" fill="none" stroke="#6b6b78" stroke-opacity=".55" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M0 -12L3.5 -3.5L12 -3L5 2.5L7.5 11L0 6L-7.5 11L-5 2.5L-12 -3L-3.5 -3.5Z"/>
        <path d="M40 0c0-3 4-3 4 0s-8 5-8 0s10-8 12 0s-10 12-16 2s8-16 20-6"/>
        <path d="M-2 34q20 -10 40 4M30 30l8 8l-10 3"/><text x="44" y="46" font-family="${fonts['Patrick Hand']}" font-size="14" fill="#6b6b78" fill-opacity=".7" stroke="none">this way!</text>
        <circle cx="92" cy="2" r="10"/><path d="M87 5q5 5 10 0"/><circle cx="88.5" cy="-1" r=".8" fill="#6b6b78"/><circle cx="95.5" cy="-1" r=".8" fill="#6b6b78"/></g>`
    }
    return out
  }
  if(has('cartouche')){
    // A scroll banner holding the title.
    const bw=Math.max(u*16,Math.min(w*.5,info.title.length*u*1.05+u*6)),bh=u*4.6,bx=x+u*2.6,by=y+h-bh-u*2.4,r=u*1.1
    const fill=b.fill||t.paper,line=`stroke="${ink}" stroke-width="${fixed(u*.12)}"`
    out+=`<g pointer-events="none">
      <path d="M${fixed(bx+r)} ${fixed(by)}H${fixed(bx+bw-r)}V${fixed(by+bh)}H${fixed(bx+r)}Z" fill="${fill}" ${line}/>
      ${[bx+r,bx+bw-r].map((ex,i)=>`<ellipse cx="${fixed(ex)}" cy="${fixed(by+bh/2)}" rx="${fixed(r)}" ry="${fixed(bh/2+u*.5)}" fill="${mix(fill,ink,.12)}" ${line}/><path d="M${fixed(ex)} ${fixed(by+bh/2-u*.9)}q${fixed((i?-1:1)*r*.7)} ${fixed(u*.9)} 0 ${fixed(u*1.8)}" fill="none" ${line}/>`).join('')}
      <text x="${fixed(bx+bw/2)}" y="${fixed(by+bh*.56)}" text-anchor="middle" ${font} font-size="${fixed(u*1.7)}" fill="${ink}">${title}</text>
      <text x="${fixed(bx+bw/2)}" y="${fixed(by+bh*.86)}" text-anchor="middle" ${font} font-style="italic" font-size="${fixed(u*.75)}" fill="${ink}" fill-opacity=".75">~ the lines &amp; stations thereof ~</text></g>`
  }
  if(has('dragons')){
    const ox=x+w-u*3,oy=y+h-u*2.6
    out+=`<g pointer-events="none" fill="${ink}" fill-opacity=".72"><text x="${fixed(ox)}" y="${fixed(oy)}" text-anchor="end" ${font} font-style="italic" font-size="${fixed(u*1.25)}">Here be dragons</text>
      <path transform="translate(${fixed(ox-u*4)} ${fixed(oy-u*2.6)}) scale(${fixed(u/10)})" d="M-26 4q6-10 12 0t12 0t12 0q4-8 10-6l6-4l-2 6l5 2l-7 1q-4 6-10 2q-6 10-12 0t-12 0t-12 0Z" fill-opacity=".55"/></g>`
  }
  if(has('title')){
    // A plain title in red, lettered large.
    out+=`<text pointer-events="none" x="${fixed(x+u*3)}" y="${fixed(y+u*5.2)}" ${font} fill="${b.accent||ink}" font-size="${fixed(u*2.8)}" letter-spacing="${fixed(u*.04)}">${escape(info.title.slice(0,40))}</text>`
  }
  if(has('tickets'))out+=ticketPanel(t,box,u,info)
  if(has('silkscreen'))out+=silkscreen(t,box,u,info)
  if(has('stamp')){
    // A revision mark beside the title block, and a rubber stamp when one is chosen.
    const rx=x+w-u*1.6-u*17-u*3.2,ry=y+u*1.6+u*3.1
    out+=`<g pointer-events="none" ${font} fill="#ffffff" text-anchor="middle" opacity=".85"><circle cx="${fixed(rx)}" cy="${fixed(ry)}" r="${fixed(u*2.3)}" fill="none" stroke="#ffffff" stroke-width="${fixed(u*.09)}"/>
      <text x="${fixed(rx)}" y="${fixed(ry-u*.4)}" font-size="${fixed(u*.7)}">REV</text><text x="${fixed(rx)}" y="${fixed(ry+u*1.2)}" font-size="${fixed(u*1.5)}">A</text></g>`
    if(info.stamp){
      const word=info.stamp==='approved'?'APPROVED':'DRAFT',color=info.stamp==='approved'?'#7dffb0':'#ff6b6b'
      const sw=word.length*u*1.5+u*3,sh=u*4.4,sx=x+w-sw/2-u*4,sy=y+h-sh/2-u*3.2
      out+=`<g pointer-events="none" transform="translate(${fixed(sx)} ${fixed(sy)}) rotate(-9)" opacity=".85" ${font}>
        <rect x="${fixed(-sw/2)}" y="${fixed(-sh/2)}" width="${fixed(sw)}" height="${fixed(sh)}" rx="${fixed(u*.5)}" fill="none" stroke="${color}" stroke-width="${fixed(u*.28)}"/>
        <rect x="${fixed(-sw/2+u*.55)}" y="${fixed(-sh/2+u*.55)}" width="${fixed(sw-u*1.1)}" height="${fixed(sh-u*1.1)}" fill="none" stroke="${color}" stroke-width="${fixed(u*.1)}"/>
        <text y="${fixed(u*.9)}" text-anchor="middle" font-size="${fixed(u*2.5)}" letter-spacing="${fixed(u*.3)}" fill="${color}">${word}</text></g>`
    }
  }
  if(has('score')){
    const s=String(info.score).padStart(6,'0'),size=u*2,row=y+u*2.6
    out+=`<g pointer-events="none" ${font} font-size="${fixed(size)}" fill="#fcfcfc">
      <text x="${fixed(x+u*2.4)}" y="${fixed(row)}" fill="#f83800">1UP</text><text x="${fixed(x+u*2.4)}" y="${fixed(row+size)}">${s}</text>
      <text x="${fixed(cx)}" y="${fixed(row)}" text-anchor="middle" fill="#f83800">HI-SCORE</text><text x="${fixed(cx)}" y="${fixed(row+size)}" text-anchor="middle">${String(Math.max(info.score,50000)).padStart(6,'0')}</text>
      <text x="${fixed(x+w-u*2.4)}" y="${fixed(row)}" text-anchor="end" fill="#f83800">WORLD</text><text x="${fixed(x+w-u*2.4)}" y="${fixed(row+size)}" text-anchor="end">1-${Math.max(1,info.lines)}</text></g>`
  }
  if(has('start')&&info.exported){
    // An exported Miyamoto map is a title screen.
    const size=Math.min(u*3.4,w*.8/Math.max(4,info.title.length*.5))
    out+=`<g pointer-events="none" ${font} text-anchor="middle" style="text-transform:uppercase">
      <text x="${fixed(cx+u*.2)}" y="${fixed(y+u*9.6+u*.2)}" font-size="${fixed(size)}" fill="#f83800">${title}</text>
      <text x="${fixed(cx)}" y="${fixed(y+u*9.6)}" font-size="${fixed(size)}" fill="#fcfcfc">${title}</text>
      <text x="${fixed(cx)}" y="${fixed(y+h-u*2.2)}" font-size="${fixed(u*2)}" fill="#f8b800">▶ PRESS START</text></g>`
  }
  if(has('sunburst')){
    // An Art Deco cartouche: gold rays fanning above a stepped plaque.
    const gold=b.gold||ink,cy=y+u*9,pw=Math.max(u*14,info.title.length*u*1.25+u*5),ph=u*3.4
    const rays=Array.from({length:17},(_,i)=>{
      const a=Math.PI*(1+i/16),len=u*(i%2?4.6:6.4),wide=Math.PI/80
      const p1=pt(cx+Math.cos(a-wide)*u*1.2,cy+Math.sin(a-wide)*u*1.2),p2=pt(cx+Math.cos(a)*len,cy+Math.sin(a)*len),p3=pt(cx+Math.cos(a+wide)*u*1.2,cy+Math.sin(a+wide)*u*1.2)
      return `M${coord(p1)}L${coord(p2)}L${coord(p3)}Z`
    }).join('')
    const px=cx-pw/2,py=cy-u*.4,step=u*.7
    out+=`<g pointer-events="none"><path d="${rays}" fill="${gold}" fill-opacity=".75"/>
      <path d="M${fixed(px)} ${fixed(py+step)}h${fixed(step)}v${fixed(-step)}H${fixed(px+pw-step)}v${fixed(step)}h${fixed(step)}V${fixed(py+ph-step)}h${fixed(-step)}v${fixed(step)}H${fixed(px+step)}v${fixed(-step)}h${fixed(-step)}Z" fill="${t.paper}" stroke="${gold}" stroke-width="${fixed(u*.14)}"/>
      <rect x="${fixed(px+u*.55)}" y="${fixed(py+u*.55)}" width="${fixed(pw-u*1.1)}" height="${fixed(ph-u*1.1)}" fill="none" stroke="${gold}" stroke-width="${fixed(u*.05)}"/>
      <text x="${fixed(cx)}" y="${fixed(py+ph*.66)}" text-anchor="middle" ${font} font-size="${fixed(u*1.5)}" letter-spacing="${fixed(u*.3)}" fill="${gold}" style="text-transform:uppercase">${title}</text></g>`
  }
  if(has('tape')){
    const strip=(px:number,py:number,turn:number)=>{
      const l=u*11,hh=u*2.6,z=u*.45,teeth=5,points:XY[]=[]
      for(let i=0;i<=teeth;i++)points.push(pt(l/2+(i%2?-z:0),-hh/2+hh*i/teeth))
      for(let i=teeth;i>=0;i--)points.push(pt(-l/2+(i%2?z:0),-hh/2+hh*i/teeth))
      return `<path transform="translate(${fixed(px)} ${fixed(py)}) rotate(${turn})" d="M${points.map(coord).join('L')}Z" fill="#f2e6a0" fill-opacity=".6" stroke="#c9b96a" stroke-opacity=".35" stroke-width="${fixed(u*.06)}"/>`
    }
    out+=`<g pointer-events="none">${strip(x+u*6,y+u*3.4,-28)}${strip(x+w-u*6,y+u*3.4,28)}</g>`
  }
  if(has('cobwebs')){
    const web=(ox:number,oy:number,sx:number)=>{
      const r=u*9,spokes=[0,22.5,45,67.5,90].map(a=>a*Math.PI/180)
      const at=(a:number,d:number)=>pt(ox+sx*Math.cos(a)*d,oy+Math.sin(a)*d)
      const lines=spokes.map(a=>`M${fixed(ox)} ${fixed(oy)}L${coord(at(a,r))}`).join('')
      const rings=[.3,.52,.76,1].map(k=>spokes.map((a,i)=>{const p=at(a,r*k);if(!i)return `M${coord(p)}`;const m=at((a+spokes[i-1])/2,r*k*.82);return `Q${coord(m)} ${coord(p)}`}).join('')).join('')
      return `<path d="${lines}${rings}"/>`
    }
    const sx=x+w-u*6.2,sy=y+u*7.5
    out+=`<g pointer-events="none" fill="none" stroke="#d8cfe2" stroke-opacity=".5" stroke-width="${fixed(u*.08)}">${web(x,y,1)}${web(x+w,y,-1)}
      <path d="M${fixed(sx)} ${fixed(y)}V${fixed(sy)}"/></g>
      <g pointer-events="none" transform="translate(${fixed(sx)} ${fixed(sy+u*.8)}) scale(${fixed(u/10)})" fill="#1a0d22" stroke="#1a0d22" stroke-width="1.2" stroke-linecap="round"><ellipse rx="4" ry="5"/><circle cy="-6" r="3"/>${[-1,1].map(s=>`<path d="M${s*3} -2l${s*6} -5l${s*2} 4M${s*3} 0l${s*7} 0l${s*2} 5M${s*3} 2l${s*6} 4l${s*1} 5" fill="none"/>`).join('')}<circle cx="-1.2" cy="-6.6" r=".7" fill="#ff7518" stroke="none"/><circle cx="1.2" cy="-6.6" r=".7" fill="#ff7518" stroke="none"/></g>`
  }
  if(has('icicles')){
    const step=u*1.5,n=ceil(w/step)
    let d=`M${fixed(x)} ${fixed(y)}`
    for(let i=0;i<n;i++){
      const l=u*(.9+hash(i*3.7)*2.9*(i%3?.6:1)),x0=x+i*step
      d+=`L${fixed(x0+step*.15)} ${fixed(y+u*.7)}L${fixed(x0+step*.5)} ${fixed(y+u*.7+l)}L${fixed(x0+step*.85)} ${fixed(y+u*.7)}`
    }
    d+=`L${fixed(x+w)} ${fixed(y)}Z`
    out+=`<path pointer-events="none" d="${d}" fill="#ffffff" fill-opacity=".92" stroke="#a9cde8" stroke-width="${fixed(u*.07)}" stroke-linejoin="round"/>`
  }
  return out
}
// The board's side panel: the title, a destination ticket for each line, the scoring table and a compass.
function ticketPanel(t:MapTheme,box:Box,u:number,info:FurnitureInfo){
  const list=info.tickets||[],b=t.bespoke!,ink=t.ink,accent=b.accent||ink,fill=fillOf(t),soft=mix(ink,t.paper,.32)
  const face=`font-family="${fontStack(t)}"`,caps=`font-family="${fonts[b.regionFont||t.font]}"`
  // On a narrow or short screen the tickets would cover much of the map, so the editor shows a small title card alone.
  const compact=!info.exported&&(box.w<600||box.h<440)
  const tw=u*(compact?15:22),px=box.x+box.w-tw-u*(compact?2.4:3.4),top=box.y+u*(compact?2.4:3.4),bottom=box.y+box.h-u*3.4,mid=px+tw/2
  const cut=(v:string,n:number)=>escape(v.length>n?v.slice(0,n-1)+'…':v)
  const title=info.title.slice(0,28),size=Math.min(u*2.5,tw/Math.max(4,title.length*.86))
  let out=`<text x="${fixed(mid)}" y="${fixed(top+size)}" text-anchor="middle" ${caps} font-size="${fixed(size)}" letter-spacing="${fixed(size*.16)}" fill="${ink}" style="text-transform:uppercase">${escape(title)}</text>
    <text x="${fixed(mid)}" y="${fixed(top+size+u*1.7)}" text-anchor="middle" ${face} font-size="${fixed(u*1.05)}" letter-spacing="${fixed(u*.18)}" fill="${soft}">Railway Map</text>
    <path d="M${fixed(px+u*1.5)} ${fixed(top+size+u*3.1)}H${fixed(mid-u)}M${fixed(mid+u)} ${fixed(top+size+u*3.1)}H${fixed(px+tw-u*1.5)}" stroke="${ink}" stroke-width="${fixed(u*.07)}"/>
    <path d="M${fixed(mid)} ${fixed(top+size+u*2.6)}l${fixed(u*.5)} ${fixed(u*.5)}l${fixed(-u*.5)} ${fixed(u*.5)}l${fixed(-u*.5)} ${fixed(-u*.5)}Z" fill="${accent}"/>`
  let y=top+size+u*5.6
  const heading=(text:string)=>{out+=`<text x="${fixed(px)}" y="${fixed(y)}" ${caps} font-size="${fixed(u*1.05)}" letter-spacing="${fixed(u*.3)}" fill="${accent}" style="text-transform:uppercase">${text}</text>`;y+=u*1.2}
  if(compact){
    const card=`<rect x="${fixed(px-u*1.2)}" y="${fixed(top-u*1.2)}" width="${fixed(tw+u*2.4)}" height="${fixed(size+u*5.4)}" rx="${fixed(u*.3)}" fill="${t.paper}" fill-opacity=".94" stroke="${ink}" stroke-width="${fixed(u*.09)}"/>`
    return `<g pointer-events="none">${card}${out}</g>`
  }
  heading('Destinations')
  // In the editor the panel is a compact card of tickets in the corner; an export gives it the full margin.
  const th=u*4.6,step=th+u*.75,footer=info.exported?u*7.2+(bottom-top>u*52?u*6:0):0
  const room=Math.max(0,Math.floor((bottom-footer-y)/step)),shown=list.length>room?Math.max(0,room-1):list.length
  for(const k of list.slice(0,shown)){
    const cx=px+tw-u*2.1,cy=y+th/2
    out+=`<g><rect x="${fixed(px)}" y="${fixed(y)}" width="${fixed(tw)}" height="${fixed(th)}" rx="${fixed(u*.25)}" fill="${fill}" stroke="${ink}" stroke-width="${fixed(u*.09)}"/>
      <rect x="${fixed(px+u*.3)}" y="${fixed(y+u*.3)}" width="${fixed(tw-u*.6)}" height="${fixed(th-u*.6)}" rx="${fixed(u*.12)}" fill="none" stroke="${ink}" stroke-width="${fixed(u*.04)}"/>
      <text x="${fixed(px+u*1.1)}" y="${fixed(y+u*2.05)}" ${face} font-size="${fixed(u*1.05)}" fill="${ink}">${cut(k.from,13)} — ${cut(k.to,13)}</text>
      <text x="${fixed(px+u*1.1)}" y="${fixed(y+u*3.5)}" ${face} font-size="${fixed(u*.85)}" fill="${soft}">${cut(k.name,15)} · ${k.cities} cities · ${k.cars} cars</text>
      <circle cx="${fixed(cx)}" cy="${fixed(cy)}" r="${fixed(u*1.05)}" fill="${fill}" stroke="${k.color}" stroke-width="${fixed(u*.27)}"/><circle cx="${fixed(cx)}" cy="${fixed(cy)}" r="${fixed(u*1.24)}" fill="none" stroke="${ink}" stroke-width="${fixed(u*.06)}"/>
      <text x="${fixed(cx)}" y="${fixed(cy+u*.37)}" text-anchor="middle" ${face} font-size="${fixed(u*(k.points>99?.8:1.02))}" fill="${ink}">${k.points}</text></g>`
    y+=step
  }
  if(shown<list.length){out+=`<text x="${fixed(px+u*1.1)}" y="${fixed(y+u*1.4)}" ${face} font-size="${fixed(u*.95)}" fill="${soft}">and ${list.length-shown} more line${list.length-shown>1?'s':''}</text>`;y+=step}
  if(!info.exported){
    const card=`<rect x="${fixed(px-u*1.2)}" y="${fixed(top-u*1.2)}" width="${fixed(tw+u*2.4)}" height="${fixed(y-top+u*.6)}" rx="${fixed(u*.3)}" fill="${t.paper}" fill-opacity=".94" stroke="${ink}" stroke-width="${fixed(u*.09)}"/>`
    return `<g pointer-events="none">${card}${out}</g>`
  }
  // The scoring table and compass keep to the foot of the panel.
  y=Math.max(y+u*.6,bottom-footer+u*1.4)
  heading('Route scoring')
  for(let n=1;n<=8;n++){
    const cx=px+u*1+(n-1)*(tw-u*2)/7
    out+=`<text x="${fixed(cx)}" y="${fixed(y+u*.9)}" text-anchor="middle" ${face} font-size="${fixed(u*.8)}" fill="${soft}">${n}</text><text x="${fixed(cx)}" y="${fixed(y+u*2.6)}" text-anchor="middle" ${face} font-size="${fixed(u*1.2)}" fill="${ink}">${ROUTE_POINTS[n]}</text>`
  }
  if(bottom-top>u*52)out+=compass(t,mid,bottom-u*2.4,u*2.3)
  return `<g pointer-events="none">${out}</g>`
}
// A circuit board's silkscreen title block: the name, revision and layer stack, a part number
// and date, a barcode and a small chip logo, in the lower right corner.
function silkscreen(t:MapTheme,box:Box,u:number,info:FurnitureInfo){
  const ink=t.ink,face=`font-family="${fontStack(t)}"`,gold=t.bespoke?.gold||ink
  const title=info.title.slice(0,26),seed=[...info.title].reduce((n,c)=>(n*31+c.charCodeAt(0))%9973,7)
  const part=`TM-${String(1000+seed%9000)}`,date=new Date().toISOString().slice(0,7)
  const spec=`Rev A · 2 layer · 1.6 mm · ${info.lines} net${info.lines===1?'':'s'}`
  // Monospace advance is about .55em, plus the letter spacing.
  const bw=u*9.6+Math.max(title.length*u*(1.35*.56+.12),spec.length*u*(.78*.56+.06)),bh=u*6.6,bx=box.x+box.w-bw-u*6.6,by=box.y+box.h-bh-u*2.6
  let bars='',x=bx+u*1
  for(let i=0;x<bx+u*7.4;i++){const w=u*(.12+hash(seed+i)*.26);if(i%2===0)bars+=`<rect x="${fixed(x)}" y="${fixed(by+u*3.7)}" width="${fixed(w)}" height="${fixed(u*2.2)}"/>`;x+=w}
  const chip=`<g transform="translate(${fixed(bx+u*4.2)} ${fixed(by+u*1.9)})"><rect x="${fixed(-u*1.4)}" y="${fixed(-u*1)}" width="${fixed(u*2.8)}" height="${fixed(u*2)}" rx="${fixed(u*.2)}" fill="none" stroke="${ink}" stroke-width="${fixed(u*.1)}"/>${[-1,0,1].map(k=>`<path d="M${fixed(k*u*.8)} ${fixed(-u*1)}v${fixed(-u*.5)}M${fixed(k*u*.8)} ${fixed(u*1)}v${fixed(u*.5)}" stroke="${ink}" stroke-width="${fixed(u*.12)}"/>`).join('')}<circle cx="${fixed(-u*.85)}" cy="${fixed(u*.45)}" r="${fixed(u*.18)}" fill="${gold}"/></g>`
  const tx=bx+u*8.4
  return `<g pointer-events="none" ${face} fill="${ink}" style="text-transform:uppercase">
    <rect x="${fixed(bx)}" y="${fixed(by)}" width="${fixed(bw)}" height="${fixed(bh)}" rx="${fixed(u*.3)}" fill="none" stroke="${ink}" stroke-opacity=".8" stroke-width="${fixed(u*.1)}"/>
    <path d="M${fixed(tx-u*.8)} ${fixed(by)}V${fixed(by+bh)}" stroke="${ink}" stroke-opacity=".6" stroke-width="${fixed(u*.07)}"/>${chip}<g fill-opacity=".85">${bars}</g>
    <text x="${fixed(tx)}" y="${fixed(by+u*2.2)}" font-size="${fixed(u*1.35)}" letter-spacing="${fixed(u*.12)}">${escape(title)}</text>
    <text x="${fixed(tx)}" y="${fixed(by+u*3.9)}" font-size="${fixed(u*.78)}" fill-opacity=".8" letter-spacing="${fixed(u*.06)}">${spec}</text>
    <text x="${fixed(tx)}" y="${fixed(by+u*5.3)}" font-size="${fixed(u*.78)}" fill-opacity=".8" letter-spacing="${fixed(u*.06)}">${part} · ${date}</text></g>`
}
function compass(t:MapTheme,x:number,y:number,r:number){
  const ink=t.ink,fill=fillOf(t),points=Array.from({length:16},(_,i)=>{const a=i*Math.PI/8-Math.PI/2,l=i%4===0?r:i%2===0?r*.55:r*.28;return pt(x+Math.cos(a)*l,y+Math.sin(a)*l)})
  return `<circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(r*.74)}" fill="none" stroke="${ink}" stroke-width="${fixed(r*.03)}"/><path d="M${points.map(P).join('L')}Z" fill="${fill}" stroke="${ink}" stroke-width="${fixed(r*.035)}" stroke-linejoin="round"/>`+
    `<path d="M${P(pt(x,y-r))}L${P(pt(x+r*.14,y-r*.14))}L${P(pt(x,y))}Z" fill="${t.bespoke?.accent||ink}"/><text x="${fixed(x)}" y="${fixed(y-r-r*.25)}" text-anchor="middle" font-family="${fonts[t.bespoke?.regionFont||t.font]}" font-size="${fixed(r*.42)}" fill="${ink}">N</text>`
}
// A blueprint dimension giving the overall width of the network, from the westernmost
// terminal to the easternmost, drawn above the map.
export function dimensionLine(t:MapTheme,ends:XY[],grid:number,top=Math.min(...ends.map(q=>q.y))){
  if(ends.length<2)return ''
  const a=ends.reduce((m,q)=>q.x<m.x?q:m),c=ends.reduce((m,q)=>q.x>m.x?q:m),far=c.x-a.x
  if(far<60)return ''
  const y=top-46,label=`${(far/grid).toFixed(1)} u`,mid=(a.x+c.x)/2,gap=label.length*4.2+8
  const arrow=(x:number,s:number)=>`<path d="M${fixed(x)} ${fixed(y)}l${s*9} -3v6Z" fill="#ffffff" stroke="none"/>`
  return `<g pointer-events="none" stroke="#ffffff" stroke-opacity=".7" stroke-width="1" fill="none" class="dimension">
    <path d="M${fixed(a.x)} ${fixed(a.y-10)}V${fixed(y-6)}M${fixed(c.x)} ${fixed(c.y-10)}V${fixed(y-6)}" stroke-dasharray="4 3"/>
    <path d="M${fixed(a.x)} ${fixed(y)}H${fixed(mid-gap)}M${fixed(mid+gap)} ${fixed(y)}H${fixed(c.x)}"/>
    ${arrow(a.x,1)}${arrow(c.x,-1)}
    <text x="${fixed(mid)}" y="${fixed(y)}" dy=".35em" text-anchor="middle" font-size="13" font-family="${fontStack(t)}" fill="#ffffff" fill-opacity=".85" stroke="none" letter-spacing="1">${label}</text></g>`
}
// An Art Deco frame for the legend: stepped corners and a small gold fan on top.
export function decoFrame(t:MapTheme,w:number,h:number){
  const gold=t.bespoke?.gold||t.ink,s=8
  const stepped=(i:number)=>`M${s+i} ${i}H${w-s-i}V${s+i}H${w-i}V${h-s-i}H${w-s-i}V${h-i}H${s+i}V${h-s-i}H${i}V${s+i}H${s+i}Z`
  const fan=Array.from({length:7},(_,i)=>{const a=Math.PI*(1+(i+1)/8);return `M${w/2} 0L${fixed(w/2+Math.cos(a)*14)} ${fixed(Math.sin(a)*14)}`}).join('')
  return `<g pointer-events="none" fill="none" stroke="${gold}"><path d="${stepped(0)}" stroke-width="2"/><path d="${stepped(4)}" stroke-width=".8"/><path d="${fan}" stroke-width="1.2"/><circle cx="${w/2}" cy="0" r="3" fill="${gold}" stroke="none"/></g>`
}

// Mountains seen from high above, in the manner of old fantasy maps: each peak shows its summit,
// a lit left slope and a dark right face that runs down a ridge toward the viewer, so a crowd of
// them reads as a range on the ground rather than a skyline. Peaks go inside peakGroup(), which
// carries the shared ink and line width; the dark face is filled at the style's shade.
type PeakStyle={ink:string,paper:string,shade:number,line:number,form?:'peak'|'hill'|'doodle'}
const r1=(n:number)=>Math.round(n*10)/10
const P=(q:XY)=>`${r1(q.x)} ${r1(q.y)}`
const towards=(a:XY,b:XY,k:number)=>pt(a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k)
const trace=(q:XY[])=>'M'+q.map(P).join('L')
// The point a fraction k of the way along a polyline.
function along(q:XY[],k:number){
  const seg=q.slice(1).map((b,i)=>length(minus(b,q[i]))),total=seg.reduce((a,b)=>a+b,0)
  let d=Math.max(0,Math.min(1,k))*total
  for(let i=0;i<seg.length;i++){if(d<=seg[i]||i===seg.length-1)return towards(q[i],q[i+1],seg[i]?Math.min(1,d/seg[i]):0);d-=seg[i]}
  return q[0]
}
// A peak standing at x,y with half-width w and height h. It reaches from y-h at the summit to
// about y+w*.45 at the foot of its front ridge.
export function peak(x:number,y:number,w:number,h:number,seed:number,s:PeakStyle){
  let k=0
  const R=()=>hash(seed*7+k++)
  const lean=(R()-.5)*w*.5,S=pt(x+lean,y-h),L=pt(x-w,y+(R()-.5)*w*.15),E=pt(x+w,y+(R()-.5)*w*.15)
  const F=pt(x+lean*.4+w*(R()-.3)*.3,y+w*(.32+R()*.12))
  const jag=(a:XY,b:XY,n:number)=>Array.from({length:n-1},(_,i)=>{const q=towards(a,b,(i+1)/n);return pt(q.x+(R()-.5)*w*.12,q.y+(R()-.5)*w*.07)})
  const left=jag(L,S,3),right=jag(S,E,3),ridge=jag(S,F,2)
  const outline=[L,...left,S,...right,E],face=[S,...right,E,F,...ridge.slice().reverse()]
  const shine=towards(along([S,...right,E],.3),along([S,...ridge,F],.45),.5)
  let lit=''
  for(const t of [.3,.6]){const a=towards(along([S,...left.slice().reverse(),L],t),F,.12);lit+=`M${P(a)}l${r1(w*.2)} ${r1(w*.1)}`}
  return `<path d="${trace(outline)}L${P(F)}Z" fill="${s.paper}" stroke="none"/>`+
    `<path d="${trace(face)}Z" fill="${s.ink}" fill-opacity="${s.shade}" stroke="none"/>`+
    `<path d="M${P(towards(S,shine,.35))}L${P(towards(shine,F,.4))}" stroke="${s.paper}" stroke-width=".55"/>`+
    `<path d="${trace(outline)}${trace([S,...ridge,F])}"/><path d="${lit}" stroke-width="${r1(s.line*.55)}"/>`
}
// A peak as a child draws one: a wobbly caret, a snowcap zigzag on the taller ones and a few
// strokes of shading down one side.
export function doodlePeak(x:number,y:number,w:number,h:number,seed:number,s:PeakStyle){
  const R=(k:number)=>hash(seed*9+k)
  const tip=pt(x+(R(1)-.5)*w*.3,y-h),L=pt(x-w,y),E=pt(x+w*(.9+R(2)*.2),y)
  const side=(a:XY,b:XY,k:number)=>{const m=towards(a,b,.5);return `Q${P(pt(m.x+(R(k)-.5)*w*.18,m.y+(R(k+1)-.5)*w*.12))} ${P(b)}`}
  const outline=`M${P(L)}${side(L,tip,3)}${side(tip,E,5)}`
  let snow=''
  if(h>w*1.1&&R(7)<.7){
    const a=towards(tip,L,.32),b=towards(tip,E,.32),n=3
    snow=`M${P(a)}`+Array.from({length:n},(_,i)=>{const q=towards(a,b,(i+1)/n);return `L${P(pt(q.x-(b.x-a.x)/n/2,q.y+w*.14))}L${P(q)}`}).join('')
  }
  const hatch=[.4,.58,.76].map(k=>{const a=towards(tip,E,k);return `M${P(a)}l${r1(-w*.22)} ${r1(w*.32)}`}).join('')
  return `<path d="${outline}Z" fill="${s.paper}" stroke="none"/><path d="${outline}"/>`+
    (snow?`<path d="${snow}" stroke-width="${r1(s.line*.8)}"/>`:'')+`<path d="${hatch}" stroke-width="${r1(s.line*.6)}" stroke-opacity=".7"/>`
}
// A rounded hummock, as board games draw hill country: a soft dome with hatching on its shaded side.
export function hill(x:number,y:number,w:number,h:number,seed:number,s:PeakStyle){
  const lean=(hash(seed*5+1)-.5)*w*.3,top=h*.62
  const d=`M${P(pt(x-w,y))}C${P(pt(x-w*.55+lean,y-top*1.3))} ${P(pt(x+w*.5+lean,y-top*1.3))} ${P(pt(x+w,y))}Z`
  const hatch=[.15,.42,.66].map((k,i)=>`M${P(pt(x+lean*.6+w*k,y-top*(.82-i*.22)))}L${P(pt(x+lean*.3+w*(k+.22),y-top*.1))}`).join('')
  return `<path d="${d}" fill="${s.paper}" stroke="none"/><path d="${d}"/><path d="${hatch}" stroke-width="${r1(s.line*.7)}" stroke-opacity=".75"/>`
}
export const peakGroup=(s:PeakStyle,body:string)=>body?`<g pointer-events="none" fill="none" stroke="${s.ink}" stroke-width="${s.line}" stroke-linejoin="round" stroke-linecap="round">${body}</g>`:''
export const inside=(q:XY,ring:XY[])=>{
  let hit=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[i],b=ring[j]
    if((a.y>q.y)!==(b.y>q.y)&&q.x<(b.x-a.x)*(q.y-a.y)/(b.y-a.y)+a.x)hit=!hit
  }
  return hit
}
const edgeDistance=(q:XY,ring:XY[])=>Math.min(...ring.map((a,i)=>{
  const b=ring[(i+1)%ring.length],d=minus(b,a),l=d.x*d.x+d.y*d.y
  const k=l?Math.max(0,Math.min(1,((q.x-a.x)*d.x+(q.y-a.y)*d.y)/l)):0
  return length(minus(q,plus(a,scale(d,k))))
}))
type Placed={x:number,y:number,w:number,h:number,seed:number}
const drawPeaks=(list:Placed[],s:PeakStyle)=>peakGroup(s,list.sort((a,b)=>a.y-b.y||a.x-b.x).map(q=>(s.form==='hill'?hill:s.form==='doodle'?doodlePeak:peak)(q.x,q.y,q.w,q.h,q.seed,s)).join(''))
// Fills an outline with a crowd of peaks, largest toward the middle, drawn back to front so nearer
// peaks overlap farther ones.
export function peakField(ring:XY[],s:PeakStyle,size=1){
  if(ring.length<3)return ''
  const xs=ring.map(q=>q.x),ys=ring.map(q=>q.y)
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys)
  const loose=s.form==='hill'?1.7:s.form==='doodle'?2.1:1,sx=9*size*loose,sy=7*size*loose,list:Placed[]=[]
  for(let y=minY+sy/2,r=0;y<=maxY+sy&&list.length<400;y+=sy,r++){
    for(let x=minX+(r%2?sx/2:0);x<=maxX&&list.length<400;x+=sx){
      const seed=Math.round(x*7.1+y*3.3),q=pt(x+(hash(seed)-.5)*sx*.9,y+(hash(seed+1)-.5)*sy*.9)
      if(!inside(q,ring))continue
      const core=Math.min(1,edgeDistance(q,ring)/(30*size))
      const w=size*(5+9*core**.7)*(.75+hash(seed+2)*.45),h=w*(.85+hash(seed+3)*.4)
      if([pt(q.x-w,q.y),pt(q.x+w,q.y),pt(q.x,q.y-h),pt(q.x,q.y+w*.45)].every(c=>inside(c,ring)))list.push({...q,w,h,seed})
    }
  }
  return drawPeaks(list,s)
}
// Mountain ranges for open ground: a fine grid over the network marks cells taken by routes,
// stations and their names, notes, the legend, zones and scenery, and massifs fill the widest
// free stretches that have room above them.
type Ground={left:number,right:number,top:number,bottom:number,r:number,c:number}
// The widest free stretches of open ground, as rectangles with room above them.
export function openGround(p:Project):Ground[]{
  const C=20,M=110,stops=p.stops.filter(q=>!q.bend)
  if(stops.length<2)return []
  const sx=stops.map(q=>q.x),sy=stops.map(q=>q.y)
  const x0=Math.min(...sx)-M,y0=Math.min(...sy)-M,cols=Math.ceil((Math.max(...sx)+M-x0)/C),rows=Math.ceil((Math.max(...sy)+M-y0)/C)
  if(cols*rows>120000)return []
  const taken=new Uint8Array(cols*rows)
  const mark=(q:XY,pad=0)=>{
    const c0=Math.floor((q.x-pad-x0)/C),c1=Math.floor((q.x+pad-x0)/C),rA=Math.floor((q.y-pad-y0)/C),rB=Math.floor((q.y+pad-y0)/C)
    for(let r=Math.max(0,rA);r<=Math.min(rows-1,rB);r++)for(let c=Math.max(0,c0);c<=Math.min(cols-1,c1);c++)taken[r*cols+c]=1
  }
  const line=(a:XY,b:XY,pad:number)=>{const n=Math.max(1,Math.ceil(length(minus(b,a))/8));for(let i=0;i<=n;i++)mark(plus(a,scale(minus(b,a),i/n)),pad)}
  const at=new Map(p.stops.map(q=>[q.id,q]))
  for(const r of p.routes){
    const q=r.stops.map(id=>at.get(id)).filter(Boolean) as XY[]
    // Route badges sit on the lines, inside the margin kept around each line.
    for(let i=1;i<q.length;i++)line(q[i-1],q[i],16)
  }
  for(const q of p.stops){
    if(q.bend)continue
    mark(q,18)
    if(p.labels&&!q.hidden){
      const lx=q.x+q.label.x,ly=q.y+q.label.y,w=q.name.length*8+8
      const anchor=q.anchor||(q.label.x<-4?'end':q.label.x>4?'start':'middle')
      const left=anchor==='end'?lx-w:anchor==='middle'?lx-w/2:lx
      line(pt(left,ly),pt(left+w,ly),12)
    }
    mark(q,30)
  }
  for(const n of p.notes)if(!n.hidden)line(pt(n.x-n.text.length*4-20,n.y),pt(n.x+n.text.length*4+20,n.y),18)
  if(p.legend?.on)for(let y=p.legend.y;y<p.legend.y+120+p.routes.length*28;y+=C/2)line(pt(p.legend.x,y),pt(p.legend.x+240,y),10)
  const areas=[...p.zones.filter(z=>z.visible).map(z=>z.points),...p.features.filter(f=>f.visible&&f.points.length>2&&['Lake','Coast','Park','District','Polygon','Mountains'].includes(f.kind)).map(f=>f.points)]
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
    if(taken[r*cols+c])continue
    const cx=x0+(c+.5)*C,cy=y0+(r+.5)*C
    if(areas.some(ring=>[[0,0],[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]].some(([dx,dy])=>inside(pt(cx+dx*C,cy+dy*C),ring))))taken[r*cols+c]=1
  }
  for(const f of p.features)if(f.visible&&['River','Stream','Road','Highway','Path','Boundary'].includes(f.kind))
    for(let i=1;i<f.points.length;i++)line(f.points[i-1],f.points[i],f.width/2+12)
  // Free room above each cell, in cells, up to six.
  const room=new Uint8Array(cols*rows)
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)room[r*cols+c]=taken[r*cols+c]?0:Math.min(6,(r?room[(r-1)*cols+c]:0)+1)
  const runs:{r:number,c:number,n:number,depth:number}[]=[]
  for(let r=1;r<rows;r++){
    let c=0
    while(c<cols){
      if(room[r*cols+c]<2){c++;continue}
      let n=0
      while(c+n<cols&&room[r*cols+c+n]>=2)n++
      for(let k=0;k<n;k+=14){
        const len=Math.min(14,n-k)
        if(len<6)continue
        let depth=6
        for(let i=0;i<len;i++)depth=Math.min(depth,room[r*cols+c+k+i])
        runs.push({r,c:c+k,n:len,depth})
      }
      c+=n
    }
  }
  // Deep stretches make broad ranges seen from above, so depth counts for more than length.
  runs.sort((a,b)=>b.n*b.depth*b.depth-a.n*a.depth*a.depth||a.r-b.r||a.c-b.c)
  const used=new Uint8Array(cols*rows),chosen:typeof runs=[]
  const block=(run:typeof runs[number],f:(i:number)=>boolean|void)=>{
    for(let r=run.r-run.depth-1;r<=run.r+1;r++)for(let c=run.c-2;c<=run.c+run.n+1;c++)if(r>=0&&r<rows&&c>=0&&c<cols&&f(r*cols+c))return true
    return false
  }
  for(const run of runs){
    if(chosen.length>=Math.min(12,Math.max(4,Math.round(cols*rows/320))))break
    if(block(run,i=>!!used[i]))continue
    chosen.push(run);block(run,i=>{used[i]=1})
  }
  return chosen.sort((a,b)=>a.r-b.r||a.c-b.c).map(run=>{
    const bottom=y0+(run.r+1)*C-4
    return {left:x0+run.c*C+6,right:x0+(run.c+run.n)*C-6,bottom,top:bottom-run.depth*C+10,r:run.r,c:run.c}
  })
}
export function mountainRanges(p:Project,t:MapTheme,avoid:Box[]=[]){
  const s:PeakStyle=t.bespoke?.hills?{ink:t.ink,paper:mix(t.paper,'#b8955a',.3),shade:0,line:.9,form:'hill'}:{ink:t.ink,paper:t.bespoke?.fill||t.paper,shade:.92,line:.8}
  // Each range is a band of peaks along a gently bending spine through its free stretch: big peaks
  // on the spine and toward the middle, smaller toward the flanks and ends, none leaving the stretch.
  const list:Placed[]=[]
  for(const run of openGround(p)){
    const {left,right,bottom,top}=run
    const band=(bottom-top)/2,size=Math.min(15,band*.8),span=right-left
    const mid=(top+bottom)/2+size*.4,bend=hash(run.r*31+run.c)*Math.PI*2,amp=Math.min(5,band*.25)
    const n=Math.round(span/size*5.5*Math.min(2.4,Math.max(.7,band/18))*(s.form==='hill'?.16:1))
    for(let i=0;i<n&&list.length<700;i++){
      const seed=run.r*977+run.c*131+i*7,t=hash(seed)
      const side=(hash(seed+1)+hash(seed+2)+hash(seed+3)-1.5)/1.5
      const end=Math.sin(Math.PI*t),core=1-Math.abs(side)
      const w=size*(.4+.6*end**.7*core)*(.75+hash(seed+4)*.45),h=w*(.85+hash(seed+5)*.4)
      const x=left+t*span,y=mid+Math.sin(bend+t*Math.PI*1.4)*amp+side*band*.7
      const clear=avoid.every(b=>x+w<b.x||x-w>b.x+b.w||y+w*.45<b.y||y-h>b.y+b.h)
      if(clear&&x-w>=left&&x+w<=right&&y-h>=top-6&&y+w*.45<=bottom)list.push({x,y,w,h,seed})
    }
  }
  return drawPeaks(list,s)
}
// Two landmarks for the Rohan style, each on a stretch of open ground: a dark tower in the
// easternmost and a white city in the westernmost. Each gives the box the mountain ranges leave clear.
type Spot={kind:'tower'|'city',x:number,y:number,size:number,box:Box,seed:number}
export function landmarkSpots(p:Project):Spot[]{
  const ground=openGround(p).filter(g=>g.bottom-g.top>=44&&g.right-g.left>=70)
  if(!ground.length)return []
  const mid=(g:Ground)=>(g.left+g.right)/2,out:Spot[]=[]
  const east=ground.reduce((a,b)=>mid(b)>mid(a)?b:a)
  {
    const g=east,H=Math.min(g.bottom-g.top+14,118,(g.right-g.left)*1.5)/1.12,x=mid(g),y=g.bottom-4
    out.push({kind:'tower',x,y,size:H,seed:g.r*31+g.c,box:{x:x-H*.38,y:y-H*1.12,w:H*.76,h:H*1.12+6}})
  }
  const rest=ground.filter(g=>g!==east&&g.right-g.left>=84)
  if(rest.length){
    // The city keeps to the western half, on its deepest stretch, and lower down when two are as deep,
    // which keeps it clear of the title in the top-left corner.
    const centre=(Math.min(...ground.map(g=>g.left))+Math.max(...ground.map(g=>g.right)))/2
    const west=rest.filter(g=>mid(g)<centre),pool=west.length?west:rest
    const g=pool.reduce((a,b)=>b.bottom-b.top>a.bottom-a.top+.5||Math.abs((b.bottom-b.top)-(a.bottom-a.top))<=.5&&b.bottom>a.bottom?b:a)
    const W=Math.min((g.bottom-g.top+14)/2.7,(g.right-g.left)/3.2,46),x=mid(g),y=g.bottom-2
    if(W>=18)out.push({kind:'city',x,y,size:W,seed:g.r*31+g.c,box:{x:x-W*1.55,y:y-W*2.7,w:W*3.1,h:W*2.7+8}})
  }
  return out
}
export function landmarks(spots:Spot[],t:MapTheme){
  const s:PeakStyle={ink:t.ink,paper:t.bespoke?.fill||t.paper,shade:.92,line:.8},red=t.bespoke?.accent||t.ink
  return peakGroup(s,spots.map(q=>q.kind==='tower'?darkTower(q.x,q.y,q.size,q.seed,s,red):whiteCity(q.x,q.y,q.size,q.seed,s,red)).join(''))
}
// A dark tower of black stone on a crag: a shaft tapering up from flared buttresses between two
// spiked spurs, crowned by two horns curving inward around a red fire, with smoke drifting east.
// Standing at x,y it rises to about y-H*1.1.
export function darkTower(x:number,y:number,H:number,seed:number,s:PeakStyle,red:string){
  const W=H*.34,Q=(a:number,b:number)=>P(pt(x+W*a,y-H*b))
  let k=0
  const R=()=>hash(seed*13+k++)
  const spur=(m:number,h:number)=>`M${Q(m*.3,.05)}L${Q(m*.78,.05)}L${Q(m*.7,h*.45)}L${Q(m*.86,h*.52)}L${Q(m*.62,h*.62)}L${Q(m*.6,h*.9)}L${Q(m*.66,h)}L${Q(m*.48,h*.93)}L${Q(m*.34,h*.8)}Z`
  const shaft=`M${Q(-.62,.06)}Q${Q(-.3,.14)} ${Q(-.26,.4)}L${Q(-.17,.78)}Q${Q(-.42,.92)} ${Q(-.2,1.08)}Q${Q(-.2,.95)} ${Q(-.1,.9)}Q${Q(0,.8)} ${Q(.1,.9)}Q${Q(.2,.95)} ${Q(.21,1.06)}Q${Q(.42,.92)} ${Q(.17,.78)}L${Q(.26,.4)}Q${Q(.3,.14)} ${Q(.62,.06)}Z`
  const slits=[.3,.5,.66].map((h,i)=>`M${Q(i%2?.03:-.09,h)}v${r1(-H*.035)}`).join('')
  const crag=[pt(x-W*1.05,y+H*.02)]
  for(let i=1;i<12;i++){const f=i/12,bump=Math.sin(Math.PI*f)**.7;crag.push(pt(x-W*1.05+W*2.1*f+(R()-.5)*W*.1,y-H*(.07+.1*R())*bump))}
  crag.push(pt(x+W*1.05,y+H*.02))
  const scree=Array.from({length:7},(_,i)=>{const a=.15+i*.13;return `M${Q(a,.1-i*.012)}l${r1(W*.1)} ${r1(H*(.08-i*.008))}`}).join('')
  const smoke=`M${Q(.12,1.05)}C${Q(.45,1.1)} ${Q(.2,1.16)} ${Q(.6,1.18)}M${Q(.2,1.0)}C${Q(.55,1.0)} ${Q(.45,1.08)} ${Q(.9,1.08)}`
  return `<path d="M${Q(0,.97)}Q${Q(.12,.88)} ${Q(0,.81)}Q${Q(-.12,.88)} ${Q(0,.97)}Z" fill="${red}" fill-opacity=".25" stroke="none" transform="translate(0 ${r1(H*.01)}) "/>`+
    `<path d="${spur(-1,.5)}${spur(1,.64)}" fill="${s.ink}" fill-opacity="${s.shade}"/>`+
    `<path d="${shaft}" fill="${s.ink}" fill-opacity="${s.shade}"/>`+
    `<path d="M${Q(-.46,.08)}Q${Q(-.24,.16)} ${Q(-.21,.4)}L${Q(-.13,.76)}" stroke="${s.paper}" stroke-width="${r1(s.line*.7)}"/><path d="${slits}" stroke="${red}" stroke-width="${r1(s.line*.9)}"/>`+
    `<path d="M${Q(0,.94)}Q${Q(.08,.87)} ${Q(0,.82)}Q${Q(-.08,.87)} ${Q(0,.94)}Z" fill="${red}" stroke="none"/>`+
    `<path d="${trace(crag)}Z" fill="${s.paper}"/><path d="${scree}" stroke-width="${r1(s.line*.6)}" stroke-opacity=".75"/>`+
    `<path d="${smoke}" stroke-width="${r1(s.line*.6)}" stroke-opacity=".5"/>`
}
// A white city of seven walled tiers built against a massif, seen from high in front: each tier a
// battlemented wall with houses on the terrace behind it, a rock prow splitting the tiers down the
// middle, a gate at the foot and a citadel tower with a red pennant on top. Standing at x,y, W is
// the half-width of its lowest wall; it rises to about y-W*2.7.
export function whiteCity(x:number,y:number,W:number,seed:number,s:PeakStyle,red:string){
  const wh=W*.14,tiers:{c:number,rx:number,ry:number}[]=[]
  for(let i=0,c=y-W*.3-wh;i<7;i++){
    const rx=W*(1-.1*i),ry=rx*.3
    tiers.push({c,rx,ry})
    c-=ry*.6+wh
  }
  const top=tiers[6],thin=r1(s.line*.5),pale={...s,shade:.62}
  // The massif behind: a tall peak over the citadel and lower shoulders to either side.
  const base=tiers[3].c
  let out=[[-1.1,.42,.62],[1.15,.45,.7],[-.62,.58,1.02],[.7,.6,1.12],[.08,.8,1.55]].map(([dx,w,h],i)=>peak(x+W*dx,base,W*w,W*h,seed+i*17,pale)).join('')
  tiers.forEach(({c,rx,ry},i)=>{
    const L=r1(x-rx),Rt=r1(x+rx)
    out+=`<path d="M${L} ${r1(c)}A${r1(rx)} ${r1(ry)} 0 0 1 ${Rt} ${r1(c)}V${r1(c+wh)}A${r1(rx)} ${r1(ry)} 0 0 1 ${L} ${r1(c+wh)}Z" fill="${s.paper}"/>`+
      `<path d="M${Rt} ${r1(c)}V${r1(c+wh)}A${r1(rx)} ${r1(ry)} 0 0 1 ${r1(x+rx*.55)} ${r1(c+wh+ry*.835)}V${r1(c+ry*.835)}A${r1(rx)} ${r1(ry)} 0 0 0 ${Rt} ${r1(c)}Z" fill="${s.ink}" fill-opacity=".1" stroke="none"/>`
    let teeth=''
    const n=Math.max(4,Math.round(rx/5))
    for(let j=1;j<n;j++){const a=Math.PI*(j+.5)/n,q=pt(x+rx*Math.cos(a),c+ry*Math.sin(a));teeth+=`M${P(q)}v${r1(-wh*.22)}`}
    out+=`<path d="M${L} ${r1(c)}A${r1(rx)} ${r1(ry)} 0 0 0 ${Rt} ${r1(c)}"/><path d="${teeth}" stroke-width="${thin}"/>`
    // Houses on the terrace, between this wall and the next one up.
    const next=tiers[i+1]
    if(next){
      const hr=(rx+next.rx)/2,hc=(c+next.c+wh)/2,hy=(ry+next.ry)/2,m=Math.max(3,Math.round(hr/4.2)),hw=W*.05,hh=W*.045
      let houses=''
      for(let j=0;j<m;j++){
        const a=Math.PI*(.12+.76*(j+.5)/m),q=pt(x+hr*Math.cos(a)+(hash(seed+i*31+j)-.5)*hw,hc+hy*Math.sin(a))
        houses+=`M${r1(q.x-hw)} ${r1(q.y)}V${r1(q.y-hh)}L${r1(q.x)} ${r1(q.y-hh*1.8)}L${r1(q.x+hw)} ${r1(q.y-hh)}V${r1(q.y)}`
      }
      out+=`<path d="${houses}" fill="${s.paper}" stroke-width="${thin}"/>`
    }
  })
  // The prow: a ridge of rock from the foot of the massif down through the tiers toward the gate.
  const bl=pt(x-W*.2,top.c+top.ry*.4),br=pt(x+W*.22,top.c+top.ry*.4),tip=pt(x+W*.01,tiers[2].c+tiers[2].ry+wh*.5)
  const ml=pt(x-W*.16,tiers[4].c+tiers[4].ry*.6),mr=pt(x+W*.19,tiers[4].c+tiers[4].ry*.6),ridge=pt(x+W*.02,top.c+top.ry*.2)
  out+=`<path d="M${P(bl)}L${P(ml)}L${P(tip)}L${P(mr)}L${P(br)}Z" fill="${s.paper}"/><path d="M${P(ridge)}L${P(tip)}L${P(mr)}L${P(br)}Z" fill="${s.ink}" fill-opacity=".45" stroke="none"/><path d="M${P(ridge)}L${P(tip)}"/>`
  const g=W*.07,gy=tiers[0].c+tiers[0].ry+wh
  out+=`<path d="M${r1(x-g)} ${r1(gy)}V${r1(gy-g)}A${r1(g)} ${r1(g)} 0 0 1 ${r1(x+g)} ${r1(gy-g)}V${r1(gy)}Z" fill="${s.ink}" stroke="none"/>`
  const tx=x+W*.02,tb=top.c+top.ry*.2,tw=W*.065,th=W*.48
  out+=`<path d="M${r1(tx-tw)} ${r1(tb)}V${r1(tb-th)}H${r1(tx+tw)}V${r1(tb)}Z" fill="${s.paper}"/><path d="M${r1(tx+tw*.3)} ${r1(tb-th*.12)}V${r1(tb-th*.88)}" stroke-width="${thin}" stroke-opacity=".6"/>`+
    `<path d="M${r1(tx-tw*1.25)} ${r1(tb-th)}L${r1(tx)} ${r1(tb-th-W*.2)}L${r1(tx+tw*1.25)} ${r1(tb-th)}Z" fill="${s.paper}"/>`+
    `<path d="M${r1(tx)} ${r1(tb-th-W*.2)}v${r1(-W*.1)}" stroke-width="${thin}"/><path d="M${r1(tx)} ${r1(tb-th-W*.3)}l${r1(W*.16)} ${r1(W*.035)}l${r1(-W*.16)} ${r1(W*.04)}Z" fill="${red}" stroke="none"/>`
  return out
}
// Circuit parts on open ground: in each free stretch a chip with tinned pins, then a row or two of
// resistors and capacitors whose pads run back toward it on faint traces ending in vias. Each part
// carries a silkscreen outline and reference designator, numbered across the board.
export function components(p:Project,t:MapTheme){
  const ink=t.ink,gold=t.bespoke?.gold||ink,trace=mix(t.paper,'#e8874f',.35),silk=`stroke="${ink}" stroke-opacity=".55" stroke-width=".7" fill="none"`
  const label=(x:number,y:number,text:string)=>`<text x="${fixed(x)}" y="${fixed(y)}" font-family="${fontStack(t)}" font-size="7" fill="${ink}" fill-opacity=".7" letter-spacing=".5">${text}</text>`
  let out='',u=0,r=0,c=0
  for(const g of openGround(p)){
    const h=g.bottom-g.top,mid=(g.top+g.bottom)/2
    const bw=Math.max(26,Math.min(70,h*.95,(g.right-g.left)*.4)),bh=Math.max(16,Math.min(46,h*.5)),cx=g.left+bw/2+8
    if(g.right-g.left<bw+20||h<34)continue
    const n=Math.max(3,Math.floor(bw/7)),pitch=bw/n,seed=g.r*31+g.c
    let pins=''
    for(let i=0;i<n;i++){const x=fixed(cx-bw/2+(i+.5)*pitch-1.3);pins+=`<rect x="${x}" y="${fixed(mid-bh/2-4.5)}" width="2.6" height="4.5" fill="#c9cfd3"/><rect x="${x}" y="${fixed(mid+bh/2)}" width="2.6" height="4.5" fill="#c9cfd3"/>`}
    out+=`<rect x="${fixed(cx-bw/2-3)}" y="${fixed(mid-bh/2-7)}" width="${fixed(bw+6)}" height="${fixed(bh+14)}" ${silk}/>${pins}`+
      `<rect x="${fixed(cx-bw/2)}" y="${fixed(mid-bh/2)}" width="${fixed(bw)}" height="${fixed(bh)}" rx="1.5" fill="#15181a" stroke="#3a4044" stroke-width=".8"/><circle cx="${fixed(cx-bw/2+3.5)}" cy="${fixed(mid+bh/2-3.5)}" r="1.3" fill="#4a5256"/>`+
      (bh>=24?`<text x="${fixed(cx)}" y="${fixed(mid+2.4)}" text-anchor="middle" font-family="${fontStack(t)}" font-size="6.5" fill="#8a9296" letter-spacing=".4">TM${String(100+Math.floor(hash(seed)*800))}</text>`:'')+
      label(cx-bw/2-3,mid-bh/2-9,'U'+ ++u)
    // Passives to the right of the chip, one or two rows, each reached by a trace from the chip side.
    const rows=h>=78?[mid-h*.22,mid+h*.22]:[mid],start=cx+bw/2+18
    for(const y of rows)for(let x=start;x+30<=g.right;x+=36){
      const resistor=hash(seed+x)<.55,l=22,pad=6
      const body=resistor?`<rect x="${fixed(x+pad-.5)}" y="${fixed(y-3.6)}" width="${fixed(l-pad*2+1)}" height="7.2" fill="#1a1a1a"/><text x="${fixed(x+l/2)}" y="${fixed(y+2)}" text-anchor="middle" font-family="${fontStack(t)}" font-size="5" fill="#eef3e6" fill-opacity=".8">${['103','472','221','100'][Math.floor(hash(seed+x+1)*4)]}</text>`:
        `<rect x="${fixed(x+pad-.5)}" y="${fixed(y-3.8)}" width="${fixed(l-pad*2+1)}" height="7.6" rx="1" fill="#c9a26b"/>`
      out+=`<path d="M${fixed(cx+bw/2+3)} ${fixed(y)}H${fixed(x)}" stroke="${trace}" stroke-width="1.8" fill="none"/><circle cx="${fixed(cx+bw/2+8)}" cy="${fixed(y)}" r="2.2" fill="${gold}"/><circle cx="${fixed(cx+bw/2+8)}" cy="${fixed(y)}" r=".9" fill="#06180f"/>`+
        `<rect x="${fixed(x-2)}" y="${fixed(y-6)}" width="${l+4}" height="12" ${silk}/><rect x="${fixed(x)}" y="${fixed(y-4)}" width="${pad}" height="8" fill="${gold}"/><rect x="${fixed(x+l-pad)}" y="${fixed(y-4)}" width="${pad}" height="8" fill="${gold}"/>${body}`+
        label(x-2,y-8,resistor?'R'+ ++r:'C'+ ++c)
    }
  }
  return out?`<g pointer-events="none">${out}</g>`:''
}
export type {PeakStyle}
