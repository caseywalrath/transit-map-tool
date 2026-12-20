import {type Project,type Settings,type Route,runsOn,serves,modes} from './model.ts'

// The routes a rider can change to at each stop of a route: other routes that call there on the
// chosen service day, then routes at a stop joined to it by a walking transfer (walk). Routes that
// pass a stop without calling are left out. Keyed by stop id, in route order within each stop:
// by mode first while style by mode is on, so the same route keeps its place along the line.
export type Transfer={r:Route,walk:boolean}
export function transfersAt(p:Project,v:Settings,trunk:Route){
  const stops=new Map(p.stops.map(s=>[s.id,s]))
  const others=p.routes.filter(r=>r.id!==trunk.id&&r.visible&&runsOn(r,v.serviceDay))
  const rank=(r:Route)=>(p.modeHierarchy!==false?modes.indexOf(r.mode)*10000:0)+p.routes.indexOf(r)
  const calling=(id:string)=>{
    const s=stops.get(id)
    return s&&!s.bend?others.filter(r=>r.stops.includes(id)&&serves(r,s)):[]
  }
  const result=new Map<string,Transfer[]>()
  for(const id of new Set(trunk.stops)){
    const s=stops.get(id)
    if(!s||!serves(trunk,s))continue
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
