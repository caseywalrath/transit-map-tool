import {type Drawing,badgeWidth} from './geometry.ts'
import {badgeKind,themeFor} from './styles.ts'
import {runsOn,anchorFor,pt,plus,minus,scale,unit,length,clamp,BADGE_REACH,type XY,type Route,type Project,type Settings,type BadgeSpot} from './model.ts'

// Route badges sit on their lines, placed afresh for each view. Every route that can be seen
// gets at least one, and more follow wherever the gap since its last one grows past a screen
// distance, so zooming in adds badges and zooming out thins them. Slots come from a lattice fixed
// to the map, so panning reveals or hides badges without moving them.
export type Rect={x:number,y:number,w:number,h:number}
// scale is the zoom the map is seen at; box, in map units, is the part that is seen. With no box the whole map counts.
export type BadgeView={scale:number,box?:Rect}
// A combined badge stands for several routes: r is one of them, carrying the joined code.
export type PlacedBadge={r:Route,pos:XY}
// "BRT-N" and "BRT-S" read "BRT-N · S": a start they share, up to a separator, is said once.
export function joinCodes(codes:string[]){
  const list=[...new Set(codes)].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
  let n=0
  while(n<list[0].length&&list.every(c=>c[n]===list[0][n]))n++
  while(n&&!/[^\p{L}\p{N}]/u.test(list[0][n-1]))n--
  const cut=list.every(c=>c.length>n)?n:0
  return list.map((c,i)=>i?c.slice(cut):c).join(' · ')
}
// Fewer spreads a route's badges this many times further apart.
const FEWER=2.5

// Screen distance between a route's badges, and the least distance in badge widths when zoomed far in.
const GAP=240,WIDTHS=6
const H=26

type Candidate={r:Route,pos:XY,u:XY,k:number,level:number,arc:number,w:number,all:Route[]}
type Badge={r:Route,all:Route[],pos:XY,w:number,u:XY,k:number,group:Badge[]}
type Line={a:XY,b:XY,id:string,u:XY}

// A segment's direction, made the same for both ways along it, so parallel lanes share slots.
const canonical=(q:XY)=>q.x>1e-9||Math.abs(q.x)<=1e-9&&q.y>0?q:scale(q,-1)
const dot=(a:XY,b:XY)=>a.x*b.x+a.y*b.y
const cross=(a:XY,b:XY)=>a.x*b.y-a.y*b.x
const overlaps=(a:Rect,b:Rect)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y
const inside=(q:XY,b:Rect)=>q.x>=b.x&&q.x<=b.x+b.w&&q.y>=b.y&&q.y<=b.y+b.h
// How many times two divides k, so coarse lattice points come first and stay first when zooming in.
const levelOf=(k:number)=>{if(!k)return 12;let n=0;while(n<12&&k%2===0){k/=2;n++}return n}

// Whether segment ab crosses rect b (Liang–Barsky clipping).
function crosses(a:XY,c:XY,b:Rect){
  let t0=0,t1=1
  const dx=c.x-a.x,dy=c.y-a.y
  for(const [p,q] of [[-dx,a.x-b.x],[dx,b.x+b.w-a.x],[-dy,a.y-b.y],[dy,b.y+b.h-a.y]]){
    if(Math.abs(p)<1e-12){if(q<0)return false;continue}
    const t=q/p
    if(p<0){if(t>t1)return false;if(t>t0)t0=t}
    else{if(t<t0)return false;if(t<t1)t1=t}
  }
  return true
}

