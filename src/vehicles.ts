import type {Drawing} from './geometry.ts'
import {clamp,type Project,type Route} from './model.ts'
import {mix,themeFor} from './styles.ts'

const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
export const moving=(p:Project)=>p.vehicles??!motion.matches
const bus=(mode:string)=>mode==='Bus'||mode==='BRT'
const R=5.8
const movingDisc=(_mode:string,color:string)=>`<circle r="${R+1.4}" fill="#15213b" fill-opacity=".2"/><circle r="${R}" fill="${color}" stroke="white" stroke-width="1.4"/>`
export const sprite=(mode:string,color:string)=>`<g stroke-linecap="round">${movingDisc(mode,color)}</g>`
// Map markers are slightly larger than list markers.
const VEHICLE=1.2
type Part={path:SVGPathElement,len:number,trail?:SVGPathElement[]}
type Ride={start:number,reverse:boolean,part:Part[],distance:number,node:SVGGElement,head?:SVGGElement}
type Slot={route:Route,due:number,departure?:number,turns:number,ride?:Ride}
let slots:Slot[]=[],project='',last=0,clock=0,frame=0,zoom=1
let host:SVGGElement,colors:Map<string,string>,pulses=false
// A loop keeps circulating in one direction; other routes alternate.
// Pulses come round more often than vehicles, as they run faster.
const interval=(route:Route)=>Math.max(1,Number(route.frequency)||10)*(pulses?.8:2)
function depart(s:Slot,progress=0){
  const id=s.route.id
  const part:Part[]=[...document.querySelectorAll<SVGPathElement>(`#art [data-kind="route"][data-id="${id}"] path.track`)]
    .map(path=>({path,len:path.getTotalLength()})).filter(x=>x.len>0)
  const distance=part.reduce((sum,p)=>sum+p.len,0)
  if(!distance){s.due=clock+3;s.ride=undefined;return}
  const node=document.createElementNS('http://www.w3.org/2000/svg','g')
  const color=colors.get(id)!
  let head:SVGGElement|undefined
  if(pulses){
    // A light pulse: a fading streak drawn over a copy of each track, with a bright head.
    const width=Number(part[0].path.getAttribute('stroke-width'))||6
    const streaks:[number,string,number][]=[[width*3,color,.32],[width*1.4,mix(color,'#ffffff',.45),.7],[width*.5,'#ffffff',1]]
    node.innerHTML=part.map(({path})=>streaks.map(([w,c,o])=>`<path d="${path.getAttribute('d')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}" stroke-linecap="round"/>`).join('')).join('')+
      `<g class="pulseHead"><circle r="${width*3.4}" fill="${color}" fill-opacity=".22"/><circle r="${width*1.9}" fill="${color}" fill-opacity=".45"/><circle r="${width*1.1}" fill="${mix(color,'#ffffff',.55)}"/><circle r="${width*.6}" fill="#ffffff"/></g>`
    const paths=[...node.querySelectorAll('path')]
    part.forEach((p,i)=>{p.trail=paths.slice(i*3,i*3+3)})
    head=node.querySelector<SVGGElement>('.pulseHead')!
  }else node.innerHTML=sprite(s.route.mode,color)
  node.dataset.vehicle=id;node.dataset.mode=s.route.mode
  node.setAttribute('opacity','0');host.appendChild(node)
  const prior=s.ride
  s.ride={start:prior?.start??clock-progress*duration(distance),reverse:prior?.reverse??(!s.route.loop&&!!(s.turns%2)),part,distance,node,head}
  if(!prior){
    s.turns++
    s.departure=s.ride.start;s.due=s.departure+interval(s.route)
  }
}
// Light pulses move about three times as fast as vehicles.
const duration=(distance:number)=>pulses?clamp(distance/220,1.6,6):clamp(distance/70,4,16)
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
    r.node.setAttribute('opacity',String(Math.min(1,u*18,(1-u)*18)))
    if(r.head){
      // Each streak covers the stretch just behind the head, in the direction of travel.
      const tail=clamp(r.distance*.14,40,150),lengths=[tail,tail*.6,tail*.28]
      let start=0
      for(const p of r.part){
        const local=x-start
        p.trail!.forEach((path,i)=>{
          const l=lengths[i]
          path.setAttribute('stroke-dasharray',`${l} 1000000`)
          path.setAttribute('stroke-dashoffset',String(r.reverse?-local:l-local))
        })
        if(local>=0&&local<=p.len){const q=p.path.getPointAtLength(local);r.head.setAttribute('transform',`translate(${q.x} ${q.y})`)}
        start+=p.len
      }
      continue
    }
    for(const {path,len} of r.part){
      if(x>len){x-=len;continue}
      const q=path.getPointAtLength(x)
      const size=clamp(1/zoom,.6,1.9)*VEHICLE
      r.node.setAttribute('transform',`translate(${q.x} ${q.y}) scale(${size})`)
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
  const pulsing=!!themeFor(p).bespoke?.pulse
  // A change of style restarts the rides, since pulses and vehicles draw differently.
  if(pulsing!==pulses){for(const s of slots)s.ride?.node.remove();slots=[];project=''}
  pulses=pulsing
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
