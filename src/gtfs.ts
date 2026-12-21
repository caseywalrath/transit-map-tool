import {unzipSync,strFromU8} from 'fflate'
import {world,snap,simplifyRing} from './geometry.ts'
import {type XY,type Branch,blank,pt,uid,newRoute,stopAt,minus,plus,week,clamp,codeFrom} from './model.ts'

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
// by matching names close together, by a name that holds all of another's words when closer still, and by
// any name when nearly touching.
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
    .split('/').map(s=>s.replace(/\s+/g,' ').trim().replace(/^[nsew] (?=\S)/,'')).filter(Boolean).sort().join('/')
}
// "Federal Blvd/104th Ave BRT" holds every word of "Federal Blvd/104th Ave": the same corner, named more fully.
const words=(key:string)=>new Set(key.split(/[/ ]/).filter(Boolean))
function namedWithin(a:Set<string>,b:Set<string>){
  const [small,large]=a.size<=b.size?[a,b]:[b,a]
  if(small.size<2)return false
  for(const w of small)if(!large.has(w))return false
  return true
}
// Returns each stop's group: the id of the stop that stands for the merged station.
export function mergeStops(stops:FeedStop[],weight:(id:string)=>number=()=>0,sameName=200,anyName=25){
  const index=new Map(stops.map((s,i)=>[s.id,i]))
  const up=stops.map((_,i)=>i)
  const find=(i:number):number=>{while(up[i]!==i){up[i]=up[up[i]];i=up[i]}return i}
  const join=(a:number,b:number)=>{a=find(a);b=find(b);if(a!==b)up[Math.max(a,b)]=Math.min(a,b)}
  const keys=stops.map(s=>stopKey(s.name)),wordSets=keys.map(words)
  const cell=sameName/111320,cells=new Map<string,number[]>()
  const at=(s:FeedStop,dx=0,dy=0)=>Math.floor(s.lat/cell+dy)+','+Math.floor(s.lon*Math.cos(s.lat*Math.PI/180)/cell+dx)
  stops.forEach((s,i)=>{
    const p=s.parent&&index.get(s.parent)
    if(p!==undefined&&p!=='')join(i,p)
    for(const dx of [-1,0,1])for(const dy of [-1,0,1])for(const j of cells.get(at(s,dx,dy))||[]){
      const d=metres(s,stops[j])
      if(d<anyName||d<sameName&&keys[i]&&keys[i]===keys[j]||d<sameName/2&&namedWithin(wordSets[i],wordSets[j]))join(i,j)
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

// A station's name without the travel direction one of its stops carried: "70th Ave SB" → "70th Ave".
export function stationName(name:string){
  const clean=name
    .replace(/\s*\((?:[nsew]b|(?:north|south|east|west)bound)\)\s*$/i,'')
    .replace(/[\s-]+(?:[nsew]b|(?:north|south|east|west)bound)\s*$/i,'')
    .trim()
  return clean||name
}

// ── Route trees ─────────────────────────────────────────────────────────────
// A feed route runs several stop patterns: short turns, branches and one-way stretches. The map draws a
// route as a tree (a main line and branches that leave it at a stop), so the patterns are laid onto one,
// busiest first. Where a pattern leaves the tree and doesn't come back, its stops extend a line that ends
// there or become a branch. Short runs of stops between two neighboring stops of one line (each side of a
// one-way pair) are slotted into that line where it stays shortest. Longer detours that rejoin the tree
// can't be drawn as a tree and are left out.
export type FeedPattern={dir:string,seq:string[],trips:number}
export type TreeBranch={key:string,parent:string,from:string,stops:string[]}
export type RouteTree={stops:string[],branches:TreeBranch[],shaping:number[],partial:number}
// Patterns with fewer trips than this share of the busiest pattern's are too rare to shape the map.
export const patternShare=.1
// The direction with most trips; '' when the feed gives none.
export function mainDirection(patterns:FeedPattern[]){
  const totals=new Map<string,number>()
  for(const p of patterns)totals.set(p.dir,(totals.get(p.dir)||0)+p.trips)
  return [...totals.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0]??''
}
// Patterns in the order they are laid onto the tree, read the main direction's way, rare ones left out.
function treeOrder(patterns:FeedPattern[],share:number){
  const main=mainDirection(patterns)
  const top=Math.max(0,...patterns.map(p=>p.trips)),least=Math.max(1,Math.ceil(top*share))
  const order=patterns.map((_,i)=>i).filter(i=>patterns[i].trips>=least).sort((a,b)=>
    +(patterns[b].dir===main)-+(patterns[a].dir===main)||patterns[b].trips-patterns[a].trips||patterns[b].seq.length-patterns[a].seq.length||a-b)
  return order.map(i=>({i,seq:main!==''&&patterns[i].dir!==main?[...patterns[i].seq].reverse():patterns[i].seq}))
}
export function routeTree(patterns:FeedPattern[],dist:(a:string,b:string)=>number,share=patternShare):RouteTree{
  const tree:RouteTree={stops:[],branches:[],shaping:[],partial:0}
  // Each line's own stops; a branch's line doesn't include the stop it leaves from.
  const lines:{key:string,stops:string[],from?:string}[]=[{key:'',stops:tree.stops}]
  const owner=new Map<string,number>()
  const own=(ids:string[],line:number)=>{for(const id of ids)owner.set(id,line)}
  const pathLength=(ids:string[])=>ids.slice(1).reduce((t,id,k)=>t+dist(ids[k],id),0)
  // Stops beyond the end of the tree, listed outward from the stop they leave.
  const attach=(at:string,out:string[])=>{
    const n=owner.get(at)!,line=lines[n].stops
    if(at===line.at(-1)){line.push(...out);own(out,n);return}
    if(n===0&&at===line[0]){line.unshift(...[...out].reverse());own(out,0);return}
    const b:TreeBranch={key:'b'+tree.branches.length,parent:lines[n].key,from:at,stops:[...out]}
    tree.branches.push(b);lines.push({key:b.key,stops:b.stops,from:at});own(out,lines.length-1)
  }
  // A short run between two stops at most two apart on one line, counting a branch's start.
  const insert=(a:string,run:string[],b:string)=>{
    if(run.length>2)return false
    for(const n of new Set([owner.get(a)!,owner.get(b)!])){
      const line=lines[n],full=line.from===undefined?line.stops:[line.from,...line.stops],shift=full.length-line.stops.length
      const ia=full.indexOf(a),ib=full.indexOf(b)
      if(ia<0||ib<0||ia===ib||Math.abs(ia-ib)>2)continue
      const lo=Math.min(ia,ib),hi=Math.max(ia,ib),ordered=ia<ib?run:[...run].reverse()
      let best=lo+1,cost=Infinity
      for(let slot=lo+1;slot<=hi;slot++){
        const c=pathLength([...full.slice(lo,slot),...ordered,...full.slice(slot,hi+1)])
        if(c<cost){cost=c;best=slot}
      }
      line.stops.splice(best-shift,0,...ordered);own(ordered,n)
      return true
    }
    return false
  }
  for(const {i,seq} of treeOrder(patterns,share)){
    let shaped=false,partial=false
    for(let a=0;a<seq.length;){
      if(owner.has(seq[a])){a++;continue}
      let b=a
      while(b<seq.length&&!owner.has(seq[b]))b++
      const run=[...new Set(seq.slice(a,b))],before=a>0?seq[a-1]:undefined,after=b<seq.length?seq[b]:undefined
      if(!tree.stops.length){tree.stops.push(...run);own(run,0);shaped=true}
      else if(before!==undefined&&after!==undefined){if(!insert(before,run,after))partial=true}
      else if(before!==undefined){attach(before,run);shaped=true}
      else if(after!==undefined){attach(after,run.reverse());shaped=true}
      else partial=true
      a=b
    }
    if(shaped)tree.shaping.push(i)
    if(partial)tree.partial++
  }
  return tree
}
// A route's patterns in rows a person can tell apart: one for each pattern that shapes the tree, joined by
// the other direction's pattern that mostly matches it, and every other pattern with the row it overlaps most.
export function patternRows(patterns:FeedPattern[],dist:(a:string,b:string)=>number):number[][]{
  if(!patterns.length)return []
  const sets=patterns.map(p=>new Set(p.seq))
  const overlap=(a:number,b:number)=>{let n=0;for(const id of sets[a])if(sets[b].has(id))n++;return n/(sets[a].size+sets[b].size-n||1)}
  const rows:number[][]=[]
  for(const i of routeTree(patterns,dist).shaping){
    let pair:number[]|undefined,score=.5
    for(const r of rows)if(r.every(j=>patterns[j].dir!==patterns[i].dir)&&overlap(r[0],i)>=score){pair=r;score=overlap(r[0],i)}
    if(pair)pair.push(i);else rows.push([i])
  }
  for(let i=0;i<patterns.length;i++){
    if(rows.some(r=>r.includes(i)))continue
    if(!rows.length){rows.push([i]);continue}
    let best=rows[0],score=-1
    for(const r of rows){const s=Math.max(...r.map(j=>overlap(i,j)));if(s>score){score=s;best=r}}
    best.push(i)
  }
  return rows
}
// The typical daytime headway in minutes at one station: the median gap between departures from 6 a.m. to
// 8 p.m. on the service with most of them. Departures without a time are skipped.
export function headway(times:{service:string,t:number}[]){
  const count=new Map<string,number>()
  for(const x of times)if(x.t>=0)count.set(x.service,(count.get(x.service)||0)+1)
  let busiest='',most=0
  for(const [s,n] of count)if(n>most){busiest=s;most=n}
  const day=times.filter(x=>x.service===busiest&&x.t>=6*3600&&x.t<20*3600).map(x=>x.t).sort((a,b)=>a-b)
  const gaps=day.slice(1).map((t,k)=>t-day[k]).filter(g=>g>0).sort((a,b)=>a-b)
  if(gaps.length<2)return ''
  const h=gaps.length/2,median=gaps.length%2?gaps[Math.floor(h)]:(gaps[h-1]+gaps[h])/2
  return String(Math.max(1,Math.round(median/60)))
}
const seconds=(s:string)=>{const m=/^(\d+):(\d\d):(\d\d)$/.exec(s);return m?+m[1]*3600+ +m[2]*60+ +m[3]:-1}

// ── Reading a feed ──────────────────────────────────────────────────────────
// What the second import step shows for each route whose patterns can be drawn as more than one route.
export type RouteChoice={route:Row,rows:{label:string,trips:number}[]}
// For each route, the map route (0, 1, 2 …) that each of its rows goes to.
export type Arrangement=Map<string,number[]>
// Notes on an import that the editor shows once and never saves.
export const importNotes=new WeakMap<object,{partial:number}>()
export async function readFeed(file:File,choose?:(rows:Row[])=>Promise<Set<string>|undefined>,arrange?:(choices:RouteChoice[])=>Promise<Arrangement|undefined>){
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
  const feed=parseFeed(zip,selected)
  let arrangement:Arrangement|undefined
  const choices=routeChoices(feed)
  if(arrange&&choices.length){
    arrangement=await arrange(choices)
    if(!arrangement)throw new DOMException('Canceled','AbortError')
  }
  return buildProject(feed,file.name.replace(/\.zip$/i,''),arrangement)
}
async function feedBytes(file:File){
  if(file.size>60_000_000)throw Error('Choose a GTFS ZIP smaller than 60 MB.')
  return new Uint8Array(await file.arrayBuffer())
}
async function loadFeed(file:File){
  return feedProject(await feedBytes(file),file.name.replace(/\.zip$/i,''))
}
export function feedProject(zip:Uint8Array,name:string,selected?:Set<string>,arrangement?:Arrangement){
  return buildProject(parseFeed(zip,selected),name,arrangement)
}
type Pattern=FeedPattern&{tripIds:string[]}
type Feed=ReturnType<typeof parseFeed>
export function parseFeed(zip:Uint8Array,selected?:Set<string>){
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
  const routes:Row[]=[]
  const trips=new Map<string,{route:string,dir:string,service:string}>()
  const calls=new Map<string,number[]>()          // trip → flat [sequence, stop index, departure seconds] triples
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
      list.push(Number(r.stop_sequence),k,seconds(r.departure_time||r.arrival_time||''))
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
  for(const list of calls.values())for(let i=1;i<list.length;i+=3){const id=stopIds[list[i]];callCount.set(id,(callCount.get(id)||0)+1)}
  const group=mergeStops([...rows.values()],id=>callCount.get(id)||0)
  const groupOf=stopIds.map(id=>group.get(id))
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
  // Each trip's calls in order, then its stations, counted by route, direction and station sequence.
  const patterns=new Map<string,Map<string,Pattern>>()
  const tripsAt=new Map<string,number>(),timepoints=new Set<string>()
  const routeTrips=new Map<string,string[]>()
  for(const [id,list] of calls){
    const t=trips.get(id)
    if(!t)continue
    const order:[number,number,number][]=[]
    for(let i=0;i<list.length;i+=3)order.push([list[i],list[i+1],list[i+2]])
    order.sort((a,b)=>a[0]-b[0])
    list.length=0
    for(const c of order)list.push(...c)
    const seq:string[]=[]
    for(const [,k] of order){
      const g=groupOf[k]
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
    if(entry){entry.trips++;entry.tripIds.push(id)}
    else m.set(key,{dir:t.dir,seq,trips:1,tripIds:[id]})
  }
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
  const cal=new Map<string,string[]>(),freq=new Map<string,number>()
  read('calendar',r=>cal.set(r.service_id,week.filter((_,i)=>r[['monday','tuesday','wednesday','thursday','friday','saturday','sunday'][i]]==='1')),true)
  read('frequencies',r=>{const m=Math.max(1,Math.round(+r.headway_secs/60));if(Number.isFinite(m))freq.set(r.trip_id,Math.min(m,freq.get(r.trip_id)??Infinity))},true)
  return {routes,trips,calls,groupOf,rows,geo,dist,hasTimepoints,timepoints,tripsAt,routeTrips,
    patterns:new Map([...patterns].map(([route,m])=>[route,[...m.values()]])),areas,shapes,cal,freq}
}
// A station's name for a row: "Westminster Station – Littleton Downtown Station".
function rowLabel(feed:Feed,seq:string[]){
  const name=(g:string)=>stationName(feed.rows.get(g)!.name)
  return seq.length>1?name(seq[0])+' – '+name(seq.at(-1)!):name(seq[0])
}
// Routes whose patterns make more than one row, for the second import step.
export function routeChoices(feed:Feed):RouteChoice[]{
  const out:RouteChoice[]=[]
  for(const route of feed.routes){
    const pats=feed.patterns.get(route.route_id)||[]
    const rows=patternRows(pats,feed.dist)
    if(rows.length<2)continue
    const main=mainDirection(pats)
    out.push({route,rows:rows.map(r=>{
      const lead=pats[r[0]],seq=main!==''&&lead.dir!==main?[...lead.seq].reverse():lead.seq
      return {label:rowLabel(feed,seq),trips:r.reduce((t,i)=>t+pats[i].trips,0)}
    })})
  }
  return out
}
export function buildProject(feed:Feed,name:string,arrangement?:Arrangement){
  const {dist,geo,rows,trips,calls,groupOf,cal,freq,shapes,areas}=feed
  const p=blank(name)
  // Each map route: a feed route's patterns, all of them or those of the rows sent to it.
  type Part={data:Row,index:number,patterns:Pattern[],tree:RouteTree}
  const parts:Part[]=[]
  let partial=0
  for(const data of feed.routes){
    const pats=feed.patterns.get(data.route_id)||[]
    const choice=arrangement?.get(data.route_id)
    const sets=new Map<number,Pattern[]>()
    if(choice){
      patternRows(pats,dist).forEach((r,k)=>{const n=choice[k]??0;if(!sets.has(n))sets.set(n,[]);sets.get(n)!.push(...r.map(i=>pats[i]))})
    }else sets.set(0,pats)
    const ordered=[...sets.entries()].sort((a,b)=>a[0]-b[0])
    ordered.forEach(([,list],index)=>{
      const tree=routeTree(list,dist)
      partial+=tree.partial
      parts.push({data,index,patterns:list,tree})
    })
    if(!ordered.length)parts.push({data,index:0,patterns:[],tree:routeTree([],dist)})
  }
  const used=new Set<string>()
  for(const {tree} of parts){for(const g of tree.stops)used.add(g);for(const b of tree.branches)for(const g of b.stops)used.add(g)}
  if(used.size>3500)throw Error('Prototype limit is 200 routes and 3,500 stops. Try a smaller feed.')
  if(!used.size&&!shapes.size)throw Error(areas.size?'No Flex service areas with coordinates found.':'No scheduled stops with coordinates found.')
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
  for(const g of [...used].sort((a,b)=>(feed.tripsAt.get(b)||0)-(feed.tripsAt.get(a)||0))){
    const q=geo.get(g)!,s=rows.get(g)!
    const stop=stopAt(free(snap(place(q.lat,q.lon),12)),stationName(s.name))
    stop.trips=feed.tripsAt.get(g)||0
    if(feed.hasTimepoints)stop.timepoint=feed.timepoints.has(g)
    ids.set(g,stop.id);p.stops.push(stop)
  }
  // Keep the feed's stop order on the map so the stop list reads naturally.
  const order=new Map([...used].map((g,i)=>[ids.get(g),i]))
  p.stops.sort((a,b)=>order.get(a.id)!-order.get(b.id)!)
  const types:Record<string,string>={'0':'Light rail','1':'Subway','2':'Rail','3':'Bus','4':'Ferry'}
  for(const {data,index,patterns,tree} of parts){
    const name=data.route_long_name||data.route_short_name||data.route_id
    const color=/^[0-9A-F]{6}$/i.test(data.route_color)?'#'+data.route_color.toLowerCase():''
    if(index===0){
      const zoneIds=[...areas.get(data.route_id)||[]].filter(id=>shapes.has(id))
      const zoneParts=zoneIds.flatMap(id=>shapes.get(id)!)
      zoneParts.forEach((ring,i)=>{
        const points=simplifyRing(ring.map(([x,y])=>place(y,x)),2).map((q):XY=>pt(Math.round(q.x*10)/10,Math.round(q.y*10)/10))
        if(points.length<3)return
        p.zones.push({id:uid(),name:zoneParts.length>1?name+' '+(i+1):name,type:data.eligibility_restricted==='1'?'Paratransit':'Microtransit',
          color:color||'#9060f1',visible:true,points,label:pt()})
      })
    }
    if(!tree.stops.length)continue
    const r=newRoute(p.routes.length)
    r.stops=tree.stops.map(g=>ids.get(g)!)
    r.mode=types[data.route_type]||'Other'
    r.name=index?name+' '+(index+1):name
    const code=data.route_short_name||codeFrom(name)||r.code,suffix=index?String(index+1):''
    r.code=code.slice(0,5-suffix.length)+suffix
    r.autoCode=!data.route_short_name
    if(color&&!index){r.color=color;r.customColor=true}
    // Trips at each station: the main direction's for headways, every direction's for days.
    const main=mainDirection(patterns)
    const tripIds=patterns.flatMap(q=>q.tripIds)
    const ahead=new Map<string,{id:string,service:string,t:number}[]>(),any=new Map<string,string[]>()
    for(const id of tripIds){
      const list=calls.get(id)!,t=trips.get(id)!,seen=new Set<string>()
      for(let i=0;i<list.length;i+=3){
        const g=groupOf[list[i+1]]
        if(g===undefined||seen.has(g))continue
        seen.add(g)
        if(!any.has(g))any.set(g,[]);any.get(g)!.push(id)
        if(main===''||t.dir===main){if(!ahead.has(g))ahead.set(g,[]);ahead.get(g)!.push({id,service:t.service,t:list[i+2]})}
      }
    }
    const daysOf=(ids:string[])=>week.filter(day=>ids.some(id=>cal.get(trips.get(id)!.service)?.includes(day)))
    // A line's frequency: the shortest frequencies.txt headway of its trips, or else the timetable's, at its busiest station.
    const frequencyOf=(stops:string[])=>{
      const busiest=stops.reduce((a,b)=>(ahead.get(b)?.length||0)>(ahead.get(a)?.length||0)?b:a)
      const calls=ahead.get(busiest)||[]
      const listed=Math.min(...calls.map(c=>freq.get(c.id)??Infinity))
      return Number.isFinite(listed)?String(listed):headway(calls)
    }
    r.days=daysOf(tripIds)
    const listed=Math.min(...tripIds.map(id=>freq.get(id)??Infinity))
    r.frequency=Number.isFinite(listed)?String(listed):frequencyOf(tree.stops)
    const branchIds=new Map<string,string>()
    for(const b of tree.branches){
      const branch:Branch={id:uid(),from:ids.get(b.from)!,stops:b.stops.map(g=>ids.get(g)!)}
      if(b.parent)branch.parent=branchIds.get(b.parent)
      branchIds.set(b.key,branch.id)
      const often=frequencyOf(b.stops)
      if(often&&often!==r.frequency)branch.frequency=often
      const days=daysOf([...new Set(b.stops.flatMap(g=>any.get(g)||[]))])
      if(days.length&&days.length<r.days.length)branch.days=days
      ;(r.branches??=[]).push(branch)
    }
    p.routes.push(r)
  }
  p.labels=p.stops.length<90
  importNotes.set(p,{partial})
  return p
}
