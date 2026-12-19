import {unzipSync,strFromU8} from 'fflate'
import {world,snap,simplifyRing} from './geometry.ts'
import {type XY,blank,pt,uid,newRoute,stopAt,minus,plus,week,clamp,codeFrom} from './model.ts'

export type Row=Record<string,string>
export function csv(text:string,each:(row:Row)=>void){
  if(text.charCodeAt(0)===0xfeff)text=text.slice(1)
  let headers:string[]|undefined,values:string[]=[],field='',quoted=false
  for(let i=0;i<=text.length;i++){
    const ch=text[i]??'\n'
    if(ch==='"'){
      if(quoted&&text[i+1]==='"'){field+='"';i++}else quoted=!quoted
    }else if(!quoted&&(ch===','||ch==='\n'||ch==='\r')){
      values.push(field.trim());field=''
      if(ch===',')continue
      if(values.length>1){
        if(!headers)headers=values
        else{
          const row:Row={}
          headers.forEach((key,n)=>row[key]=values[n]||'')
          each(row)
        }
      }
      values=[]
    }else field+=ch
  }
}
// GeoJSON Polygon or MultiPolygon → outer rings as [lon,lat] lists. Holes are dropped.
function rings(geometry:{type?:string,coordinates?:unknown}|undefined):[number,number][][]{
  const ok=(r:unknown):r is [number,number][]=>Array.isArray(r)&&r.length>=3&&r.every(c=>Array.isArray(c)&&Number.isFinite(c[0])&&Number.isFinite(c[1]))
  const c=geometry?.coordinates as unknown[]|undefined
  if(!Array.isArray(c))return []
  if(geometry!.type==='Polygon')return ok(c[0])?[c[0]]:[]
  if(geometry!.type==='MultiPolygon')return c.map(poly=>Array.isArray(poly)?poly[0]:undefined).filter(ok)
  return []
}

// ── Stop merging ────────────────────────────────────────────────────────────
// A feed lists each side of a street, and each bay of a terminal, as its own
// stop. The map wants one station there, so stops are merged by parent station,
// by matching names close together, and by any name when nearly touching.
export type FeedStop={id:string,name:string,lat:number,lon:number,parent?:string}
export const metres=(a:{lat:number,lon:number},b:{lat:number,lon:number})=>
  Math.hypot((a.lat-b.lat)*111320,(a.lon-b.lon)*111320*Math.cos((a.lat+b.lat)/2*Math.PI/180))
// "Academy & Palmer Park (NB)" and "Palmer Park/Academy" share the key "academy/palmer park".
export function stopKey(name:string){
  return name.toLowerCase()
    .replace(/\(.*?\)/g,' ')
    .replace(/\s+(?:&|and|at|@)\s+|\s*[@&+]\s*/g,'/')
    .replace(/\b(?:north|south|east|west|in|out)bound\b|\b[nsew]b\b/g,' ')
    .replace(/\b(?:bay|gate|stand|stall|platform|track|door|stop|berth)\b(?:\s*[a-z]?\d{0,3}[a-z]?\b)?/g,' ')
    .replace(/[^\p{L}\p{N}/ ]+/gu,' ')
    .split('/').map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean).sort().join('/')
}
// Returns each stop's group: the id of the stop that stands for the merged station.
export function mergeStops(stops:FeedStop[],weight:(id:string)=>number=()=>0,sameName=200,anyName=25){
  const index=new Map(stops.map((s,i)=>[s.id,i]))
  const up=stops.map((_,i)=>i)
  const find=(i:number):number=>{while(up[i]!==i){up[i]=up[up[i]];i=up[i]}return i}
  const join=(a:number,b:number)=>{a=find(a);b=find(b);if(a!==b)up[Math.max(a,b)]=Math.min(a,b)}
  const keys=stops.map(s=>stopKey(s.name))
  const cell=sameName/111320,cells=new Map<string,number[]>()
  const at=(s:FeedStop,dx=0,dy=0)=>Math.floor(s.lat/cell+dy)+','+Math.floor(s.lon*Math.cos(s.lat*Math.PI/180)/cell+dx)
  stops.forEach((s,i)=>{
    const p=s.parent&&index.get(s.parent)
    if(p!==undefined&&p!=='')join(i,p)
    for(const dx of [-1,0,1])for(const dy of [-1,0,1])for(const j of cells.get(at(s,dx,dy))||[]){
      const d=metres(s,stops[j])
      if(d<anyName||d<sameName&&keys[i]&&keys[i]===keys[j])join(i,j)
    }
    const k=at(s);if(!cells.has(k))cells.set(k,[]);cells.get(k)!.push(i)
  })
  const groups=new Map<number,number[]>()
  stops.forEach((_,i)=>{const r=find(i);if(!groups.has(r))groups.set(r,[]);groups.get(r)!.push(i)})
  const group=new Map<string,string>()
  for(const members of groups.values()){
    // A parent station stands for its children; otherwise the busiest member does.
    const lead=members.find(i=>members.some(j=>stops[j].parent===stops[i].id))??
      members.reduce((a,b)=>weight(stops[b].id)>weight(stops[a].id)?b:a)
    for(const i of members)group.set(stops[i].id,stops[lead].id)
  }
  return group
}

