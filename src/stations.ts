import {clamp,length,mean,minus,plus,scale,type XY} from './model.ts'
import {side,type Kind} from './neighborhoods.ts'
import type {World,Line} from './world.ts'

export type Service={line:Line,call:Line['calls'][number],platform?:Platform}
type Platform=Site & {compact:boolean,footprint:Site,center:number}
export type Site={at:XY,dir:XY,w:number,d:number}
export type Station={
  id:string,name:string,at:XY,kind:Kind,modes:string[],services:Service[],
  type:string,facility:'hall'|'parking'|'pier'|'plaza'|'shelter',site?:Site
}

function facility(kind:Kind,services:Service[],modes:string[]):Pick<Station,'type'|'facility'>{
  const transfer=services.length>1
  const rail=services.some(s=>!s.line.bus&&!s.line.ferry)
  const rapid=modes.includes('BRT')
  if(modes.includes('Ferry'))return {type:transfer?'Harbor interchange':'Ferry landing',facility:'pier'}
  if(kind==='Suburban'&&(rail||rapid||transfer))return {type:'Park & ride',facility:'parking'}
  if(transfer){
    if(kind==='Waterfront')return {type:'Waterfront interchange',facility:'plaza'}
    if(kind==='Industrial')return {type:'Industrial transfer station',facility:'hall'}
    return {type:kind==='Downtown'?'Downtown transit center':modes.length>1?'Intermodal station':'Transfer station',facility:'hall'}
  }
  if(rapid)return {type:'BRT station',facility:'plaza'}
  if(!rail)return {type:kind==='Suburban'?'Neighborhood bus stop':'Bus shelter',facility:'shelter'}
  if(modes.includes('Tram'))return {type:'Tram stop',facility:'shelter'}
  if(modes.includes('Subway'))return {type:'Metro station',facility:'hall'}
  if(kind==='Waterfront')return {type:'Promenade station',facility:'plaza'}
  return {type:'Elevated station',facility:kind==='Downtown'?'hall':'plaza'}
}

// A loop can visit a stop twice and several branches can serve the same route.
// Build one shared station, with at most one platform per serving route.
export function stationPlan(world:World,kindAt:(q:XY)=>Kind){
  const calls=new Map<string,Map<string,Service>>()
  for(const line of world.lines)for(const call of line.calls){
    const routes=calls.get(call.id)??new Map<string,Service>()
    if(!routes.has(line.routeId))routes.set(line.routeId,{line,call})
    calls.set(call.id,routes)
  }
  const stations=new Map<string,Station>()
  for(const [id,routes] of calls){
    const services=[...routes.values()]
    const modes=[...new Set(services.map(s=>s.line.mode))]
    const at=mean(services.map(s=>s.call.at)),kind=kindAt(at)
    const name=services[0].call.name
    stations.set(id,{id,at,kind,name,services,modes,...facility(kind,services,modes)})
  }
  // Give interchange platforms first choice of the available frontage.
  const taken:Site[]=[]
  for(const station of [...stations.values()].sort((a,b)=>b.services.length-a.services.length)){
    for(const service of station.services){
      service.platform=findPlatform(world,station,service,taken)
      if(service.platform)taken.push(service.platform.footprint)
    }
  }
  return stations
}

