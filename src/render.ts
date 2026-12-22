import {hiddenInSource,insetSource} from './insets.ts'
import {transfersAt,showConnections} from './connections.ts'
import {Plane,Hospital,GraduationCap,Landmark,Trees,Trophy,Ship,SquareParking,ShoppingBag,Hotel,BookOpen,Star,MapPin} from 'lucide'
import {badgeKind,lineColor,themeFor,fonts,mix,dashArray,modeStyle,fillOf,type Landmark as SymbolName,type MapTheme as Theme} from './styles.ts'
import {normal,laneOffset,pointKey,type Band} from './corridors.ts'
import {runsOn,type Lettering,type Note,type Stop,type XY,type Project,type Settings,type Route,pt,plus,minus,mean,scale,length,unit,textColor,clamp,anchorFor,zoneFill,drawOrder} from './model.ts'
import {type Drawing,badgeWidth,nearest,rounded,coord,world,ARROW_HEAD} from './geometry.ts'
import {placeSegmentLabels} from './segmentLabels.ts'
import {placeBadges,endBadges,type BadgeView,type Rect} from './badges.ts'
import {routeInk,routeLayers,shapedStop,shapedInterchange,seedOf,scribbleCapsule,scrawlZone,squareEnds,badgeShape,dimensionLine,decoFrame,cityMark,chipPad,inside,type CarContext} from './bespoke.ts'
import {accent} from './tokens.ts'
declare const FONT_DATA:string
declare const EXTRA_FONTS:Record<string,string>
// Each face covers every weight, so single-weight faces are never synthetically bolded.
const face=(family:string,data:string)=>`@font-face{font-family:"${family}";src:url("data:font/woff2;base64,${data}") format("woff2");font-weight:100 1000;font-style:normal}`
export const fontFace=face('DM',FONT_DATA)
// DM Sans and the bundled faces named in used; all of them when used is omitted.
export function fontFaces(used?:string){
  return fontFace+Object.entries(EXTRA_FONTS).filter(([family])=>used===undefined||used.includes(family)).map(([family,data])=>face(family,data)).join('')
}
export const esc=(v:unknown)=>String(v).replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]!))
export type Camera={center:XY,scale:number,w:number,h:number}
export type Selection={kind:string,id:string}
export function tileLayer(p:Project,cam:Camera){
  const {lat,lon,z,opacity}=p.street
  // The map zoom can be fractional: tiles load at the nearest level and are scaled to fit.
  const level=clamp(Math.round(z+Math.log2(cam.scale)),0,19)
  const tile=256*2**(z-level)
  const origin=minus(pt(504,312),world(lat,lon,z))
  const top=minus(cam.center,pt(cam.w/2/cam.scale,cam.h/2/cam.scale))
  const first=scale(minus(top,origin),1/tile)
  const limit=2**level
  let body=''
  for(let x=Math.floor(first.x);x<=first.x+cam.w/cam.scale/tile;x++){
    for(let y=Math.floor(first.y);y<=first.y+cam.h/cam.scale/tile;y++){
      if(y<0||y>=limit)continue
      body+=`<image href="https://tile.openstreetmap.org/${level}/${(x%limit+limit)%limit}/${y}.png" x="${origin.x+x*tile}" y="${origin.y+y*tile}" width="${tile+.2}" height="${tile+.2}"/>`
    }
  }
  return `<g opacity="${opacity/100}" pointer-events="none">${body}</g>`
}
export function drawZone(points:XY[],color:string,fill=zoneFill({}),scrawl?:string){
  if(scrawl)return scrawlZone(points,color,fill,scrawl)
  return `<polygon points="${points.map(coord).join(' ')}" fill="${color}" fill-opacity="${fill}" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-dasharray="7 6"/>`
}
const at=(pos:XY)=>`translate(${coord(pos)})`
const data=(kind:string,id:string,i=0)=>`data-kind="${kind}" data-id="${id}" data-i="${i}"`
const halo=(r:number)=>`<circle r="${r}" fill="#8257ff" stroke="#7753f8" fill-opacity=".12" stroke-width="1.5" stroke-dasharray="4 3"/>`
const signs={Landmark:MapPin,Airport:Plane,Hospital,University:GraduationCap,Museum:Landmark,Park:Trees,Stadium:Trophy,Ferry:Ship,Parking:SquareParking,Shopping:ShoppingBag,Hotel,Library:BookOpen,Star}
export function sign(symbol:SymbolName,size:number){
  const children=signs[symbol][2]!.map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([key,v])=>key+'="'+v+'"').join(' ')+'/>').join('')
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" x="${-size/2}" y="${-size/2}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${children}</svg>`
}
function typeface(n:Lettering,style:Theme,size:number,weight:number){
  const b=style.bespoke,font=n.font||style.font
  // A fixed style's lettering applies only while the label keeps the style's font.
  const own=!!b&&font===style.font
  return `font-family="${fonts[font]}" font-weight="${n.bold===undefined?weight:n.bold?800:450}" font-size="${(n.size||size)*(own&&b.textScale||1)}"`+
    (own&&b.caps?' style="text-transform:uppercase"':'')+(own&&b.tracking?` letter-spacing="${b.tracking}"`:'')
}
// A route badge with its code, centred on 0,0.
export function routeBadge(t:Theme,r:Route,p:Project,color:string,w:number,h=26,size=15,outline=''){
  const b=badgeShape(t,w,h,color,p.routes.indexOf(r),outline,badgeKind(p,r.mode))
  const scale=t.bespoke?.textScale||1
  return `${b.shape}<text fill="${b.text}" font-family="${fonts[t.font]}" font-size="${size*Math.min(scale,1.25)}" font-weight="850" text-anchor="middle" dy="${b.dy?b.dy+'px':'.35em'}"${b.dy?' dominant-baseline="middle"':''}>${esc(r.code)}</text>`
}
export function drawNote(n:Note,style:Theme){
  const size=n.size
  const marker=n.symbol?`<g color="${textColor(n.color)}"><circle r="${size*1.15}" fill="${n.color}" stroke="white" stroke-width="2"/>${sign(n.symbol,size*1.38)}</g>`:''
  const label=n.hidden?'':`<text y="${n.symbol?size*2.22:0}" text-anchor="middle" ${typeface(n,style,size,700)}${n.italic?' font-style="italic"':''} fill="${style.dark?mix(n.color,'#ffffff',.6):n.color}" stroke="${style.paper}" stroke-width="2.8" paint-order="stroke">${esc(n.text)}</text>`
  return `<g ${data('note',n.id)} transform="${at(n)}">${marker}${label}</g>`
}
function rotation(band?:Band){
  return band?Math.atan2(band.axis.y,band.axis.x)*180/Math.PI:0
}
function serviceCodes(s:Stop,d:Drawing,served:Set<string>,pos:XY,anchor:string){
  const routes=d.routes.filter(r=>served.has(r.id)&&!r.hideCode)
  const widths=routes.map(r=>Math.max(17,8+7*r.code.length))
  const total=widths.reduce((a,b)=>a+b+2,0)-2
  const dy=(s.label.y<0?-1:1)*((s.size||14)/2+12)
  let x=anchor==='middle'?-total/2:anchor==='end'?-total:0
  const marks=routes.map((r,i)=>{
    const w=widths[i],color=d.colors.get(r.id)!
    const mark=`<g transform="translate(${x} ${dy})"><rect y="-8" width="${w}" height="16" rx="5" fill="${color}"/><text x="${w/2}" dy=".35em" font-family="${fonts['DM Sans']}" font-size="11" font-weight="800" fill="${textColor(color)}" text-anchor="middle">${esc(r.code)}</text></g>`
    x+=w+2
    return mark
  }).join('')
  return `<g ${data('label',s.id)} transform="${at(pos)}">${marks}</g>`
}
// In Route view each stop carries a chip for every route a rider can change to there, outlined for a
// walking transfer. Horizontal diagrams center the chips below the line and vertical ones set them to
// the left; the drawn layout puts them beside the stop's label, away from the line, or below the stop
// when its label is hidden. Long lists wrap into rows.
const chipWidth=(r:Route)=>Math.max(17,8+7*r.code.length)
function connectionChips(p:Project,v:Settings,d:Drawing,theme:Theme){
  const trunk=p.routes.find(r=>r.id===v.routeId)
  const boxes:Rect[]=[],stops=new Set<string>()
  if(!trunk)return {svg:'',boxes,stops}
  const transfers=transfersAt(p,v,trunk)
  let svg=''
  for(const s of d.stops.values()){
    if(s.bend||!d.counts.get(s.id))continue
    const list=transfers.get(s.id.split('-visit-')[0])
    if(!list)continue
    stops.add(s.id)
    let x=s.x,y=s.y+24,step=19,align:'start'|'middle'|'end'='middle',per=4
    const spot=d.straight?d.plan?.chips.get(s.id):undefined
    if(spot&&spot.x){x=s.x+spot.x;align=spot.x<0?'end':'start';per=3;y=s.y+spot.y-(spot.y?0:(Math.ceil(list.length/per)-1)*step/2);if(spot.y<0)step=-19}
    else if(spot&&spot.y<0){y=s.y+spot.y;step=-19}
    else if(spot&&spot.y>0)y=s.y+spot.y
    else if(d.straight&&d.view.layout==='vertical'){x=s.x-17;align='end';per=3;y=s.y-(Math.ceil(list.length/per)-1)*step/2}
    else if(!d.straight&&p.labels&&!s.hidden){
      const label=plus(s,s.label),up=s.label.y<0
      x=label.x;align=s.anchor||anchorFor(s.label);step=up?-19:19
      y=label.y+(up?-1:1)*((s.size||14)/2+12)
    }
    for(let row=0;row*per<list.length;row++){
      const items=list.slice(row*per,row*per+per),total=items.reduce((a,t)=>a+chipWidth(t.r)+3,0)-3
      let left=align==='middle'?x-total/2:align==='end'?x-total:x
      const top=y+row*step
      boxes.push({x:left-2,y:top-10,w:total+4,h:20})
      for(const {r,walk} of items){
        const w=chipWidth(r),color=lineColor(p,r)
        const shape=walk?`<rect y="-8" width="${w}" height="16" rx="5" fill="${theme.paper}" stroke="${color}" stroke-width="1.6"/>`:`<rect y="-8" width="${w}" height="16" rx="5" fill="${color}"/>`
        svg+=`<g class="connectionChip" transform="translate(${left} ${top})"><title>${esc((walk?'Walk to ':'Change to ')+r.code+' · '+r.name)}</title>${shape}<text x="${w/2}" dy=".35em" font-family="${fonts['DM Sans']}" font-size="11" font-weight="800" fill="${walk?color:textColor(color)}" text-anchor="middle">${esc(r.code)}</text></g>`
        left+=w+3
      }
    }
  }
  return {svg,boxes,stops}
}
// On a rounded corner the center of each stripe is slightly inside its vertex,
// and the stripe there runs along the corner's bisector.
function lanePoint(d:Drawing,id:string,stop:XY,band:Band,radius:number){
  const expected=plus(stop,scale(normal(band.axis),laneOffset(band,id)))
  // The direction comes from the whole track; a run can break at the vertex
  // where the line width changes, and then the corner is drawn sharp.
  const track=d.tracks.get(id)||[]
  let best=20,k=-1
  track.forEach((v,i)=>{const dist=length(minus(expected,v));if(dist<best){best=dist;k=i}})
  if(k<0)return {at:minus(expected,stop),axis:band.axis,sharp:false}
  const v=track[k],before=track[k-1],after=track[k+1]
  const a=before&&unit(minus(before,v)),b=after&&unit(minus(after,v))
  const axis=a&&b?minus(b,a):b||scale(a!,-1)
  let r=0
  for(const {points} of d.runs.get(id)||[])points.forEach((q,i)=>{
    if(i&&i<points.length-1&&length(minus(q,v))<.01)
      r=Math.min(radius,length(minus(points[i-1],q))/2,length(minus(points[i+1],q))/2)
  })
  const at=a&&b?plus(v,scale(plus(a,b),r*.25)):v
  const sharp=r<.5&&!!(a&&b)&&Math.abs(cross(a,b))>.01
  return {at:minus(at,stop),axis:unit(axis),sharp}
}
const cross=(a:XY,b:XY)=>a.x*b.y-a.y*b.x
const angle=(q:XY)=>Math.atan2(q.y,q.x)*180/Math.PI
// The cross-section of a shared band at a station. Where every lane turns
// together it follows the corner; where routes merge or split some lanes turn
// before or after the stop, so the station sits straight across the band.
function bandLanes(d:Drawing,s:Stop,band:Band,radius:number){
  const lanes=band.ids.map(id=>lanePoint(d,id,s,band,radius))
  const together=lanes.every(l=>Math.abs(cross(l.axis,lanes[0].axis))<.05)
  return together?lanes:band.ids.map(id=>({at:scale(normal(band.axis),laneOffset(band,id)),axis:band.axis,sharp:false}))
}
// One capsule spans the serving lanes. Lanes outside it stay continuous, and a
// lane inside it that skips the stop is drawn across the capsule, breaking its
// outline, so it reads as passing over the station.
function partialStation(d:Drawing,s:Stop,style:Theme,band:Band,served:Set<string>){
  const order=band.ids,inside=order.map((id,i)=>served.has(id)?i:-1).filter(i=>i>=0)
  const first=inside[0],last=inside.at(-1)!
  const fill=fillOf(style)
  const points=bandLanes(d,s,band,style.radius)
  const lanes=order.slice(first,last+1).map((id,i)=>({id,...points[first+i],width:band.widths.get(id)!}))
  const step=Math.min(...lanes.filter(l=>served.has(l.id)).map(l=>l.width+band.gap))
  const r=Math.min(5.8,step*.42),stroke=Math.min(2,step*.28),along=5.5
  const a=lanes[0],b=lanes.at(-1)!
  const across=minus(b.at,a.at),mid=scale(plus(a.at,b.at),.5)
  const rot=length(across)>.01?angle(across)-90:angle(a.axis)
  // Each end covers its edge lane fully, with a little margin.
  const cap=(l:{width:number})=>Math.max(r,l.width/2+stroke*.75)
  const height=length(across)+cap(a)+cap(b)
  const centre=plus(mid,scale(length(across)>.01?unit(across):pt(0,0),(cap(b)-cap(a))/2))
  let body=`<rect transform="translate(${coord(centre)}) rotate(${rot})" x="${-along}" y="${-height/2}" width="${along*2}" height="${height}" rx="${Math.min(along,height/2)}" fill="${fill}" stroke="${style.ink}" stroke-width="${stroke}"/>`
  const reach=along+stroke/2
  for(const l of lanes){
    if(served.has(l.id))continue
    const from=coord(minus(l.at,scale(l.axis,reach))),to=coord(plus(l.at,scale(l.axis,reach)))
    const dash=dashArray(d.styles.get(l.id)!.pattern,l.width)
    body+=`<path d="M${from}L${to}" stroke="${d.colors.get(l.id)}" stroke-width="${l.width}" stroke-dasharray="${dash}"/>`
  }
  return body
}
function station(d:Drawing,s:Stop,style:Theme,multi:boolean,band:Band|undefined,served:Set<string>,color:string){
  const ink=style.ink
  const shared=band&&band.ids.length>1
  // A board-game city is one dot, wide enough to cover every lane through it.
  if(style.stop==='city'&&shared&&served.size){
    const points=bandLanes(d,s,band,style.radius),a=points[0],b=points.at(-1)!
    const centre=scale(plus(a.at,b.at),.5),r=Math.max(multi?10:7.6,length(minus(b.at,a.at))/2+Math.max(...band.widths.values())/2+1.5)
    return `<g transform="translate(${coord(centre)})">${cityMark(style,r)}</g>`
  }
  // A circuit station across shared traces is one long gold pad spanning every lane.
  if(style.stop==='via'&&shared&&served.size){
    const points=bandLanes(d,s,band,style.radius),a=points[0],b=points.at(-1)!
    const across=minus(b.at,a.at),centre=scale(plus(a.at,b.at),.5),rot=length(across)>.01?angle(across)-90:angle(a.axis)
    return `<g transform="translate(${coord(centre)}) rotate(${rot})">${chipPad(style,multi?17:13,length(across)+Math.max(...band.widths.values())+8)}</g>`
  }
  const partial=shared&&band.ids.some(id=>!served.has(id))
  if(partial&&band.ids.some(id=>served.has(id)))return partialStation(d,s,style,band,served)

  if(multi&&shared){
    // Span the outer lanes where they are drawn, which on a rounded corner is
    // inside the stop's vertex and wider than a straight band.
    const points=bandLanes(d,s,band,style.radius),a=points[0],b=points.at(-1)!
    const across=minus(b.at,a.at),centre=scale(plus(a.at,b.at),.5)
    const edges=(band.widths.get(band.ids[0])!+band.widths.get(band.ids.at(-1)!)!)/2
    const height=Math.max(18,length(across)+edges+3)
    const rot=length(across)>.01?angle(across)-90:angle(a.axis)
    if(style.stop==='scribble')return `<g transform="translate(${coord(centre)}) rotate(${rot})">${scribbleCapsule(style,seedOf(s.id),15,height)}</g>`
    return `<g transform="translate(${coord(centre)}) rotate(${rot})"><rect x="-7.5" y="${-height/2}" width="15" height="${height}" rx="${squareEnds(style)?2:7.5}" stroke="${ink}" stroke-width="3" fill="${fillOf(style)}"/></g>`
  }
  if(!multi){
    // Sit on the drawn line and follow its direction, including round corners.
    const id=[...served][0]
    const lane=band&&id&&band.ids.includes(id)?lanePoint(d,id,s,band,style.radius):undefined
    const mark=stopSymbol(style,color,d.styles.get(id)?.stop,lane?lane.sharp&&style.stop==='square'?0:angle(lane.axis):rotation(band),seedOf(s.id))
    return lane&&length(lane.at)>.01?`<g transform="translate(${coord(lane.at)})">${mark}</g>`:mark
  }
  const shaped=shapedInterchange(style,seedOf(s.id))
  if(shaped)return shaped
  if(style.stop==='disc')return `<circle r="10" fill="${fillOf(style)}" stroke="${ink}" stroke-width="3"/>`
  const shape=style.stop==='square'?'rect x="-10.5" y="-10.5" width="21" height="21" rx="2"':'circle r="10.5"'
  return `<${shape} fill="${fillOf(style)}" stroke="${ink}" stroke-width="3.4"/>`
}
// Where a station's mark is drawn relative to its stop: on a rounded corner or a shared band the mark
// sits on the drawn lanes rather than on the stop's own point, and the selection ring follows it.
function stationCentre(d:Drawing,s:Stop,style:Theme,multi:boolean,band:Band|undefined,served:Set<string>):XY{
  if(!band)return pt(0,0)
  if(multi||band.ids.length>1&&band.ids.some(id=>served.has(id))&&(band.ids.some(id=>!served.has(id))||style.stop==='city'||style.stop==='via')){
    if(band.ids.length<2)return pt(0,0)
    const points=bandLanes(d,s,band,style.radius)
    return scale(plus(points[0].at,points.at(-1)!.at),.5)
  }
  const id=[...served][0]
  return id&&band.ids.includes(id)?lanePoint(d,id,s,band,style.radius).at:pt(0,0)
}
export function stopSymbol(style:Theme,color:string,percent=100,turn=0,seed=0){
  const shaped=shapedStop(style,color,seed)
  if(shaped)return `<g transform="scale(${percent/100})">${shaped}</g>`
  const shape=style.stop==='square'?'rect x="-6.8" y="-6.8" width="13.6" height="13.6" rx="2"':'circle r="6.8"'
  const mark=style.stop==='tick'?`<path transform="rotate(${turn})" d="M0 -10V10" stroke="${color}" stroke-width="5"/>`:
    style.stop==='disc'?'<circle r="4.5" fill="white"/>':
    `<${shape} fill="${fillOf(style)}" stroke="${style.ink}" stroke-width="2.9"/>`
  return `<g transform="scale(${percent/100})${style.stop==='square'&&turn%90?` rotate(${turn})`:''}">${mark}</g>`
}
// Where train-car track passes under parks and mountains it runs in tunnel; over lakes, the sea
// and broad rivers it crosses by ferry.
function carTerrain(p:Project):CarContext['terrain']{
  const areas=(kinds:string[])=>p.features.filter(f=>f.visible&&f.points.length>2&&kinds.includes(f.kind)).map(f=>f.points)
  const hills=areas(['Park','Mountains']),seas=areas(['Lake','Coast'])
  const rivers=p.features.filter(f=>f.visible&&['River','Stream'].includes(f.kind)&&f.width>=24&&f.points.length>1)
  if(!hills.length&&!seas.length&&!rivers.length)return
  const near=(q:XY,line:XY[],r:number)=>line.some((a,i)=>{
    if(!i)return false
    const b=line[i-1],e=minus(b,a),l=e.x*e.x+e.y*e.y,k=l?clamp(((q.x-a.x)*e.x+(q.y-a.y)*e.y)/l,0,1):0
    return length(minus(q,plus(a,scale(e,k))))<r
  })
  return q=>seas.some(ring=>inside(q,ring))||rivers.some(f=>near(q,f.points,f.width/2))?'ferry':hills.some(ring=>inside(q,ring))?'tunnel':undefined
}
// view says how the map is seen, for placing route badges; without it the whole map is seen at its own size.
export function artwork(p:Project,v:Settings,d:Drawing,sel?:Selection,flash?:string,edit=false,bends=false,view:BadgeView={scale:1}){
  const layers=artworkLayers(p,v,d,sel,flash,edit,bends,view)
  return layers.base+layers.labels+layers.service+layers.badges+layers.overlay
}
function artworkLayers(p:Project,v:Settings,d:Drawing,sel?:Selection,flash?:string,edit=false,bends=false,view:BadgeView={scale:1}){
  let zones='',hits='',paths='',stops='',texts='',codes='',handles='',labels='',service=''
  const hidden=hiddenInSource(d.single?undefined:p.insets)
  const theme=themeFor(p)
  const colors=d.colors
  const cars=theme.bespoke?.line==='cars',terrain=cars&&!d.single?carTerrain(p):undefined
  const show=(g:'transit'|'labels'|'zones')=>d.single||!p.hidden?.includes(g)
  const layer=(g:'transit'|'labels'|'zones',body:string)=>!show(g)||!body?'':edit&&p.locked?.includes(g)?'<g pointer-events="none">'+body+'</g>':body
  // In Route view, connection chips sit at their stops and the route's one badge goes around them.
  const taken:Rect[]=[]
  const chips=d.single&&show('transit')&&showConnections(v)?connectionChips(p,v,d,theme):undefined
  if(chips){service+=chips.svg;taken.push(...chips.boxes)}
  for(const start of show('transit')?endBadges(p,v,d,taken):[]){
    const {r,pos,from,out,size,moved}=start,color=colors.get(r.id)!,run=d.runs.get(r.id)![0]
    // A badge moved off the line's axis stands on its own, without the stub joining it to the line.
    const across=Math.abs((pos.x-from.x)*out.y-(pos.y-from.y)*out.x),w=badgeWidth(p,r)
    if(!moved||across<=4)paths+=`<g class="endStub" stroke-linecap="round" stroke-linejoin="round" fill="none">${routeInk(theme,[from,pos],color,run.width,dashArray(d.styles.get(r.id)!.pattern,run.width),p.routes.indexOf(r))}</g>`
    const chosen=edit&&sel?.kind==='endBadge'&&sel.id===r.id
    codes+=`<g class="routeBadge endBadge" ${edit?data('endBadge',r.id):'pointer-events="none"'} transform="${at(pos)} scale(${size})">${edit?`<rect x="${-w/2-6}" y="-19" width="${w+12}" height="38" rx="8" fill="transparent"${chosen?` stroke="${accent}" stroke-width="1.5" stroke-dasharray="4 3"`:''}/>`:''}${routeBadge(theme,r,p,color,w,26,15,theme.paper)}</g>`
  }
  // Labels on a stretch of line follow it into every view. One too long for its stretch is left out,
  // and outlined while editing.
  if(show('labels'))for(const l of placeSegmentLabels(p,v,d,taken)){
    if(!l.fits&&!edit)continue
    const n=l.note,fill=theme.dark?mix(n.color,'#ffffff',.6):n.color
    const mark=l.mark?`<path pointer-events="none" d="M${coord(l.mark[0])}L${coord(l.mark[1])}" stroke="${fill}" stroke-width="1.6" stroke-dasharray="3 2.5" fill="none"/>`:''
    const w=n.text.length*n.size*.55+4,h=n.size+2,left=l.anchor==='middle'?-w/2:l.anchor==='end'?-w:0
    const outline=l.fits?'':`<rect x="${left-3}" y="${-h/2-3}" width="${w+6}" height="${h+6}" rx="3" fill="none" stroke="${accent}" stroke-width="1.5" stroke-dasharray="4 3"/>`
    texts+=`${mark}<g ${data('note',n.id)} class="segmentLabel" transform="${at(l.pos)}${l.angle?` rotate(${l.angle.toFixed(2)})`:''}"><text text-anchor="${l.anchor}" dy=".35em" ${typeface(n,theme,n.size,600)}${n.italic?' font-style="italic"':''} fill="${fill}" stroke="${theme.paper}" stroke-width="2.8" paint-order="stroke">${esc(n.text)}</text>${outline}</g>`
  }
  const peers=new Set<string>()
  if(edit&&sel&&colors.has(sel.id)){
    const mine=(id:string)=>id===sel.id||id.startsWith(sel.id+'/')
    for(const band of d.bands.values())if(band.ids.some(mine))for(const id of band.ids)if(!mine(id))peers.add(id)
  }
  if(!d.single){
    for(const z of p.zones.filter(z=>z.visible&&runsOn(z,v.serviceDay))){
      const mid=plus(mean(z.points),z.label)
      zones+=`<g ${data('zone',z.id)}>${drawZone(z.points,z.color,zoneFill(z),theme.bespoke?.scrawl?z.id:undefined)}</g>`
      if(p.labels&&show('zones'))texts+=`<text ${data('zoneLabel',z.id)} transform="${at(mid)}" text-anchor="middle" ${typeface(z.font||!theme.bespoke?.regionFont?z:{...z,font:theme.bespoke.regionFont},theme,14,theme.bespoke?.regions?400:750).replace(theme.bespoke?.regions?/ letter-spacing="[^"]*"/:/$^/,'')} fill="${theme.bespoke?.regions?theme.bespoke.accent||theme.ink:theme.dark?mix(z.color,'#ffffff',.38):z.color}"${theme.bespoke?.regions?' letter-spacing=".55em"':''}>${esc(z.name)}</text>`
      // Between corners, a + handle adds a corner there: click it, or drag it to place the new corner.
      if(edit&&sel?.id===z.id)handles+=z.points.map((q,i)=>{
        const next=z.points[(i+1)%z.points.length]
        return length(minus(next,q))<30?'':`<g ${data('zoneMid',z.id,i+1)} transform="${at(mean([q,next]))}"><circle r="10" fill="transparent"/><circle r="5" fill="white" stroke="${z.color}" stroke-width="1.6"/><path d="M-3 0H3M0 -3V3" stroke="${z.color}" stroke-width="1.5"/></g>`
      }).join('')+z.points.map((q,i)=>`<circle ${data('vertex',z.id,i)} transform="${at(q)}" r="6" fill="white" stroke="${z.color}" stroke-width="3"/>`).join('')
    }
    for(const n of p.notes)if(!n.on)texts+=drawNote(n,theme)
  }
  // Lines are drawn in stacking order so a route brought to front covers the others where they cross; connecting routes go last.
  // Casings, halos and pads of every line, bottom layer first, drawn beneath all lines (see routeLayers).
  const casings:string[]=[]
  const rank=new Map(drawOrder(p.routes).map((r,i)=>[r.id,i]))
  const stacked=d.legs.map((leg,i)=>({leg,i})).sort((a,b)=>+!!a.leg.connecting-+!!b.leg.connecting||(rank.get(a.leg.r.id)??0)-(rank.get(b.leg.r.id)??0)||a.i-b.i).map(o=>o.leg)
  if(show('transit'))for(const leg of stacked){
    const r=leg.r,color=colors.get(leg.id)!
    const selected=sel?.id===r.id&&!leg.connecting
    // Car spaces stop short of each station the route serves; interchanges keep a wider berth.
    // Hand-drawn lines settle near the stations so their marks stay on the line.
    const context:CarContext={terrain,stops:leg.stops.flatMap(id=>{const q=d.stops.get(id);return q&&!q.bend?[{at:q as XY,clear:(d.counts.get(id)||0)>1?15:12}]:[]})}
    let ink=''
    const under:string[]=[]
    const style=d.styles.get(leg.id)!
    for(const run of d.runs.get(leg.id)||[]){
      const line=rounded(run.points,theme.radius)
      if(edit&&!leg.connecting)hits+=`<path data-hit="${r.id}" ${leg.branch?`data-branch="${leg.branch.id}"`:''} ${selected&&!d.single?'class="moveRoute"':''} fill="none" d="${line}" stroke="${selected?color:'transparent'}" stroke-opacity=".20" stroke-width="19"/>`
      const dash=dashArray(style.pattern,run.width)
      const drawn=routeLayers(theme,run.points,color,run.width,dash,p.routes.indexOf(r),context)
      drawn.under.forEach((k,i)=>under[i]=(under[i]||'')+k)
      // Vehicles follow the main line's track; branches and connecting routes draw the same ink without it.
      ink+=leg.branch||leg.connecting?drawn.over.replaceAll('class="track"','class="legTrack"'):drawn.over
    }
    for(const c of d.caps)if(c.id===leg.id){
      ink+=arrowCap(theme,c,color,dashArray(style.pattern,c.width),p.routes.indexOf(r))
      if(edit&&!leg.connecting)hits+=`<path data-hit="${r.id}" ${leg.branch?`data-branch="${leg.branch.id}"`:''} fill="none" d="M${coord(c.from)}L${coord(c.tip)}" stroke="transparent" stroke-width="19"/>`
    }
    const kind=leg.connecting?'data-kind="connection" data-id="'+r.id+'"':data('route',r.id)
    under.forEach((k,i)=>casings[i]=(casings[i]||'')+`<g ${peers.has(leg.id)?'opacity=".42" ':''}stroke-linecap="round" stroke-linejoin="round" fill="none">${k}</g>`)
    paths+=`<g ${kind} ${leg.branch?`data-branch="${leg.branch.id}"`:''} ${edit&&selected&&!d.single?'class="moveRoute"':''} ${peers.has(leg.id)?'opacity=".42"':''} stroke-linecap="round" stroke-linejoin="round" fill="none">${ink}</g>`
  }
  // A connecting route drawn as an arrow carries its badge at the tip.
  if(show('transit')&&d.single)for(const leg of d.legs){
    if(!leg.arrow)continue
    const c=d.caps.find(k=>k.id===leg.id)
    if(!c)continue
    const w=badgeWidth(p,leg.r)*.8,reach=Math.abs(c.dir.x)*w/2+Math.abs(c.dir.y)*12+8
    codes+=`<g class="routeBadge arrowBadge" ${edit?`data-kind="arrow" data-id="${esc(leg.id)}"`:'pointer-events="none"'} transform="${at(plus(c.tip,scale(unit(c.dir),reach)))} scale(.8)">${edit?'<rect x="-24" y="-18" width="48" height="36" fill="transparent"/>':''}${routeBadge(theme,leg.r,p,colors.get(leg.id)!,badgeWidth(p,leg.r),26,15,theme.paper)}</g>`
  }
  // A connecting route's loop carries its badge, which also moves it.
  if(show('transit')&&d.plan)for(const t of d.plan.detours){
    if(!t.label)continue
    const q=d.plan.pos.get(t.badge)!,want=pt(q.x*d.view.sx,q.y*d.view.sy)
    let pos:XY|undefined
    for(const leg of d.legs)if(leg.via&&leg.r===t.route){
      const track=d.tracks.get(leg.id)||[]
      for(let i=1;i<track.length;i++){
        const near=nearest(want,track[i-1],track[i])
        if(!pos||length(minus(near,want))<length(minus(pos,want)))pos=near
      }
    }
    if(!pos)continue
    codes+=`<g class="routeBadge detourBadge" ${edit?data('detour',t.key):'pointer-events="none"'} transform="${at(pos)} scale(.8)">${edit?'<rect x="-24" y="-18" width="48" height="36" fill="transparent"/>':''}${routeBadge(theme,t.route,p,colors.get(t.route.id)??lineColor(p,t.route),badgeWidth(p,t.route),26,15,theme.paper)}</g>`
  }
  if(show('transit')){
    const size=(p.badgeScale??100)/100
    for(const {r,pos} of placeBadges(p,v,d,view,taken)){
      if(hidden('badges',pos))continue
      codes+=`<g class="routeBadge" pointer-events="none" transform="${at(pos)} scale(${size})">${routeBadge(theme,r,p,colors.get(r.id)!,badgeWidth(p,r),26,15,theme.paper)}</g>`
    }
  }
  // A shaped diagram's bends, as diamonds to drag; the selected one filled.
  if(edit&&d.straight&&d.plan&&show('transit'))for(const ids of d.plan.bends.values())for(const id of ids){
    const q=d.plan.pos.get(id)!,on=sel?.id===id
    handles+=`<g ${data('dbend',id)} transform="${at(pt(q.x*d.view.sx,q.y*d.view.sy))}"><circle r="12" fill="transparent"/><rect x="-5.5" y="-5.5" width="11" height="11" rx="2" transform="rotate(45)" fill="${on?accent:'white'}" stroke="${accent}" stroke-width="2.5"/></g>`
  }
  // A walking transfer joins two stations with a hollow bar, and each end
  // becomes an interchange marker.
  const linked=new Set<string>()
  if(show('transit')&&!d.single)for(const [a,b] of p.transfers||[]){
    const u=d.stops.get(a),w=d.stops.get(b)
    if(!u||!w||!d.counts.get(a)||!d.counts.get(b))continue
    linked.add(a);linked.add(b)
    stops+=transferBar(u,w,theme)
  }
  if(show('transit'))for(const s of d.stops.values()){
    if(s.bend){
      if(edit&&!d.single&&(bends||sel?.id===s.id||d.legs.some(l=>l.r.id===sel?.id&&l.stops.includes(s.id))))
        handles+=`<g ${data('stop',s.id)} transform="${at(s)}"><circle r="12" fill="transparent"/><rect x="-5.5" y="-5.5" width="11" height="11" rx="2" transform="rotate(45)" fill="white" stroke="${accent}" stroke-width="2.5"/></g>`
      continue
    }
    const count=d.counts.get(s.id)
    if(count===0&&!(edit&&!d.single&&sel?.id===s.id))continue
    const multi=(count||0)>1||linked.has(s.id)||!!chips?.stops.has(s.id)
    const band=d.bands.get(pointKey(s)),served=d.service.get(s.id)||new Set<string>()
    const color=colors.get([...served][0])||theme.ink
    stops+=`<g ${data('stop',s.id)} transform="${at(s)}">
      ${edit?'<circle r="14" fill="transparent"/>':''}${sel?.id===s.id?`<g transform="translate(${coord(stationCentre(d,s,theme,multi,band,served))})">${halo(16)}</g>`:''}
      <g ${flash===s.id?'class="pop"':''}>${station(d,s,theme,multi,band,served,color)}</g>
    </g>`
    if(!p.labels||s.hidden||count===0)continue
    const spot=d.straight?d.labelSpots.get(s.id)||(d.view.layout==='horizontal'?{delta:pt(0,-17),anchor:'start' as const,rotate:-42}:{delta:pt(18,0),anchor:'start' as const,rotate:0}):undefined
    const delta=spot?spot.delta:s.label
    const anchor=spot?spot.anchor:s.anchor||anchorFor(delta)
    if(hidden('labels',s)||hidden('labels',plus(s,delta)))continue
    // Corbusier labels hang from leader lines; Rohan labels open with an illuminated capital.
    if(theme.bespoke?.leaders&&!d.straight&&length(delta)>16)labels+=leader(s,delta,theme)
    const name=theme.bespoke?.initials&&s.name?`<tspan font-size="1.45em" fill="${theme.bespoke.accent||theme.ink}">${esc(s.name.slice(0,1))}</tspan>${esc(s.name.slice(1))}`:esc(s.name)
    // A scrawled style tilts each name a little and lets it ride off the baseline, seeded by the stop.
    const seed=theme.bespoke?.scrawl?seedOf(s.id):0
    const tilt=seed?` rotate(${((seed%97)/97*3-1.5).toFixed(2)})`:''
    const place=`transform="${at(plus(s,delta))}${spot?.rotate?` rotate(${spot.rotate})`:''}${tilt}"`
    labels+=`<text class="label" ${data('label',s.id)} ${place} dy="${seed?(.34+((seed%53)/53-.5)*.12).toFixed(3):'.34'}em" text-anchor="${anchor}" fill="${multi&&theme.bespoke?.accent||theme.ink}" ${typeface(s,theme,multi?15:14,multi?780:theme.weight)} stroke="${theme.paper}" stroke-opacity=".86" stroke-width="3" stroke-linejoin="round" paint-order="stroke">${name}</text>`
    if(!d.single&&p.codes&&d.passes.has(s.id)&&!hidden('badges',s)&&!hidden('badges',plus(s,delta)))service+=serviceCodes(s,d,served,plus(s,delta),anchor)
  }
  const key=!d.single&&p.legend?.on?legend(p,d,theme,linked.size>0,v):''
  const ends=d.legs.filter(l=>!l.connecting).flatMap(r=>{const at=r.stops.map(id=>d.stops.get(id)).filter(s=>s&&!s.bend);return at.length>1?[at[0]!,at.at(-1)!]:[]})
  const dimension=!d.single&&show('transit')&&theme.bespoke?.furniture?.includes('dimension')?dimensionLine(theme,ends,p.grid,Math.min(...[...d.stops.values()].filter(s=>!s.bend&&d.counts.get(s.id)).map(s=>s.y-(p.labels?18:0)))):''
  return {
    base:layer('zones',zones)+layer('transit',hits+(casings.length?`<g class="casings" pointer-events="none">${casings.join('')}</g>`:'')+paths+stops)+layer('labels',texts),
    labels:layer('labels',labels),service:layer('labels',service),badges:layer('labels',codes),
    overlay:layer('labels',dimension+key)+handles
  }
}
// A thin leader from the label back to its station, ending in an arrowhead.
function leader(s:XY,delta:XY,theme:Theme){
  const dir=unit(delta),tip=plus(s,scale(dir,9)),end=plus(s,scale(dir,length(delta)-5)),n=pt(dir.y,-dir.x)
  const head=`M${coord(tip)}L${coord(plus(plus(tip,scale(dir,6)),scale(n,2.4)))}L${coord(plus(plus(tip,scale(dir,6)),scale(n,-2.4)))}Z`
  return `<g pointer-events="none" stroke="${theme.ink}" stroke-opacity=".7"><path d="M${coord(tip)}L${coord(end)}" stroke-width=".9"/><path d="${head}" fill="${theme.ink}" stroke="none"/></g>`
}
export function transferBar(a:XY,b:XY,style:Theme){
  const line=`M${coord(a)}L${coord(b)}`
  return `<g pointer-events="none" stroke-linecap="round"><path d="${line}" stroke="${style.ink}" stroke-width="9"/><path d="${line}" stroke="${fillOf(style)}" stroke-width="3.6"/></g>`
}
// Rough text width, enough to size the legend box around its rows.
const textWidth=(text:string,size:number)=>text.length*size*.56
// The legend lists what is drawn: routes (grouped by mode when there are
// several), the station symbols in use and the visible zones.
export function legend(p:Project,d:Drawing,style:Theme,transfers:boolean,v:Settings){
  const l=p.legend!,font=fonts[style.font],ink=style.ink,muted=mix(ink,style.paper,.42)
  const fill=fillOf(style)
  const routes=d.routes.filter(r=>r.stops.length>1)
  const modes=[...new Set(routes.map(r=>r.mode))]
  const grouped=l.byMode!==false&&modes.length>1
  const rows:{h:number,w:number,draw:(y:number)=>string}[]=[]
  const heading=(text:string)=>rows.push({h:24,w:textWidth(text,11)+4,draw:y=>`<text x="0" y="${y+16}" font-size="11" font-weight="800" letter-spacing=".06em" fill="${muted}">${esc(text.toUpperCase())}</text>`})
  const row=(mark:string,text:string)=>rows.push({h:27,w:66+textWidth(text,13.5),draw:y=>`<g transform="translate(0 ${y+13.5})">${mark}<text x="66" dy=".35em" font-size="13.5" font-weight="560" fill="${ink}">${esc(text)}</text></g>`})
  const routeRow=(r:Route)=>{
    const color=d.colors.get(r.id)!,m=modeStyle(p,r.mode),width=Math.min(style.width*m.width/100,9)
    const w=Math.min(badgeWidth(p,r)*.74,34)
    row(`<g transform="translate(${w/2} 0)">${routeBadge({...style,badge:Math.min(style.badge,6)},r,p,color,w,19,11.5)}</g>`+
      `<path d="M${w+7} 0H52" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-dasharray="${dashArray(r.pattern??m.pattern,width)}"/>`,r.name)
  }
  if(grouped)for(const mode of modes){heading(mode);routes.filter(r=>r.mode===mode).forEach(routeRow)}
  else{if(routes.length)heading('Routes');routes.forEach(routeRow)}
  if(l.symbols!==false&&routes.length){
    heading('Stations')
    const counts=[...d.counts.values()]
    const first=d.colors.get(routes[0].id)!,w=Math.min(style.width,9)
    row(`<path d="M6 0H50" stroke="${first}" stroke-width="${w}" stroke-linecap="round"/><g transform="translate(28 0)">${stopSymbol(style,first)}</g>`,'Stop')
    if(counts.some(n=>n>1)||transfers)row(`<g transform="translate(28 0)"><circle r="8.5" fill="${fill}" stroke="${ink}" stroke-width="3"/></g>`,'Interchange')
    if(transfers)row(`<g transform="translate(0 0)">${transferBar(pt(14,0),pt(42,0),style)}<circle cx="11" r="6.5" fill="${fill}" stroke="${ink}" stroke-width="2.6"/><circle cx="45" r="6.5" fill="${fill}" stroke="${ink}" stroke-width="2.6"/></g>`,'Walking transfer')
    if(d.passes.size)row(`<path d="M6 0H50" stroke="${muted}" stroke-width="5" stroke-linecap="round"/><rect x="22.5" y="-8" width="11" height="16" rx="5.5" fill="${fill}" stroke="${ink}" stroke-width="2"/>`,'Some routes pass without stopping')
  }
  const zones=l.zones===false||p.hidden?.includes('zones')?[]:p.zones.filter(z=>z.visible&&runsOn(z,v.serviceDay))
  if(zones.length){
    heading('Service zones')
    for(const z of zones)row(`<rect x="6" y="-9" width="44" height="18" rx="3" fill="${z.color}" fill-opacity="${Math.min(1,zoneFill(z)*1.4)}" stroke="${z.color}" stroke-width="2" stroke-dasharray="5 4"/>`,z.name)
  }
  const title=l.title??'Legend'
  const pad=16,head=title?32:4
  const width=Math.max(170,textWidth(title,16)+8,...rows.map(r=>r.w))+pad*2
  let y=head+pad-6,body=''
  for(const r of rows){body+=r.draw(y);y+=r.h}
  const height=y+pad-4
  return `<g data-kind="legend" data-id="legend" transform="${at(l)}" font-family="${font}">
    <rect width="${width}" height="${height}" rx="${style.bespoke?.gold?0:10}" fill="${fill}" fill-opacity=".96" stroke="${mix(ink,style.paper,.75)}" stroke-width="1.5"/>${style.bespoke?.gold?decoFrame(style,width,height):''}
    ${title?`<text x="${pad}" y="${pad+15}" font-size="16" font-weight="800" fill="${ink}">${esc(title)}</text>`:''}
    <g transform="translate(${pad} 0)">${body}</g></g>`
}
// The dots reach a screen beyond each edge, so a pan or a zoom out shows them before the redraw.
export function grid(p:Project,cam:Camera){
  const g=p.grid*(cam.scale*p.grid<8?4:1)
  const x=cam.center.x-cam.w/2/cam.scale,y=cam.center.y-cam.h/2/cam.scale
  return `<defs><pattern id="dots" x="0" y="0" width="${g}" height="${g}" patternUnits="userSpaceOnUse">
  <circle cx="${g/2}" cy="${g/2}" r="${clamp(cam.scale,.85,1.35)/cam.scale}" fill="${mix(themeFor(p).paper,themeFor(p).ink,.16)}"/></pattern></defs>
  <rect x="${x-g-cam.w/cam.scale}" y="${y-g-cam.h/cam.scale}" width="${cam.w/cam.scale*3+g*2}" height="${cam.h/cam.scale*3+g*2}" transform="translate(${-g/2} ${-g/2})" pointer-events="none" fill="url(#dots)"/>`
}