// A coarse spatial index for the fixed obstacles.
class Grid<T extends {box:Rect}>{
  cells=new Map<string,T[]>()
  size:number
  constructor(size=64){this.size=size}
  private keys(b:Rect){
    const out:string[]=[],s=this.size
    for(let x=Math.floor(b.x/s);x<=Math.floor((b.x+b.w)/s);x++)for(let y=Math.floor(b.y/s);y<=Math.floor((b.y+b.h)/s);y++)out.push(x+':'+y)
    return out
  }
  add(item:T){
    if(item.box.w*item.box.h>this.size*this.size*400){this.big.push(item);return}
    for(const k of this.keys(item.box)){const list=this.cells.get(k);if(list)list.push(item);else this.cells.set(k,[item])}
  }
  big:T[]=[]
  some(b:Rect,test:(item:T)=>boolean){
    for(const item of this.big)if(overlaps(item.box,b)&&test(item))return true
    for(const k of this.keys(b))for(const item of this.cells.get(k)||[])if(overlaps(item.box,b)&&test(item))return true
    return false
  }
}

// Stops and their labels are never covered; zone labels, notes, the legend, inset frames and
// crossing lines are avoided while there is room, and only covered when a route has nowhere else.
export function obstacles(p:Project,v:Settings,d:Drawing,extra:Rect[]){
  const hard=new Grid<{box:Rect}>(),soft=new Grid<{box:Rect}>()
  for(const box of extra)hard.add({box})
  const shown=(g:'transit'|'labels'|'zones')=>d.single||!p.hidden?.includes(g)
  for(const s of d.stops.values()){
    const count=d.counts.get(s.id)
    if(s.bend||!count)continue
    const r=count>1?16:13
    hard.add({box:{x:s.x-r,y:s.y-r,w:r*2,h:r*2}})
    if(!p.labels||s.hidden||!shown('labels'))continue
    const size=s.size||(count>1?15:14),w=s.name.length*size*.56+6,h=size+6
    const horizontal=d.straight&&d.view.layout==='horizontal'
    const spot=d.straight?d.labelSpots.get(s.id):undefined
    const delta=spot?spot.delta:d.straight?(horizontal?pt(0,-17):pt(18,0)):s.label
    const at=plus(s,delta)
    if(horizontal&&(!spot||spot.rotate)){if(spot&&spot.delta.y>0){hard.add({box:{x:at.x-w*.76+4,y:at.y-6,w:w*.76,h:w*.7+6}});continue}
      hard.add({box:{x:at.x-4,y:at.y-w*.7,w:w*.76,h:w*.7+6}});continue}
    const anchor=spot?spot.anchor:d.straight?'start':s.anchor||anchorFor(delta)
    hard.add({box:{x:at.x-(anchor==='middle'?w/2:anchor==='end'?w:0),y:at.y-h/2,w,h}})
  }
  if(d.single)return {hard,soft}
  if(p.labels&&shown('zones'))for(const z of p.zones){
    if(!z.visible||!runsOn(z,v.serviceDay))continue
    const xs=z.points.map(q=>q.x),ys=z.points.map(q=>q.y)
    const mid=plus(pt(xs.reduce((a,b)=>a+b,0)/xs.length,ys.reduce((a,b)=>a+b,0)/ys.length),z.label)
    const size=z.size||14,w=z.name.length*size*.62+8
    soft.add({box:{x:mid.x-w/2,y:mid.y-size,w,h:size*1.6}})
  }
  if(shown('labels'))for(const n of p.notes){
    const r=n.symbol?n.size*1.2:0
    if(r)soft.add({box:{x:n.x-r,y:n.y-r,w:r*2,h:r*2}})
    if(!n.hidden){
      const w=n.text.length*n.size*.58+6,y=n.y+(n.symbol?n.size*2.22:0)
      soft.add({box:{x:n.x-w/2,y:y-n.size,w,h:n.size*1.5}})
    }
  }
  if(p.legend?.on)soft.add({box:{x:p.legend.x,y:p.legend.y,w:240,h:90+d.routes.length*27}})
  for(const i of p.insets||[])if(i.visible)soft.add({box:{x:i.frame.x,y:i.frame.y,w:i.width,h:i.height}})
  return {hard,soft}
}

