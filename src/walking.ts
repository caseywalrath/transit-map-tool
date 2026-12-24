import {length,minus,plus,pt,scale,type XY} from './model.ts'
import {side} from './neighborhoods.ts'
import type {Station,Service} from './stations.ts'
import type {Trip} from './traffic.ts'
import {track} from './world.ts'

export type Walk=Trip & {from?:Service,to?:Service}
type Surface='blocked'|'pavement'|'sidewalk'|'land'|'water'|'busway'
type Ground=(at:XY)=>Surface
type Step={at:XY,y:number}
type Link={station:string,kind:'street'|'transfer'|'entry',points:XY[],bridge?:{from:number,to:number}}
export const bridgeLevel=6.1

// Local coordinates are shared with the platform geometry. Start on the
// boarding strip and use the gap at the end of the shelter to reach the steps.
export function access(service:Service){
  const p=service.platform!
  const {line}=service
  const half=p.w/2,deck=line.level+.72
  const z=-p.d/2+.85
  const x=-half+(p.compact ? .53:1.05)
  const step=(x:number,z:number,y:number):Step=>({
    at:plus(p.at,plus(scale(side(p.dir),x),scale(p.dir,z))),y
  })
  const wait=step(x,z+1,deck),turn=step(x,z,deck)
  if(p.compact){
    // A lift at the island tip has a separate entrance underneath the deck.
    return [wait,turn,step(x,-p.d/2,0),step(x,-p.d/2-2,0)]
  }
  if(line.bus||line.ferry)return [wait,turn,step(half,z,deck),step(half+2.4,z,0)]
  return [wait,turn,step(half+.85,z,deck),step(half+.85,z+9.6,0),step(half+3.7,z+9.6,0)]
}

// Local shortest paths. An integer cost queue keeps the search bounded to a
// station's surroundings. Favor existing sidewalks and short crossings.
function pathsFrom(origin:XY,surface:Ground,overpass=false){
  const n=97,mid=48,spacing=1.5,center=mid*n+mid
  const point=(i:number)=>pt(origin.x+(i%n-mid)*spacing,origin.y+(Math.floor(i/n)-mid)*spacing)
  const costs=new Uint16Array(n*n).fill(65535)
  const previous=new Int32Array(n*n).fill(-1)
  const weights=new Int8Array(n*n).fill(-1)
  const pier=surface(origin)==='water'
  function weight(i:number){
    if(weights[i]!==-1)return weights[i]
    const kind=surface(point(i))
    if(kind==='busway')return weights[i]=overpass?17:0
    return weights[i]=kind==='blocked'?0:kind==='water'?(pier?15:0):kind==='sidewalk'?2:kind==='land'?5:13
  }
  const buckets:number[][]=[[center]]
  costs[center]=0
  const destinations:number[]=[]
  const largestCost=overpass?600:420
  for(let cost=0;cost<=largestCost;cost++){
    const bucket=buckets[cost]
    if(!bucket)continue
    for(const i of bucket){
      if(costs[i]!==cost||i<n||i>=n*(n-1)||i%n===0||i%n===n-1)continue
      if(!overpass&&weight(i)===2){
        const r=length(minus(point(i),origin))
        if(r>=39&&r<=60)destinations.push(i)
      }
      for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
        if(!dx&&!dy)continue
        const j=i+dx+dy*n,w=weight(j)
        if(!w||dx&&dy&&(!weight(i+dx)||!weight(i+dy*n)))continue
        const next=cost+(dx&&dy?Math.round(w*1.41):w)
        if(next>=costs[j]||next>largestCost)continue
        costs[j]=next
        previous[j]=i
        const queue=buckets[next]??=[]
        queue.push(j)
      }
    }
  }
  function trace(i:number){
    const points:XY[]=[]
    while(i!==-1){
      points.push(point(i))
      i=previous[i]
    }
    return points.reverse()
  }
  function to(at:XY){
    const v=scale(minus(at,origin),1/spacing)
    if(Math.abs(v.x)>mid-1||Math.abs(v.y)>mid-1)return
    const target=center+Math.round(v.x)+Math.round(v.y)*n
    let best=-1,gap=2
    for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
      const j=target+dx+n*dy
      const d=length(minus(point(j),at))
      if(costs[j]<=largestCost&&d<gap){best=j;gap=d}
    }
    if(best>=0)return [...trace(best),at]
  }
  const streets:XY[][]=[]
  for(const i of destinations){
    if(streets.some(s=>length(minus(s.at(-1)!,point(i)))<54))continue
    streets.push(trace(i))
    if(streets.length===2)break
  }
  return {to,streets}
}

