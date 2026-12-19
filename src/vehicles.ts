import type {Drawing} from './geometry.ts'
import {clamp,type Project,type Route,type XY} from './model.ts'
import {mix,themeFor,type Bespoke,type MapTheme} from './styles.ts'

const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
export const moving=(p:Project)=>p.vehicles??!motion.matches
const bus=(mode:string)=>mode==='Bus'||mode==='BRT'
const R=5.8
const movingDisc=(_mode:string,color:string)=>`<circle r="${R+1.4}" fill="#15213b" fill-opacity=".2"/><circle r="${R}" fill="${color}" stroke="white" stroke-width="1.4"/>`
export const sprite=(mode:string,color:string)=>`<g stroke-linecap="round">${movingDisc(mode,color)}</g>`
// Map markers are slightly larger than list markers.
const VEHICLE=1.2
type Kind=NonNullable<Bespoke['vehicle']>|'dot'
// Themed vehicles carry more detail than a dot, so they are drawn larger.
const GROW:Partial<Record<Kind,number>>={pieces:1,rider:1.5,ring:1.4,pixel:1.5,train:1.5,pencil:1.4,sled:1.5,bat:1.6,petals:1.4,shapes:1.1}
// Train-car spaces along a track part, as distances along it, and the layers that draw the pieces set in them.
type Part={path:SVGPathElement,len:number,trail?:SVGPathElement[],cars?:[number,number][],laid?:SVGPathElement[],drop?:SVGPathElement[]}
type Ride={start:number,reverse:boolean,part:Part[],distance:number,node:SVGGElement,head:SVGGElement,frames:SVGGElement[],puffs:SVGCircleElement[],label?:SVGTextElement,laid?:string}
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