// In Route view the one route needs no repeats: a single badge marks the start of the line, joined to
// it by a short stub. In a horizontal or vertical diagram it sits before the stop at the left or top,
// where reading begins, and moves with Flip direction. In the drawn layout it continues the first
// segment past the first terminus, turning in 45° steps when that stop's label or the line is in the way.
export const END_SCALE=1.25
export type EndBadge={r:Route,pos:XY,from:XY,out:XY,size:number,box:Rect,moved:boolean}
// The saved offset that puts a Route view badge at pos, measured from its line's end.
export function spotFor(b:{from:XY,out:XY},pos:XY):BadgeSpot{
  const q=minus(pos,b.from),round=(n:number)=>Math.round(clamp(n,-BADGE_REACH,BADGE_REACH)*10)/10
  return {along:round(q.x*b.out.x+q.y*b.out.y),across:round(q.x*b.out.y-q.y*b.out.x)}
}
// Route view gives each of its routes one badge at an end: the first route's start, and for any
// other route the end that leaves the rest of the diagram.
export function endBadges(p:Project,v:Settings,d:Drawing,extra:Rect[]=[]):EndBadge[]{
  const out:EndBadge[]=[]
  for(const r of d.routes){
    const b=endBadge(p,v,d,r,r!==d.routes[0],[...extra,...out.map(o=>o.box)])
    if(b)out.push(b)
  }
  return out
}
function endBadge(p:Project,v:Settings,d:Drawing,r:Route,other:boolean,extra:Rect[]):EndBadge|undefined{
  if(!d.single||!p.codes||!r||r.hideCode||!r.code)return
  const spot=v.badges?.[r.id]
  if(spot?.hidden)return
  const track=d.tracks.get(r.id)||[]
  if(track.length<2)return
  let end=track[0],next=track[1]
  const flip=()=>{end=track.at(-1)!;next=track.at(-2)!}
  if(other){
    // The end shared with fewer other lines is the one that leaves the diagram.
    const near=(q:XY)=>[...d.tracks].filter(([id])=>id!==r.id&&!id.startsWith(r.id+'/')&&!id.startsWith(r.id+'#')).some(([,t])=>t.some(k=>length(minus(k,q))<1))
    if(near(end)&&!near(track.at(-1)!))flip()
  }else if(d.straight){
    const last=track.at(-1)!,first=d.view.layout==='vertical'?(q:XY)=>q.y:(q:XY)=>q.x
    if(first(last)<first(end))flip()
  }
  // An arrow at that end pushes the badge out beyond its tip.
  const cap=d.caps.find(c=>c.id===r.id&&length(minus(c.from,end))<.01)
  if(cap){next=end;end=cap.tip}
  const size=(p.badgeScale??100)/100*END_SCALE,w=badgeWidth(p,r)*size,h=H*size
  const out=length(minus(end,next))>.01?unit(minus(end,next)):pt(-1,0)
  if(spot?.along!==undefined||spot?.across!==undefined){
    const pos=plus(end,plus(scale(out,spot.along??0),scale(pt(out.y,-out.x),spot.across??0)))
    return {r,pos,from:end,out,size,box:{x:pos.x-w/2-2,y:pos.y-h/2-2,w:w+4,h:h+4},moved:true}
  }
  const at=(dir:XY)=>{
    const pos=plus(end,scale(dir,22+Math.abs(dir.x)*w/2+Math.abs(dir.y)*h/2))
    return {pos,box:{x:pos.x-w/2-2,y:pos.y-h/2-2,w:w+4,h:h+4}}
  }
  const turn=(q:XY,deg:number)=>{const a=deg*Math.PI/180;return pt(q.x*Math.cos(a)-q.y*Math.sin(a),q.x*Math.sin(a)+q.y*Math.cos(a))}
  const choices=d.straight?[out]:[0,-45,45,-90,90,-135,135].map(deg=>turn(out,deg))
  const {hard}=obstacles(p,v,d,extra)
  const onLine=(box:Rect)=>track.some((q,i)=>i>0&&crosses(track[i-1],q,box))
  const clear=choices.map(at).find(c=>!hard.some(c.box,()=>true)&&!onLine(c.box))
  const {pos,box}=clear||at(out)
  return {r,pos,from:end,out,size,box,moved:false}
}