export function footpaths(stations:Map<string,Station>,surface:Ground,seed:number){
  const links:Link[]=[],people:Walk[]=[]
  const coats=['#be554d','#24847d','#455579','#eb9a44','#67549b','#2379b3','#ae476d']
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  function walk(steps:Step[],reverse:boolean,from?:Service,to?:Service){
    const route=reverse?steps.slice().reverse():steps
    const path=track(route.map(s=>s.at))
    if(path.total<4)return
    const ramp=route.slice(1).flatMap(({at,y},i)=>{
      const prev=route[i],span=length(minus(at,prev.at))
      return span<.001?[]:[{from:prev.y,to:y}]
    })
    function height(d:number){
      const i=path.segments.findIndex(s=>s.to>=d)
      if(i<0)return route.at(-1)!.y
      const {from,to}=path.segments[i],level=ramp[i]
      return level.from+(level.to-level.from)*Math.max(0,(d-from)/(to-from))
    }
    people.push({path,height,from,to,oneWay:true,parked:!!from,offset:from?0:random()*path.total,speed:2.1+random()*.8,
      priority:5,color:coats[Math.floor(random()*coats.length)]})
  }
  for(const station of stations.values()){
    const doors=station.services.flatMap(service=>service.platform?[{service,door:access(service)}]:[])
    const site=station.site
    const entry=site&&plus(site.at,scale(side(site.dir),-site.w/2-1))
    const connected:typeof doors=[]
    const entrances:{door:Step[],service:Service,points:XY[],cost:number}[]=[]
    function connect(kind:Link['kind'],points:XY[]){
      const link:Link={station:station.id,kind,points}
      const steps=points.map(at=>({at,y:surface(at)==='water' ? .38:0}))
      const first=points.findIndex(at=>surface(at)==='busway')
      if(first!==-1){
        // Bridge only a short busway crossing. The lift shafts stand beyond
        // both curbs. Keep the deck below rail and above the tallest bus.
        const from=first-2,to=points.findLastIndex(at=>surface(at)==='busway')+2
        if(from<1||to>=points.length-1||to-from>18)return
        link.bridge={from,to}
        for(let i=from;i<=to;i++)steps[i].y=bridgeLevel
      }
      links.push(link)
      return steps
    }
    for(const {service,door} of doors){
      const end=door.at(-1)!.at
      if(surface(end)==='blocked'||surface(end)==='busway')continue
      const local=pathsFrom(end,surface)
      let elevated:ReturnType<typeof pathsFrom>|undefined
      const route=(at:XY)=>local.to(at)??(elevated??=pathsFrom(end,surface,true)).to(at)
      if(entry&&surface(entry)!=='blocked'&&surface(entry)!=='busway'){
        const points=route(entry)
        if(points)entrances.push({service,door,points,cost:points.length+(points.some(q=>surface(q)==='busway')?1000:0)})
      }
      for(const other of connected){
        const transfer=route(other.door.at(-1)!.at)
        const steps=transfer&&connect('transfer',transfer)
        if(!steps)continue
        const connection=[...door,...steps,...other.door.slice().reverse()]
        walk(connection,false,service,other.service)
        walk(connection,true,other.service,service)
        break
      }
      connected.unshift({service,door})
      for(const [j,points] of local.streets.entries()){
        const ground=connect('street',points)
        if(!ground)continue
        const steps=[...door,...ground]
        walk(steps,true,undefined,service)
        walk(steps,false,service)
      }
    }
    // Connect a shared hall from the closest accessible platform. One surface
    // connection avoids building a second bridge beside an existing transfer.
    for(const {service,door,points} of entrances.sort((a,b)=>a.cost-b.cost)){
      const steps=connect('entry',points)
      if(!steps)continue
      walk([...door,...steps],true,undefined,service)
      walk([...door,...steps],false,service)
      break
    }
  }
  // Keep both directions of a transfer together when sampling a large city.
  const cap=400
  const walkers=people.length<=cap?people:Array.from({length:cap/2},(_,i)=>{
    const first=2*Math.floor(i*people.length/cap)
    return [people[first],people[first+1]]
  }).flat()
  return {links,walkers}
}
