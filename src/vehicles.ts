import type {Drawing} from './geometry.ts'
import {clamp,type Project,type Route,type XY} from './model.ts'
import {mix,themeFor,fonts,type Bespoke,type MapTheme} from './styles.ts'
import {reducedMotionQuery} from './breakpoints.ts'

const motion=reducedMotionQuery
export const moving=(p:Project)=>p.vehicles??!motion.matches
const bus=(mode:string)=>mode==='Bus'||mode==='BRT'
const R=5.8
const movingDisc=(_mode:string,color:string)=>`<circle r="${R+1.4}" fill="#15213b" fill-opacity=".2"/><circle r="${R}" fill="${color}" stroke="white" stroke-width="1.4"/>`
export const sprite=(mode:string,color:string)=>`<g stroke-linecap="round">${movingDisc(mode,color)}</g>`
// Map markers are slightly larger than list markers.
const VEHICLE=1.2
// A vehicle's size in map units at the current zoom. Its size on screen follows the square root of the
// zoom: a little larger zoomed in and proportionally smaller zoomed out, never jumping at any zoom.
const sizeAt=()=>clamp(zoom**-.5,.45,2.6)
type Kind=NonNullable<Bespoke['vehicle']>|'dot'
// Themed vehicles carry more detail than a dot, so they are drawn larger.
const GROW:Partial<Record<Kind,number>>={pieces:1,knight:1.5,ring:1.6,pixel:1.5,train:1.05,pencil:1.4,sled:1.5,bat:1.6,petals:1.4,shapes:1.1}
// Train-car spaces along a track part, as distances along it, and the layers that draw the pieces set in them.
type Part={path:SVGPathElement,len:number,trail?:SVGPathElement[],cars?:[number,number][],laid?:SVGPathElement[],drop?:SVGPathElement[]}
// A knight's ride also lists where it lands, as distances in the direction of travel, and the dotted arcs of its
// last two hops. A ring keeps its eased width, so it turns smoothly at bends.
// A ride that calls at stations lists them as stops, as distances in the direction of travel, and lasts total seconds.
// at is where the mark stands now, and poked when it was last tapped, to make it jump.
type Ride={start:number,reverse:boolean,part:Part[],distance:number,node:SVGGElement,head:SVGGElement,frames:SVGGElement[],label?:SVGTextElement,laid?:string,
  marks?:number[],arcs?:SVGPathElement[],drawn?:string[],face?:number,total:number,stops?:number[],at?:XY,poked?:number,bounce:SVGGElement,toot?:SVGTextElement}
type Slot={route:Route,index:number,due:number,departure?:number,turns:number,ride?:Ride,stops:{id:string,at:XY}[]}
let slots:Slot[]=[],project='',last=0,clock=0,frame=0,zoom=1,grid=12
let host:SVGGElement,colors:Map<string,string>,kind:Kind='dot',theme:MapTheme
// Snow settles on a station when a sled passes and melts away after a while.
const snow=new Map<string,{at:XY,time:number}>()
const MELT=40
// Solder sparks thrown where a circuit signal passes a station, and when each station last sparked.
let sparks:{x:number,y:number,time:number}[]=[]
const sparked=new Map<string,number>()
const SVG='http://www.w3.org/2000/svg'
const fast=()=>kind==='pulse'||kind==='signal'
// A loop keeps circulating in one direction; other routes alternate.
// Light pulses come round more often than vehicles, as they run faster.
const interval=(route:Route)=>Math.max(1,Number(route.frequency)||10)*(fast()?.8:2)
const duration=(distance:number)=>fast()?clamp(distance/220,1.6,6):clamp(distance/70,4,16)
// Vehicles wait a moment at each station; light, knights (which hop) and things that fly or drift do not.
const WAIT=.7
const calls=()=>!['pulse','signal','knight','petals','bat'].includes(kind)
// How far a vehicle has gone t seconds into a ride that runs for run seconds in all and waits wait seconds at each
// station in marks (distances in the direction of travel, both ends included). It eases out of each station and into the next.
export function travelled(marks:number[],t:number,run:number,wait:number){
  const total=marks.at(-1)!-marks[0]||1
  for(let i=1;i<marks.length;i++){
    const a=marks[i-1],b=marks[i],leg=run*(b-a)/total,ramp=Math.min(.5,leg/2)
    if(t<leg){
      const v=(b-a)/(leg-ramp)
      if(t<ramp)return a+v*t*t/(2*ramp)
      if(t>leg-ramp)return b-v*(leg-t)**2/(2*ramp)
      return a+v*ramp/2+v*(t-ramp)
    }
    t-=leg
    if(i<marks.length-1){if(t<wait)return b;t-=wait}
  }
  return marks.at(-1)!
}

