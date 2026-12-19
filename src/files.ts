import {unzipSync,strFromU8} from 'fflate'
import {type Drawing,world,snap} from './geometry.ts'
import {scenery} from './scenery.ts'
import {paper} from './styles.ts'
import {artwork,fontFace,type Camera} from './render.ts'
import {type Settings,type Project,blank,pt,newRoute,stopAt,minus,plus,week,clamp,codeFrom} from './model.ts'

export async function exportMap(p:Project,v:Settings,d:Drawing,c:Camera,data:FormData){
  const format=String(data.get('format')),ratio=Number(data.get('resolution'))
  const full=data.get('area')==='full',transparent=data.has('transparent')&&format!=='jpeg'
  const base=!d.single&&data.has('scenery')?scenery(p):''
  const art=base+artwork(p,v,d)
  // Measure only visible, exportable artwork, without editor handles or street tiles.
  const measure=document.createElementNS('http://www.w3.org/2000/svg','g')
  measure.setAttribute('visibility','hidden')
  measure.innerHTML=art.replaceAll('terrain-','measure-')
  document.querySelector('#canvas')!.appendChild(measure)
  for(const ends of measure.querySelectorAll('.riverEnds'))ends.remove()
  const box=measure.getBBox()
  measure.remove()
  let w=c.w/c.scale,h=c.h/c.scale,x=c.center.x-w/2,y=c.center.y-h/2
  if(full&&(box.width||box.height)){
    const pad=base?Math.max(40,...p.features.filter(f=>f.visible&&f.exported).map(f=>f.width/2+8)):40
    x=box.x-pad;y=box.y-pad;w=box.width+pad*2;h=box.height+pad*2
  }
  const factor=Math.min(format==='svg'?1:ratio,8192/Math.max(w,h))
  const width=Math.ceil(w*factor),height=Math.ceil(h*factor)
  const content=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${w} ${h}" font-family="DM,Arial,sans-serif">
    <style>${fontFace}</style>${transparent?'':`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${paper(p)}"/>`}
    ${art.replace(/ data-(kind|id|i)="[^"]*"/g,'')}</svg>`
  let blob=new Blob([content],{type:'image/svg+xml;charset=utf-8'})
  if(format!=='svg'){
    const image=new Image(),canvas=document.createElement('canvas')
    canvas.width=width;canvas.height=height;image.src=URL.createObjectURL(blob)
    try{
      await image.decode();canvas.getContext('2d')!.drawImage(image,0,0)
      blob=await new Promise<Blob>((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(),'image/'+format,.95))
    }finally{URL.revokeObjectURL(image.src)}
  }
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=(p.name+(d.single?' - '+d.routes[0].name:''))+'.'+format
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}

type Row=Record<string,string>
export function csv(text:string,each:(row:Row)=>void){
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
export async function readFeed(file:File){
  if(file.size>60_000_000)throw Error('Choose a GTFS ZIP smaller than 60 MB.')
  const wanted=['routes','trips','stop_times','stops','calendar','frequencies']
  let size=0
  const entries=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:f=>{
    const include=wanted.some(n=>f.name.split('/').pop()===n+'.txt')
    if(include)size+=f.originalSize
    if(size>220_000_000)throw Error('Feed too large. Try a smaller agency or service area.')
    return include
  }})
  const read=(key:string,fn:(r:Row)=>void,optional=false)=>{
    const path=Object.keys(entries).find(n=>n.split('/').pop()===key+'.txt')
    if(path){csv(strFromU8(entries[path]),fn);delete entries[path]}
    else if(!optional)throw Error('GTFS file missing '+key+'.txt')
  }
  const p=blank(file.name.replace(/\.zip$/i,''))
  const routes:Row[]=[],trips=new Map<string,Row>(),order=new Map<string,[number,string][]>()
  const stops=new Map<string,Row>(),cal=new Map<string,string[]>(),freq=new Map<string,string>()
  read('routes',r=>routes.push(r))
  read('trips',r=>{if(!trips.has(r.route_id)){trips.set(r.route_id,r);order.set(r.trip_id,[])}})
  read('stop_times',r=>{order.get(r.trip_id)?.push([Number(r.stop_sequence),r.stop_id])})
  const wantedStops=new Set([...order.values()].flatMap(rows=>rows.map(a=>a[1])))
  if(wantedStops.size>3500||routes.length>200)throw Error('Prototype limit is 200 routes and 3,500 stops. Try a smaller feed.')
  read('stops',r=>{if(wantedStops.has(r.stop_id)&&r.stop_lat&&r.stop_lon&&Number.isFinite(+r.stop_lat)&&Number.isFinite(+r.stop_lon))stops.set(r.stop_id,r)})
  if(!stops.size)throw Error('No scheduled stops with coordinates found.')
  read('calendar',r=>cal.set(r.service_id,week.filter((_,i)=>r[['monday','tuesday','wednesday','thursday','friday','saturday','sunday'][i]]==='1')),true)
  read('frequencies',r=>freq.set(r.trip_id,String(Math.max(1,Math.round(+r.headway_secs/60)))),true)
  const list=[...stops.values()]
  const lat=list.map(r=>+r.stop_lat),lon=list.map(r=>+r.stop_lon)
  const span=Math.max(Math.max(...lat)-Math.min(...lat),Math.max(...lon)-Math.min(...lon))
  p.street.lat=(Math.max(...lat)+Math.min(...lat))/2
  p.street.lon=(Math.max(...lon)+Math.min(...lon))/2
  const z=p.street.z=clamp(Math.round(Math.log2(Math.max(1200,list.length*18)/256*360/(span||.01))),1,19)
  const origin=world(p.street.lat,p.street.lon,z),ids=new Map<string,string>()
  p.grid=12
  for(const s of list){
    const q=snap(plus(pt(504,312),minus(world(+s.stop_lat,+s.stop_lon,z),origin)),12)
    const stop=stopAt(q,s.stop_name||s.stop_id)
    ids.set(s.stop_id,stop.id);p.stops.push(stop)
  }
  const types:Record<string,string>={'0':'Light rail','1':'Subway','2':'Rail','3':'Bus','4':'Ferry'}
  for(const data of routes){
    const trip=trips.get(data.route_id)
    if(!trip)continue
    const r=newRoute(p.routes.length)
    r.stops=order.get(trip.trip_id)!.sort((a,b)=>a[0]-b[0]).map(a=>ids.get(a[1])!).filter(Boolean)
    if(!r.stops.length)continue
    r.mode=types[data.route_type]||'Other'
    r.name=data.route_long_name||data.route_short_name||data.route_id
    r.code=(data.route_short_name||codeFrom(r.name)||r.code).slice(0,5)
    r.autoCode=!data.route_short_name
    r.days=cal.get(trip.service_id)||[]
    r.frequency=freq.get(trip.trip_id)||''
    if(/^[0-9A-F]{6}$/i.test(data.route_color)){r.color='#'+data.route_color.toLowerCase();r.customColor=true}
    p.routes.push(r)
  }
  p.labels=p.stops.length<90
  return p
}