// A shared snapshot omits selection handles, editor tiles, vehicles and the legend.
// Empty space inside a source selects it, while features above it still receive clicks.
export function insetSourceHits(p:Project){
  return p.insets?.map((i,n)=>{
    if(!i.visible||!i.showSource)return ''
    const {x,y,width,height}=insetSource(i)
    return `<rect data-inset="${n}" data-source x="${x}" y="${y}" width="${width}" height="${height}" fill="transparent"/>`
  }).join('')??''
}
export function insetArt(p:Project,v:Settings,d:Drawing,base:string,editing=false,viewScale=1,selected?:number,sourceSelected=false){
  if(d.single||!p.insets?.some(i=>i.visible))return ''
  const theme=themeFor(p),key=editing?'liveInset':'exportInset'
  // Each inset reuses the same geometry and selects its own annotation layers.
  // Badges are placed for the closest inset, so each inset shows enough of them.
  const zoom=Math.max(...p.insets.filter(i=>i.visible).map(i=>i.zoom))
  const layers=artworkLayers({...p,insets:undefined,legend:undefined},v,d,undefined,undefined,false,false,{scale:zoom})
  // The overlay holds map-wide marks such as the legend and dimension line, which insets leave out.
  const clean=Object.entries(layers).filter(([name])=>name!=='overlay').map(([name,body])=>
    `<g id="${key}-${name}">${name==='base'?base:''}${body}</g>`).join('').replaceAll('terrain-',key+'-').replace(/ data-(kind|id|i)="[^"]*"/g,'')
  const shadow=p.insets.some(i=>i.visible&&i.style==='Lifted')?
    `<filter id="${key}Shadow" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#080f20" flood-opacity="${theme.dark?.55:.23}"/></filter>`:''
  let sourceHandles=''
  const sources=p.insets.map((i,n)=>{
    if(!i.visible||!i.showSource)return ''
    const active=editing&&sourceSelected&&selected===n
    const {x,y,width,height,lines}=insetSource(i)
    if(active){
      const pad=Math.min(9/viewScale,width/4,height/4),r=pad/2
      sourceHandles=['nw','ne','sw','se'].map(corner=>{
        const cx=corner.includes('w')?x:x+width,cy=corner.includes('n')?y:y+height
        return `<g transform="translate(${cx} ${cy})">
          <rect x="${-r}" y="${-r}" width="${2*r}" height="${2*r}" rx="${r*.35}" fill="white" stroke="${accent}" stroke-width="${r*.44}" pointer-events="none"/>
          <rect data-inset="${n}" data-source data-edge="${corner}" style="cursor:${corner}-resize" x="${-pad}" y="${-pad}" width="${2*pad}" height="${2*pad}" fill="transparent"/>
        </g>`
      }).join('')
    }
    const bounds=`x="${x}" y="${y}" width="${width}" height="${height}"`
    return `<g class="insetSource" pointer-events="none" fill="none" stroke="${active?accent:theme.ink}" stroke-linejoin="round">
      ${lines.map(([a,b])=>`<path d="M${coord(a)}L${coord(b)}" stroke-width="1.25" opacity=".42"/>`).join('')}
      <rect ${bounds} stroke-width="${active?2.5/viewScale:1.8}" stroke-dasharray="6 4" opacity="${active?1:.68}"/>
      ${editing?`<rect ${bounds} data-inset="${n}" data-source class="${active?'movable':''}" fill="${active?accent:'none'}" fill-opacity=".09" stroke="transparent" stroke-width="${12/viewScale}"/>`:''}
    </g>`
  }).join('')
  return `<defs>${shadow}${clean}</defs>`+sources+p.insets.map((i,n)=>{
    if(!i.visible)return ''
    const {width:w,height:h,center:c,frame:f,zoom:z}=i
    const box=`${c.x-w/2/z} ${c.y-h/2/z} ${w/z} ${h/z}`
    const content=['base']
    if(!i.hideStopLabels)content.push('labels')
    if(!i.hideStopLabels&&!i.hideBadges)content.push('service')
    if(!i.hideBadges)content.push('badges')
    const lifted=i.style==='Lifted',double=i.style==='Double'
    const active=editing&&!sourceSelected&&selected===n
    const offset=3/viewScale
    const pad=Math.min((active?9:6)/viewScale,w/6,h/6)
    const radius=Math.min(4.5/viewScale,pad*.65)
    const edges=active?['n','s','e','w','nw','ne','sw','se'].map(edge=>{
      const x=edge.includes('w')?0:edge.includes('e')?w:null
      const y=edge.includes('n')?0:edge.includes('s')?h:null
      const grip=active?`<rect class="insetGrip" pointer-events="none" x="${f.x+(x??w/2)-radius}" y="${f.y+(y??h/2)-radius}" width="${2*radius}" height="${2*radius}" rx="${radius*.35}" fill="white" stroke="${accent}" stroke-width="${radius*.44}"/>`:''
      return `<rect data-edge="${edge}" style="cursor:${edge}-resize" x="${f.x+(x===null?0:x-pad)}" y="${f.y+(y===null?0:y-pad)}" width="${x===null?w:2*pad}" height="${y===null?h:2*pad}" fill="transparent"/>${grip}`
    }).join(''):''
    return `<g ${editing?'data-inset="'+n+'" class="'+(active?'movable':'')+'"':''}>
      <rect x="${f.x}" y="${f.y}" width="${w}" height="${h}" fill="${theme.paper}" ${lifted?`filter="url(#${key}Shadow)"`:''}/>
      <svg class="insetContent" x="${f.x}" y="${f.y}" width="${w}" height="${h}" viewBox="${box}" overflow="hidden" pointer-events="none">${content.map(name=>`<use href="#${key}-${name}"/>`).join('')}</svg>
      <rect class="insetFrame" x="${f.x}" y="${f.y}" width="${w}" height="${h}" fill="transparent" stroke="${theme.ink}" stroke-width="${lifted?1:2}" stroke-opacity="${lifted?.32:1}" ${i.style==='Dashed'?'stroke-dasharray="8 5"':''}/>
      ${double?`<rect x="${f.x+3}" y="${f.y+3}" width="${w-6}" height="${h-6}" fill="none" stroke="${theme.paper}" stroke-width="4"/><rect x="${f.x+5}" y="${f.y+5}" width="${w-10}" height="${h-10}" fill="none" stroke="${theme.ink}" stroke-width="1.25"/>`:''}
      ${active?`<rect pointer-events="none" x="${f.x-offset}" y="${f.y-offset}" width="${w+2*offset}" height="${h+2*offset}" fill="none" stroke="${accent}" stroke-width="${1.5/viewScale}"/>`:''}${edges}
    </g>`
  }).join('')+sourceHandles
}

