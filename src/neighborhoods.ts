import {length,mean,minus,plus,pt,scale,type XY} from './model.ts'
import {track,type World} from './world.ts'

// Dimensions in tabletop units. Spacing is measured along the parent street.
export const types={
  Downtown:{spacing:38,bend:0,front:14,depth:13,coverage:1,description:'Short blocks, stepped towers and roof terraces.'},
  'Mixed use':{spacing:49,bend:.04,front:15,depth:12,coverage:.94,description:'Mid-rise apartments with shopfronts and awnings.'},
  Residential:{spacing:60,bend:.16,front:12,depth:10,coverage:.86,description:'Tree-lined streets and paired townhouses.'},
  Suburban:{spacing:84,bend:.55,front:11,depth:9,coverage:.66,description:'Winding streets, detached homes and deep yards.'},
  Industrial:{spacing:88,bend:0,front:27,depth:19,coverage:.78,description:'Wide blocks, long sheds and loading bays.'},
  Waterfront:{spacing:61,bend:.22,front:17,depth:12,coverage:.75,description:'Low terraces and open space along the shore.'}
}
export type Kind=keyof typeof types
export type Area={key:string,name:string,at:XY,automatic:Kind,polygon?:XY[]}

export function areasOf(world:World){
  const stations=[...new Map(world.lines.flatMap(l=>l.calls.map(c=>[c.id,c] as const))).values()]
  const center=mean(stations.map(s=>s.at))
  const core=stations.filter(s=>s.hub).sort((a,b)=>length(minus(a.at,center))-length(minus(b.at,center)))[0]?.at??center
  const water=world.scenery.filter(f=>['River','Stream','Lake','Coast'].includes(f.kind)).map(f=>{
    const points=f.points
    const shore=track(f.kind==='Lake'||f.kind==='Coast'?[...points,points[0]]:points)
    return {shore,margin:Math.max(0,f.width/2)}
  })
  function classify(q:XY,hub:boolean,name:string):Kind{
    if(/\b(airport|docks|factory|freight|foundry|industrial|yard)\b/i.test(name))return 'Industrial'
    const radius=length(minus(q,core))
    if(radius<105)return 'Downtown'
    if(water.some(({shore,margin})=>shore.total&&length(minus(q,shore.at(shore.nearest(q))))<margin+42))return 'Waterfront'
    if(hub||radius<185)return 'Mixed use'
    return radius<320?'Residential':'Suburban'
  }
  const areas:Area[]=world.scenery.filter(f=>f.kind==='District'&&f.points.length>=3).map(f=>{
    const at=mean(f.points)
    return {key:'district:'+f.id,at,name:f.name,automatic:classify(at,false,f.name),polygon:f.points}
  })
  for(const s of stations)areas.push({key:'stop:'+s.id,name:s.name,at:s.at,automatic:classify(s.at,s.hub,s.name)})
  return areas
}

function contains(ring:XY[],q:XY){
  let inside=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[i],b=ring[j]
    if((a.y>q.y)!==(b.y>q.y)&&q.x<(b.x-a.x)*(q.y-a.y)/(b.y-a.y)+a.x)inside=!inside
  }
  return inside
}

// Drawn districts take precedence, then each station controls its nearest blocks.
export function zoning(areas:Area[],overrides:Map<string,Kind>){
  const districts=areas.filter(a=>a.polygon),stations=areas.filter(a=>!a.polygon)
  const cache=new Map<number,Kind>()
  return (q:XY):Kind=>{
    for(const area of districts)if(contains(area.polygon!,q))return overrides.get(area.key)??area.automatic
    const x=Math.round(q.x/6),y=Math.round(q.y/6),key=x+1024*y
    const saved=cache.get(key)
    if(saved)return saved
    let best=Infinity,nearest:Area|undefined
    for(const area of stations){
      const d=(area.at.x-x*6)**2+(area.at.y-y*6)**2
      if(d<best){nearest=area;best=d}
    }
    const kind=nearest&&best<150**2?overrides.get(nearest.key)??nearest.automatic:'Suburban'
    cache.set(key,kind)
    return kind
  }
}