// Strokes drawn over a copy of each track: [width factor, color, opacity, dotted].
function trails(color:string):[number,string,number,boolean][]{
  switch(kind){
    case 'pulse':return [[3,color,.32,false],[1.4,mix(color,'#ffffff',.45),.7,false],[.5,'#ffffff',1,false]]
    case 'signal':return [[2.6,color,.28,false],[1,mix(color,'#ffffff',.5),.8,false]]
    // Behind the ring the line fades toward the paper for a moment, as if it had vanished, then returns.
    case 'ring':return [[1.7,theme.paper,.26,false],[1.7,theme.paper,.26,false],[1.7,theme.paper,.26,false]]
    case 'pencil':return [[.32,'#3a3a44',.75,false]]
    case 'dimension':return [[.22,'#ffffff',.9,false]]
    default:return []
  }
}
// The moving mark, drawn facing +x at the origin. Animated sprites have several frames that alternate.
function heads(s:Slot,color:string,width:number):string[]{
  const ink=theme.ink,gold=theme.bespoke?.gold||'#d4af37',accent=theme.bespoke?.accent||color
  switch(kind){
    case 'pulse':return [`<circle r="${width*3.4}" fill="${color}" fill-opacity=".22"/><circle r="${width*1.9}" fill="${color}" fill-opacity=".45"/><circle r="${width*1.1}" fill="${mix(color,'#ffffff',.55)}"/><circle r="${width*.6}" fill="#ffffff"/>`]
    case 'knight':{
      // A carved chess knight in profile, base at the origin and facing +x, outlined in cream so it holds on the paper.
      // Its shadow stays on the ground while it hops, and a puff of ink dust rises where it lands.
      const carve=mix(ink,theme.paper,.5),cream=mix(theme.paper,'#ffffff',.4)
      const horse='M-3.3 -3.6C-3.8 -7.2 -3.4 -10.2 -1.5 -12.5C-.6 -13.7 .6 -14.2 1.6 -13.8L2.2 -15.2L3 -13.4C4.6 -12.4 5.8 -10.8 6.4 -9.1C6.7 -8.2 6.2 -7.3 5.3 -7.5C4.3 -7.7 3.1 -7.9 2.1 -7.3C2.6 -6.1 3.3 -4.9 3.3 -3.6Z'
      return [`<g class="shade"><ellipse rx="6.2" ry="1.9" fill="${ink}" fill-opacity=".26"/></g>`+
        `<g class="dust" fill="${ink}"><circle r="1"/><circle r="1"/><circle r="1"/><circle r="1"/></g>`+
        `<g class="lift"><g stroke="${cream}" stroke-width="1.5" stroke-linejoin="round" paint-order="stroke" fill="${ink}">`+
        `<path d="${horse}"/><rect x="-4.3" y="-4.3" width="8.6" height="1.6" rx=".6"/><path d="M-5.4 0L-4.6 -2.7H4.6L5.4 0Z"/></g>`+
        `<path d="M-4 -3.5H4" stroke="${accent}" stroke-width=".7"/>`+
        `<path d="M-2.7 -5.4L-1.6 -6M-2.9 -7.4L-1.8 -8M-2.7 -9.4L-1.6 -10M-1.9 -11.4L-.9 -12M3.2 -8.2Q4.2 -8.8 5.4 -8.2" stroke="${carve}" stroke-width=".6" stroke-linecap="round" fill="none"/>`+
        `<circle cx="3" cy="-11" r=".55" fill="${cream}"/></g>`]
    }
    case 'ring':{
      // The One Ring standing on its edge, inked like the map: a darker band behind shows its thickness, the face
      // carries an engraved script that turns as it rolls, and now and then the script glows red.
      const shine='#fffbe6',red=accent,face=mix(gold,'#ffffff',.22),back=mix(gold,'#000000',.32)
      const band='M6 0A6 6 0 1 0 -6 0A6 6 0 1 0 6 0ZM3.9 0A3.9 3.9 0 1 1 -3.9 0A3.9 3.9 0 1 1 3.9 0Z'
      const script=Array.from({length:13},(_,i)=>{
        const a=i/13*Math.PI*2,b=a+.3,m=(a+b)/2,P=(r:number,t:number)=>`${(Math.cos(t)*r).toFixed(2)} ${(Math.sin(t)*r).toFixed(2)}`
        return `M${P(4.55,a)}Q${P(i%3?5.7:5.3,m)} ${P(4.6,b)}`+(i%4===1?`M${P(5.35,b+.08)}L${P(5.45,b+.1)}`:'')
      }).join('')
      return [`<g class="shade"><ellipse rx="6.4" ry="1.5" fill="${ink}" fill-opacity=".18"/></g>`+
        `<g class="lift"><path class="back" d="${band}" fill-rule="evenodd" fill="${back}" stroke="${ink}" stroke-width=".8"/>`+
        `<g class="front"><path d="${band}" fill-rule="evenodd" fill="${face}" stroke="${ink}" stroke-width=".9"/>`+
        `<g class="roll" fill="none" stroke-linecap="round"><path d="${script}" stroke="${back}" stroke-width=".45" stroke-opacity=".7"/>`+
        `<g class="script" opacity="0"><path d="${script}" stroke="${red}" stroke-width="1.6" stroke-opacity=".35"/><path d="${script}" stroke="${red}" stroke-width=".55"/></g></g>`+
        `<path d="M-3.5 1.6A3.9 3.9 0 0 0 3.5 1.6" stroke="${back}" stroke-width=".7" fill="none"/>`+
        `<path d="M-4.9 -2.6A5.4 5.4 0 0 1 -1.2 -5.3" stroke="${shine}" stroke-width="1" stroke-linecap="round" fill="none"/></g></g>`]
    }
    case 'pixel':{
      const body=`<rect x="-8" y="-6" width="14" height="8" fill="${color}"/><rect x="2" y="-9" width="4" height="3" fill="${color}"/><rect x="-6" y="-4" width="3" height="3" fill="#fcfcfc"/><rect x="-1" y="-4" width="3" height="3" fill="#fcfcfc"/><rect x="6" y="-3" width="3" height="5" fill="#bcbcbc"/>`
      const wheel=(x:number)=>`<rect x="${x}" y="2" width="3" height="3" fill="#fcfcfc"/>`
      return [`<g shape-rendering="crispEdges">${body}${wheel(-7)}${wheel(-1)}${wheel(4)}<rect x="3" y="-13" width="2" height="2" fill="#bcbcbc"/></g>`,
        `<g shape-rendering="crispEdges">${body}${wheel(-6)}${wheel(0)}${wheel(5)}<rect x="1" y="-16" width="3" height="3" fill="#bcbcbc"/></g>`]
    }
    case 'dimension':return [`<g stroke="#ffffff" stroke-width="1.2" fill="none"><path d="M0 -9V9"/><path d="M-5 -3L0 0L-5 3"/></g>`]
    case 'train':{
      // A night train: a locomotive and two sleeper coaches with lit windows. Each car is placed along the
      // track on its own in paint(), so the train bends round curves.
      const body=mix(theme.paper,'#ffffff',.08),lamp='#fff3c4',lit='#ffd77a'
      const loco=`<g class="car"><rect x="-6.5" y="-3.4" width="11" height="6.8" rx="1" fill="${body}" stroke="${gold}" stroke-width=".8"/><path d="M4.5 -3.4L7.5 -2V2L4.5 3.4Z" fill="${gold}"/><path d="M-5 0H3" stroke="${gold}" stroke-width=".5"/><circle cx="7" r=".75" fill="${lamp}"/></g>`
      const coach=`<g class="car"><rect x="-6.5" y="-3.2" width="12" height="6.4" rx="1" fill="${body}" stroke="${gold}" stroke-width=".8"/>${[-4.4,-1.6,1.2,4].map(x=>`<rect x="${x-.8}" y="-1.6" width="1.6" height="3.2" rx=".3" fill="${lit}"/>`).join('')}</g>`
      return [coach+coach+loco]
    }
    case 'pencil':return [`<g stroke="#2b2b33" stroke-width=".7" stroke-linejoin="round"><path d="M-4.5 -2.2H-17V2.2H-4.5Z" fill="#f4c542"/><path d="M0 0L-4.5 -2.2V2.2Z" fill="#ecd2a8"/><path d="M-17 -2.2H-20.5V2.2H-17Z" fill="#ef8fa0"/></g><path d="M0 0L-1.6 -.8V.8Z" fill="#2b2b33"/>`]
    case 'sled':return [`<g transform="translate(0 -4)"><path d="M-8 3.6H6.5Q9.5 3.6 9.5 .5" stroke="${ink}" stroke-width="1.3" fill="none" stroke-linecap="round"/><path d="M-5 3.6V1.6M3 3.6V1.6" stroke="${ink}" stroke-width="1.1"/><rect x="-7" y="-2.6" width="11.5" height="4.4" rx="1.2" fill="#c1121f"/><rect x="-3.2" y="-6.4" width="5" height="4" rx="1" fill="#2a8c6a"/><path d="M-3.2 -4.4H1.8M-.7 -6.4V-2.4" stroke="#d4a017" stroke-width=".8"/></g>`]
    case 'bat':{
      const fill='#2b1838',edge='#ff9a3c'
      return [`<path d="M0 -1C-2 -4.5 -6 -6 -10.5 -3C-8.5 -2.6 -7.6 -.8 -7.4 1C-5 0 -2.8 .2 0 2C2.8 .2 5 0 7.4 1C7.6 -.8 8.5 -2.6 10.5 -3C6 -6 2 -4.5 0 -1Z" fill="${fill}" stroke="${edge}" stroke-width="1"/><circle cx="-1" cy="-1" r=".5" fill="${edge}"/><circle cx="1" cy="-1" r=".5" fill="${edge}"/>`,
        `<path d="M0 -1C-2 -1 -5 1 -8.5 5C-7 3 -5.6 2.6 -4.6 3C-3 2 -1.6 2 0 2.6C1.6 2 3 2 4.6 3C5.6 2.6 7 3 8.5 5C5 1 2 -1 0 -1Z" fill="${fill}" stroke="${edge}" stroke-width="1"/><circle cx="-1" cy="0" r=".5" fill="${edge}"/><circle cx="1" cy="0" r=".5" fill="${edge}"/>`]
    }
    case 'petals':return [[0,120,240].map(a=>`<ellipse class="petal" data-a="${a}" rx="2.4" ry="4" fill="${a?'#f9c9d6':'#f48fb1'}" stroke="#e8537a" stroke-width=".5"/>`).join('')]
    case 'signal':return [`<circle r="${width*2.6}" fill="${mix(color,'#ffffff',.45)}" fill-opacity=".3"/><rect x="${-width*1.4}" y="${-width*.75}" width="${width*2.8}" height="${width*1.5}" rx="${width*.3}" fill="${mix(color,'#ffffff',.35)}"/><rect x="${-width*.8}" y="${-width*.35}" width="${width*1.6}" height="${width*.7}" rx="${width*.2}" fill="#ffffff"/>`]
    case 'pieces':{
      // The next car piece, carried above the track: a lifted body and its shadow on the board.
      const l=width*1.4,h=width/2,body=mix(color,'#ffffff',.08),edge=mix(color,'#000000',.45)
      return [`<g class="shade"><rect x="${-l}" y="${-h}" width="${l*2}" height="${h*2}" rx="1.5" fill="#1a120c" fill-opacity=".3"/></g>`+
        `<g class="lift"><rect x="${-l}" y="${-h}" width="${l*2}" height="${h*2}" rx="1.5" fill="${body}" stroke="${edge}" stroke-width="1"/><path d="M${-l+2.5} ${-h+width*.2}H${l-2.5}" stroke="#ffffff" stroke-opacity=".55" stroke-width="${Math.max(1,width*.14)}" stroke-linecap="round"/></g>`]
    }
    case 'shapes':{
      const n=s.index%3,edge=`stroke="${ink}" stroke-width="1.6"`
      return [n===0?`<circle r="6.4" fill="${color}" ${edge}/>`:n===1?`<rect x="-5.8" y="-5.8" width="11.6" height="11.6" fill="${color}" ${edge}/>`:`<path d="M0 -7.4L6.8 4.6H-6.8Z" fill="${color}" ${edge}/>`]
    }
    default:return [movingDisc(s.route.mode,color)]
  }
}
function depart(s:Slot,progress=0){
  const id=s.route.id
  // A branch runs its own service along its own leg.
  const [rid,bid]=id.split('/')
  const part:Part[]=[...document.querySelectorAll<SVGPathElement>(bid?`#art [data-kind="route"][data-id="${rid}"][data-branch="${bid}"] path.legTrack`:`#art [data-kind="route"][data-id="${id}"] path.track`)]
    .map(path=>({path,len:path.getTotalLength()})).filter(x=>x.len>0)
  const distance=part.reduce((sum,p)=>sum+p.len,0)
  if(!distance){s.due=clock+3;s.ride=undefined;return}
  const node=document.createElementNS(SVG,'g') as SVGGElement
  const color=colors.get(id)!,width=Number(part[0].path.getAttribute('stroke-width'))||6
  const strokes=trails(color)
  node.innerHTML=part.map(({path})=>strokes.map(([w,c,o,dots])=>`<path d="${path.getAttribute('d')}" fill="none" stroke="${c}" stroke-width="${dots?Math.max(1.6,w*width):w*width}" stroke-opacity="${o}" stroke-linecap="round" stroke-dasharray="0 1000000"/>`).join('')).join('')+
    `<g class="bounce"><g class="vehicleHead">${heads(s,color,width).map((h,i)=>`<g class="frame"${i?' visibility="hidden"':''}>${h}</g>`).join('')}</g></g>`+
    (kind==='dimension'?`<text font-size="9" fill="#ffffff" text-anchor="middle" font-family="${fonts['Share Tech Mono']}"></text>`:'')
  const paths=[...node.querySelectorAll<SVGPathElement>(':scope > path')]
  part.forEach((p,i)=>{p.trail=paths.slice(i*strokes.length,(i+1)*strokes.length)})
  if(kind==='pieces')layPieces(node,part,color,width)
  if(kind==='knight'){
    for(let i=0;i<2;i++){
      const arc=document.createElementNS(SVG,'path')
      arc.setAttribute('fill','none');arc.setAttribute('stroke',theme.ink);arc.setAttribute('stroke-linecap','round')
      node.insertBefore(arc,node.querySelector('.bounce'))
    }
  }
  const head=node.querySelector<SVGGElement>('.vehicleHead')!
  node.dataset.vehicle=id;node.dataset.mode=s.route.mode
  node.setAttribute('opacity','0');host.appendChild(node)
  const prior=s.ride,reverse=prior?.reverse??(!s.route.loop&&!!(s.turns%2))
  const stops=calls()?landings(part,distance,s.stops,reverse):undefined,total=duration(distance)+(stops?WAIT*Math.max(0,stops.length-2):0)
  s.ride={start:prior?.start??clock-progress*total,reverse,part,distance,node,head,total,stops,poked:prior?.poked,
    bounce:node.querySelector<SVGGElement>('.bounce')!,
    frames:[...head.querySelectorAll<SVGGElement>('.frame')],label:node.querySelector('text')??undefined}
  if(kind==='knight'){s.ride.marks=landings(part,distance,s.stops,s.ride.reverse);s.ride.arcs=[...node.querySelectorAll<SVGPathElement>(':scope > path')];s.ride.drawn=['','']}
  if(!prior){
    s.turns++
    s.departure=s.ride.start;s.due=s.departure+interval(s.route)
  }
}
// Each track part gets two sets of piece layers, shadow, edge, body and shine: one for the pieces
// already set down and one for the piece dropping into place. Dash patterns show the cars.
const pieceLayers=(color:string,width:number)=>[
  `stroke="#1a120c" stroke-opacity=".28" stroke-width="${width+1}" transform="translate(1.4 2.2)"`,
  `stroke="${mix(color,'#000000',.45)}" stroke-width="${width+1.6}" transform="translate(-.8 -2.2)"`,
  `stroke="${mix(color,'#ffffff',.08)}" stroke-width="${width-.6}" transform="translate(-.8 -2.2)"`,
  `stroke="#ffffff" stroke-opacity=".5" stroke-width="${Math.max(1,width*.14)}" transform="translate(-.8 ${-2.2-width*.28})"`]
