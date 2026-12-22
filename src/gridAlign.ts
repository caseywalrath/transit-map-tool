// Puts a compressed network back on the grid. Stops that shared a row or a column before still do
// afterwards: each row and column moves to a grid line as a whole, so level and upright lines stay so.
import {legs} from './branches.ts'
import {type Project} from './model.ts'
import {warp} from './schematic.ts'
import {positions} from './compress.ts'

type Axis='x'|'y'
// Stops kept in one row (axis y) or one column (axis x). at is its grid line, in steps.
type Line={ids:string[],at:number,want:number}
// How far, in steps, a line may move to keep stops apart or to restore a diagonal.
const APART=3,DIAGONAL=2

// `before` is the network as it was before compression; `p` is changed in place.
export function alignToGrid(before:Project,p:Project){
  const g=p.grid||12,from=positions(p),was=positions(before)
  const stops=p.stops.filter(s=>was.has(s.id)),known=new Set(stops.map(s=>s.id))
  const edges=[...new Set(p.routes.flatMap(r=>legs(r).flatMap(l=>l.stops.slice(1).map((b,i)=>l.stops[i]+'|'+b))))]
    .map(k=>k.split('|') as [string,string]).filter(([a,b])=>a!==b&&known.has(a)&&known.has(b))
  const touching=new Map<string,[string,string][]>()
  for(const e of edges)for(const id of e){const list=touching.get(id);if(list)list.push(e);else touching.set(id,[e])}

  // Neighbors on a level or upright line join into one row or column, straightest first. A line that
  // only leans slightly stop after stop never joins into one wider than half a step.
  const lines=(axis:Axis)=>{
    const of=new Map<string,Line&{lo:number,hi:number}>()
    for(const s of stops){const q=was.get(s.id)![axis];of.set(s.id,{ids:[s.id],at:0,want:0,lo:q,hi:q})}
    const lean=([a,b]:[string,string])=>Math.abs(was.get(a)![axis]-was.get(b)![axis])
    for(const [a,b] of edges.filter(e=>lean(e)<g/2).sort((e,f)=>lean(e)-lean(f))){
      const m=of.get(a)!,n=of.get(b)!,lo=Math.min(m.lo,n.lo),hi=Math.max(m.hi,n.hi)
      if(m===n||hi-lo>=g/2)continue
      const [big,small]=m.ids.length>=n.ids.length?[m,n]:[n,m]
      big.ids.push(...small.ids);big.lo=lo;big.hi=hi
      for(const id of small.ids)of.set(id,big)
    }
    for(const l of new Set(of.values())){
      l.want=l.ids.reduce((n,id)=>n+from.get(id)![axis],0)/l.ids.length/g
      l.at=Math.round(l.want)
    }
    return of as Map<string,Line>
  }
  const on={x:lines('x'),y:lines('y')}
  const spot=(id:string)=>on.x.get(id)!.at+','+on.y.get(id)!.at
  const taken=new Map<string,Set<string>>()
  const put=(id:string)=>{const k=spot(id),set=taken.get(k);if(set)set.add(id);else taken.set(k,new Set([id]))}
  const lift=(id:string)=>taken.get(spot(id))?.delete(id)
  stops.forEach(s=>put(s.id))
  // Stops that lay on one point before may stay on one.
  const together=(a:string,b:string)=>{const u=was.get(a)!,w=was.get(b)!;return Math.abs(u.x-w.x)<.01&&Math.abs(u.y-w.y)<.01}
  const clash=(id:string)=>[...taken.get(spot(id))||[]].find(k=>k!==id&&!together(k,id))
  // Whether a line may move by k steps: no stop lands on another, and neighbors keep their order.
  const canMove=(axis:Axis,line:Line,k:number)=>{
    const own=new Set(line.ids)
    return line.ids.every(id=>{
      const x=on.x.get(id)!.at+(axis==='x'?k:0),y=on.y.get(id)!.at+(axis==='y'?k:0)
      if([...taken.get(x+','+y)||[]].some(n=>!own.has(n)&&!together(n,id)))return false
      return (touching.get(id)||[]).every(([a,b])=>{
        const n=a===id?b:a
        return own.has(n)||(was.get(n)![axis]-was.get(id)![axis])*(on[axis].get(n)!.at-line.at-k)>=0
      })
    })
  }
  const move=(line:Line,k:number)=>{line.ids.forEach(lift);line.at+=k;line.ids.forEach(put)}

  for(const {id} of stops)for(let other=clash(id);other;other=clash(id)){
    let best:{line:Line,k:number,cost:number}|undefined
    for(const n of [id,other])for(const axis of ['x','y'] as const)for(let k=-APART;k<=APART;k++){
      const line=on[axis].get(n)!,cost=line.ids.length*Math.abs(line.at+k-line.want)
      if(k&&!(line.ids.includes(id)&&line.ids.includes(other))&&(!best||cost<best.cost)&&canMove(axis,line,k))best={line,k,cost}
    }
    if(best){move(best.line,best.k);continue}
    // Hemmed in: this stop alone leaves its row and column for the nearest free point.
    const x=on.x.get(id)!,y=on.y.get(id)!
    let free:[number,number]|undefined
    for(let ring=1;!free;ring++)for(let dx=-ring;dx<=ring&&!free;dx++)for(let dy=-ring;dy<=ring;dy++)
      if(Math.max(Math.abs(dx),Math.abs(dy))===ring&&!taken.get((x.at+dx)+','+(y.at+dy))?.size){free=[x.at+dx,y.at+dy];break}
    lift(id)
    for(const [axis,line,at] of [['x',x,free[0]],['y',y,free[1]]] as const){
      line.ids=line.ids.filter(k=>k!==id)
      on[axis].set(id,{ids:[id],at,want:at})
    }
    put(id)
  }

  // 45° lines get their angle back where moving one row or column a little does it without costing another.
  const diagonal=edges.filter(([a,b])=>{
    const u=was.get(a)!,w=was.get(b)!,x=Math.abs(u.x-w.x),y=Math.abs(u.y-w.y)
    return x>g/2&&Math.abs(x-y)<.01
  })
  const slanted=new Set(diagonal.map(e=>e.join('|')))
  const gap=([a,b]:[string,string],axis:Axis)=>on[axis].get(b)!.at-on[axis].get(a)!.at
  const off=(e:[string,string])=>Math.abs(gap(e,'x'))-Math.abs(gap(e,'y'))
  const kept=(line:Line)=>line.ids.reduce((n,id)=>n+(touching.get(id)||[]).filter(e=>slanted.has(e.join('|'))&&!off(e)).length,0)
  for(let pass=0;pass<3;pass++)for(const e of diagonal){
    const miss=off(e)
    if(!miss||Math.abs(miss)>DIAGONAL)continue
    const tries=e.flatMap(id=>(['x','y'] as const).flatMap(axis=>[-miss,miss].map(k=>({axis,line:on[axis].get(id)!,k}))))
      .sort((a,b)=>a.line.ids.length-b.line.ids.length)
    for(const {axis,line,k} of tries){
      if(!canMove(axis,line,k))continue
      const had=kept(line)
      move(line,k)
      if(!off(e)&&kept(line)>had)break
      move(line,-k)
    }
  }
  for(const s of stops){s.x=on.x.get(s.id)!.at*g;s.y=on.y.get(s.id)!.at*g}
  warp(p,from)
}