export function placeBadges(p:Project,v:Settings,d:Drawing,view:BadgeView,extra:Rect[]=[]):PlacedBadge[]{
  if(!p.codes||d.single)return []
  const routes=d.routes.filter(r=>!r.hideCode&&r.code&&d.runs.get(r.id)?.length)
  if(!routes.length)return []
  const size=(p.badgeScale??100)/100,h=H*size+4
  const spacing=Math.max(GAP/Math.max(view.scale,.01),WIDTHS*34*size)
  const apart=p.badgeEvery==='fewer'?spacing*FEWER:spacing
  const step=2**Math.floor(Math.log2(spacing/4))
  const radius=themeFor(p).radius||0
  const {hard,soft}=obstacles(p,v,d,extra)
  const lines:Line[]=[]
  for(const l of d.legs)for(const run of d.runs.get(l.id)||[])for(let i=1;i<run.points.length;i++){
    const r=l.r
    const a=run.points[i-1],b=run.points[i]
    if(length(minus(b,a))>.01)lines.push({a,b,id:r.id,u:canonical(unit(minus(b,a)))})
  }
  const lineGrid=new Grid<Line&{box:Rect}>(96)
  for(const l of lines)lineGrid.add({...l,box:{x:Math.min(l.a.x,l.b.x),y:Math.min(l.a.y,l.b.y),w:Math.abs(l.a.x-l.b.x),h:Math.abs(l.a.y-l.b.y)}})

  // The routes one badge at a slot stands for: with Combine badges, those of the same color in the lanes
  // next to each other there, up to four. The badge goes at the middle of their lanes.
  const joined=(r:Route,pos:XY,u:XY):{all:Route[],pos:XY,over:boolean}=>{
    const alone={all:[r],pos,over:false}
    if(!p.badgeMerge)return alone
    const n=pt(-u.y,u.x),lanes=new Map<string,number>()
    lineGrid.some({x:pos.x-30,y:pos.y-30,w:60,h:60},l=>{
      const off=dot(minus(l.a,pos),n),t=dot(pos,u),ends=[dot(l.a,u),dot(l.b,u)]
      if(Math.abs(cross(l.u,u))<.01&&Math.abs(off)<30&&Math.min(...ends)<=t&&Math.max(...ends)>=t&&!lanes.has(l.id))lanes.set(l.id,off)
      return false
    })
    const row=[...lanes].filter(([id])=>id!==r.id).concat([[r.id,0]]).sort((a,b)=>a[1]-b[1])
    const like=(id:string)=>routes.find(k=>k.id===id&&badgeKind(p,k.mode)===badgeKind(p,r.mode)&&d.colors.get(k.id)===d.colors.get(r.id))
    let lo=row.findIndex(([id])=>id===r.id),hi=lo
    while(lo>0&&like(row[lo-1][0]))lo--
    while(hi<row.length-1&&like(row[hi+1][0]))hi++
    if(hi===lo||hi-lo>3)return alone
    return {all:row.slice(lo,hi+1).map(([id])=>like(id)!),pos:plus(pos,scale(n,(row[lo][1]+row[hi][1])/2)),over:row.length>hi-lo+1}
  }
  const codeOf=(all:Route[])=>all.length>1?{...all[0],code:joinCodes(all.map(r=>r.code))}:all[0]
  // Candidate slots: lattice points along each straight stretch, clear of its corners and ends,
  // or the middle of a stretch too short to hold one.
  const pad=view.box?Math.max(view.box.w,view.box.h):0
  const near=view.box&&{x:view.box.x-pad,y:view.box.y-pad,w:view.box.w+pad*2,h:view.box.h+pad*2}
  const candidates=new Map<string,Candidate[]>()
  let total=0
  const collect=(limit?:Rect)=>{
    candidates.clear();total=0
    for(const r of routes){
      const w=badgeWidth(p,r)*size+4,list:Candidate[]=[]
      let arc=0
      for(const run of d.legs.filter(l=>l.r===r&&!l.connecting).flatMap(l=>d.runs.get(l.id)||[]))for(let i=1;i<run.points.length;i++){
        const a=run.points[i-1],b=run.points[i],span=length(minus(b,a))
        if(span<.01)continue
        const u=canonical(unit(minus(b,a)))
        const along=Math.abs(u.x)*w/2+Math.abs(u.y)*h/2
        const margin=along+Math.min(radius,span/2)+4
        if(span>=2*margin){
          const lo=Math.min(dot(a,u),dot(b,u))+margin,hi=Math.max(dot(a,u),dot(b,u))-margin
          const from=Math.ceil(lo/step),to=Math.floor(hi/step)
          const start=dot(a,u)<dot(b,u)?a:b
          const add=(k:number,t:number,level:number)=>{
            const own=plus(start,scale(u,t-dot(start,u)))
            if(limit&&!inside(own,limit))return
            const {all,pos,over}=joined(r,own,u)
            // A combined badge is wide, so slots where it would cover another route's lane come last.
            list.push({r,all,pos,u,k,level:over?level-100:level,arc:arc+Math.abs(t-dot(a,u)),w:all.length>1?badgeWidth(p,codeOf(all))*size+4:w})
          }
          if(to-from>2000){arc+=span;continue}
          if(from<=to)for(let k=from;k<=to;k++)add(k,k*step,levelOf(k))
          else add(Number.NaN,(lo+hi)/2,-1)
        }
        arc+=span
      }
      candidates.set(r.id,list);total+=list.length
    }
  }
  collect()
  if(near&&total>20000)collect(near)

  const placed:Badge[]=[]
  const rectOf=(pos:XY,w:number):Rect=>({x:pos.x-w/2,y:pos.y-h/2,w,h})
  const crossing=(box:Rect,r:Route,u:XY)=>lineGrid.some(box,l=>l.id!==r.id&&Math.abs(cross(l.u,u))>.01&&crosses(l.a,l.b,box))
  const blocked=(box:Rect)=>hard.some(box,()=>true)
  const crowded=(box:Rect,r:Route,u:XY)=>soft.some(box,()=>true)||crossing(box,r,u)
  // Parallel routes on a shared corridor stack their badges at one slot, in lane order across it.
  const stack=(c:Candidate,members:Badge[])=>{
    const n=pt(-c.u.y,c.u.x),all=[...members.map(m=>({pos:m.pos,w:m.w,r:m.r})),{pos:c.pos,w:c.w,r:c.r}]
    all.sort((a,b)=>dot(a.pos,n)-dot(b.pos,n))
    const wide=Math.max(...all.map(a=>a.w))+2,tall=h+2
    const gap=Math.min(Math.abs(n.x)>1e-6?wide/Math.abs(n.x):Infinity,Math.abs(n.y)>1e-6?tall/Math.abs(n.y):Infinity)
    const centre=all.reduce((q,a)=>plus(q,a.pos),pt()),mid=scale(centre,1/all.length)
    return all.map((a,i)=>({r:a.r,w:a.w,pos:plus(mid,scale(n,(i-(all.length-1)/2)*gap))}))
  }
  // Returns the placement for a candidate, or undefined when it would cover something it may not.
  function attempt(c:Candidate,strict:boolean,ignoreSoft=false){
    const box=rectOf(c.pos,c.w)
    if(blocked(box))return
    const hits=placed.filter(b=>overlaps(rectOf(b.pos,b.w),box))
    if(!hits.length){
      if(strict&&!ignoreSoft&&crowded(box,c.r,c.u))return
      return {members:[] as Badge[],layout:[{r:c.r,w:c.w,pos:c.pos}]}
    }
    // Join a stack only on the same slot of a parallel corridor.
    const group=hits[0].group
    if(Number.isNaN(c.k)||hits.some(b=>b.group!==group)||group.some(b=>b.all.some(r=>c.all.includes(r))||b.k!==c.k||Math.abs(cross(b.u,c.u))>.01||Math.abs(cross(minus(b.pos,c.pos),c.u))>80))return
    const layout=stack(c,group)
    for(const q of layout){
      const box=rectOf(q.pos,q.w)
      if(blocked(box)||placed.some(b=>!group.includes(b)&&overlaps(rectOf(b.pos,b.w),box)))return
      if(strict&&!ignoreSoft&&crowded(box,q.r,c.u))return
    }
    return {members:group,layout}
  }
  function commit(c:Candidate,result:NonNullable<ReturnType<typeof attempt>>){
    if(!result.members.length){placed.push({r:c.r,all:c.all,pos:c.pos,w:c.w,u:c.u,k:c.k,group:[]});placed.at(-1)!.group.push(placed.at(-1)!);return}
    const group=result.members
    const badge:Badge={r:c.r,all:c.all,pos:c.pos,w:c.w,u:c.u,k:c.k,group}
    group.push(badge);placed.push(badge)
    for(const q of result.layout)group.find(b=>b.r===q.r)!.pos=q.pos
  }
  const order=[...routes].sort((a,b)=>candidates.get(a.id)!.length-candidates.get(b.id)!.length||p.routes.indexOf(a)-p.routes.indexOf(b))
  const tooClose=(c:Candidate,gap:number)=>placed.some(b=>b.all.includes(c.r)&&length(minus(b.pos,c.pos))<gap)
  // First, one badge for every route, near the middle of its line.
  for(const r of order){
    if(placed.some(b=>b.all.includes(r)))continue
    const list=candidates.get(r.id)!,end=list.reduce((m,c)=>Math.max(m,c.arc),0)
    const ranked=[...list].sort((a,b)=>Math.round(Math.abs(a.arc-end/2)/spacing)-Math.round(Math.abs(b.arc-end/2)/spacing)||b.level-a.level||a.arc-b.arc)
    for(const c of ranked){const got=attempt(c,true);if(got){commit(c,got);break}}
  }
  // Then more along each line, wherever the gap since its last badge allows.
  if(p.badgeEvery!=='one')for(const r of order){
    const ranked=[...candidates.get(r.id)!].sort((a,b)=>b.level-a.level||a.arc-b.arc)
    for(const c of ranked){
      if(tooClose(c,apart))continue
      const got=attempt(c,true)
      if(got)commit(c,got)
    }
  }
  let shown=placed
  if(view.box){
    const box=view.box
    shown=placed.filter(b=>inside(b.pos,box))
    // A route seen on screen without a badge there takes one in view, accepting a crowded spot if it must.
    for(const r of order){
      if(shown.some(b=>b.all.includes(r)))continue
      const centre=pt(box.x+box.w/2,box.y+box.h/2)
      const list=candidates.get(r.id)!.filter(c=>inside(c.pos,box)).sort((a,b)=>b.level-a.level||length(minus(a.pos,centre))-length(minus(b.pos,centre)))
      if(!list.length)continue
      let got:ReturnType<typeof attempt>,chosen:Candidate|undefined
      for(const c of list){got=attempt(c,true);if(got){chosen=c;break}}
      if(!got){
        let best=Infinity
        for(const c of list){
          const box=rectOf(c.pos,c.w),cost=(soft.some(box,()=>true)?1:0)+(crossing(box,c.r,c.u)?1:0)
          if(cost>=best)continue
          const option=attempt(c,true,true)
          if(option){best=cost;got=option;chosen=c}
        }
      }
      if(got&&chosen){commit(chosen,got);shown=placed.filter(b=>inside(b.pos,box))}
    }
  }else{
    // A route with no badge at all takes the least crowded open slot.
    for(const r of order){
      if(placed.some(b=>b.all.includes(r)))continue
      for(const c of candidates.get(r.id)!){const got=attempt(c,true,true);if(got){commit(c,got);break}}
    }
  }
  return shown.map(b=>({r:codeOf(b.all),pos:b.pos}))
}