type Role='corridor'|'collector'|'local'|'road'|'highway'|'landing'
export type Street={
  points:XY[],width:number,path:ReturnType<typeof track>,stations:number[],role:Role,
  mode?:string,crossings:number[],turnaround?:XY,stationAccess?:boolean
}

// Width is the paved carriageway. Sidewalks and the curb are additional on both sides.
export function streetStyle(street:Pick<Street,'role'|'mode'|'width'|'stationAccess'>,kind:Kind){
  const urban=kind==='Downtown'||kind==='Mixed use'
  const industrial=kind==='Industrial'
  const walk=kind==='Waterfront'?3:urban?2.3:industrial?1:1.5
  if(street.role==='highway')return {rank:'Highway',width:Math.max(12,street.width),walk:0}
  if(street.role==='road')return {rank:street.width>=10?'Boulevard':'Collector',width:street.width,walk}
  if(street.role==='landing')return {rank:'Pier access',width:5,walk:2}
  if(street.role==='local')return {rank:'Local',width:industrial?6:urban?5:4,walk}
  if(street.role==='collector'){
    if(kind==='Downtown'||street.stationAccess&&urban)return {rank:'Boulevard',width:11,walk}
    if(street.stationAccess)return {rank:'Collector',width:9,walk:Math.max(2,walk)}
    return {rank:'Collector',width:industrial?9:urban?8:6,walk}
  }
  const rapid=street.mode==='BRT'||street.mode==='Subway'
  if(urban||rapid||industrial)return {rank:'Boulevard',width:rapid?17:15,walk}
  return {rank:'Collector',width:street.mode==='Bus'?11:9,walk}
}

// Keep vertices at bends but split long corridors as their neighborhood changes.
export function streetSections(street:Street,kindAt:(q:XY)=>Kind){
  const sections:(ReturnType<typeof streetStyle>&{points:XY[]})[]=[]
  for(const span of street.path.segments){
    const size=span.to-span.from,count=Math.ceil(size/10)
    for(let i=0;i<count;i++){
      const a=plus(span.start,scale(span.dir,size*i/count))
      const b=plus(span.start,scale(span.dir,size*(i+1)/count))
      const style=streetStyle(street,kindAt(scale(plus(a,b),.5)))
      const last=sections.at(-1)
      if(last&&last.rank===style.rank&&last.width===style.width&&last.walk===style.walk)last.points.push(b)
      else sections.push({...style,points:[a,b]})
    }
  }
  return sections
}