// Strokes drawn over a copy of each track: [width factor, color, opacity, dotted].
function trails(color:string):[number,string,number,boolean][]{
  switch(kind){
    case 'pulse':return [[3,color,.32,false],[1.4,mix(color,'#ffffff',.45),.7,false],[.5,'#ffffff',1,false]]
    case 'rider':return [[.5,theme.ink,.75,true]]
    case 'signal':return [[2.6,color,.28,false],[1,mix(color,'#ffffff',.5),.8,false]]
    case 'ring':{const gold=theme.bespoke?.gold||'#d4af37';return [[1.8,gold,.16,false],[.6,gold,.55,false]]}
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
    case 'rider':return [`<g transform="translate(0 -4)"><g fill="${ink}"><ellipse rx="6" ry="3"/><path d="M5 -1L8.6 -5.6L10.2 -4.6L7.6 .2Z"/><circle cx="-.4" cy="-5.2" r="1.7"/><path d="M-1.8 -3.6H.9L.7 -1.4H-1.6Z"/></g><g stroke="${ink}" stroke-width="1.1" stroke-linecap="round" fill="none"><path d="M-4.4 2L-5.4 6.2M-2.4 2L-1.9 6.2M3 2L2 6.2M4.8 2L6 6.2M-6 -.6Q-8.6 .2 -9 2.6"/><path d="M1 -9V-3"/></g><path d="M1 -9L4.4 -8L1 -7Z" fill="${accent}"/></g>`]
    case 'ring':{
      // A gold ring with a dark rim so it holds on white paper, a highlight on its upper edge,
      // a shadowed inner edge, a soft halo and a glint that flashes now and then.
      const shine='#fff6cf'
      return [`<circle class="halo" r="10" fill="${gold}" fill-opacity=".18"/><g class="band" fill="none" stroke-linecap="round">`+
        `<ellipse rx="6" ry="4.2" stroke="${ink}" stroke-width="3.6" stroke-opacity=".55"/><ellipse rx="6" ry="4.2" stroke="${gold}" stroke-width="2.6"/>`+
        `<path d="M-4.6 -2.7A6 4.2 0 0 1 2.4 -3.85" stroke="${shine}" stroke-width=".9"/><path d="M-4.7 .9A4.7 2.9 0 0 0 4.7 .9" stroke="#8a6a12" stroke-width=".6"/></g>`+
        `<path class="glint" d="M0 -3L.7 -.7L3 0L.7 .7L0 3L-.7 .7L-3 0L-.7 -.7Z" fill="#ffffff" transform="translate(-4 -3.6)" opacity="0"/>`]
    }
    case 'pixel':{
      const body=`<rect x="-8" y="-6" width="14" height="8" fill="${color}"/><rect x="2" y="-9" width="4" height="3" fill="${color}"/><rect x="-6" y="-4" width="3" height="3" fill="#fcfcfc"/><rect x="-1" y="-4" width="3" height="3" fill="#fcfcfc"/><rect x="6" y="-3" width="3" height="5" fill="#bcbcbc"/>`
      const wheel=(x:number)=>`<rect x="${x}" y="2" width="3" height="3" fill="#fcfcfc"/>`
      return [`<g shape-rendering="crispEdges">${body}${wheel(-7)}${wheel(-1)}${wheel(4)}<rect x="3" y="-13" width="2" height="2" fill="#bcbcbc"/></g>`,
        `<g shape-rendering="crispEdges">${body}${wheel(-6)}${wheel(0)}${wheel(5)}<rect x="1" y="-16" width="3" height="3" fill="#bcbcbc"/></g>`]
    }
    case 'dimension':return [`<g stroke="#ffffff" stroke-width="1.2" fill="none"><path d="M0 -9V9"/><path d="M-5 -3L0 0L-5 3"/></g>`]
    case 'train':return [`<g fill="${gold}" stroke="${theme.paper}" stroke-width=".6"><rect x="-8" y="-3.6" width="12" height="7.2" rx="1.6"/><path d="M4 -3.6Q9.5 -3 9.5 0Q9.5 3 4 3.6Z"/><rect x="-6" y="-6.6" width="2.6" height="3.2"/><rect x="-2" y="-2" width="3" height="2" fill="${theme.paper}"/></g>`]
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
  const part:Part[]=[...document.querySelectorAll<SVGPathElement>(`#art [data-kind="route"][data-id="${id}"] path.track`)]
    .map(path=>({path,len:path.getTotalLength()})).filter(x=>x.len>0)
  const distance=part.reduce((sum,p)=>sum+p.len,0)
  if(!distance){s.due=clock+3;s.ride=undefined;return}
  const node=document.createElementNS(SVG,'g') as SVGGElement
  const color=colors.get(id)!,width=Number(part[0].path.getAttribute('stroke-width'))||6
  const strokes=trails(color)
  node.innerHTML=part.map(({path})=>strokes.map(([w,c,o,dots])=>`<path d="${path.getAttribute('d')}" fill="none" stroke="${c}" stroke-width="${dots?Math.max(1.6,w*width):w*width}" stroke-opacity="${o}" stroke-linecap="round" stroke-dasharray="0 1000000"/>`).join('')).join('')+
    (kind==='train'?'<circle fill="#f3e6c4"/><circle fill="#f3e6c4"/><circle fill="#f3e6c4"/>':'')+
    `<g class="vehicleHead">${heads(s,color,width).map((h,i)=>`<g class="frame"${i?' visibility="hidden"':''}>${h}</g>`).join('')}</g>`+
    (kind==='dimension'?`<text font-size="9" fill="#ffffff" text-anchor="middle" font-family="'Share Tech Mono',monospace"></text>`:'')
  const paths=[...node.querySelectorAll<SVGPathElement>(':scope > path')]
  part.forEach((p,i)=>{p.trail=paths.slice(i*strokes.length,(i+1)*strokes.length)})
  if(kind==='pieces')layPieces(node,part,color,width)
  const head=node.querySelector<SVGGElement>('.vehicleHead')!
  node.dataset.vehicle=id;node.dataset.mode=s.route.mode
  node.setAttribute('opacity','0');host.appendChild(node)
  const prior=s.ride
  s.ride={start:prior?.start??clock-progress*duration(distance),reverse:prior?.reverse??(!s.route.loop&&!!(s.turns%2)),part,distance,node,head,
    frames:[...head.querySelectorAll<SVGGElement>('.frame')],puffs:[...node.querySelectorAll<SVGCircleElement>(':scope > circle')],label:node.querySelector('text')??undefined}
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
      node.insertBefore(g,node.querySelector('.vehicleHead'))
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
  let count=0
  const size=clamp(1/zoom,.6,1.9)*VEHICLE*(GROW[kind]||1)
  for(const s of slots){
    const r=s.ride
    if(!r)continue
    const u=(clock-r.start)/duration(r.distance)
    if(u>=1){r.node.remove();s.ride=undefined;continue}
    count++
    let x=(r.reverse?1-u:u)*r.distance
    // 8-bit sprites hop from square to square instead of gliding.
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
      case 'rider':reveal(r,r.reverse?x+8:x-90,r.reverse?x+90:x-8,7);r.head.setAttribute('transform',at+flip);break
      case 'ring':{
        // The ring turns slowly as it travels, trailing a short wake of gold light.
        const tail=clamp(r.distance*.1,30,90),turn=clock*1.6+s.index
        reveal(r,0,0,0,x,[tail,tail*.55])
        r.head.setAttribute('transform',at)
        r.head.querySelector('.band')?.setAttribute('transform',`scale(${(.3+.7*Math.abs(Math.cos(turn))).toFixed(3)} 1)`)
        r.head.querySelector('.halo')?.setAttribute('fill-opacity',(.14+.08*Math.sin(clock*2.4+s.index)).toFixed(3))
        r.head.querySelector('.glint')?.setAttribute('opacity',(Math.max(0,Math.sin(clock*2.2+s.index*1.7))**12).toFixed(3))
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
      case 'train':
        r.head.setAttribute('transform',`${at} rotate(${angle})`)
        // Steam puffs drift back along the line, growing and fading.
        r.puffs.forEach((puff,i)=>{
          const phase=(clock*1.4+i/3)%1,back=(6+phase*30)*size
          const p=locate(r,clamp(r.reverse?x+back:x-back,0,r.distance))
          puff.setAttribute('cx',String(p.x));puff.setAttribute('cy',String(p.y-(6+phase*9)*size))
          puff.setAttribute('r',String((1.6+phase*3.4)*size));puff.setAttribute('fill-opacity',String(.7*(1-phase)))
        })
        break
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
  }
  if(kind==='signal')drawSparks()
  if(kind==='sled'&&[...snow.values()].some(c=>clock-c.time>MELT)){
    for(const [id,c] of snow)if(clock-c.time>MELT)snow.delete(id)
    drawSnow()
  }
  if(count<8){
    const next=slots.filter(s=>!s.ride&&s.due<=clock).sort((a,b)=>a.due-b.due)[0]
    if(next)depart(next)
  }
}
// Each spark is a ring of short rays and a flash, spreading and fading over half a second.
function drawSparks(){
  sparks=sparks.filter(k=>clock-k.time<.5)
  let g=host.querySelector<SVGGElement>('.sparks')
  if(!sparks.length){g?.remove();return}
  if(!g){g=document.createElementNS(SVG,'g') as SVGGElement;g.setAttribute('class','sparks');host.appendChild(g)}
  const size=clamp(1/zoom,.6,1.9)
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
  const size=clamp(1/zoom,.6,1.9)
  g.innerHTML=[...snow.values()].map(({at})=>`<path transform="translate(${at.x} ${at.y-6.5*size}) scale(${size})" d="M-8.5 0Q-8 -5 -3 -5.6Q0 -8 3.5 -5.6Q8.4 -5 8.5 0Q6 1.6 3.5 .4Q2 2.4 0 .8Q-2.6 2.2 -4 .3Q-6.4 1.6 -8.5 0Z" fill="#ffffff" stroke="#b9d4ea" stroke-width=".7"/>`).join('')
  host.prepend(g)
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
  const routes=moving(p)&&(d.single||!p.hidden?.includes('transit'))?d.routes.filter(r=>d.runs.get(r.id)?.length):[]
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
  last=performance.now()-33;tick(performance.now())
}
