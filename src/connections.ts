import {type Project,type Settings,type XY,runsOn,minus,plus,scale,length,unit,pt,serves} from './model.ts'
import {type Drawing,path,elbow} from './geometry.ts'

export function connections(p:Project,v:Settings,d:Drawing,available?:Set<string>){
  const trunk=p.routes.find(r=>r.id===v.routeId)
  if(!trunk||!d.routes.length)return []
  const stops=new Map(p.stops.map(s=>[s.id,s]))
  const hidden=v.connectionOptions?.get(trunk.id)?.hidden
  const result:{a:XY,b:XY,id:string,parallel?:boolean}[]=[]
  const cross=(a:XY,b:XY)=>a.x*b.y-a.y*b.x
  const transform=(q:XY)=>pt(q.x*v.sx,q.y*v.sy)
  const edges=(ids:string[])=>{
    const list:{a:XY,b:XY,start:number,end:number}[]=[]
    let distance=0
    const marks:number[]=[]
    ids.forEach((id,i)=>{
      const b=stops.get(id)!
      if(i){
        const a=stops.get(ids[i-1])!,points=[a,...elbow(a,b),b]
        for(let j=1;j<points.length;j++){
          const start=distance
          distance+=length(minus(points[j],points[j-1]))
          if(distance>start)list.push({a:points[j-1],b:points[j],start,end:distance})
        }
      }
      if(serves(trunk,b))marks.push(distance)
    })
    return {list,marks}
  }
  const {list,marks}=edges(path(trunk))
  const straight=(at:number)=>{
    let i=1
    while(i<marks.length-1&&at>marks[i])i++
    const t=(at-marks[i-1])/(marks[i]-marks[i-1]||1)
    const a=d.stops.get(d.routes[0].stops[i-1])!,b=d.stops.get(d.routes[0].stops[i])!
    return plus(a,scale(minus(b,a),t))
  }
  const occupied=new Map<string,number>()
  const lane=(key:string)=>{const n=occupied.get(key)||0;occupied.set(key,n+1);return n*7}
  for(const r of p.routes){
    if(!r.visible||!runsOn(r,v.serviceDay)||r.id===trunk.id)continue
    const seen=new Set<string>()
    for(const other of edges(path(r)).list)for(const edge of list){
      const u=minus(edge.b,edge.a),w=minus(other.b,other.a),q=minus(other.a,edge.a)
      const det=cross(u,w)
      const project=(t:number)=>d.straight?straight(edge.start+t*(edge.end-edge.start)):transform(plus(edge.a,scale(u,t)))
      if(d.straight&&(marks.length<2||edge.end<=marks[0]||edge.start>=marks.at(-1)!))continue
      if(Math.abs(det)<.001){
        if(Math.abs(cross(q,u))>.001)continue
        const along=(z:XY)=>(z.x*u.x+z.y*u.y)/(u.x*u.x+u.y*u.y)
        const t=along(q),k=t+along(w),lo=Math.max(0,Math.min(t,k)),hi=Math.min(1,Math.max(t,k))
        if(hi<=lo)continue
        available?.add(r.id)
        if(hidden?.has(r.id))continue
        const a=project(lo),b=project(hi),dir=unit(minus(b,a))
        const shift=scale(pt(-dir.y,dir.x),11+lane('lane'+edge.start))
        result.push({a:plus(a,shift),b:plus(b,shift),id:r.id,parallel:true})
      }else{
        const t=cross(q,w)/det,k=cross(q,u)/det
        if(t<0||t>1||k<0||k>1)continue
        available?.add(r.id)
        if(hidden?.has(r.id))continue
        const center=project(t),key=Math.round(center.x)+','+Math.round(center.y)
        if(seen.has(key))continue
        seen.add(key)
        const dir=d.straight?v.layout==='vertical'?pt(1,0):pt(0,1):unit(transform(w))
        const pos=plus(center,scale(pt(-dir.y,dir.x),lane(key)))
        result.push({a:minus(pos,scale(dir,34)),b:plus(pos,scale(dir,34)),id:r.id})
      }
    }
  }
  return result
}
