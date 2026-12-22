// Where a connecting route leaves the line of a horizontal or vertical Route view between two stops and
// comes back to it: whether it does on the map, and the loop drawn beside the line for it.
import {pt,plus,minus,scale,unit,length,type XY,type Project,type Route,type Settings} from './model.ts'
import {journeys} from './branches.ts'
import {nearest} from './geometry.ts'

// A stretch of a connecting route between two diagram stops. out is how many steps its loop stands off the
// line: positive to the right in a vertical diagram and down in a horizontal one, 0 along the line. auto is
// what it is without a saved choice. The points are diagram nodes; badge and mid are the middles of the
// loop and of the line beside it. side is the unit direction out is measured in, before any flip.
export type DetourPlan={key:string,route:Route,a:string,b:string,out:number,auto:number,saved:boolean,
  via:string[],mid:string,badge:string,side:XY,span:number,label:boolean}
export const MAX_OUT=8,USUAL_OUT=2
export const detourKey=(route:string,a:string,b:string)=>[route,...[a,b].sort()].join('@')

// The points a route passes between two of its stops, bends included.
function between(p:Project,r:Route,a:string,b:string,day:Settings['serviceDay']){
  for(const j of journeys(r,day)){
    const i=j.stops.indexOf(a),k=j.stops.indexOf(b)
    if(i<0||k<0)continue
    return j.stops.slice(Math.min(i,k),Math.max(i,k)+1).map(id=>p.stops.find(s=>s.id===id)).filter(s=>!!s).map(s=>pt(s.x,s.y))
  }
}
// How far a route strays from the diagram's line between two stops on the map: the offset at the farthest
// point when it is a real detour (over three grid steps and a fifth of the way between the stops).
export function strays(p:Project,k:Route,lines:Route[],a:string,b:string,day:Settings['serviceDay']):XY|undefined{
  const own=between(p,k,a,b,day)
  if(!own||own.length<2)return
  const offset=(line:XY[])=>{
    let far=pt()
    for(let i=1;i<own.length;i++)for(let n=0;n<=4;n++){
      const q=plus(own[i-1],scale(minus(own[i],own[i-1]),n/4))
      let near:XY|undefined
      for(let j=1;j<line.length;j++){
        const d=minus(q,nearest(q,line[j-1],line[j]))
        if(!near||length(d)<length(near))near=d
      }
      if(near&&length(near)>length(far))far=near
    }
    return far
  }
  // Beside any one of the diagram's lines counts as along the line.
  const offsets=lines.map(r=>between(p,r,a,b,day)).filter(l=>!!l&&l.length>1).map(l=>offset(l!))
  if(!offsets.length)return
  const least=offsets.sort((x,y)=>length(x)-length(y))[0]
  return length(least)>Math.max(3*p.grid,length(minus(own.at(-1)!,own[0]))/5)?least:undefined
}
// The unit direction a loop beside a line is measured in: across its longest straight piece.
export function sideOf(line:XY[],vertical:boolean){
  let best=1
  for(let i=2;i<line.length;i++)if(length(minus(line[i],line[i-1]))>length(minus(line[best],line[best-1]))+1e-6)best=i
  const u=unit(minus(line[best],line[best-1])),n=pt(-u.y,u.x)
  const [first,second]=vertical?[n.x,n.y]:[n.y,n.x]
  const sign=Math.abs(first)>1e-6?Math.sign(first):Math.sign(second)
  return {side:scale(n,sign),sign,mid:scale(plus(line[best],line[best-1]),.5),piece:best}
}
// The loop: along the line for up to a step, square off it, beside it, and square back. sign is which side
// of travel positive is on. Nothing when the line turns too tightly for a loop that far out.
export function loop(line:XY[],sign:number,out:number):XY[]|undefined{
  const total=line.slice(1).reduce((n,q,i)=>n+length(minus(q,line[i])),0),lead=Math.min(1,total/4)
  const inner=[...line]
  inner[0]=plus(line[0],scale(unit(minus(line[1],line[0])),lead))
  inner[inner.length-1]=plus(line.at(-1)!,scale(unit(minus(line.at(-2)!,line.at(-1)!)),lead))
  const pts=inner.filter((q,i)=>!i||length(minus(q,inner[i-1]))>1e-6)
  if(pts.length<2)return
  const dirs=pts.slice(1).map((q,i)=>unit(minus(q,pts[i])))
  const normal=(u:XY)=>pt(-u.y*sign*out,u.x*sign*out)
  const moved:XY[]=[]
  for(let i=0;i<pts.length;i++){
    const u=dirs[i-1]||dirs[0],w=dirs[i]||dirs.at(-1)!,dot=u.x*w.x+u.y*w.y
    if(dot<-.9)return
    moved.push(plus(pts[i],scale(plus(normal(u),normal(w)),1/(1+dot))))
  }
  for(let i=1;i<moved.length;i++){const d=minus(moved[i],moved[i-1]);if(d.x*dirs[i-1].x+d.y*dirs[i-1].y<.4)return}
  return [pts[0],...moved,pts.at(-1)!]
}