function layPieces(node:SVGGElement,part:Part[],color:string,width:number){
  const layers=pieceLayers(color,width)
  for(const p of part){
    p.cars=(p.path.dataset.cars||'').split(' ').filter(Boolean).map(c=>c.split(',').map(Number) as [number,number])
    const d=p.path.getAttribute('d')
    const set=(cls:string)=>{
      const g=document.createElementNS(SVG,'g') as SVGGElement
      g.setAttribute('class',cls);g.setAttribute('fill','none');g.setAttribute('stroke-linecap','butt')
      g.innerHTML=layers.map(l=>`<path d="${d}" ${l} stroke-dasharray="0 1000000"/>`).join('')
      node.insertBefore(g,node.querySelector('.bounce'))
      return [...g.querySelectorAll('path')]
    }
    p.laid=set('laid');p.drop=set('drop')
  }
}
// A dash pattern drawing the given stretches of a path; the edge layer reaches a little past each end.
function stretches(list:[number,number][],ext=0){
  if(!list.length)return '0 1000000'
  let at=0,out='0'
  for(const [a,b] of list){out+=` ${Math.max(0,a-ext-at)} ${b-a+ext*2}`;at=b+ext}
  return out+' 1000000'
}
// Sets down every car piece the ride has passed. The newest one drops in with a small bounce.
function pieces(r:Ride,x:number){
  let start=0,count=0,last:{p:Part,car:[number,number],past:number}|undefined
  const done=r.part.map(p=>{
    const from=start;start+=p.len
    const list=(p.cars||[]).filter(([a,b])=>r.reverse?from+a>=x:from+b<=x)
    count+=list.length
    for(const car of list){const past=r.reverse?from+car[0]-x:x-from-car[1];if(!last||past<last.past)last={p,car,past}}
    return list
  })
  const drop=last&&last.past<24?last:undefined,key=count+(drop?'+':'')
  if(r.laid!==key){
    r.part.forEach((p,i)=>{
      const settled=done[i].filter(c=>c!==drop?.car)
      p.laid!.forEach((path,j)=>path.setAttribute('stroke-dasharray',stretches(settled,j===1?.8:0)))
      p.drop!.forEach((path,j)=>path.setAttribute('stroke-dasharray',drop?.p===p?stretches([drop.car],j===1?.8:0):'0 1000000'))
    })
    r.laid=key
  }
  if(!drop)return
  const k=Math.min(1,drop.past/24),c1=1.70158,ease=1+(c1+1)*(k-1)**3+c1*(k-1)**2,g=drop.p.drop![0].parentElement!
  g.setAttribute('transform',`translate(0 ${(-10*(1-ease)).toFixed(2)})`)
  g.setAttribute('opacity',Math.min(1,k*3).toFixed(2))
}
// Where a knight lands: each station the ride passes, as a distance in the direction of travel, plus both ends.
// The track is sampled every few units and each station takes the nearest sample within reach.
export function landings(part:{path:{getPointAtLength(d:number):XY},len:number}[],distance:number,stops:{at:XY}[],reverse:boolean){
  const samples:{x:number,y:number,d:number}[]=[]
  let start=0
  for(const p of part){
    const n=Math.max(1,Math.ceil(p.len/4))
    for(let i=0;i<=n;i++){const d=p.len*i/n,q=p.path.getPointAtLength(d);samples.push({x:q.x,y:q.y,d:start+d})}
    start+=p.len
  }
  const found=stops.flatMap(s=>{
    let best=-1,near=10
    for(const q of samples){const far=Math.hypot(q.x-s.at.x,q.y-s.at.y);if(far<near){near=far;best=q.d}}
    return best<0?[]:[reverse?distance-best:best]
  }).sort((a,b)=>a-b)
  const marks=[0]
  for(const m of found)if(m-marks.at(-1)!>8&&distance-m>8)marks.push(m)
  marks.push(distance)
  return marks
}
// Where a knight is at a point u of its ride: the timeline is a short wait, then for each hop a flight and a
// rest. Flights take time in proportion to their length plus a constant, so short hops are not rushed.
export function hopAt(marks:number[],u:number){
  const n=marks.length-1,k=.6*(marks[n]-marks[0])/Math.max(1,n),rest=.55*k
  const total=(marks[n]-marks[0])+n*k+(n+1)*rest
  let t=u*total
  if(t<rest)return {hop:0,a:marks[0],b:marks[0],flight:-1,rest:t/rest,first:true}
  t-=rest
  for(let i=1;i<=n;i++){
    const fly=marks[i]-marks[i-1]+k
    if(t<fly)return {hop:i,a:marks[i-1],b:marks[i],flight:t/fly,rest:-1,first:false}
    t-=fly
    if(t<rest||i===n)return {hop:i,a:marks[i-1],b:marks[i],flight:-1,rest:Math.min(1,t/rest),first:false}
    t-=rest
  }
  return {hop:n,a:marks[n-1],b:marks[n],flight:-1,rest:1,first:false}
}
const glide=(f:number)=>.5-.5*Math.cos(Math.PI*f)
const hopHeight=(a:number,b:number,size:number)=>clamp((b-a)*.28,5*size,20*size)
// The dotted arc of a hop from a to its fraction s, lifted off the line by the hop's height.
function arcPath(r:Ride,a:number,b:number,s:number,size:number){
  const H=hopHeight(a,b,size),n=Math.max(2,Math.ceil((b-a)*s/5)),points:string[]=[]
  for(let i=0;i<=n;i++){
    const f=s*i/n,t=a+(b-a)*f,q=locate(r,r.reverse?r.distance-t:t)
    points.push(`${q.x.toFixed(1)} ${(q.y-H*Math.sin(Math.PI*f)).toFixed(1)}`)
  }
  return 'M'+points.join('L')
}
// Moves the knight: it rests on a station, crouches, leaps to the next along an arc while its shadow shrinks
// on the line below, and lands with a squash and a puff of dust. Its last two hops stay as fading dotted arcs.
function knight(r:Ride,u:number,size:number){
  const state=hopAt(r.marks!,u),T=duration(r.distance)
  const s=state.flight>=0?glide(state.flight):1,travel=state.a+(state.b-state.a)*s
  const q=locate(r,r.reverse?r.distance-travel:travel)
  r.at={x:q.x,y:q.y}
  const H=state.flight>=0?hopHeight(state.a,state.b,size)*Math.sin(Math.PI*s):0
  let sx=1,sy=1
  if(state.rest>=0&&!state.first){const sq=.22*(1-state.rest)**3;sy-=sq;sx+=sq*.6}
  if(state.rest>.82){const c=Math.sin(Math.PI*(state.rest-.82)/.18)*.1;sy-=c;sx+=c*.5}
  // The knight faces its next landing, so it turns on the station before leaping back the other way.
  const ahead=state.flight>=0||state.rest<.5&&!state.first?q:locate(r,r.reverse?r.distance-Math.min(r.distance,travel+2):Math.min(r.distance,travel+2))
  const flip=ahead.dx<0?-1:1
  r.head.querySelector('.lift')?.setAttribute('transform',`translate(${q.x.toFixed(2)} ${(q.y-H).toFixed(2)}) scale(${(size*sx*flip).toFixed(3)} ${(size*sy).toFixed(3)})`)
  const shrink=1-H/(22*size)*.55
  r.head.querySelector('.shade')?.setAttribute('transform',`translate(${q.x.toFixed(2)} ${q.y.toFixed(2)}) scale(${(size*shrink).toFixed(3)})`)
  const dust=r.head.querySelector('.dust')!,k=state.rest>=0&&!state.first?state.rest/.45:1
  dust.setAttribute('transform',`translate(${q.x.toFixed(2)} ${q.y.toFixed(2)}) scale(${size.toFixed(3)})`)
  dust.setAttribute('opacity',k<1?((1-k)*.55).toFixed(2):'0')
  if(k<1)dust.querySelectorAll('circle').forEach((c,i)=>{
    const side=i%2?1:-1,far=i<2?1:.55
    c.setAttribute('cx',(side*(3+k*7*far)).toFixed(2));c.setAttribute('cy',(-.6-k*(i<2?1.6:3.2)).toFixed(2));c.setAttribute('r',(1.5*(1-k)+.5).toFixed(2))
  })
  // The arcs of this hop and the one before; a finished arc fades over 1.6 seconds from its landing.
  const n=r.marks!.length-1,k1=.6*(r.marks![n]-r.marks![0])/Math.max(1,n),rest=.55*k1,total=(r.marks![n]-r.marks![0])+n*k1+(n+1)*rest
  const landed=(i:number)=>{let t=rest;for(let j=1;j<=i;j++)t+=r.marks![j]-r.marks![j-1]+k1+(j<i?rest:0);return t/total*T}
  const now=u*T
  for(const i of [state.hop-1,state.hop]){
    const arc=r.arcs![((i%2)+2)%2]
    if(i<1){arc.setAttribute('d','');r.drawn![((i%2)+2)%2]='';continue}
    const live=i===state.hop&&state.flight>=0,a=r.marks![i-1],b=r.marks![i]
    if(live)arc.setAttribute('d',arcPath(r,a,b,s,size))
    else{const key=String(i);if(r.drawn![i%2]!==key){arc.setAttribute('d',arcPath(r,a,b,1,size));r.drawn![i%2]=key}}
    const fade=live?.55:.55*Math.max(0,1-(now-landed(i))/1.6)
    if(live)r.drawn![i%2]=''
    arc.setAttribute('stroke-opacity',fade.toFixed(2))
    arc.setAttribute('stroke-width',(1.3*size/1.8).toFixed(2))
    arc.setAttribute('stroke-dasharray',`.1 ${(4.5*size/1.8).toFixed(2)}`)
  }
}
// The point and direction of travel at a distance along the ride.
function locate(r:Ride,x:number){
  let start=0
  for(const p of r.part){
    if(x<=start+p.len||p===r.part.at(-1)){
      const local=clamp(x-start,0,p.len)
      const q=p.path.getPointAtLength(local),a=p.path.getPointAtLength(clamp(local-1,0,p.len)),b=p.path.getPointAtLength(clamp(local+1,0,p.len))
      const sign=r.reverse?-1:1
      return {x:q.x,y:q.y,dx:(b.x-a.x)*sign,dy:(b.y-a.y)*sign}
    }
    start+=p.len
  }
  return {x:0,y:0,dx:1,dy:0}
}
// Shows a stretch of the ride on each trail stroke. lengths gives each stroke its own stretch behind the head at x.
// With dots, the stretch is drawn as dots that stay put as the ride moves on, like footsteps.
function reveal(r:Ride,from:number,to:number,dots=0,x=0,lengths?:number[]){
  let start=0
  for(const p of r.part){
    p.trail!.forEach((path,i)=>{
      let a=from,b=to
      if(lengths){a=r.reverse?x:x-lengths[i];b=r.reverse?x+lengths[i]:x}
      a=clamp(a-start,0,p.len);b=clamp(b-start,0,p.len)
      let dash='0 1000000'
      if(b-a>=.5){
        if(dots){
          const first=Math.ceil(a/dots)*dots,marks:string[]=[]
          for(let m=first;m<=b;m+=dots)marks.push('.01',String(dots-.01))
          if(marks.length)dash=`0 ${first} ${marks.join(' ')} 1000000`
        }else dash=`0 ${a} ${b-a} 1000000`
      }
      path.setAttribute('stroke-dasharray',dash)
    })
    start+=p.len
  }
}
function tick(now:number){
  frame=requestAnimationFrame(tick)
  if(now-last<31)return
  clock+=Math.min(.1,(now-last)/1000);last=now
  paint()
}
// Draws every ride at the current clock without advancing it, so a redraw never moves time forward.
function paint(){
  let count=0
  const size=sizeAt()*VEHICLE*(GROW[kind]||1)
  for(const s of slots){
    const r=s.ride
    if(!r)continue
    const u=(clock-r.start)/r.total
    if(u>=1){r.node.remove();s.ride=undefined;continue}
    count++
    const gone=r.stops?travelled(r.stops,clock-r.start,duration(r.distance),WAIT):u*r.distance
    let x=r.reverse?r.distance-gone:gone
    // Miyamoto sprites hop from square to square instead of gliding.
    if(kind==='pixel')x=clamp(Math.round(x/8)*8,0,r.distance)
    r.node.setAttribute('opacity',String(Math.min(1,u*18,(1-u)*18)))
    const q=locate(r,x),angle=Math.atan2(q.dy,q.dx)*180/Math.PI
    const at=`translate(${q.x} ${q.y}) scale(${size})`,flip=q.dx<0?' scale(-1 1)':''
    // The stretch already travelled, from the start of the ride to the head.
    const [done0,done1]=r.reverse?[x,r.distance]:[0,x]
    switch(kind){
      case 'pulse':{
        const tail=clamp(r.distance*.14,40,150)
        reveal(r,0,0,0,x,[tail,tail*.6,tail*.28])
        r.head.setAttribute('transform',`translate(${q.x} ${q.y})`)
        break
      }
      case 'knight':knight(r,u,size);break
      case 'ring':{
        // The ring rolls upright along the line. Seen across the map it is widest on an east-west stretch and
        // narrows toward edge-on where the line runs north-south; its script turns with the distance rolled.
        const tail=clamp(r.distance*.12,40,110),travel=gone
        reveal(r,0,0,0,x,[tail,tail*.62,tail*.3])
        const wide=.28+.72*Math.abs(Math.cos(angle*Math.PI/180))
        r.face=r.face===undefined?wide:r.face+(wide-r.face)*.25
        const sx=r.face,dir=q.dx<0?-1:1,roll=travel/(6*size)*180/Math.PI*dir
        r.head.querySelector('.shade')?.setAttribute('transform',`translate(${q.x.toFixed(2)} ${q.y.toFixed(2)}) scale(${(size*(.3+.7*sx)).toFixed(3)} ${size.toFixed(3)})`)
        r.head.querySelector('.lift')?.setAttribute('transform',`translate(${q.x.toFixed(2)} ${(q.y-6.2*size).toFixed(2)}) scale(${size.toFixed(3)})`)
        r.head.querySelector('.back')?.setAttribute('transform',`translate(${((1-sx)*1.9*dir).toFixed(2)} 0) scale(${sx.toFixed(3)} 1)`)
        r.head.querySelector('.front')?.setAttribute('transform',`scale(${sx.toFixed(3)} 1)`)
        r.head.querySelector('.roll')?.setAttribute('transform',`rotate(${roll.toFixed(1)})`)
        r.head.querySelector('.script')?.setAttribute('opacity',(Math.max(0,Math.sin(clock*.8+s.index*2.3))**8).toFixed(3))
        break
      }
      case 'signal':{
        // A packet of current runs the trace with a short glowing wake, sparking at each station.
        const tail=clamp(r.distance*.08,24,80)
        reveal(r,0,0,0,x,[tail,tail*.45])
        r.head.setAttribute('transform',`translate(${q.x} ${q.y}) rotate(${angle})`)
        for(const stop of s.stops)if(Math.hypot(stop.at.x-q.x,stop.at.y-q.y)<6&&clock-(sparked.get(stop.id)??-9)>1.2){sparked.set(stop.id,clock);sparks.push({...stop.at,time:clock})}
        break
      }
      case 'pencil':reveal(r,done0,done1);r.head.setAttribute('transform',`${at} rotate(${angle})`);break
      case 'pieces':{
        // Pieces are board-sized, so they keep to map units rather than the screen.
        pieces(r,x)
        const bob=Math.sin(clock*7+s.index)*1.2
        r.head.querySelector('.shade')?.setAttribute('transform',`translate(${q.x+3} ${q.y+4}) rotate(${angle})`)
        r.head.querySelector('.lift')?.setAttribute('transform',`translate(${q.x-1.5} ${q.y-9+bob}) rotate(${angle})`)
        break
      }
      case 'dimension':
        reveal(r,done0,done1)
        r.head.setAttribute('transform',`${at} rotate(${angle})`)
        r.label!.textContent=`${((done1-done0)/grid).toFixed(1)} u`
        r.label!.setAttribute('transform',`translate(${q.x} ${q.y-14*size}) scale(${size})`)
        break
      case 'train':{
        // Cars follow the locomotive at a fixed spacing; at the start of a ride they leave the terminus one by one.
        const cars=[...r.head.querySelectorAll<SVGGElement>('.car')].reverse(),gap=13.5*size
        cars.forEach((car,i)=>{
          const c=i?locate(r,clamp(r.reverse?x+gap*i:x-gap*i,0,r.distance)):q
          car.setAttribute('transform',`translate(${c.x} ${c.y}) scale(${size}) rotate(${Math.atan2(c.dy,c.dx)*180/Math.PI})`)
        })
        break
      }
     case 'pixel':case 'bat':{
        const on=Math.floor(clock*(kind==='bat'?9:5))%2
        r.frames.forEach((f,i)=>f.setAttribute('visibility',i===on?'visible':'hidden'))
        r.head.setAttribute('transform',kind==='bat'?`translate(${q.x} ${q.y-(7+Math.sin(clock*7+s.index)*3)*size}) scale(${size*1.15})`:at+flip)
        break
      }
      case 'petals':{
        // Petals tumble along the line, swaying to either side of it.
        const n=Math.hypot(q.dx,q.dy)||1,side=Math.sin(clock*3+s.index)*5*size
        r.head.setAttribute('transform',`translate(${q.x-q.dy/n*side} ${q.y+q.dx/n*side}) scale(${size})`)
        r.head.querySelectorAll<SVGEllipseElement>('.petal').forEach((e,i)=>{
          const a=Number(e.dataset.a)+clock*70,rad=a*Math.PI/180
          e.setAttribute('transform',`translate(${Math.cos(rad)*4.5} ${Math.sin(rad)*4.5}) rotate(${a+clock*140*(i%2?1:-1)})`)
        })
        break
      }
      case 'shapes':r.head.setAttribute('transform',`${at} rotate(${clock*60*(s.index%2?1:-1)})`);break
      case 'sled':
        r.head.setAttribute('transform',at+flip)
        for(const stop of s.stops)if(!snow.has(stop.id)&&Math.hypot(stop.at.x-q.x,stop.at.y-q.y)<7){snow.set(stop.id,{at:stop.at,time:clock});drawSnow()}
        break
      default:r.head.setAttribute('transform',at)
    }
    if(kind!=='knight')r.at={x:q.x,y:q.y}
    jump(r,size)
  }
  if(kind==='signal')drawSparks()
  if(kind==='sled'&&[...snow.values()].some(c=>clock-c.time>MELT)){
    for(const [id,c] of snow)if(clock-c.time>MELT)snow.delete(id)
    drawSnow()
  }
  // A small screen has room for fewer vehicles at once.
  if(count<(innerWidth*innerHeight<500000?4:8)){
    const next=slots.filter(s=>!s.ride&&s.due<=clock).sort((a,b)=>a.due-b.due)[0]
    if(next)depart(next)
  }
}
// A tapped vehicle crouches, hops and lands with a squash, and a note rises from it like a toot of the horn.
const HOP=.65
function jump(r:Ride,size:number){
  const b=r.poked===undefined||!r.at?1:(clock-r.poked)/HOP
  if(b>=1){
    if(r.toot){r.bounce.removeAttribute('transform');r.toot.remove();r.toot=undefined}
    return
  }
  let lift=0,sx=1,sy=1
  if(b<.12){const k=b/.12;sy=1-.2*k;sx=1+.12*k}
  else if(b<.7){const k=(b-.12)/.58;lift=Math.sin(Math.PI*k)*11*size;sy=1.08;sx=.95}
  else{const k=(b-.7)/.3,q=Math.sin(Math.PI*k)*.18*(1-k);sy=1-q;sx=1+q*.6}
  const {x,y}=r.at!
  r.bounce.setAttribute('transform',`translate(${x.toFixed(2)} ${(y-lift).toFixed(2)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(${(-x).toFixed(2)} ${(-y).toFixed(2)})`)
  if(!r.toot){
    r.toot=document.createElementNS(SVG,'text') as SVGTextElement
    r.toot.textContent='♪'
    r.toot.setAttribute('fill',theme.ink);r.toot.setAttribute('stroke',theme.paper);r.toot.setAttribute('stroke-width','2.4')
    r.toot.setAttribute('paint-order','stroke');r.toot.setAttribute('font-size','11');r.toot.setAttribute('font-weight','700')
    r.toot.setAttribute('text-anchor','middle');r.node.appendChild(r.toot)
  }
  r.toot.setAttribute('transform',`translate(${(x+7*size+b*4*size).toFixed(2)} ${(y-12*size-b*14*size).toFixed(2)}) scale(${size.toFixed(3)}) rotate(${(Math.sin(b*9)*14).toFixed(1)})`)
  r.toot.setAttribute('opacity',(b<.15?b/.15:1-(b-.15)/.85).toFixed(2))
}
// Makes the vehicle nearest a tap jump, if there is one within reach of the point. Returns whether one did.
export function poke(at:XY){
  if(!slots.length)return false
  const size=sizeAt()*VEHICLE*(GROW[kind]||1)
  let best:Ride|undefined,near=Math.max(12*size,22/zoom)
  for(const s of slots){
    const r=s.ride
    if(!r?.at)continue
    const far=Math.hypot(r.at.x-at.x,r.at.y-at.y)
    if(far<near){near=far;best=r}
  }
  if(!best)return false
  if(best.poked===undefined||clock-best.poked>HOP*.8)best.poked=clock
  return true
}
// Each spark is a ring of short rays and a flash, spreading and fading over half a second.
function drawSparks(){
  sparks=sparks.filter(k=>clock-k.time<.5)
  let g=host.querySelector<SVGGElement>('.sparks')
  if(!sparks.length){g?.remove();return}
  if(!g){g=document.createElementNS(SVG,'g') as SVGGElement;g.setAttribute('class','sparks');host.appendChild(g)}
  const size=sizeAt()
  g.innerHTML=sparks.map(k=>{
    const a=(clock-k.time)/.5,inner=(4+a*5)*size,outer=(6+a*11)*size
    const rays=Array.from({length:8},(_,i)=>{const t=i*Math.PI/4+.3;return `M${(k.x+Math.cos(t)*inner).toFixed(1)} ${(k.y+Math.sin(t)*inner).toFixed(1)}L${(k.x+Math.cos(t)*outer).toFixed(1)} ${(k.y+Math.sin(t)*outer).toFixed(1)}`}).join('')
    return `<path d="${rays}" stroke="#fff3b0" stroke-width="${(1.3*size).toFixed(2)}" stroke-linecap="round" opacity="${(1-a).toFixed(2)}"/><circle cx="${k.x}" cy="${k.y}" r="${(5*(1-a)*size).toFixed(2)}" fill="#ffe08a" opacity="${((1-a)*.8).toFixed(2)}"/>`
  }).join('')
}
// A white cap on each station a sled has passed.
function drawSnow(){
  host.querySelector('.snowCaps')?.remove()
  if(kind!=='sled'||!snow.size)return
  const g=document.createElementNS(SVG,'g')
  g.setAttribute('class','snowCaps')
  const size=sizeAt()
  g.innerHTML=[...snow.values()].map(({at})=>`<path transform="translate(${at.x} ${at.y-6.5*size}) scale(${size})" d="M-8.5 0Q-8 -5 -3 -5.6Q0 -8 3.5 -5.6Q8.4 -5 8.5 0Q6 1.6 3.5 .4Q2 2.4 0 .8Q-2.6 2.2 -4 .3Q-6.4 1.6 -8.5 0Z" fill="#ffffff" stroke="#b9d4ea" stroke-width=".7"/>`).join('')
  host.prepend(g)
}
// Follows the camera while it moves, so vehicles resize with the pinch instead of after it.
export function rescale(scale:number){
  if(scale===zoom)return
  zoom=scale
  if(kind==='sled'&&snow.size)drawSnow()
}
// Redraws replace SVG paths. Rebind the active rides without restarting their clocks.
export function traffic(p:Project,d:Drawing,scale:number){
  cancelAnimationFrame(frame)
  host=document.querySelector<SVGGElement>('#vehicles')!
  colors=d.colors;zoom=scale;grid=p.grid||12;theme=themeFor(p)
  const next:Kind=theme.bespoke?.vehicle||'dot'
  // A change of style restarts the rides, since each style draws its vehicles differently.
  if(next!==kind){for(const s of slots)s.ride?.node.remove();slots=[];project='';snow.clear();sparks=[];sparked.clear();host.querySelector('.sparks')?.remove()}
  kind=next
  const routes=moving(p)&&(d.single||!p.hidden?.includes('transit'))?d.legs.filter(l=>!l.connecting&&d.runs.get(l.id)?.length)
    .map(l=>l.branch?{...l.r,id:l.id,loop:false,frequency:l.branch.frequency||l.r.frequency,stops:l.stops}:l.r):[]
  const key=p.id+(d.single?':'+d.routes[0]?.id:'')
  if(key!==project)snow.clear()
  const old=new Map((project===key?slots:[]).map(s=>[s.route.id,s]))
  project=key
  slots=routes.map((route,i)=>{
    const prev=old.get(route.id),index=Math.max(0,p.routes.findIndex(r=>r.id===route.id))
    const stops=route.stops.flatMap(id=>{const at=d.stops.get(id);return at&&!at.bend?[{id,at:{x:at.x,y:at.y}}]:[]})
    if(prev)return {...prev,route,index,stops,due:prev.departure!==undefined?prev.departure+interval(route):prev.due}
    return {route,index,stops,turns:0,due:clock+2+i*1.6}
  })
  drawSnow()
  if(!slots.length)return
  if(!old.size){
    depart(slots[0],.23)
    const second=slots.find(s=>bus(s.route.mode)!==bus(slots[0].route.mode))||slots[1]
    if(second)depart(second,.56)
  }else for(const s of slots)if(s.ride)depart(s)
  paint()
  frame=requestAnimationFrame(tick)
}
