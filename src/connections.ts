import {type Project,type Settings,type Route,runsOn,serves,modes,viewSettings} from './model.ts'
import {hasStop,allStops} from './branches.ts'

// The routes a rider can change to at each stop of a route: other routes that call there on the
// chosen service day, then routes at a stop joined to it by a walking transfer (walk). Routes that
// pass a stop without calling are left out. Keyed by stop id, in route order within each stop:
// by mode first while style by mode is on, so the same route keeps its place along the line.
export type Transfer={r:Route,walk:boolean}
// Routes in the diagram aren't connections, and routes drawn as arrows aren't chips unless withArrows.
export function transfersAt(p:Project,view:Settings,trunk:Route,withArrows=false){
  const v=viewSettings(p,view)
  const stops=new Map(p.stops.map(s=>[s.id,s]))
  const set=new Set([trunk.id,...(v.routeIds||[])])
  const others=p.routes.filter(r=>!set.has(r.id)&&(withArrows||!v.arrows?.includes(r.id))&&r.visible&&runsOn(r,v.serviceDay))
  const rank=(r:Route)=>(p.modeHierarchy!==false?modes.indexOf(r.mode)*10000:0)+p.routes.indexOf(r)
  const calling=(id:string)=>{
    const s=stops.get(id)
    return s&&!s.bend?others.filter(r=>hasStop(r,id)&&serves(r,s)):[]
  }
  const result=new Map<string,Transfer[]>()
  const members=[trunk,...(v.routeIds||[]).map(id=>p.routes.find(r=>r.id===id)).filter((r):r is Route=>!!r)]
  for(const id of new Set(members.flatMap(r=>allStops(r)))){
    const s=stops.get(id)
    if(!s||!members.some(r=>hasStop(r,id)&&serves(r,s)))continue
    const here=calling(id)
    const list:Transfer[]=here.map(r=>({r,walk:false}))
    for(const [a,b] of p.transfers||[]){
      const far=a===id?b:b===id?a:undefined
      if(!far)continue
      for(const r of calling(far))if(!list.some(t=>t.r===r))list.push({r,walk:true})
    }
    list.sort((x,y)=>Number(x.walk)-Number(y.walk)||rank(x.r)-rank(y.r))
    if(list.length)result.set(id,list)
  }
  return result
}
// Whether Route view shows connections; on unless turned off.
export const showConnections=(v:Settings)=>v.connections!==false