// ── Trip patterns ───────────────────────────────────────────────────────────
// Fold the opposite direction into the main one: short runs of stops that only
// the other direction serves are inserted where they fit, at the slot that
// keeps the line shortest. Longer detours (one-way couplets) are left out, as
// drawing both streets would zigzag.
export function foldDirection(main:string[],other:string[],dist:(a:string,b:string)=>number){
  const out=main.slice()
  const back=[...other].reverse()
  const insertions:{from:number,to:number,run:string[]}[]=[]
  let prev=-1,run:string[]=[]
  for(const id of back){
    const i=main.indexOf(id)
    if(i<0){if(!out.includes(id)&&!run.includes(id))run.push(id);continue}
    if(run.length&&prev>=0&&i>prev&&i-prev<=2&&run.length<=2)insertions.push({from:prev,to:i,run})
    run=[];prev=i
  }
  const pathLength=(ids:string[])=>ids.slice(1).reduce((t,id,k)=>t+dist(ids[k],id),0)
  for(const {from,to,run} of insertions.sort((a,b)=>b.from-a.from)){
    let best=from+1,cost=Infinity
    for(let slot=from+1;slot<=to;slot++){
      const span=[...main.slice(from,slot),...run,...main.slice(slot,to+1)]
      const c=pathLength(span)
      if(c<cost){cost=c;best=slot}
    }
    out.splice(best,0,...run)
  }
  return out
}
// The most common stop sequence for each direction, then the main direction
// (the one with most trips) with the other folded in.
export function representative(patterns:{dir:string,seq:string[],trips:number}[],dist:(a:string,b:string)=>number){
  const dirs=new Map<string,{best:string[],trips:number,total:number}>()
  for(const {dir,seq,trips} of patterns){
    const d=dirs.get(dir)??{best:[],trips:0,total:0}
    d.total+=trips
    if(trips>d.trips||trips===d.trips&&seq.length>d.best.length){d.best=seq;d.trips=trips}
    dirs.set(dir,d)
  }
  const ranked=[...dirs.entries()].sort((a,b)=>b[1].total-a[1].total||a[0].localeCompare(b[0]))
  if(!ranked.length)return []
  let seq=ranked[0][1].best
  // Without direction_id every trip is in one group; nothing to fold.
  if(ranked.length>1&&ranked[0][0]!=='')seq=foldDirection(seq,ranked[1][1].best,dist)
  return seq
}

