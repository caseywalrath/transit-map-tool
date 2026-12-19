import type {Drawing} from './geometry.ts'
import {clamp,type Project,type Route} from './model.ts'

const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
export const moving=(p:Project)=>p.vehicles??!motion.matches
const bus=(mode:string)=>mode==='Bus'||mode==='BRT'
const R=5.8
const movingDisc=(_mode:string,color:string)=>`<circle r="${R+1.4}" fill="#15213b" fill-opacity=".2"/><circle r="${R}" fill="${color}" stroke="white" stroke-width="1.4"/>`
export const sprite=(mode:string,color:string)=>`<g stroke-linecap="round">${movingDisc(mode,color)}</g>`
// Map markers are slightly larger than list markers.
const VEHICLE=1.2
type Ride={start:number,reverse:boolean,part:{path:SVGPathElement,len:number}[],distance:number,node:SVGGElement}
type Slot={route:Route,due:number,departure?:number,turns:number,ride?:Ride}
let slots:Slot[]=[],project='',last=0,clock=0,frame=0,zoom=1
let host:SVGGElement,colors:Map<string,string>
// A loop keeps circulating in one direction; other routes alternate.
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
  s.ride={start:prior?.start??clock-progress*duration(distance),reverse:prior?.reverse??(!s.route.loop&&!!(s.turns%2)),part,distance,node}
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
      const q=path.getPointAtLength(x)
      const size=clamp(1/zoom,.6,1.9)*VEHICLE
      r.node.setAttribute('transform',`translate(${q.x} ${q.y}) scale(${size})`)
      r.node.setAttribute('opacity',String(Math.min(1,u*18,(1-u)*18)))
      break
    }
  }
  if(count<8){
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
