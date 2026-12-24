import {length,minus,plus,pt,scale,type XY} from './model.ts'
import type {Landmark} from './styles.ts'
import type {World} from './world.ts'
import type {Station} from './stations.ts'
import {side} from './neighborhoods.ts'

type Style=Landmark|'Beacon'|'Crane'|'Tower'
export type Place={kind:Style,name:string,at:XY,dir:XY,w:number,d:number}
const matches:[RegExp,Style][]=[
  [/\b(airport|airfield)\b/i,'Airport'],[/\b(stadium|arena|ballpark)\b/i,'Stadium'],
  [/\b(museum|gallery|city hall|capitol)\b/i,'Museum'],[/\blibrary\b/i,'Library'],
  [/\b(university|college|campus|academy)\b/i,'University'],[/\b(hospital|medical)\b/i,'Hospital'],
  [/\b(docks?|shipyard|freight)\b/i,'Crane'],[/\b(lighthouse|pier|marina)\b/i,'Beacon'],
  [/\b(mall|shopping)\b/i,'Shopping'],[/\bhotel\b/i,'Hotel']
]

// Claim these lots before ordinary frontage. A map symbol has first choice,
// then a named destination, then one signature per neighborhood type.
export function planLandmarks(world:World,stations:Map<string,Station>,claim:(at:XY,dir:XY,w:number,d:number)=>boolean){
  const places:Place[]=[]
  function place(kind:Style,name:string,origin:XY,dir:XY,explicit=false){
    if(!explicit&&places.some(p=>length(minus(p.at,origin))<(kind===p.kind?140:42)))return false
    const [width,depth]=kind==='Stadium'?[42,34]:kind==='Airport'?[32,26]:
      kind==='Beacon'||kind==='Star'?[12,12]:kind==='Crane'?[22,17]:[22,20]
    const stadium=kind==='Stadium'
    // Try smaller lots in the same block before moving to the next block.
    const step=stadium?4:6,limit=stadium?112:78
    const sizes=stadium?[1,.78,.62,.5]:[1,.78]
    for(let first=0;first<=limit;first+=48)for(const factor of sizes){
      const w=width*factor,d=depth*factor
      for(let r=first;r<first+48&&r<=limit;r+=step){
        const count=Math.max(1,Math.ceil(r*(stadium?1.6:.8)))
        for(let i=0;i<count;i++){
          const t=i*2*Math.PI/count
          const at=plus(origin,plus(scale(side(dir),r*Math.cos(t)),scale(dir,r*Math.sin(t))))
          const bearing=claim(at,dir,w+3,d+3)?dir:claim(at,side(dir),w+3,d+3)?side(dir):undefined
          if(!bearing)continue
          // A lot measures width along the street. The model faces across it.
          places.push({kind,name,at,dir:side(bearing),w,d})
          return true
        }
      }
    }
    return false
  }
  for(const s of world.symbols)place(s.kind,s.name||s.kind,s.at,pt(0,1),true)
  const list=[...stations.values()].sort((a,b)=>b.services.length-a.services.length)
  function near(s:Station,kind:Style,name:string){
    const {line,call}=s.services[0]
    const dir=line.heading(call.distance)
    return place(kind,name,s.at,length(dir)>.9?dir:pt(0,1))
  }
  for(const s of list){
    const kind=matches.find(([match])=>match.test(s.name))?.[1]
    if(kind)near(s,kind,s.name)
  }
  for(const [area,kind,title] of [['Downtown','Tower','Observation tower'],['Waterfront','Beacon','Lighthouse'],['Industrial','Crane','Cargo crane']] as const){
    if(!places.some(p=>p.kind===kind))list.some(s=>s.kind===area&&near(s,kind,s.name+' · '+title))
  }
  return places
}