// An arrowhead says the line continues beyond the map: the line runs on from the end of its track, then
// ends in a filled triangle in the line color. Fixed styles keep their own treatment of the line.
export function arrowCap(t:Theme,c:{from:XY,tip:XY,dir:XY,width:number},color:string,dash:string,index:number){
  const head=c.width*ARROW_HEAD,half=c.width,n=pt(-c.dir.y,c.dir.x)
  const base=minus(c.tip,scale(c.dir,head))
  const line=length(minus(base,c.from))>.5&&dot(minus(base,c.from),c.dir)>0?routeInk(t,[c.from,plus(base,scale(c.dir,head*.3))],color,c.width,dash,index).replaceAll('class="track"',''):''
  const tri=(h:number,w:number)=>{const b=minus(c.tip,scale(c.dir,h));return `M${coord(c.tip)}L${coord(plus(b,scale(n,w)))}L${coord(minus(b,scale(n,w)))}Z`}
  const line2=t.bespoke?.line
  if(line2==='mono')return line+`<path class="arrowCap" d="M${coord(plus(base,scale(n,half*1.2)))}L${coord(c.tip)}L${coord(minus(base,scale(n,half*1.2)))}" stroke="${color}" stroke-width="${Math.max(1.6,c.width*.45)}" stroke-linejoin="miter" fill="none"/>`
  if(line2==='gold')return line+`<path class="arrowCap" d="${tri(head+3,half+2.5)}" fill="${t.bespoke!.gold||t.ink}"/><path d="${tri(head,half)}" fill="${color}"/>`
  if(line2==='glow')return line+`<path d="${tri(head*1.5,half*1.6)}" fill="${color}" fill-opacity=".25"/><path class="arrowCap" d="${tri(head,half)}" fill="${color}"/>`
  if(line2==='pixel')return line+`<path class="arrowCap" d="${tri(head,half)}" fill="${color}" shape-rendering="crispEdges"/>`
  if(line2==='cars')return line+`<path class="arrowCap" d="${tri(head*1.1,half*1.1)}" fill="${color}" stroke="${t.ink}" stroke-width="1.2" stroke-linejoin="round"/>`
  return line+`<path class="arrowCap" d="${tri(head,half)}" fill="${color}" stroke="none"/>`
}
const dot=(a:XY,b:XY)=>a.x*b.x+a.y*b.y
