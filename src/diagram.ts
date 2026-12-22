// Route view's horizontal and vertical diagrams: the chosen routes become a tree of stops laid out on a
// lattice. The longest path is the spine; branches turn off it; each stretch can be turned in 45° steps
// and lengthened, everything beyond it turning with it. Connecting routes set to Arrow are drawn into the
// diagram as extra lanes, and as short arrows toward their stops beyond it.
import {serves,pt,plus,minus,scale,unit,length,type XY,type Route,type Stop,type Project,type Settings,type Turn,runsOn} from './model.ts'
import {journeys,legs as routeLegs,visibleLegs,path,hasStop,allStops} from './branches.ts'
import type {DrawnLeg,LabelSpot} from './geometry.ts'
import {junctionsAmong} from './junctions.ts'
import {type DetourPlan,detourKey,strays,sideOf,loop,USUAL_OUT} from './detours.ts'

// The eight directions, clockwise on screen (y grows downward) from east.
export const DIRS=[pt(1,0),pt(1,1),pt(0,1),pt(-1,1),pt(-1,0),pt(-1,-1),pt(0,-1),pt(1,-1)]
const mod8=(k:number)=>((k%8)+8)%8
// Lattice units: a usual stretch is two of them, which keeps an unshaped diagram as it always was.
export const unitOf=(v:Settings)=>v.layout==='vertical'?35:48
export const forwardOf=(v:Settings)=>v.layout==='vertical'?2:0
// A stretch: from its parent (nearer the anchor) to this node, turn relative to the stretch before it.
// A stretch that turns off a line carrying on through its parent (off) may turn up to 135°, so a branch
// can angle back toward the start of the line it leaves; any other stretch up to 90°.
// A stretch with bends runs in pieces: the first leaves the parent at turn and len, each later one turns
// from the piece before it; dir is the last piece's, which the stretches beyond start from.
export type Piece={dir:number,len:number}
// natural is the length the stretch has when not lengthened: two steps, or four for an arm set wide.
export type Stretch={parent:string,base:number,dir:number,turn:number,len:number,saved:boolean,off:boolean,pieces:Piece[],natural:number}
// A diagram bend's node id: its stretch's stop and its place among the stretch's bends, from 1.
export const bendNode=(n:string,k:number)=>n+'~'+k
export function parseBend(id:string){const i=id.lastIndexOf('~');return i<0?undefined:{stop:id.slice(0,i),k:Number(id.slice(i+1))}}
export type ArrowPlan={key:string,route:Route,at:string,toward:string,dir:number,base:number,len:number,natural:number,tip:string,saved:boolean}
export type Plan={
  pos:Map<string,XY>,legStops:Map<string,string[]>,extra:Map<string,Stop>,labels:Map<string,LabelSpot>,
  connecting:DrawnLeg[],arrows:ArrowPlan[],detours:DetourPlan[],spine:string[],anchor:string,stretches:Map<string,Stretch>,
  unit:number,flipped:boolean,forward:number,chips:Map<string,XY>,
  // Each bent stretch's bend nodes, from its parent end, keyed by the stretch's stop.
  bends:Map<string,string[]>,
  // Bends shared by routes in the diagram: nodes of the tree, drawn as plain corners, so the routes
  // run side by side from there.
  junctions:Set<string>
}
// The bend nodes between two neighboring diagram stops, in order from a to b.
export function bendsBetween(plan:Plan,a:string,b:string){
  if(plan.stretches.get(b)?.parent===a)return plan.bends.get(b)||[]
  if(plan.stretches.get(a)?.parent===b)return [...(plan.bends.get(a)||[])].reverse()
  return []
}
const keptStop=(r:Route,s:Stop|undefined,v:Settings)=>!!s&&!s.bend&&serves(r,s)&&!v.hiddenStops?.includes(s.id)

