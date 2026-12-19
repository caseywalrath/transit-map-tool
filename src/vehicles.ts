import type {Drawing} from './geometry.ts'
import {clamp,type Project,type Route} from './model.ts'

const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
export const moving=(p:Project)=>p.vehicles??!motion.matches
const bus=(mode:string)=>mode==='Bus'||mode==='BRT'
// Vehicles are signage roundels: an upright disc with a front-view pictogram, plus a pointer that turns with the heading.
const R=5.8,W='white'
const pictograms:Record<string,(c:string)=>string>={
  Bus:c=>`<rect x="-2.7" y="-3.3" width="5.4" height="5.3" rx="1.1" fill="${W}"/><rect x="-1.95" y="-2.5" width="3.9" height="2.1" rx=".5" fill="${c}"/><circle cx="-1.45" cy=".9" r=".42" fill="${c}"/><circle cx="1.45" cy=".9" r=".42" fill="${c}"/><rect x="-2.4" y="1.9" width="1.1" height="1.3" rx=".4" fill="${W}"/><rect x="1.3" y="1.9" width="1.1" height="1.3" rx=".4" fill="${W}"/>`,
  BRT:c=>pictograms.Bus(c)+`<path d="M-4 -.6L-4.5 3M4 -.6L4.5 3" stroke="${W}" stroke-width=".75"/>`,
  Tram:c=>`<path d="M-1.5 -4.6H1.5M0 -4.6V-2.6" stroke="${W}" stroke-width=".75"/><rect x="-2.5" y="-2.7" width="5" height="4.9" rx="1.5" fill="${W}"/><rect x="-1.8" y="-1.9" width="3.6" height="1.9" rx=".5" fill="${c}"/><circle cx="0" cy="1.1" r=".42" fill="${c}"/><path d="M-1.9 2.4L-2.6 3.5M1.9 2.4L2.6 3.5" stroke="${W}" stroke-width=".75"/>`,
  'Light rail':c=>`<path d="M0 -2.8L-1.3 -3.9L0 -5L1.3 -3.9Z" fill="none" stroke="${W}" stroke-width=".7"/><path d="M-1.9 -2.8H1.9L2.8 2.3Q2.8 2.7 2.4 2.7H-2.4Q-2.8 2.7 -2.8 2.3Z" fill="${W}"/><path d="M-1.4 -2H1.4L1.9 .2H-1.9Z" fill="${c}"/><circle cx="-1.5" cy="1.35" r=".38" fill="${c}"/><circle cx="1.5" cy="1.35" r=".38" fill="${c}"/>`,
  Subway:c=>`<path d="M-4 3.4V-.2A4 4 0 0 1 4 -.2V3.4" fill="none" stroke="${W}" stroke-width=".8"/><rect x="-2.2" y="-1.6" width="4.4" height="4" rx=".9" fill="${W}"/><rect x="-1.5" y="-.9" width="3" height="1.4" rx=".35" fill="${c}"/><circle cx="-1.1" cy="1.5" r=".35" fill="${c}"/><circle cx="1.1" cy="1.5" r=".35" fill="${c}"/>`,
  Rail:c=>`<path d="M-2.7 2.1V-1Q-2.7 -3.5 0 -3.5Q2.7 -3.5 2.7 -1V2.1Z" fill="${W}"/><path d="M-1.8 -.7Q-1.6 -2.6 0 -2.6Q1.6 -2.6 1.8 -.7Z" fill="${c}"/><circle cx="-1.4" cy="1" r=".4" fill="${c}"/><circle cx="1.4" cy="1" r=".4" fill="${c}"/><path d="M-1.5 2.7L-2.6 4.2M1.5 2.7L2.6 4.2M-2 3.5H2" stroke="${W}" stroke-width=".7"/>`,
  Ferry:()=>`<rect x="-.5" y="-3.4" width="1.2" height="1.6" fill="${W}"/><rect x="-2.1" y="-1.9" width="3.8" height="2" rx=".3" fill="${W}"/><path d="M-4 .4H4L2.7 2.4H-2.7Z" fill="${W}"/><path d="M-3.6 3.8q.9 -.8 1.8 0t1.8 0t1.8 0t1.8 0" fill="none" stroke="${W}" stroke-width=".7"/>`,
  Other:()=>`<circle r="1.7" fill="${W}"/>`,
}
// The disc alone, centred on 0,0 within a radius of 7.2. Also used for list and editor icons.
export const disc=(mode:string,color:string)=>`<circle r="${R+1.4}" fill="#15213b" fill-opacity=".2"/><circle r="${R}" fill="${color}" stroke="white" stroke-width="1.4"/>${(pictograms[mode]||pictograms.Other)(color)}`
const pointer=(color:string)=>`<path d="M${R+1.1} -2.5L${R+4.3} 0L${R+1.1} 2.5Z" fill="${color}" stroke="white" stroke-width="1" stroke-linejoin="round"/>`
export const sprite=(mode:string,color:string)=>`<g class="heading">${pointer(color)}</g><g stroke-linecap="round">${disc(mode,color)}</g>`
// Map vehicles draw a little larger than list icons so the pictogram reads.
const VEHICLE=1.2
type Ride={start:number,reverse:boolean,part:{path:SVGPathElement,len:number}[],distance:number,node:SVGGElement}
type Slot={route:Route,due:number,departure?:number,turns:number,ride?:Ride}
let slots:Slot[]=[],project='',last=0,clock=0,frame=0,zoom=1
let host:SVGGElement,colors:Map<string,string>
const interval=(route:Route)=>Math.max(1,Number(route.frequency)||10)*2
function depart(s:Slot,progress=0){
  const id=s.route.id
  const part=[...document.querySelectorAll<SVGPathElement>(`#art [data-kind="route"][data-id="${id}"] path`)]
    .map(path=>({path,len:path.getTotalLength()})).filter(x=>x.len>0)
  const distance=part.reduce((sum,p)=>sum+p.len,0)
  if(!distance){s.due=clock+3;s.ride=undefined;return}
  const node=document.createElementNS('http://www.w3.org/2000/svg','g')
  node.innerHTML=sprite(s.route.mode,colors.get(id)!)
  node.dataset.vehicle=id;node.dataset.mode=s.route.mode
  node.setAttribute('opacity','0');host.appendChild(node)
  const prior=s.ride
  s.ride={start:prior?.start??clock-progress*duration(distance),reverse:prior?.reverse??!!(s.turns%2),part,distance,node}
  if(!prior){
    s.turns++
    s.departure=s.ride.start;s.due=s.departure+interval(s.route)
  }
}
const duration=(distance:number)=>clamp(distance/70,4,16)
function tick(now:number){
  frame=requestAnimationFrame(tick)
  if(now-last<31)return
  clock+=Math.min(.1,(now-last)/1000);last=now
  let count=0
  for(const s of slots){
    const r=s.ride
    if(!r)continue
    const u=(clock-r.start)/duration(r.distance)
    if(u>=1){r.node.remove();s.ride=undefined;continue}
    count++
    let x=(r.reverse?1-u:u)*r.distance
    for(const {path,len} of r.part){
      if(x>len){x-=len;continue}
      const q=path.getPointAtLength(x),a=path.getPointAtLength(x-4),b=path.getPointAtLength(x+4)
      const size=clamp(1/zoom,.6,1.9)*VEHICLE
      const ang=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI+(r.reverse?180:0)
      r.node.setAttribute('transform',`translate(${q.x} ${q.y}) scale(${size})`)
      r.node.firstElementChild!.setAttribute('transform',`rotate(${ang})`)
      r.node.setAttribute('opacity',String(Math.min(1,u*18,(1-u)*18)))
      break
    }
  }
  if(count<3){
    const next=slots.filter(s=>!s.ride&&s.due<=clock).sort((a,b)=>a.due-b.due)[0]
    if(next)depart(next)
  }
}
// Redraws replace SVG paths. Rebind the active rides without restarting their clocks.
export function traffic(p:Project,d:Drawing,scale:number){
  cancelAnimationFrame(frame)
  host=document.querySelector<SVGGElement>('#vehicles')!
  colors=d.colors;zoom=scale
  const routes=moving(p)&&(d.single||!p.hidden?.includes('transit'))?d.routes.filter(r=>d.runs.get(r.id)?.length):[]
  const key=p.id+(d.single?':'+d.routes[0]?.id:'')
  const old=new Map((project===key?slots:[]).map(s=>[s.route.id,s]))
  project=key
  slots=routes.map((route,i)=>{
    const prev=old.get(route.id)
    if(prev)return {...prev,route,due:prev.departure!==undefined?prev.departure+interval(route):prev.due}
    return {route,turns:0,due:clock+2+i*1.6}
  })
  if(!slots.length)return
  if(!old.size){
    depart(slots[0],.23)
    const second=slots.find(s=>bus(s.route.mode)!==bus(slots[0].route.mode))||slots[1]
    if(second)depart(second,.56)
  }else for(const s of slots)if(s.ride)depart(s)
  last=performance.now()-33;tick(performance.now())
}
