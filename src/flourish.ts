// Brief animations laid over a redraw: a new stop drops onto the map with a little bounce, and a line draws
// itself along each new stretch. Redraws replace the SVG, so each animation is restarted part way through
// on every redraw while it lasts, and nothing is left behind once it ends. Exports draw their own SVG.
import type {Project,XY} from './model.ts'
import type {Drawing} from './geometry.ts'
import {reducedMotionQuery} from './breakpoints.ts'

const still=reducedMotionQuery
const DROP=480,GROW_MAX=1000
// A stretch grows from where the line used to end (from) toward its new end (to); a new line grows from its start.
type Grow={start:number,from?:string,to?:string,loop?:boolean}
let project=''
let known=new Set<string>()
const lines=new Map<string,string>()
const born=new Map<string,number>()
const grows=new Map<string,Grow>()

// Notes what is new since the last redraw.
function notice(p:Project){
  const now=performance.now(),ids=p.stops.filter(s=>!s.bend).map(s=>s.id)
  const key=(r:Project['routes'][number])=>r.stops.join(' ')+(r.loop?' loop':'')
  if(p.id!==project){
    project=p.id;known=new Set(ids);born.clear();grows.clear();lines.clear()
    for(const r of p.routes)lines.set(r.id,key(r))
    return
  }
  const fresh=ids.filter(id=>!known.has(id))
  if(fresh.length<=24)for(const id of fresh)born.set(id,now)
  known=new Set(ids)
  const added=p.routes.filter(r=>!lines.has(r.id)).length
  for(const r of p.routes){
    const was=lines.get(r.id),next=key(r)
    if(was===next)continue
    lines.set(r.id,next)
    if(was===undefined){if(added<=4)grows.set(r.id,{start:now});continue}
    const old=was.replace(/ loop$/,'').split(' ').filter(Boolean),stops=r.stops
    const closed=!was.endsWith(' loop')&&!!r.loop
    if(closed&&old.join(' ')===stops.join(' ')){grows.set(r.id,{start:now,from:stops.at(-1),to:stops[0],loop:true});continue}
    if(!old.length||stops.length<=old.length)continue
    if(old.every((id,i)=>stops[i]===id))grows.set(r.id,{start:now,from:old.at(-1),to:stops.at(-1)})
    else if(old.every((id,i)=>stops[stops.length-old.length+i]===id))grows.set(r.id,{start:now,from:old[0],to:stops[0]})
  }
  for(const id of lines.keys())if(!p.routes.some(r=>r.id===id))lines.delete(id)
  for(const [id,t] of born)if(now-t>DROP)born.delete(id)
  for(const [id,g] of grows)if(now-g.start>GROW_MAX)grows.delete(id)
}

// The distance along a path nearest a point, and how far away the path passes.
function along(path:SVGPathElement,len:number,at:XY){
  const n=Math.max(8,Math.ceil(len/4))
  let best=0,near=Infinity
  for(let i=0;i<=n;i++){const d=len*i/n,q=path.getPointAtLength(d),far=Math.hypot(q.x-at.x,q.y-at.y);if(far<near){near=far;best=d}}
  return {d:best,near}
}

function drop(art:SVGGElement,id:string,age:number){
  for(const el of art.querySelectorAll<SVGGElement>(`g[data-kind="stop"][data-id="${id}"]`)){
    const inner=document.createElementNS('http://www.w3.org/2000/svg','g')
    inner.append(...el.childNodes);el.append(inner)
    inner.animate([
      {transform:'translate(0px,-16px) scale(.5)',opacity:0,easing:'cubic-bezier(.55,0,1,.45)'},
      {transform:'translate(0px,0px) scale(1.2,.76)',opacity:1,offset:.55,easing:'ease-out'},
      {transform:'translate(0px,0px) scale(.94,1.07)',offset:.78,easing:'ease-in-out'},
      {transform:'translate(0px,0px) scale(1,1)'}],{duration:DROP,delay:-age,fill:'both'})
  }
  for(const el of art.querySelectorAll<SVGElement>(`[data-kind="label"][data-id="${id}"]`))
    el.animate([{opacity:0},{opacity:0,offset:.45},{opacity:1}],{duration:DROP+120,delay:-age,fill:'both'})
}

function grow(art:SVGGElement,d:Drawing,id:string,g:Grow,age:number){
  const group=art.querySelector<SVGGElement>(`g[data-kind="route"][data-id="${id}"]`)
  const tracks=group?[...group.querySelectorAll<SVGPathElement>('path.track')].map(path=>({path,len:path.getTotalLength()})).filter(t=>t.len>0):[]
  if(!group||!tracks.length)return
  const from=g.from?d.stops.get(g.from):undefined,to=g.to?d.stops.get(g.to):undefined
  // The part of the line that grew, and the stretch of it already drawn before.
  let part=-1,start=0,end=0
  if(from&&to){
    let near=Infinity
    tracks.forEach((t,i)=>{const a=along(t.path,t.len,from);if(a.near<near){near=a.near;part=i;start=a.d}})
    if(part<0||near>30)return
    // Closing a loop draws the last stretch, back to the first stop where the path also starts.
    end=g.loop?tracks[part].len:along(tracks[part].path,tracks[part].len,to).d
    if(Math.abs(end-start)<2)return
  }
  const mask='grow-'+id
  const paths=tracks.map(({path,len},i)=>{
    const w=(Number(path.getAttribute('stroke-width'))||8)*2.6+16
    const dash=g.from?(i===part?`stroke-dasharray="${len} ${len}"`:''):`stroke-dasharray="${len} ${len}"`
    return `<path d="${path.getAttribute('d')}" fill="none" stroke="white" stroke-width="${w}" stroke-linejoin="round" ${dash}/>`
  }).join('')
  let defs=art.querySelector('defs.grows')
  if(!defs){defs=document.createElementNS('http://www.w3.org/2000/svg','defs');defs.setAttribute('class','grows');art.prepend(defs)}
  defs.insertAdjacentHTML('beforeend',`<mask id="${mask}" maskUnits="userSpaceOnUse" x="-1000000" y="-1000000" width="2000000" height="2000000">${paths}</mask>`)
  group.setAttribute('mask',`url(#${mask})`)
  const masked=[...defs.querySelectorAll<SVGPathElement>(`#${CSS.escape(mask)} path`)]
  masked.forEach((path,i)=>{
    if(g.from&&i!==part)return
    const len=tracks[i].len
    // A dash as long as the path, offset so only the stretch drawn before shows, slides to show it all.
    // Growing toward the path's end shows [0,start] first; growing toward its start shows [start,len].
    const offset=!g.from?len:end>start?len-start:-start
    const span=g.from?Math.abs(end-start):len
    const time=Math.min(GROW_MAX,Math.max(260,span*1.7))
    if(age>=time){path.removeAttribute('stroke-dasharray');return}
    path.animate([{strokeDashoffset:offset},{strokeDashoffset:0}],{duration:time,delay:-age,fill:'both',easing:'cubic-bezier(.3,.1,.25,1)'})
  })
}

export function flourish(p:Project,d:Drawing){
  notice(p)
  if(still.matches||!born.size&&!grows.size)return
  const art=document.querySelector<SVGGElement>('#art')
  if(!art)return
  const now=performance.now()
  for(const [id,t] of born)drop(art,id,now-t)
  for(const [id,g] of grows)grow(art,d,id,g,now-g.start)
}