// ── Reading a feed ──────────────────────────────────────────────────────────
export async function readFeed(file:File,choose?:(rows:Row[])=>Promise<Set<string>|undefined>){
  if(!choose)return loadFeed(file)
  const zip=await feedBytes(file)
  const rows:Row[]=[]
  let size=0
  const entries=unzipSync(zip,{filter:f=>{
    if(f.name.split('/').pop()!=='routes.txt')return false
    size+=f.originalSize
    if(size>220_000_000)throw Error('Route list too large.')
    return true
  }})
  const routes=Object.values(entries)[0]
  if(!routes)throw Error('GTFS file missing routes.txt')
  csv(strFromU8(routes),row=>rows.push(row))
  const selected=rows.length>1?await choose(rows):new Set(rows.map(r=>r.route_id))
  if(!selected)throw new DOMException('Canceled','AbortError')
  return feedProject(zip,file.name.replace(/\.zip$/i,''),selected)
}
async function feedBytes(file:File){
  if(file.size>60_000_000)throw Error('Choose a GTFS ZIP smaller than 60 MB.')
  return new Uint8Array(await file.arrayBuffer())
}
async function loadFeed(file:File){
  return feedProject(await feedBytes(file),file.name.replace(/\.zip$/i,''))
}
export function feedProject(zip:Uint8Array,name:string,selected?:Set<string>){
  const wanted=['routes.txt','trips.txt','stop_times.txt','stops.txt','calendar.txt','frequencies.txt','locations.geojson']
  let size=0
  const entries=unzipSync(zip,{filter:f=>{
    const include=wanted.includes(f.name.split('/').pop()!)
    if(include)size+=f.originalSize
    if(size>220_000_000)throw Error('Feed too large. Try a smaller agency or service area.')
    return include
  }})
  const take=(file:string)=>{
    const path=Object.keys(entries).find(n=>n.split('/').pop()===file)
    if(!path)return
    const text=strFromU8(entries[path]);delete entries[path];return text
  }
  const read=(key:string,fn:(r:Row)=>void,optional=false)=>{
    const text=take(key+'.txt')
    if(text!==undefined)csv(text,fn)
    else if(!optional)throw Error('GTFS file missing '+key+'.txt')
  }
  const p=blank(name)
  const routes:Row[]=[]
  const trips=new Map<string,{route:string,dir:string,service:string}>()
  const calls=new Map<string,number[]>()          // trip → flat [sequence, stop index] pairs
  const stopIndex=new Map<string,number>(),stopIds:string[]=[]
  const timed=new Set<number>()
  let hasTimepoints=false
  const areas=new Map<string,Set<string>>()
  read('routes',r=>{if(!selected||selected.has(r.route_id))routes.push(r)})
  read('trips',r=>{if(!selected||selected.has(r.route_id))trips.set(r.trip_id,{route:r.route_id,dir:r.direction_id||'',service:r.service_id})})
  read('stop_times',r=>{
    if(selected&&!trips.has(r.trip_id))return
    if(r.stop_id){
      let k=stopIndex.get(r.stop_id)
      if(k===undefined){k=stopIds.length;stopIds.push(r.stop_id);stopIndex.set(r.stop_id,k)}
      let list=calls.get(r.trip_id)
      if(!list){list=[];calls.set(r.trip_id,list)}
      list.push(Number(r.stop_sequence),k)
      if('timepoint' in r){hasTimepoints=true;if(r.timepoint==='1')timed.add(k)}
    }
    // GTFS-Flex: rows that name a service area instead of a stop. Gather areas from every trip of the route.
    else if(r.location_id){
      const route=trips.get(r.trip_id)?.route
      if(route!==undefined){if(!areas.has(route))areas.set(route,new Set());areas.get(route)!.add(r.location_id)}
    }
  })
  if(routes.length>200)throw Error('Prototype limit is 200 routes and 3,500 stops. Try a smaller feed.')
  // Keep every stop row with coordinates: children name their parent station, which no trip lists.
  const rows=new Map<string,FeedStop>()
  read('stops',r=>{
    if(!r.stop_lat||!r.stop_lon||!Number.isFinite(+r.stop_lat)||!Number.isFinite(+r.stop_lon))return
    if(!stopIndex.has(r.stop_id)&&r.location_type!=='1')return
    rows.set(r.stop_id,{id:r.stop_id,name:r.stop_name||r.stop_id,lat:+r.stop_lat,lon:+r.stop_lon,parent:r.parent_station||undefined})
  })
  // Trips that call at each feed stop, so a merged station takes the name of its busiest member.
  const callCount=new Map<string,number>()
  for(const list of calls.values())for(let i=1;i<list.length;i+=2){const id=stopIds[list[i]];callCount.set(id,(callCount.get(id)||0)+1)}
  const group=mergeStops([...rows.values()],id=>callCount.get(id)||0)
  // A merged station sits at the middle of the members that trips call at, or at its parent station.
  const sums=new Map<string,[number,number,number]>()
  for(const [id,g] of group){
    if(!stopIndex.has(id))continue
    const s=rows.get(id)!,t=sums.get(g)??[0,0,0]
    t[0]+=s.lat;t[1]+=s.lon;t[2]++;sums.set(g,t)
  }
  const geo=new Map<string,{lat:number,lon:number}>()
  for(const [g,[la,lo,n]] of sums){
    const lead=rows.get(g)!
    geo.set(g,stopIndex.has(g)?{lat:la/n,lon:lo/n}:{lat:lead.lat,lon:lead.lon})
  }
  const dist=(a:string,b:string)=>metres(geo.get(a)!,geo.get(b)!)
  // Count trips per route, direction and stop sequence of merged stations.
  const patterns=new Map<string,Map<string,{dir:string,seq:string[],trips:number}>>()
  const tripsAt=new Map<string,number>(),timepoints=new Set<string>()
  const routeTrips=new Map<string,string[]>()
  for(const [id,list] of calls){
    const t=trips.get(id)
    if(!t)continue
    const order:[number,number][]=[]
    for(let i=0;i<list.length;i+=2)order.push([list[i],list[i+1]])
    order.sort((a,b)=>a[0]-b[0])
    const seq:string[]=[]
    for(const [,k] of order){
      const g=group.get(stopIds[k])
      if(g===undefined)continue
      if(timed.has(k))timepoints.add(g)
      if(seq[seq.length-1]!==g)seq.push(g)
    }
    if(!seq.length)continue
    for(const g of new Set(seq))tripsAt.set(g,(tripsAt.get(g)||0)+1)
    if(!routeTrips.has(t.route))routeTrips.set(t.route,[])
    routeTrips.get(t.route)!.push(id)
    const key=t.dir+'|'+seq.join(',')
    if(!patterns.has(t.route))patterns.set(t.route,new Map())
    const m=patterns.get(t.route)!,entry=m.get(key)
    if(entry)entry.trips++
    else m.set(key,{dir:t.dir,seq,trips:1})
  }
  const chosen=new Map<string,string[]>()
  for(const [route,m] of patterns)chosen.set(route,representative([...m.values()],dist))
  const used=new Set([...chosen.values()].flat())
  if(used.size>3500)throw Error('Prototype limit is 200 routes and 3,500 stops. Try a smaller feed.')
  // Flex service areas.
  const shapes=new Map<string,[number,number][][]>()
  if(areas.size){
    const text=take('locations.geojson')
    if(text===undefined)throw Error('This Flex feed has service areas but no locations.geojson.')
    let geojson:{features?:{id?:unknown,properties?:{id?:unknown},geometry?:{type?:string,coordinates?:unknown}}[]}
    try{geojson=JSON.parse(text)}catch{throw Error('Could not read locations.geojson.')}
    const wantedAreas=new Set([...areas.values()].flatMap(s=>[...s]))
    for(const f of geojson.features||[]){
      const id=String(f.id??f.properties?.id??'')
      if(wantedAreas.has(id)){const r=rings(f.geometry);if(r.length)shapes.set(id,r)}
    }
  }
  if(!used.size&&!shapes.size)throw Error(areas.size?'No Flex service areas with coordinates found.':'No scheduled stops with coordinates found.')
  const cal=new Map<string,string[]>(),freq=new Map<string,number>()
  read('calendar',r=>cal.set(r.service_id,week.filter((_,i)=>r[['monday','tuesday','wednesday','thursday','friday','saturday','sunday'][i]]==='1')),true)
  read('frequencies',r=>{const m=Math.max(1,Math.round(+r.headway_secs/60));if(Number.isFinite(m))freq.set(r.trip_id,Math.min(m,freq.get(r.trip_id)??Infinity))},true)
  // Frame the map on stations and service areas.
  const lat:number[]=[],lon:number[]=[]
  for(const g of used){const q=geo.get(g)!;lat.push(q.lat);lon.push(q.lon)}
  for(const ring of [...shapes.values()].flat())for(const [x,y] of ring){lon.push(x);lat.push(y)}
  const span=Math.max(Math.max(...lat)-Math.min(...lat),Math.max(...lon)-Math.min(...lon))
  p.street.lat=(Math.max(...lat)+Math.min(...lat))/2
  p.street.lon=(Math.max(...lon)+Math.min(...lon))/2
  const z=p.street.z=clamp(Math.round(Math.log2(Math.max(1200,used.size*18)/256*360/(span||.01))),1,19)
  const origin=world(p.street.lat,p.street.lon,z),ids=new Map<string,string>()
  const place=(la:number,lo:number)=>plus(pt(504,312),minus(world(la,lo,z),origin))
  p.grid=12
  // Two stations never share a grid point: a later one takes the nearest free point.
  const taken=new Set<string>()
  const free=(q:XY)=>{
    for(let r=0;r<6;r++)for(let dx=-r;dx<=r;dx++)for(let dy=-r;dy<=r;dy++){
      if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue
      const c=pt(q.x+dx*12,q.y+dy*12),k=c.x+','+c.y
      if(!taken.has(k)){taken.add(k);return c}
    }
    return q
  }
  for(const g of [...used].sort((a,b)=>(tripsAt.get(b)||0)-(tripsAt.get(a)||0))){
    const q=geo.get(g)!,s=rows.get(g)!
    const stop=stopAt(free(snap(place(q.lat,q.lon),12)),s.name)
    stop.trips=tripsAt.get(g)||0
    if(hasTimepoints)stop.timepoint=timepoints.has(g)
    ids.set(g,stop.id);p.stops.push(stop)
  }
  // Keep the feed's stop order on the map so the stop list reads naturally.
  const order=new Map([...used].map((g,i)=>[ids.get(g),i]))
  p.stops.sort((a,b)=>order.get(a.id)!-order.get(b.id)!)
  const types:Record<string,string>={'0':'Light rail','1':'Subway','2':'Rail','3':'Bus','4':'Ferry'}
  for(const data of routes){
    const name=data.route_long_name||data.route_short_name||data.route_id
    const color=/^[0-9A-F]{6}$/i.test(data.route_color)?'#'+data.route_color.toLowerCase():''
    const zoneIds=[...areas.get(data.route_id)||[]].filter(id=>shapes.has(id))
    const parts=zoneIds.flatMap(id=>shapes.get(id)!)
    parts.forEach((ring,i)=>{
      const points=simplifyRing(ring.map(([x,y])=>place(y,x)),2).map((q):XY=>pt(Math.round(q.x*10)/10,Math.round(q.y*10)/10))
      if(points.length<3)return
      p.zones.push({id:uid(),name:parts.length>1?name+' '+(i+1):name,type:data.eligibility_restricted==='1'?'Paratransit':'Microtransit',
        color:color||'#9060f1',visible:true,points,label:pt()})
    })
    const seq=chosen.get(data.route_id)
    if(!seq?.length)continue
    const r=newRoute(p.routes.length)
    r.stops=seq.map(g=>ids.get(g)!)
    r.mode=types[data.route_type]||'Other'
    r.name=name
    r.code=(data.route_short_name||codeFrom(r.name)||r.code).slice(0,5)
    r.autoCode=!data.route_short_name
    // Service days and the shortest headway across all of the route's trips.
    const tripIds=routeTrips.get(data.route_id)||[]
    r.days=week.filter(day=>tripIds.some(id=>cal.get(trips.get(id)!.service)?.includes(day)))
    const headway=Math.min(...tripIds.map(id=>freq.get(id)??Infinity))
    r.frequency=Number.isFinite(headway)?String(headway):''
    if(color){r.color=color;r.customColor=true}
    p.routes.push(r)
  }
  p.labels=p.stops.length<90
  return p
}