export const side=(dir:XY)=>pt(dir.y,-dir.x)
export function streetPlan(world:World,kindAt:(q:XY)=>Kind,open:(q:XY)=>boolean,seed:number,roads:{points:XY[],width:number,highway?:boolean}[]){
  const streets:Street[]=[]
  const majorStops=world.lines.flatMap(line=>line.calls.filter(c=>c.hub||line.mode==='BRT'||line.mode==='Subway').map(c=>c.at))
  // Index samples along accepted streets. A growing street can end at a cross street
  // or stop short of a parallel road without comparing every pair of polylines.
  const bins=new Map<number,{street:Street,at:XY,dir:XY}[]>()
  const cell=(q:XY)=>Math.floor(q.x/24)+Math.floor(q.y/24)*1024
  function add(points:XY[],width:number,role:Role,stations:number[]=[],mode?:string){
    const path=track(points)
    if(!path.total)return
    const street:Street={points,width,path,stations,role,mode,crossings:[]}
    if(role==='collector')street.stationAccess=majorStops.some(q=>length(minus(q,points[0]))<10)
    streets.push(street)
    for(const s of path.segments){
      for(let d=0;d<s.to-s.from;d+=3){
        const at=plus(s.start,scale(s.dir,d)),key=cell(at)
        const bin=bins.get(key)??[]
        bin.push({street,at,dir:s.dir})
        bins.set(key,bin)
      }
    }
  }
  for(const line of world.lines){
    if(!line.ferry)add(line.points,line.bus?10:8,'corridor',line.calls.map(c=>c.distance),line.mode)
    else for(const stop of line.calls){
      const normal=side(line.heading(stop.distance))
      add([plus(stop.at,scale(normal,-45)),plus(stop.at,scale(normal,45))],5,'landing')
    }
  }
  for(const road of roads)add(road.points,Math.max(4,road.width),road.highway?'highway':'road')

  function grow(parent:Street,start:XY,dir:XY,local:boolean){
    const points=[start],angle=Math.atan2(dir.y,dir.x)
    const phase=seed%53+start.x*.035+start.y*.04
    let q=start
    for(let d=4;d<=(local?112:204);d+=4){
      const kind=kindAt(q)
      const heading=angle+types[kind].bend*Math.sin(d/25+phase)*Math.min(1,d/26)
      const headingVector=pt(Math.cos(heading),Math.sin(heading))
      const next=plus(q,scale(headingVector,4))
      if(!open(next))break
      let blocked=false,join:XY|undefined,best=Infinity
      const key=cell(next)
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
        const bin=bins.get(key+dx+dy*1024)
        if(!bin)continue
        for(const sample of bin){
          if(sample.street===parent&&d<25)continue
          const x=sample.at.x-next.x,y=sample.at.y-next.y
          const gap=x*x+y*y
          const dot=headingVector.x*sample.dir.x+headingVector.y*sample.dir.y
          if(gap<22**2&&Math.abs(dot)>.88)blocked=true
          // Complete a T junction if the street would otherwise end a few units short.
          if(gap>=best||gap>16**2)continue
          const across=Math.abs(x*headingVector.y-y*headingVector.x)
          const ahead=x*headingVector.x+y*headingVector.y
          if(gap<4**2||(Math.abs(dot)<.8&&across<1.6&&ahead>0)){
            if(!open(sample.at))continue
            if(gap>4**2&&[.25,.5,.75].some(t=>!open(pt(next.x+x*t,next.y+y*t))))continue
            best=gap
            join=sample.at
          }
        }
      }
      if(join){points.push(join);break}
      if(blocked)break
      points.push(next)
      q=next
    }
    return points
  }
  function crossStreet(street:Street,d:number,local:boolean){
    const q=street.path.at(d)
    if(!open(q))return
    const normal=side(street.path.heading(d))
    // Trace both halves before indexing either one so they can meet at the same junction.
    const left=grow(street,q,normal,local)
    const right=grow(street,q,scale(normal,-1),local)
    for(const half of [left,right]){
      if(length(minus(half.at(-1)!,q))<22)continue
      add(half,local?4:6,local?'local':'collector')
      if(!street.crossings.some(c=>Math.abs(c-d)<12))street.crossings.push(d)
    }
  }
  // Give stations first access to intersecting streets, then fill the gaps between stations.
  const trunks=streets.slice()
  for(const street of trunks)for(const distance of street.stations)crossStreet(street,distance,false)
  // Collectors grow off the actual alignments. A second pass fills their blocks with local streets.
  let first=0
  for(const local of [false,true]){
    const end=local?streets.length:trunks.length
    for(let i=first;i<end;i++){
      const street=streets[i],path=street.path
      let d=local?types[kindAt(path.at(0))].spacing:Math.min(35,path.total/2)
      while(d<path.total){
        crossStreet(street,d,local)
        d+=types[kindAt(path.at(d))].spacing
      }
    }
    first=end
  }
  // Decide after growth so a later connection cannot leave a turning bulb inside a junction.
  for(const street of streets){
    const tip=street.points.at(-1)!
    if(street.role!=='local'||kindAt(tip)!=='Suburban')continue
    const key=cell(tip)
    let clear=true
    for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++){
      if(!open(plus(tip,pt(7*x,7*y))))clear=false
      const bin=bins.get(key+x+y*1024)
      if(bin?.some(p=>p.street!==street&&length(minus(p.at,tip))<12))clear=false
    }
    if(clear)street.turnaround=tip
  }
  return streets
}