// Each leg's stops as diagram nodes. A loop's first stop, met again at the end, becomes a visit of its own.
function diagramLegs(v:Settings,routes:Route[],all:Map<string,Stop>,junctions:Set<string>){
  const out=new Map<string,string[]>(),extra=new Map<string,Stop>()
  const kept=(r:Route,s:Stop|undefined,v:Settings)=>!!s&&junctions.has(s.id)||keptStop(r,s,v)
  for(const r of routes){
    const lines=new Map<string,string[]>([['',path(r)]])
    for(const l of visibleLegs(r,v.serviceDay)){
      if(!l.branch){
        const used=new Set<string>()
        const ids=path(r).filter(id=>kept(r,all.get(id),v)).map((id,i)=>{
          if(!used.has(id)){used.add(id);return id}
          const visit=id+'-visit-'+i
          extra.set(visit,{...all.get(id)!,id:visit})
          return visit
        })
        out.set(l.id,ids)
        continue
      }
      const b=l.branch,parent=lines.get(b.parent||'')
      if(!parent)continue
      const full=[...parent.slice(0,parent.indexOf(b.from)+1),...b.stops]
      lines.set(b.id,full)
      const at=parent.indexOf(b.from)
      // The branch joins its parent at the last stop shown at or before the fork.
      const before=full.slice(0,at+1).filter(id=>kept(r,all.get(id),v)).at(-1)
      const own=b.stops.filter(id=>kept(r,all.get(id),v))
      if(own.length)out.set(l.id,before?[before,...own]:own)
    }
  }
  return {legStops:out,extra}
}
export function diagram(p:Project,v:Settings,routes:Route[],all:Map<string,Stop>):Plan|{fallback:string}{
  const junctions=junctionsAmong(p,routes)
  const {legStops,extra}=diagramLegs(v,routes,all,junctions)
  const real=(id:string)=>{const s=all.get(id)||extra.get(id);return s?pt(s.x,s.y):pt()}
  const adj=new Map<string,Set<string>>(),pairs=new Set<string>()
  const primary=new Set<string>()
  const link=(a:string,b:string,main:boolean)=>{
    if(a===b)return
    for(const [x,y] of [[a,b],[b,a]]){if(!adj.has(x))adj.set(x,new Set());adj.get(x)!.add(y)}
    pairs.add([a,b].sort().join('|'))
    if(main)primary.add([a,b].sort().join('|'))
  }
  for(const [id,list] of legStops){
    if(list.length===1&&!adj.has(list[0]))adj.set(list[0],new Set())
    for(let i=1;i<list.length;i++)link(list[i-1],list[i],id.split('/')[0]===routes[0]?.id)
  }
  const nodes=[...adj.keys()]
  const empty:Plan={pos:new Map(),legStops,extra,labels:new Map(),connecting:[],arrows:[],detours:[],spine:[],anchor:'',stretches:new Map(),unit:unitOf(v),flipped:!!v.flipped,forward:forwardOf(v),chips:new Map(),bends:new Map(),junctions}
  if(!nodes.length)return empty
  // A tree has one fewer edge than stops; more means routes split and rejoin.
  const seen=new Set<string>(),queue=[nodes[0]]
  seen.add(nodes[0])
  for(const n of queue)for(const k of adj.get(n)!)if(!seen.has(k)){seen.add(k);queue.push(k)}
  if(seen.size<nodes.length)return {fallback:'These routes don’t share a stop, so Route view shows them as drawn'}
  if(pairs.size>=nodes.length)return {fallback:'These routes split and rejoin, so Route view shows them as drawn'}
  // The spine is the longest path; ties go to the path that follows the first route.
  const weight=(a:string,b:string)=>1+(primary.has([a,b].sort().join('|'))?1e-3:0)
  const farthest=(from:string)=>{
    const dist=new Map([[from,0]]),prev=new Map<string,string>(),order=[from]
    for(const n of order)for(const k of adj.get(n)!)if(!dist.has(k)){dist.set(k,dist.get(n)!+weight(n,k));prev.set(k,n);order.push(k)}
    let best=from
    for(const [n,d] of dist)if(d>dist.get(best)!+1e-9)best=n
    return {best,prev,dist}
  }
  const first=legStops.get(routes[0].id)?.[0]||nodes[0]
  const a=farthest(first).best,far=farthest(a)
  const spine=[far.best]
  while(spine.at(-1)!==a)spine.push(far.prev.get(spine.at(-1)!)!)
  // Read from the end nearer the first route's first stop.
  const fromFirst=farthest(first).dist
  if(fromFirst.get(spine[0])!>fromFirst.get(spine.at(-1)!)!)spine.reverse()
  const anchor=spine[Math.floor((spine.length-1)/2)]
  const onSpine=new Set(spine)
  const F=forwardOf(v),U=unitOf(v)
  const shape=v.shape||{}
  // The side a node lies on, from the network: west and east for a vertical diagram, north and south for a horizontal one.
  const geoSide=(from:string,to:string)=>{const d=minus(real(to),real(from));return v.layout==='vertical'?d.x:d.y}
  const lateral=(dir:number)=>{const q=DIRS[mod8(dir)];return v.layout==='vertical'?q.x:q.y}
  // Walk out from the anchor, giving every stretch a direction.
  const stretches=new Map<string,Stretch>()
  const parent=new Map<string,string>(),children=new Map<string,string[]>()
  let order=[anchor];parent.set(anchor,'')
  for(const n of order)for(const k of adj.get(n)!)if(!parent.has(k)){parent.set(k,n);order.push(k);children.set(n,[...(children.get(n)||[]),k])}
  const size=new Map<string,number>()
  for(const n of [...order].reverse())size.set(n,1+Math.max(0,...(children.get(n)||[]).map(k=>size.get(k)!)))
  // Each stop's children in turn: the spine, then the longest runs, so the line that carries on
  // claims its direction before a branch turns off.
  const rank=(k:string)=>(onSpine.has(k)?1e6:0)+size.get(k)!
  for(const list of children.values())list.sort((a,b)=>rank(b)-rank(a))
  order=[anchor]
  for(const n of order)order.push(...(children.get(n)||[]))
  const spineIndex=new Map(spine.map((id,i)=>[id,i]))
  const bump=new Map<string,number>()
  function walk(){
    stretches.clear()
    // The directions already leaving each stop, so a branch turns off where nothing else goes.
    const used=new Map<string,Set<number>>()
    const usedAt=(n:string)=>{
      if(!used.has(n)){
        const into=stretches.get(n),set=new Set<number>()
        if(into)set.add(mod8(into.dir+4))
        if(onSpine.has(n)){set.add(mod8(F));set.add(mod8(F+4))}
        used.set(n,set)
      }
      return used.get(n)!
    }
    for(const n of order){
      if(n===anchor)continue
      const up=parent.get(n)!,into=stretches.get(up)
      let base:number
      if(into)base=into.dir
      else if(onSpine.has(n))base=spineIndex.get(n)!>spineIndex.get(anchor)!?F:F+4
      else base=F
      let turn=0,off=false
      const taken=usedAt(up)
      // Square to the line on the stop's side of it, else the other side, else at 45°.
      const square=()=>{
        const side=geoSide(up,n),s=side?(lateral(base+2)===Math.sign(side)?2:-2):2
        return [s,-s,s/2,-s/2].find(t=>!taken.has(mod8(base+t)))??s
      }
      if(!onSpine.has(n)){
        if(onSpine.has(up)){turn=square();off=true}
        else{
          // Within a branch, the child with the longest run carries on; the others turn off square.
          const main=children.get(up)![0]
          if(n!==main){turn=square();off=true}
          // A branch that left the spine square to it runs on parallel to the spine.
          // It runs the way the rest of the branch lies in the network, down the line if that is unclear.
          else if(into&&Math.abs(into.turn)===2&&onSpine.has(parent.get(up)!)){
            let end=n
            while(children.get(end)?.length)end=children.get(end)![0]
            const q=minus(real(end),real(up)),along=v.layout==='vertical'?q.y:q.x
            const ahead=DIRS[mod8(base-into.turn)],sign=v.layout==='vertical'?ahead.y:ahead.x
            turn=along&&Math.sign(along)!==sign?into.turn:-into.turn
          }
        }
      }
      const saved=shape[n]
      if(saved)turn=saved.turn
      // A vertical diagram's labels read sideways, so an arm that leaves the spine sideways and runs
      // on beside it starts twice as far out.
      const wide=v.layout==='vertical'&&onSpine.has(up)&&!onSpine.has(n)&&size.get(n)!>1&&!DIRS[mod8(base+turn)].y
      const natural=wide?4:2,len=saved?.len??natural+(bump.get(n)||0)
      taken.add(mod8(base+turn))
      const pieces=[{dir:mod8(base+turn),len}]
      for(const b of saved?.bends||[])pieces.push({dir:mod8(pieces.at(-1)!.dir+b.turn),len:b.len})
      stretches.set(n,{parent:up,base,dir:pieces.at(-1)!.dir,turn,len,saved:!!saved,off,pieces,natural})
    }
  }
  const place=()=>{
    const pos=new Map<string,XY>([[anchor,pt()]])
    for(const n of order){
      if(n===anchor)continue
      const s=stretches.get(n)!
      let at=pos.get(s.parent)!
      s.pieces.forEach((piece,k)=>{
        at=plus(at,scale(DIRS[piece.dir],piece.len))
        pos.set(k<s.pieces.length-1?bendNode(n,k+1):n,at)
      })
    }
    return pos
  }
  walk()
  let grid=place()
  // A subtree that lands on another part of the diagram moves outward, two units at a time.
  const rootOf=(n:string)=>{let k=n;while(parent.get(k)&&!onSpine.has(parent.get(k)!))k=parent.get(k)!;return onSpine.has(k)?undefined:k}
  for(let tries=0;tries<24;tries++){
    const at=new Map<string,string>()
    let clash:string|undefined
    for(const n of order){
      const key=grid.get(n)!.x+','+grid.get(n)!.y
      const other=at.get(key)
      if(other!==undefined){clash=rootOf(n)||rootOf(other);break}
      at.set(key,n)
    }
    if(!clash)clash=crossing(order,stretches,grid,rootOf)
    if(!clash||stretches.get(clash)?.saved)break
    bump.set(clash,(bump.get(clash)||0)+2)
    walk();grid=place()
  }
  const plan:Plan={...empty,spine,anchor,stretches}
  for(const [n,s] of stretches)if(s.pieces.length>1)plan.bends.set(n,s.pieces.slice(1).map((_,k)=>bendNode(n,k+1)))
  const arrows=connectingArrows(p,v,routes,all,legStops,adj,plan,grid,anchor,parent,real,geoSide,lateral)
  plan.connecting=arrows.legs;plan.arrows=arrows.arrows;plan.detours=arrows.detours
  for(const [id,s] of arrows.extra)extra.set(id,s)
  for(const a of arrows.arrows)grid.set(a.tip,plus(grid.get(a.at)!,scale(DIRS[a.dir],a.len)))
  // Flip direction mirrors the diagram along its axis, then the reading end moves to the origin.
  const along=(q:XY)=>v.layout==='vertical'?q.y:q.x
  const mirror=(q:XY)=>v.flipped?(v.layout==='vertical'?pt(q.x,-q.y):pt(-q.x,q.y)):q
  for(const [id,q] of grid)grid.set(id,mirror(q))
  const start=Math.min(...spine.map(id=>along(grid.get(id)!)))
  const shift=v.layout==='vertical'?pt(-grid.get(anchor)!.x,-start):pt(-start,-grid.get(anchor)!.y)
  for(const [id,q] of grid)plan.pos.set(id,scale(plus(q,shift),U))
  const lanes=labelSpots(v,plan,adj,grid,onSpine,anchor)
  plan.labels=lanes.labels;plan.chips=lanes.chips
  return plan
}
// Two stretches crossing each other, other than at a shared stop.
function crossing(order:string[],stretches:Map<string,Stretch>,grid:Map<string,XY>,rootOf:(n:string)=>string|undefined){
  const segs=order.filter(n=>stretches.has(n)).flatMap(n=>{
    const s=stretches.get(n)!,pts=[s.parent,...s.pieces.slice(1).map((_,k)=>bendNode(n,k+1)),n].map(id=>grid.get(id)!)
    return pts.slice(1).map((b,k)=>({n,a:pts[k],b}))
  })
  const cross=(o:XY,a:XY,b:XY)=>(a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x)
  const same=(a:XY,b:XY)=>a.x===b.x&&a.y===b.y
  for(let i=0;i<segs.length;i++)for(let j=i+1;j<segs.length;j++){
    const s=segs[i],t=segs[j]
    if(same(s.a,t.a)||same(s.a,t.b)||same(s.b,t.a)||same(s.b,t.b))continue
    const d1=cross(t.a,t.b,s.a),d2=cross(t.a,t.b,s.b),d3=cross(s.a,s.b,t.a),d4=cross(s.a,s.b,t.b)
    const on=(o:XY,a:XY,b:XY)=>Math.min(a.x,b.x)<=o.x&&o.x<=Math.max(a.x,b.x)&&Math.min(a.y,b.y)<=o.y&&o.y<=Math.max(a.y,b.y)
    if((d1*d2<0&&d3*d4<0)||(!d1&&on(s.a,t.a,t.b))||(!d2&&on(s.b,t.a,t.b))||(!d3&&on(t.a,s.a,s.b))||(!d4&&on(t.b,s.a,s.b)))
      return rootOf(t.n)||rootOf(s.n)
  }
}
// Connecting routes set to Arrow: a lane where they run between two diagram stops, and an arrow toward
// each of their stops beyond the diagram.
function connectingArrows(p:Project,v:Settings,routes:Route[],all:Map<string,Stop>,legStops:Map<string,string[]>,adj:Map<string,Set<string>>,
  plan:Plan,grid:Map<string,XY>,anchor:string,parent:Map<string,string>,real:(id:string)=>XY,
  geoSide:(a:string,b:string)=>number,lateral:(d:number)=>number){
  const legs:DrawnLeg[]=[],arrows:ArrowPlan[]=[],detours:DetourPlan[]=[],extra=new Map<string,Stop>(),{stretches}=plan
  if(v.connections===false||!v.arrows?.length)return {legs,arrows,detours,extra}
  const inSet=new Set(routes.map(r=>r.id))
  const nodeOf=new Map<string,string>()
  for(const list of legStops.values())for(const id of list)if(!nodeOf.has(id.split('-visit-')[0]))nodeOf.set(id.split('-visit-')[0],id)
  // The direction of the line at a node: its stretch, or the spine's forward direction at the anchor.
  const lineDir=(n:string)=>stretches.get(n)?.dir??forwardOf(v)
  const taken=new Map<string,Set<number>>()
  const take=(n:string,d:number)=>{if(!taken.has(n))taken.set(n,new Set());taken.get(n)!.add(mod8(d))}
  for(const n of adj.keys())for(const k of adj.get(n)!){
    const s=stretches.get(k)?.parent===n?stretches.get(k)!.pieces[0].dir:stretches.get(n)?.parent===k?stretches.get(n)!.dir+4:undefined
    if(s!==undefined)take(n,s)
  }
  // The real heading of the line at a node, to turn real directions into the diagram's.
  const realHeading=(n:string)=>{
    const up=parent.get(n)
    if(up)return unit(minus(real(n),real(up)))
    const next=[...adj.get(n)!].find(k=>parent.get(k)===n&&!stretches.get(k)!.turn)
    return next?unit(minus(real(next),real(n))):pt(1,0)
  }
  const angle=(q:XY)=>Math.atan2(q.y,q.x)
  const pathBetween=(a:string,b:string)=>{
    const prev=new Map<string,string>([[a,'']]),queue=[a]
    for(const n of queue)for(const k of adj.get(n)!)if(!prev.has(k)){prev.set(k,n);queue.push(k)}
    if(!prev.has(b))return
    const out=[b]
    while(out.at(-1)!==a)out.push(prev.get(out.at(-1)!)!)
    return out.reverse()
  }
  // Whether a connecting route leaves a stop back along the diagram's own line there, as on the map:
  // the two set off the same way and stay within a grid step until the nearer one's next point.
  const runsBack=(k:Route,sid:string,other:string,node:string)=>{
    const up=parent.get(node)?.split('-visit-')[0]
    if(!up)return false
    const at=real(sid)
    // The point after sid on the way to a stop, for every line of a route that joins the two.
    const toward=(r:Route,to:string)=>journeys(r,v.serviceDay).flatMap(j=>{
      const a=j.stops.indexOf(sid),b=j.stops.indexOf(to)
      return a<0||b<0?[]:[real(j.stops[a+Math.sign(b-a)])]
    })
    return toward(k,other).some(a=>routes.some(r=>toward(r,up).some(b=>{
      const [near,far]=length(minus(a,at))<length(minus(b,at))?[a,b]:[b,a]
      const u=minus(near,at),w=minus(far,at),l=length(w)
      return length(u)>p.grid&&u.x*w.x+u.y*w.y>0&&Math.abs(u.x*w.y-u.y*w.x)/l<=p.grid
    })))
  }
  // Where a connecting route runs between two diagram stops: a loop beside the line when it strays from it
  // on the map or one was set by hand, one step further out for each loop already there.
  const detourOn=(k:Route,run:string[])=>{
    const [from,to]=[run[0],run.at(-1)!],[a,b]=[from,to].map(id=>id.split('-visit-')[0])
    const nodes=run.flatMap((id,i)=>i?[...bendsBetween(plan,run[i-1],id),id]:[id]).map(id=>grid.get(id)!)
    const line=nodes.filter((q,i)=>{
      if(!i||i===nodes.length-1)return true
      const u=unit(minus(q,nodes[i-1])),w=unit(minus(nodes[i+1],q))
      return Math.abs(u.x*w.y-u.y*w.x)>1e-6
    })
    const {side,sign,mid,piece}=sideOf(line,v.layout==='vertical')
    const key=detourKey(k.id,a,b),saved=v.detours?.[key]
    if(detours.some(t=>t.key===key))return
    let auto=0
    const off=strays(p,k,routes,a,b,v.serviceDay)
    if(off){
      // On the side it lies in the network, as branches are; a line drawn the other way about falls back to travel.
      const [first,second]=v.layout==='vertical'?[side.x,off.x]:[side.y,off.y]
      const way=Math.abs(first)>1e-6&&Math.abs(second)>1e-6?Math.sign(first*second):Math.sign(side.x*off.x+side.y*off.y)||-1
      const beside=detours.filter(t=>Math.sign(t.out)===way&&(t.a===from||t.b===from||t.a===to||t.b===to)).length
      auto=way*(USUAL_OUT+beside)
    }
    let out=saved??auto,pts:XY[]|undefined
    while(out&&!(pts=loop(line,sign,out)))out-=Math.sign(out)
    const name=(n:string|number)=>'detour:'+key+':'+n
    const via=(pts||[]).map((q,i)=>{grid.set(name(i),q);return name(i)})
    grid.set(name('mid'),mid)
    // Its badge goes at the middle of the loop's own side.
    const across=out&&pts?plus(mid,scale(side,out)):mid
    grid.set(name('badge'),across)
    const t:DetourPlan={key,route:k,a:from,b:to,out,auto,saved:saved!==undefined,via,mid:name('mid'),badge:name('badge'),side,span:length(minus(line[piece],line[piece-1])),label:!!out||saved!==undefined}
    detours.push(t)
    return t
  }
  // A connecting route passes a stop hidden here as if it weren't on the line.
  for(const id of v.arrows){
    const k=p.routes.find(r=>r.id===id)
    if(!k||inSet.has(id)||!k.visible||!runsOn(k,v.serviceDay))continue
    const lanes:string[][]=[]
    const done=new Set<string>()
    for(const j of journeys(k,v.serviceDay)){
      const list=j.stops.filter(s=>{const q=all.get(s);return !!q&&!q.bend&&serves(k,q)&&!v.hiddenStops?.includes(s)})
      list.forEach((sid,i)=>{
        const node=nodeOf.get(sid)
        if(!node)return
        for(const step of [-1,1]){
          const other=list[i+step]
          if(!other)continue
          const next=nodeOf.get(other)
          if(next){
            const pair=[node,next].sort().join('|')
            if(done.has(pair))continue
            done.add(pair)
            const run=pathBetween(node,next)
            if(!run)continue
            if(step<0)run.reverse()
            const detour=detourOn(k,run)
            // A loop passes the stops between without calling at them.
            lanes.push(detour?.out?[run[0],run.at(-1)!]:run)
            continue
          }
          const key=k.id+'@'+sid+'@'+other
          if(arrows.some(a=>a.key===key))continue
          const saved=v.arrowShapes?.[key]
          const base=lineDir(node)
          let dir:number
          if(saved)dir=mod8(base+saved.turn)
          // A route that runs back along the line on the map runs beside it here.
          else if(runsBack(k,sid,other,node))dir=mod8(base+4)
          else{
            // Turn the real direction by the angle between the line's real heading and its diagram direction.
            const rot=angle(DIRS[base])-angle(realHeading(node))
            const d=minus(real(other),real(sid)),a=angle(d)+rot
            dir=mod8(Math.round(a/(Math.PI/4)))
            // Keep the side the stop lies on in the network.
            const side=geoSide(sid,other)
            if(side&&lateral(dir)&&lateral(dir)!==Math.sign(side))dir=mod8(base*2-dir)
            const free=(q:number)=>!taken.get(node)?.has(mod8(q))
            if(!free(dir)){
              const out=Math.sign(side)||1
              const tries=[1,-1,2,-2,3,-3].map(t=>dir+t).sort((x,y)=>(lateral(y)===out?1:0)-(lateral(x)===out?1:0))
              dir=tries.find(free)??dir
            }
          }
          take(node,dir)
          // Usually two steps. Beside the line, on past the line's corner, or short of the stop before.
          const into=dir===mod8(base+4)?stretches.get(node):undefined,last=into?.pieces.at(-1)!.len||0
          const natural=!into?2:into.pieces.length>1?Math.min(8,last+2):Math.max(1,Math.min(2,last-1))
          const tip='arrow:'+key
          arrows.push({key,route:k,at:node,toward:other,dir,base,len:saved?.len??natural,natural,tip,saved:!!saved})
          extra.set(tip,{...all.get(sid)!,id:tip,bend:true})
        }
      })
    }
    // A route with no arrow to carry its badge has it on its first loop, or else on its longest stretch.
    const mine=detours.filter(t=>t.route===k)
    if(mine.length&&!mine.some(t=>t.label)&&!arrows.some(a=>a.route===k))mine.sort((a,b)=>b.span-a.span)[0].label=true
    const via=new Map(mine.filter(t=>t.out).flatMap(t=>[[t.a+'|'+t.b,t.via],[t.b+'|'+t.a,[...t.via].reverse()]] as [string,string[]][]))
    // Lanes joined end to end into as few legs as possible.
    const chains:string[][]=[]
    for(const run of lanes){
      const join=chains.find(c=>c.at(-1)===run[0])
      if(join)join.push(...run.slice(1));else chains.push([...run])
    }
    chains.forEach((stops,i)=>legs.push({id:k.id+'#'+i,r:k,stops,connecting:true,via}))
    for(const a of arrows)if(a.route===k)legs.push({id:a.key,r:k,stops:[a.at,a.tip],connecting:true,arrow:true})
  }
  return {legs,arrows,detours,extra}
}
// Each stop's label takes the first side its lines and arrows leave free; stops away from the main line
// label outward. Connection chips go on the opposite side.
// A stop's connection chips sit across from its label, or in the first direction its lines leave free.
function chipSpot(pick:{chip:XY,uses:number[]},dirs:Set<number>){
  const dirOf=(q:XY)=>mod8(Math.round(Math.atan2(q.y,q.x)/(Math.PI/4)))
  const free=[dirOf(pick.chip),2,6,4,0,3,1,5,7].find(d=>!dirs.has(d)&&!pick.uses.includes(d))
  if(free===undefined||free===dirOf(pick.chip))return pick.chip
  const q=DIRS[free]
  return pt(q.x*17,q.y*(q.x?20:23))
}
function labelSpots(v:Settings,plan:Plan,adj:Map<string,Set<string>>,grid:Map<string,XY>,onSpine:Set<string>,anchor:string){
  const labels=new Map<string,LabelSpot>(),chips=new Map<string,XY>()
  const vertical=v.layout==='vertical'
  const used=new Map<string,Set<number>>()
  const add=(n:string,q:XY)=>{const d=dirOf(q);if(d<0)return;if(!used.has(n))used.set(n,new Set());used.get(n)!.add(d)}
  const dirOf=(q:XY)=>{const l=length(q);if(l<1e-9)return -1;const a=Math.atan2(q.y,q.x);return mod8(Math.round(a/(Math.PI/4)))}
  for(const [n,list] of adj)for(const k of list)add(n,minus(grid.get(bendsBetween(plan,n,k)[0]||k)!,grid.get(n)!))
  // A loop passing a stop keeps the label on the other side.
  for(const t of plan.detours)if(t.out){
    const off=minus(grid.get(t.badge)!,grid.get(t.mid)!),u=unit(off),line=[grid.get(t.a)!,grid.get(t.b)!]
    for(const n of adj.keys()){
      const q=grid.get(n)!,along=(k:XY)=>k.x*-u.y+k.y*u.x
      const lo=Math.min(...line.map(along)),hi=Math.max(...line.map(along)),away=minus(q,grid.get(t.mid)!)
      if(along(q)>lo+1e-6&&along(q)<hi-1e-6&&Math.abs(away.x*u.x+away.y*u.y)<1e-6)add(n,off)
    }
  }
  for(const a of plan.arrows)add(a.at,minus(grid.get(a.tip)!,grid.get(a.at)!))
  const centre=grid.get(anchor)!
  for(const n of adj.keys()){
    const at=grid.get(n)!,dirs=used.get(n)||new Set<number>()
    const side=vertical?at.x-centre.x:at.y-centre.y
    const outward=!onSpine.has(n)&&side<0
    if(vertical){
      const right={delta:pt(18,0),anchor:'start' as const,rotate:0,uses:[0,1,7],chip:pt(-17,0)}
      const left={delta:pt(-18,0),anchor:'end' as const,rotate:0,uses:[4,3,5],chip:pt(17,0)}
      const up={delta:pt(0,-19),anchor:'middle' as const,rotate:0,uses:[6,5,7],chip:pt(0,24)}
      const down={delta:pt(0,23),anchor:'middle' as const,rotate:0,uses:[2,1,3],chip:pt(0,-22)}
      // With lines on both sides, the label sits off a corner instead.
      const corners=[[pt(14,-14),'start',7],[pt(14,18),'start',1],[pt(-14,-14),'end',5],[pt(-14,18),'end',3]]
        .map(([delta,anchor,dir])=>({delta,anchor,rotate:0,uses:[dir],chip:pt(0,0)}) as typeof right)
      const options=outward?[left,right,up,down]:[right,left,up,down]
      const pick=[...options,...corners].find(o=>!dirs.has(o.uses[0]))||options[0]
      labels.set(n,pick);chips.set(n,chipSpot(pick,dirs))
    }else{
      const above={delta:pt(0,-17),anchor:'start' as const,rotate:-42,uses:[6,7],chip:pt(0,24)}
      const below={delta:pt(0,17),anchor:'end' as const,rotate:-42,uses:[2,3],chip:pt(0,-24)}
      const right={delta:pt(14,0),anchor:'start' as const,rotate:0,uses:[0],chip:pt(-14,0)}
      const left={delta:pt(-14,0),anchor:'end' as const,rotate:0,uses:[4],chip:pt(14,0)}
      const options=outward?[below,above,right,left]:[above,below,right,left]
      const pick=options.find(o=>!o.uses.some(d=>dirs.has(d)))||options.find(o=>!dirs.has(o.uses[0]))||options[0]
      labels.set(n,pick);chips.set(n,chipSpot(pick,dirs))
    }
  }
  return {labels,chips}
}
// Arrows in the drawn layout point at the real neighbor beyond the route, two grid steps long.
export function drawnArrows(p:Project,v:Settings,routes:Route[],all:Map<string,Stop>){
  const legs:DrawnLeg[]=[],extra=new Map<string,Stop>()
  if(v.connections===false||!v.arrows?.length)return {connecting:legs,extra}
  const inSet=new Set(routes.map(r=>r.id))
  const shown=new Set(routes.flatMap(r=>visibleLegs(r,v.serviceDay).flatMap(l=>l.stops)).filter(id=>!v.hiddenStops?.includes(id)))
  for(const id of v.arrows){
    const k=p.routes.find(r=>r.id===id)
    if(!k||inSet.has(id)||!k.visible||!runsOn(k,v.serviceDay))continue
    let lane=0
    for(const l of routeLegs(k)){
      const list=l.stops.filter(s=>{const q=all.get(s);return !!q&&!q.bend&&serves(k,q)&&!v.hiddenStops?.includes(s)})
      let run:string[]=[]
      const flush=()=>{if(run.length>1)legs.push({id:k.id+'#'+lane++,r:k,stops:run,connecting:true});run=[]}
      list.forEach((sid,i)=>{
        if(!shown.has(sid)){flush();return}
        // A lane follows the connecting route's own line between two shown stops.
        if(run.length){
          const from=l.stops.indexOf(run.at(-1)!),to=l.stops.indexOf(sid)
          run.push(...l.stops.slice(from+1,to+1))
        }else run=[sid]
        for(const step of [-1,1]){
          const other=list[i+step]
          if(!other||shown.has(other))continue
          const key=k.id+'@'+sid+'@'+other
          const s=all.get(sid)!,dir=unit(minus(all.get(other)!,s))
          const saved=v.arrowShapes?.[key]
          const reach=p.grid*2*(saved?.len??2)/2
          const tip='arrow:'+key
          extra.set(tip,{...s,...plus(s,scale(dir,Math.max(reach,30))),id:tip,bend:true})
          legs.push({id:key,r:k,stops:[sid,tip],connecting:true,arrow:true})
        }
      })
      flush()
    }
  }
  return {connecting:legs,extra}
}
// Every route that could be drawn as an arrow from this set: those calling at one of its stops.
export function arrowCandidates(p:Project,v:Settings,routes:Route[]){
  const ids=new Set(routes.flatMap(r=>allStops(r)))
  const inSet=new Set(routes.map(r=>r.id))
  return p.routes.filter(k=>!inSet.has(k.id)&&k.visible&&runsOn(k,v.serviceDay)&&[...ids].some(id=>hasStop(k,id)))
}
export {routeLegs}