// Search the corners of the intersection, keeping off the streets, parks and water.
// Reserve larger facilities first. Tight sites get the platform structures alone.
export function placeSites(stations:Map<string,Station>,available:(q:XY)=>boolean){
  const claimed:Site[]=[]
  function fits(site:Site){
    const {at,dir,w,d}=site
    if(claimed.some(s=>length(minus(s.at,at))<(Math.hypot(w,d)+Math.hypot(s.w,s.d))/2))return false
    for(let x=-w/2;x<=w/2;x+=2)for(let z=-d/2;z<=d/2;z+=2){
      if(!available(plus(at,plus(scale(side(dir),x),scale(dir,z)))))return false
    }
    return true
  }
  const ordered=[...stations.values()].sort((a,b)=>b.services.length-a.services.length)
  for(const station of ordered){
    if(station.facility==='shelter')continue
    const sizes=station.facility==='parking'?[[18,22],[14,16],[10,14]]:[[16,16],[12,12],[8,10]]
    search:for(const [w,d] of sizes)for(const {line,call} of station.services){
      for(const offset of [12,16,9])for(const sign of [1,-1])for(const end of [-1,1]){
        const along=clamp(call.distance+end*(offset+d/2),0,line.total)
        const dir=scale(line.heading(along),sign)
        const at=plus(line.at(along),scale(side(dir),offset+w/2))
        const site={at,dir,w,d}
        if(!fits(site))continue
        claimed.push(site)
        station.site=site
        break search
      }
    }
    if(!station.site&&station.facility==='parking'){
      station.facility='shelter'
      station.type=station.services.length>1?'Suburban interchange':'Suburban station'
    }
  }
}

const dot=(a:XY,b:XY)=>a.x*b.x+a.y*b.y
function overlaps(a:Site,b:Site){
  const v=minus(a.at,b.at)
  const radius=(s:Site,axis:XY)=>(s.w*Math.abs(dot(side(s.dir),axis))+s.d*Math.abs(dot(s.dir,axis)))/2
  return [a.dir,b.dir,side(a.dir),side(b.dir)].every(axis=>Math.abs(dot(v,axis))<radius(a,axis)+radius(b,axis)+.4)
}

// Test the whole segment, including bends between samples and non-stopping routes.
// Project onto the two platform axes and the track normal (separating axis test).
export function blocksLine(site:Site,line:Line){
  const across=side(site.dir)
  const margin=line.ferry?3.6:2.85
  return line.guide.segments.some(s=>{
    const half=(s.to-s.from)/2
    const v=minus(plus(s.start,scale(s.dir,half)),site.at)
    if(Math.abs(dot(v,across))>site.w/2+margin+half*Math.abs(dot(s.dir,across)))return false
    if(Math.abs(dot(v,site.dir))>site.d/2+margin+half*Math.abs(dot(s.dir,site.dir)))return false
    const normal=side(s.dir)
    return Math.abs(dot(v,normal))<=margin+site.w/2*Math.abs(dot(across,normal))+site.d/2*Math.abs(dot(site.dir,normal))
  })
}

function findPlatform(world:World,station:Station,{line,call}:Service,taken:Site[]):Platform|undefined{
  const local=line.mode==='Bus'||line.mode==='Tram'
  const span=local?12:line.mode==='BRT'||line.ferry?18:line.mode==='Rail'?29:24
  const width=local?3.8:station.services.length>1?6.4:5
  for(const compact of [false,true]){
    const w=compact?2.1:width,d=compact?Math.min(14,span):span
    const edge=line.ferry?4.4:compact?3.05:3.8
    const stairs=!compact&&!line.ferry&&!line.bus?1.8:0
    for(const offset of [0,d/2+5,-d/2-5,d/2+10,-d/2-10,d/2+16,-d/2-16]){
      const distance=clamp(call.distance+offset,0,line.total)
      if(distance<d/2-1||line.total-distance<d/2-1){
        if(offset!==0||line.total<d)continue
      }
      const center=clamp(distance,d/2,line.total-d/2)
      for(const sign of [1,-1]){
        const dir=scale(line.heading(center),sign)
        if(length(dir)<.99)continue
        const at=plus(line.at(center),scale(side(dir),edge+w/2))
        const footprint={at:plus(at,scale(side(dir),stairs/2)),dir,w:w+stairs+(compact ? .2:.8),d:d+1}
        if(taken.some(s=>overlaps(s,footprint))||world.lines.some(l=>blocksLine(footprint,l)))continue
        return {at,dir,w,d,compact,footprint,center}
      }
    }
  }
}
