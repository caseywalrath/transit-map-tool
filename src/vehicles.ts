import type {Drawing} from './geometry.ts'
import {clamp,type Project,type Route} from './model.ts'

const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
export const moving=(p:Project)=>p.vehicles??!motion.matches
const bus=(mode:string)=>mode==='Bus'||mode==='BRT'
// Miniatures share glass, tires and outlines. Their silhouettes stay readable at map scale.
export function sprite(mode:string,color:string){
  const body=(d:string)=>`<path d="${d}" stroke="#15213b" stroke-opacity=".24" stroke-width="3.6"/><path d="${d}" stroke="white" stroke-width="1.8"/>`
  const glass=(xs:number[],w=4.4,y=-4.6,h=5)=>xs.map(x=>`<rect x="${x}" y="${y}" rx="1" width="${w}" height="${h}" fill="#182b48"/><path d="M${x+.9} ${y+1.2}h${w*.4}" stroke="#afdeff" stroke-width=".9"/>`).join('')
  const wheels=(xs:number[],r:number)=>xs.map(x=>`<circle cx="${x}" cy="5.5" r="${r}" fill="#1c2941" stroke="white" stroke-width="1.1"/>`).join('')
  const light=(x:number)=>`<circle cx="${x}" cy="2.6" r="1.25" fill="#fff6ad"/>`
  const joint='<path d="M-3 -6V5M-.6 -6V5" stroke="#243047" stroke-width="1.6"/>'
  const wire=(d:string)=>`<path d="${d}" fill="none" stroke="white" stroke-width="3.4"/><path d="${d}" fill="none" stroke="#273650" stroke-width="1.6"/>`
  let shape:string
  switch(mode){
    case 'Bus':
      shape=body('M-10 -7H8Q12 -7 12 -2V4Q12 6 10 6H-11Q-13 6 -13 4V-4Q-13 -7 -10 -7Z')+
        glass([-10.5,-4.5,3],4.8)+wheels([-8,7],3)+light(10)
      break
    case 'BRT':
      shape=body('M-15 -6H10Q15 -6 17 1V4Q17 6 14 6H-15Q-17 6 -17 4V-4Q-17 -6 -15 -6Z')+
        glass([-15,-10,1,6],3.8,-4,4.6)+joint+'<path d="M11 -4Q14 -4 15 1H11Z" fill="#182b48"/>'+
        wheels([-12,3,12],2.8)+light(15)
      break
    case 'Light rail':
      shape=wire('M-8 -6L-2 -11H5L0 -6')+body('M-13 -6H10L15 1V4L12 6H-14L-16 3V-3Z')+
        glass([-14,-9,1,6],3.8,-4.2,5)+joint+'<path d="M10 -4L13.6 1H10Z" fill="#182b48"/>'+
        wheels([-11,8],2)+light(13)
      break
    case 'Subway':
      shape=body('M-11 -8H10Q14 -8 14 -4V4L11 6H-11L-14 4V-5Q-14 -8 -11 -8Z')+
        '<path d="M-12 2H12" stroke="white" stroke-width="1.8"/><rect x="6" y="-6.5" width="6" height="1.7" rx=".7" fill="#ffdc72"/>'+
        glass([-11,-5,1,7],4.2,-4,4.8)+wheels([-9,9],1.9)
      break
    case 'Tram':
      shape=wire('M-1 -6L-9 -12M-11 -12H-7')+body('M-11 -6Q0 -11 11 -6L10 4L8 6H-9L-10 4Z')+
        glass([-8.6,-4.1,.4,5],3.4,-4.9,6)+wheels([-6,6],2.3)+light(8)
      break
    case 'Rail':
      shape=body('M-14 -4Q-14 -7 -10 -7H4Q10 -7 17 2Q19 6 13 6H-11Q-14 6 -14 3Z')+
        glass([-11,-5.5,0],4,-4.8,4.7)+'<path d="M6 -5Q10 -5 14 .8H7Z" fill="#182b48"/><path d="M-11 2H9" stroke="white" stroke-width="1.3"/>'+
        wheels([-10,-6,7,11],1.9)+light(15)
      break
    case 'Ferry':
      shape=body('M-15 0H-10V-6H-4V-10H0V-6H6L10 0H15L10 7H-10Z')+
        glass([-8,-3,2],3.6,-4,3.4)+'<path d="M-11 2H11" stroke="white" stroke-width="1.6"/><path d="M-13 8q3 -3 6 0t6 0t6 0t6 0" fill="none" stroke="#68c9ed" stroke-width="2"/>'
      break
    default:
      shape=body('M-9 0A9 9 0 1 1 9 0A9 9 0 1 1 -9 0')+'<path d="M-2 -4L3 0L-2 4" stroke="white" fill="none" stroke-width="2.5"/>'
  }
  return `<g fill="${color}" stroke-linecap="round" stroke-linejoin="round">${shape}</g>`
}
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
      const size=clamp(1/zoom,.6,1.9)
      const ang=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI+(r.reverse?180:0)
      r.node.setAttribute('transform',`translate(${q.x} ${q.y}) rotate(${ang}) scale(${size} ${Math.cos(ang*Math.PI/180)<0?-size:size})`)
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
