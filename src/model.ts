import {palette,themes,fonts,landmarks,type Font,type Landmark} from './styles.ts'
import {type Feature,type Group,groups,harborScenery,validFeature} from './features.ts'
import {type StyleMods,validMods,type ModeStyle,validModeStyle} from './styles.ts'
export {palette}
export type XY = {x:number,y:number}
export type Lettering = {font?:Font,size?:number,bold?:boolean}
// trips and timepoint come from a GTFS import and feed stop simplification.
export type Stop = XY & Lettering & {id:string, name:string, label:XY, hidden?:boolean, bend?:boolean, auto?:boolean, anchor?:'start'|'middle'|'end', trips?:number, timepoint?:boolean,
  // A bend detached from a junction, drawn where it is even close to another route's corner.
  apart?:boolean}
// How a line ends: at a terminus, or with an arrow that says it continues beyond the map.
export type Cap = 'terminus'|'arrow'
export const caps:Cap[]=['terminus','arrow']
export type Pattern = ModeStyle['pattern']
export const patterns:Pattern[]=['Solid','Dashed','Dotted']
// A branch leaves its parent (the main line, or another branch) at a stop and never runs back over it.
export type Branch = {
  id:string, from:string, parent?:string, stops:string[], name?:string, pattern?:Pattern,
  frequency?:string, days?:string[], end?:Cap
}
export type Route = {
  id:string, code:string, name:string, color:string, mode:string, days:string[], frequency:string,
  visible:boolean, stops:string[], hideCode?:boolean, skipped?:string[], customColor?:boolean,
  autoCode?:boolean, loop?:boolean, ends?:{start?:Cap,end?:Cap}, pattern?:Pattern, branches?:Branch[],
  // Where the route sits in the stack of drawn lines: higher layers cover lower ones where lines cross.
  layer?:number
}
// A zone's fill strength in percent: five steps from the faint default up to a solid tint.
export const zoneFills=[10,20,30,45,60]
export const zoneFill=(z:{opacity?:number})=>(z.opacity??zoneFills[0])/100
// Space between routes sharing a corridor, as a share of the lane width there: None, Small and Medium.
// How often a route repeats its badge on the network map; unset is the usual spacing.
export type BadgeEvery='fewer'|'one'
export const laneGaps=[0,.3,.6],laneGapNames=['None','Small','Medium']
export type Zone = Lettering & {days?:string[],id:string, name:string, type:string, color:string, opacity?:number, points:XY[], visible:boolean, label:XY}
// A label can sit on a stretch of a route's line between two of its stops, and follows it into Route view.
export type Anchor = {route:string, from:string, to:string, t?:number, side?:'left'|'right', mark?:boolean}
export type Note = XY & Lettering & {id:string, text:string, size:number, color:string, symbol?:Landmark, hidden?:boolean, italic?:boolean, on?:Anchor}
export type Street = {on:boolean, lat:number, lon:number, z:number, opacity:number}
export const insetStyles=['Classic','Lifted','Double','Dashed'] as const
export const insetVisibility=['hideStopLabels','hideBadges','hideSourceStopLabels','hideSourceBadges'] as const
export type Inset=Partial<Record<typeof insetVisibility[number],boolean>>&{showSource?:boolean,style?:typeof insetStyles[number],center:XY,frame:XY,width:number,height:number,zoom:number,visible:boolean}
export type Project = {
  version:1, id:string, name:string, routes:Route[], stops:Stop[], zones:Zone[], notes:Note[],
  insets?:Inset[],badgeScale?:number,badgeEvery?:BadgeEvery,badgeMerge?:boolean,laneGap?:number,grid:number, dots:boolean, snap:boolean, labels:boolean, codes:boolean, scenery:boolean, street:Street, style?:string,
  features:Feature[],stamp?:'draft'|'approved',locked?:Group[],hidden?:Group[],vehicles?:boolean,dark?:boolean,mods?:StyleMods,savedMods?:Record<string,StyleMods>
  modeHierarchy?:boolean,modeStyles?:Record<string,ModeStyle>
  legend?:Legend, transfers?:[string,string][], laneSwaps?:string[], angles?:boolean,
  routeViews?:Record<string,RouteView>
}
// A turn of one stretch in a horizontal or vertical Route view: 45° steps relative to the stretch before
// it, and its length in grid steps. A stretch may also have bends: each a further piece, turned relative
// to the piece before it.
export type Turn = {turn:number, len:number, bends?:{turn:number,len:number}[]}
export const maxBends=6
// How Route view shows a route (detours: how far each connecting route's loop between two stops stands
// off the line, see DetourPlan; 0 keeps it along the line), saved with the project per route.
export type RouteView = {
  routes?:string[], arrows?:string[], layout?:Settings['layout'], flipped?:boolean, hiddenStops?:string[],
  connections?:boolean, shape?:Record<string,Turn>, arrowShapes?:Record<string,Turn>, badges?:Record<string,BadgeSpot>, detours?:Record<string,number>
}
// A route's badge at its end of a Route view: hidden, or moved from where it is placed. A moved badge
// keeps its place relative to the line's end: along runs outward from the end and across to its left,
// so it follows the end when the diagram is reshaped or flipped.
export type BadgeSpot = {hidden?:boolean, along?:number, across?:number}
export const BADGE_REACH=600
export const viewKeys=['routes','arrows','layout','flipped','hiddenStops','connections','shape','arrowShapes','badges','detours'] as const
export type Legend={on:boolean,x:number,y:number,title?:string,byMode?:boolean,symbols?:boolean,zones?:boolean}
// A lane swap applies wherever two routes share a corridor; the key is order independent.
export const swapKey=(a:string,b:string)=>[a,b].sort().join('|')
export function dropTransfers(p:Project){
  const ids=new Set(p.stops.map(s=>s.id))
  if(p.transfers)p.transfers=p.transfers.filter(([a,b])=>a!==b&&ids.has(a)&&ids.has(b))
}
export type Settings = {view:'network'|'route', routeId:string, serviceDay?:ServiceDay, flipped?:boolean, connections?:boolean, layout:'drawn'|'horizontal'|'vertical', sx:number, sy:number, hiddenStops?:string[],
  routeIds?:string[], arrows?:string[], shape?:Record<string,Turn>, arrowShapes?:Record<string,Turn>, badges?:Record<string,BadgeSpot>, detours?:Record<string,number>}
export const layouts:Settings['layout'][]=['drawn','horizontal','vertical']
// The settings Route view draws with: the session's, with the route's saved setup over them. A route
// with no saved setup keeps the session's layout, direction and connections.
export function viewSettings(p:Project,v:Settings):Settings{
  if(v.view!=='route')return v
  const saved=p.routeViews?.[v.routeId]
  const out:Settings={...v,routeIds:undefined,arrows:undefined,shape:undefined,arrowShapes:undefined,hiddenStops:undefined,badges:undefined,detours:undefined}
  if(!saved)return out
  return {...out,layout:saved.layout??v.layout,flipped:saved.flipped??v.flipped,connections:saved.connections??v.connections,
    hiddenStops:saved.hiddenStops,routeIds:saved.routes,arrows:saved.arrows,shape:saved.shape,arrowShapes:saved.arrowShapes,badges:saved.badges,detours:saved.detours}
}
// Writes a change to a route's saved setup, starting it from the session's settings.
export function updateRouteView(p:Project,v:Settings,change:Partial<RouteView>){
  const views=p.routeViews??={}
  const s=views[v.routeId]??={layout:v.layout,flipped:v.flipped,connections:v.connections}
  Object.assign(s,change)
  for(const key of viewKeys){
    const value=s[key]
    if(value===undefined||Array.isArray(value)&&!value.length||value&&typeof value==='object'&&!Array.isArray(value)&&!Object.keys(value).length)delete s[key]
  }
  return s
}
// Saves a route's badge spot in Route view; with no spot the badge goes back to its usual place.
export function setBadgeSpot(p:Project,v:Settings,id:string,spot?:BadgeSpot){
  const badges={...v.badges}
  if(spot&&Object.keys(spot).length)badges[id]=spot;else delete badges[id]
  updateRouteView(p,v,{badges})
}
export const modes = ['Rail','Light rail','Bus','BRT','Subway','Tram','Ferry','Other']
export const week = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
export const serviceDays=['Weekday','Saturday','Sunday'] as const
export type ServiceDay=typeof serviceDays[number]
const dayGroups={Weekday:week.slice(0,5),Saturday:['Sat'],Sunday:['Sun']}
export function runsOn(route:Route|Zone,day?:ServiceDay){
  if(!day||("type" in route&&route.type!=='Microtransit'))return true
  const days=route.days??week
  return dayGroups[day].some(d=>days.includes(d))
}
export function setServiceDay(route:Route|Zone,day:ServiceDay,on:boolean){
  const group=dayGroups[day]
  route.days=week.filter(d=>group.includes(d)?on:(route.days??week).includes(d))
}
export const pt = (x=0,y=0):XY=>({x,y})
export const uid = ()=>crypto.randomUUID()
export const plus = (p:XY,d:XY)=>pt(p.x+d.x,p.y+d.y)
export const minus = (p:XY,d:XY)=>pt(p.x-d.x,p.y-d.y)
export const scale = (p:XY,s:number)=>pt(p.x*s,p.y*s)
export const length = (a:XY)=>Math.hypot(a.x,a.y)
export const unit = (a:XY)=>scale(a,1/(length(a)||1))
export const clamp = (a:number,min:number,max:number)=>Math.max(min,Math.min(max,a))
export const mean = (pts:XY[])=>scale(pts.reduce(plus,pt()),1/(pts.length||1))
// A badge that follows the route name: its first number, else the initials of up to three words.
export function codeFrom(name:string){
  const number=name.match(/\d+[A-Za-z]?/)?.[0]
  if(number)return number.slice(0,5).toUpperCase()
  const words=name.match(/\p{L}[\p{L}'’-]*/gu)||[]
  return words.slice(0,3).map(w=>w[0]).join('').toUpperCase()
}
export const newRoute = (n:number):Route=>({id:uid(), code:String(n+1), autoCode:true,
  name:'Route '+(n+1),color:palette[n%palette.length],mode:'Rail',days:[...week],frequency:'10',visible:true,stops:[]})
export const blank = (name:string):Project=>({version:1,id:uid(),name,routes:[],stops:[],zones:[],notes:[],
  grid:24,dots:true,snap:true,labels:true,codes:true,scenery:true,features:[],
  street:{on:false,lat:39.747,lon:-104.994,z:13,opacity:55}})
export const stopAt = (pos:XY,name:string):Stop=>({x:pos.x,y:pos.y,id:uid(),name,label:pt(0,-23),auto:true})
export const anchorFor=(offset:XY)=>offset.x>3?'start':offset.x< -3?'end':'middle'
export const serves=(r:Route,s:Stop)=>!s.bend&&!r.skipped?.includes(s.id)
export const countStops = (p:Project,r:Route)=>r.stops.filter(id=>serves(r,p.stops.find(s=>s.id===id)!)).length
export function toggleCap(r:Route,end:'start'|'end'){
  const ends={...r.ends,[end]:r.ends?.[end]==='arrow'?undefined:'arrow' as Cap}
  if(!ends.start)delete ends.start
  if(!ends.end)delete ends.end
  if(ends.start||ends.end)r.ends=ends;else delete r.ends
}
export function setService(r:Route,id:string,on:boolean){
  r.skipped=(r.skipped||[]).filter(i=>i!==id)
  if(!on)r.skipped.push(id)
}
// WCAG relative luminance of a #rrggbb color.
export const luminance = (color:string)=>{
  const [r,g,b]=[1,3,5].map(i=>{const c=parseInt(color.slice(i,i+2),16)/255;return c<=.03928?c/12.92:((c+.055)/1.055)**2.4})
  return .2126*r+.7152*g+.0722*b
}
// The least contrast white text may have on a route or marker color. It is below WCAG's 3:1 for bold
// text on purpose, so mid-tone greens, oranges and pinks keep white, as transit signs do.
export const WHITE_TEXT=2.4
// Text on a route or marker color: white unless the color is too light for it, such as amber, then dark.
export const textColor = (color:string)=>{
  const l=luminance(color)
  return Number.isNaN(l)||1.05/(l+.05)>=WHITE_TEXT?'#fff':'#182134'
}
export function sample():Project {
  const p=blank('Harbor City')
  p.features=harborScenery()
  const above=pt(0,-23),below=pt(0,24),left=pt(-16,0),right=pt(16,0)
  type Entry = [number,number,string,XY?]
  function route(name:string,mode:string,freq:string,list:Entry[]){
    const r=newRoute(p.routes.length)
    Object.assign(r,{name,mode,frequency:freq,code:codeFrom(name)})
    for(const [x,y,title,label=above] of list){
      let s=p.stops.find(k=>k.name===title)
      if(!s){s=stopAt(pt(x*24,y*24),title);s.label={...label};s.auto=false;p.stops.push(s)}
      r.stops.push(s.id)
    }
    p.routes.push(r)
  }
  route('Crosstown','Rail','6',[
    [3,10,'West End'],[7,10,'Oak St',pt(-17,23)],[10,13,'Museum',pt(17,-20)],
    [15,13,'Market St',below],[20,13,'Central',pt(19,-21)],[25,13,'City Hall',below],
    [29,9,'East Park'],[33,9,'Maple St',below],[37,9,'Eastgate',pt(17,-26)]
  ])
  route('Harbor Line','Light rail','8',[
    [12,2,'North Pier'],[16,2,'Hillcrest'],[20,6,'Grand Ave',pt(17,-21)],[20,9,'Library',right],
    [20,13,'Central'],[20,18,'Union Sq',pt(-18,-22)],[20,21,'Southbank',right],
    [17,24,'Marina',below],[13,24,'Pier 6',below]
  ])
  route('Park Line','Bus','12',[
    [3,20,'Bayview',below],[7,20,'The Docks',below],[10,17,'Mill St',right],[10,13,'Museum'],
    [10,10,'Grove St',pt(16,4)],[14,6,'Garden'],[20,6,'Grand Ave'],[25,6,'Midtown',below],
    [29,2,'High St'],[33,2,'Pine Hill']
  ])
  route('Airport Link','BRT','15',[
    [4,4,'Old Town',pt(17,-8)],[7,7,'Canal St',left],[7,10,'Oak St'],[7,14,'Foundry',left],
    [10,17,'Mill St'],[11,18,'_bend'],[15,18,'South Park',below],[20,18,'Union Sq'],
    [25,18,'Stadium',pt(-17,22)],[29,22,'Willow',below],[34,22,'Airport',below]
  ])
  p.stops.find(s=>s.name==='_bend')!.bend=true
  route('East Loop','Light rail','10',[
    [25,24,'Southport',below],[25,21,'Broad St',pt(16,12)],[25,18,'Stadium'],[30,17,'Broadway',below],
    [34,14,'Expo Center',below],[37,13,'Academy',right],[37,9,'Eastgate'],[37,6,'College',left],[40,3,'Heights',pt(-17,-12)]
  ])
  p.zones.push({id:uid(),name:'Eastside Flex',type:'Microtransit',color:'#9060f1',visible:true,
    points:[[32,12],[34,12],[36,10],[40,10],[41,11],[41,16],[38,19],[32,19],[31,18],[31,13]].map(([x,y])=>pt(x*24,y*24)),label:pt(0,77)})
  return p
}
// Juniper Bay: five lines through one shared corridor. Not in the menu; tests use it for shared lanes.
export function corridorDemo(){
  const p=blank('Juniper Bay')
  function station(x:number,y:number,name:string,dx=0,dy=-23){
    const s=stopAt(pt(x*24,y*24),name)
    s.auto=false;s.label=pt(dx,dy);p.stops.push(s)
    return s
  }
  const west=station(12,13,'Vine',10,-25),east=station(30,13,'Pearl',-10,25)
  const core=[station(16,13,'Union',18,-26),station(21,13,'Market St',0,27),station(26,13,'Central',-18,-26)]
  function line(name:string,list:Stop[],mode='Rail',minutes='8'){
    const r=newRoute(p.routes.length)
    Object.assign(r,{name,mode,frequency:minutes,stops:list.map(s=>s.id),code:codeFrom(name)})
    p.routes.push(r)
    return r
  }
  const a=line('University Express',[
    station(3,3,'West Point'),station(6,3,'Campus',16,-18),station(11,8,'Pine Hill',16,-10),
    ...core,station(31,8,'Botanic Garden',-17,-8),station(36,3,'Oak Grove',-16,-18),station(39,3,'North End')
  ],'Rail','10')
  const b=line('Bayside',[
    station(3,8,'Bayside'),station(7,8,'Park Ave',-15,19),west,...core,east,
    station(35,8,'Fairview',15,19),station(39,8,'Town Hall')
  ])
  line('Crosstown',[
    station(3,13,'Pier 5',0,24),station(7,13,'Broad St',0,24),west,...core,east,
    station(35,13,'Linden',0,24),station(39,13,'City Park',0,24)
  ],'Light rail','5')
  line('South Shore',[
    station(3,18,'Orchard',0,24),station(7,18,'South Bank',-15,-18),west,...core,east,
    station(35,18,'Belmont',15,-18),station(39,18,'Lakeview',0,24)
  ])
  const e=line('Airport Express',[
    station(3,23,'Marina',0,24),station(6,23,'Dock St',16,19),station(11,18,'Arts Center',17,9),
    ...core,station(31,18,'Riverside',-17,9),station(36,23,'Stadium',-16,19),station(39,23,'Airport',0,24)
  ],'Rail','15')
  for(const r of [a,b,e])setService(r,core[1].id,false)
  p.notes.push(
    {...pt(11*24,3*24),id:uid(),symbol:'University',text:'Juniper University',size:14,color:'#344766'},
    {...pt(21*24,8*24),id:uid(),symbol:'Museum',text:'Museum of Art',size:14,color:'#344766'},
    {...pt(21*24,20*24),id:uid(),symbol:'Park',text:'Rose Gardens',size:14,color:'#138564'},
    {...pt(39*24,21*24),id:uid(),symbol:'Airport',text:'Airport',hidden:true,size:14,color:'#344766'}
  )
  return p
}
const treeStops=(r:Route)=>[...r.stops,...(r.branches||[]).flatMap(b=>b.stops)]
export function removeRoute(p:Project,r:Route){
  p.routes=p.routes.filter(k=>k!==r)
  const ids=new Set(treeStops(r))
  for(const k of p.routes)for(const id of treeStops(k))ids.delete(id)
  p.stops=p.stops.filter(s=>!ids.has(s.id))
  // Labels on the route detach where they were drawn, and Route view forgets it.
  for(const n of p.notes)if(n.on?.route===r.id)delete n.on
  if(p.routeViews){
    delete p.routeViews[r.id]
    for(const s of Object.values(p.routeViews)){
      for(const key of ['routes','arrows'] as const)if(s[key]){s[key]=s[key].filter(id=>id!==r.id);if(!s[key].length)delete s[key]}
      if(s.arrowShapes)for(const k of Object.keys(s.arrowShapes))if(k.startsWith(r.id+'@'))delete s.arrowShapes[k]
      if(s.detours){for(const k of Object.keys(s.detours))if(k.startsWith(r.id+'@'))delete s.detours[k];if(!Object.keys(s.detours).length)delete s.detours}
      if(s.badges?.[r.id]){delete s.badges[r.id];if(!Object.keys(s.badges).length)delete s.badges}
    }
  }
  dropTransfers(p)
}
export function removeStop(p:Project,id:string){
  for(const n of p.notes)if(n.on&&(n.on.from===id||n.on.to===id))moveAnchor(p,n,id)
  p.stops=p.stops.filter(s=>s.id!==id)
  for(const r of p.routes){
    r.stops=r.stops.filter(v=>v!==id)
    if(r.branches){
      for(const b of r.branches)b.stops=b.stops.filter(v=>v!==id)
      dropEmptyBranches(p,r)
    }
    if(r.skipped)setService(r,id,true)
  }
  for(const s of Object.values(p.routeViews||{}))forgetInView(s,id)
  dropTransfers(p)
}
// A Route view's hidden stops, shape and arrow shapes no longer mention the stop.
export function forgetInView(s:RouteView,id:string){
  if(s.hiddenStops){s.hiddenStops=s.hiddenStops.filter(k=>k!==id);if(!s.hiddenStops.length)delete s.hiddenStops}
  if(s.shape?.[id]){delete s.shape[id];if(!Object.keys(s.shape).length)delete s.shape}
  if(s.arrowShapes)for(const k of Object.keys(s.arrowShapes))if(k.split('@').slice(1).includes(id))delete s.arrowShapes[k]
  if(s.detours){for(const k of Object.keys(s.detours))if(k.split('@').slice(1).includes(id))delete s.detours[k];if(!Object.keys(s.detours).length)delete s.detours}
}
// A deleted stop's label anchor moves to the neighboring stop on the same side, or the label detaches.
function moveAnchor(p:Project,n:Note,id:string){
  const on=n.on!,r=p.routes.find(k=>k.id===on.route)
  const line=r&&[r.stops,...(r.branches||[]).map(b=>[b.from,...b.stops])].find(l=>l.includes(on.from)&&l.includes(on.to))
  const real=(k:string|undefined)=>k&&k!==id&&!p.stops.find(s=>s.id===k)?.bend?k:undefined
  if(!line){delete n.on;return}
  const i=line.indexOf(id),step=on.from===id?(line.indexOf(on.to)>i?-1:1):(line.indexOf(on.from)>i?-1:1)
  let k=i+step
  while(k>=0&&k<line.length&&!real(line[k]))k+=step
  const next=real(line[k])
  if(!next||next===on.from||next===on.to){delete n.on;return}
  if(on.from===id)on.from=next;else on.to=next
}
// Branches left without a stop of their own go, and so do the branches that start from them.
export function dropEmptyBranches(p:Project,r:Route){
  if(!r.branches)return
  const real=(k:string)=>{const s=p.stops.find(q=>q.id===k);return !!s&&!s.bend}
  let list=r.branches.filter(b=>b.stops.some(real)&&real(b.from))
  for(let again=true;again;){
    const lines=new Map<string,string[]>([['',r.stops],...list.map(b=>[b.id,[b.from,...b.stops]] as [string,string[]])])
    const next=list.filter(b=>lines.get(b.parent||'')?.includes(b.from))
    again=next.length!==list.length;list=next
  }
  if(list.length)r.branches=list;else delete r.branches
}
// Routes in the order they're drawn: by layer, then by place in the list, so later ones cover earlier ones where lines cross.
export function drawOrder(routes:Route[]){
  return routes.map((r,i)=>({r,i})).sort((a,b)=>(a.r.layer||0)-(b.r.layer||0)||a.i-b.i).map(o=>o.r)
}
// Brings a route in front of every other route, or sends it behind them, without changing the list's order.
// Layers are then renumbered in steps of one, keeping the routes that were never moved at 0.
export function restack(p:Project,r:Route,to:'front'|'back'){
  const others=p.routes.filter(k=>k!==r).map(k=>k.layer||0)
  if(!others.length)return
  r.layer=to==='front'?Math.max(...others)+1:Math.min(...others)-1
  const levels=[...new Set(p.routes.map(k=>k.layer||0))].sort((a,b)=>a-b),base=Math.max(0,levels.indexOf(0))
  for(const k of p.routes){const n=levels.indexOf(k.layer||0)-base;if(n)k.layer=n;else delete k.layer}
}
export function bounds(pts:XY[]){
  const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y)
  const x=Math.min(...xs),y=Math.min(...ys)
  return pts.length?{x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y}:{x:0,y:0,w:0,h:0}
}
// Older projects stored a dragged position for each end-of-line badge and a mid-route badge density.
// Badges are now placed automatically, so both are dropped when a project opens.
export function dropBadgePlacement(p:Project){
  for(const r of p.routes)delete (r as {badges?:unknown}).badges
  delete (p as {badgeDensity?:unknown}).badgeDensity
  return p
}
export function isProject(v:Project):boolean{
  const pos=(p:XY)=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)
  const str=(s:string)=>typeof s==='string'
  const color=(s:string)=>/^#[a-f0-9]{6}$/i.test(s)
  const id=(s:string)=>str(s)&&/^[a-z0-9-]{1,80}$/i.test(s)
  const ids=new Set(v.stops.map(s=>s.id))
  const lettering=(s:Lettering)=>(s.font===undefined||Object.hasOwn(fonts,s.font))&&
    (s.size===undefined||Number.isFinite(s.size)&&s.size>=8&&s.size<=96)
  return v.version===1&&id(v.id)&&str(v.name)&&Number.isFinite(v.grid)&&v.grid>=4&&v.grid<=128&&
    (v.style===undefined||str(v.style)&&Object.hasOwn(themes,v.style))&&
    (v.insets===undefined||Array.isArray(v.insets)&&v.insets.every(i=>i&&insetVisibility.every(k=>i[k]===undefined||typeof i[k]==='boolean')&&(i.showSource===undefined||typeof i.showSource==='boolean')&&(i.style===undefined||insetStyles.includes(i.style))&&pos(i.center)&&pos(i.frame)&&typeof i.visible==='boolean'&&
      Number.isFinite(i.width)&&i.width>=120&&i.width<=600&&Number.isFinite(i.height)&&i.height>=100&&i.height<=480&&Number.isFinite(i.zoom)&&i.zoom>=1&&i.zoom<=5))&&
    (v.laneGap===undefined||[0,1,2].includes(v.laneGap))&&
    (v.badgeEvery===undefined||v.badgeEvery==='fewer'||v.badgeEvery==='one')&&(v.badgeMerge===undefined||typeof v.badgeMerge==='boolean')&&
    (v.badgeScale===undefined||Number.isFinite(v.badgeScale)&&v.badgeScale>=60&&v.badgeScale<=150)&&
    (v.mods===undefined||validMods(v.mods))&&
    (v.modeHierarchy===undefined||typeof v.modeHierarchy==='boolean')&&
    (v.modeStyles===undefined||!!v.modeStyles&&typeof v.modeStyles==='object'&&!Array.isArray(v.modeStyles)&&
      Object.entries(v.modeStyles).every(([mode,m])=>modes.includes(mode)&&validModeStyle(m)))&&
    (v.savedMods===undefined||!!v.savedMods&&typeof v.savedMods==='object'&&Object.entries(v.savedMods).every(([k,m])=>Object.hasOwn(themes,k)&&validMods(m)))&&
    [v.locked,v.hidden].every(list=>list===undefined||Array.isArray(list)&&list.every(g=>groups.includes(g)))&&
    (v.features===undefined||Array.isArray(v.features)&&v.features.every(f=>validFeature(f)&&lettering(f)&&
      id(f.id)&&str(f.name)&&pos(f.label)&&f.points.every(pos)&&[f.color,f.outline,f.labelColor].every(color)))&&
    v.stops.every(s=>lettering(s)&&id(s.id)&&str(s.name)&&pos(s)&&pos(s.label)&&(!s.anchor||['start','middle','end'].includes(s.anchor))&&(s.trips===undefined||Number.isFinite(s.trips))&&(s.timepoint===undefined||typeof s.timepoint==='boolean')&&(s.apart===undefined||typeof s.apart==='boolean'))&&
    v.routes.every(r=>id(r.id)&&str(r.name)&&str(r.code)&&modes.includes(r.mode)&&str(r.frequency)&&color(r.color)&&
      r.days.every(str)&&r.stops.every(i=>ids.has(i))&&(!r.skipped||r.skipped.every(i=>treeStops(r).includes(i))))&&
    v.zones.every(z=>lettering(z)&&id(z.id)&&str(z.name)&&str(z.type)&&(z.days===undefined||Array.isArray(z.days)&&z.days.every(str))&&(z.opacity===undefined||zoneFills.includes(z.opacity))&&color(z.color)&&z.points.length>=3&&z.points.every(pos)&&pos(z.label))&&
    v.notes.every(n=>lettering(n)&&id(n.id)&&pos(n)&&str(n.text)&&Number.isFinite(n.size)&&color(n.color)&&
      (n.symbol===undefined||landmarks.includes(n.symbol)))&&
    (v.legend===undefined||!!v.legend&&pos(v.legend)&&typeof v.legend.on==='boolean'&&(v.legend.title===undefined||str(v.legend.title)))&&
    (v.transfers===undefined||Array.isArray(v.transfers)&&v.transfers.every(t=>Array.isArray(t)&&t.length===2&&t.every(i=>ids.has(i))))&&
    (v.stamp===undefined||v.stamp==='draft'||v.stamp==='approved')&&
    (v.laneSwaps===undefined||Array.isArray(v.laneSwaps)&&v.laneSwaps.every(str))&&
    v.routes.every(r=>(r.loop===undefined||typeof r.loop==='boolean')&&(r.layer===undefined||Number.isInteger(r.layer)&&Math.abs(r.layer)<=10000))&&
    v.routes.every(r=>validEnds(r.ends)&&(r.pattern===undefined||patterns.includes(r.pattern))&&validBranches(r,ids))&&
    v.notes.every(n=>(n.italic===undefined||typeof n.italic==='boolean')&&(n.on===undefined||validAnchor(v,n.on)))&&
    (v.routeViews===undefined||validViews(v,ids))&&
    [v.street.lat,v.street.lon,v.street.z,v.street.opacity].every(Number.isFinite)
}
const validCap=(c:unknown)=>c===undefined||caps.includes(c as Cap)
const validEnds=(e:Route['ends'])=>e===undefined||!!e&&typeof e==='object'&&validCap(e.start)&&validCap(e.end)
// A branch leaves from a stop on its parent's line, has a stop of its own and runs on some of its route's days.
function validBranches(r:Route,ids:Set<string>){
  if(r.branches===undefined)return true
  if(!Array.isArray(r.branches)||r.loop&&r.branches.length)return false
  const known=new Set<string>(),lines=new Map<string,string[]>([['',r.stops]])
  // Parents come first so loops of parents can't validate.
  let left=[...r.branches]
  for(let pass=0;left.length&&pass<=r.branches.length;pass++){
    left=left.filter(b=>{
      const line=lines.get(b.parent||'')
      if(!line)return true
      if(!b||typeof b.id!=='string'||known.has(b.id)||!line.includes(b.from)||!Array.isArray(b.stops)||!b.stops.length||!b.stops.every(i=>ids.has(i))||b.stops.includes(b.from))return true
      if(b.name!==undefined&&typeof b.name!=='string'||b.frequency!==undefined&&typeof b.frequency!=='string'||b.pattern!==undefined&&!patterns.includes(b.pattern)||!validCap(b.end))return true
      if(b.days!==undefined&&(!Array.isArray(b.days)||!b.days.every(d=>r.days.includes(d))))return true
      known.add(b.id);lines.set(b.id,[b.from,...b.stops])
      return false
    })
  }
  return !left.length
}
function validAnchor(p:Project,on:Anchor){
  const r=p.routes.find(k=>k.id===on.route)
  return !!r&&typeof on.from==='string'&&typeof on.to==='string'&&on.from!==on.to&&treeStops(r).includes(on.from)&&treeStops(r).includes(on.to)&&
    (on.t===undefined||Number.isFinite(on.t)&&on.t>=0&&on.t<=1)&&(on.side===undefined||on.side==='left'||on.side==='right')&&(on.mark===undefined||typeof on.mark==='boolean')
}
const validTurn=(t:Turn,min:number,max:number)=>!!t&&Number.isInteger(t.turn)&&t.turn>=min&&t.turn<=max&&Number.isInteger(t.len)&&t.len>=1&&t.len<=8
const validTurns=(m:unknown,min:number,max:number,bends=false)=>m===undefined||!!m&&typeof m==='object'&&!Array.isArray(m)&&
  Object.values(m as Record<string,Turn>).every(t=>validTurn(t,min,max)&&(t.bends===undefined||bends&&Array.isArray(t.bends)&&t.bends.length<=maxBends&&t.bends.every(b=>validTurn(b,-2,2))))
const offset=(n:unknown)=>n===undefined||typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=BADGE_REACH
const validBadges=(m:unknown,routes:Set<string>)=>m===undefined||!!m&&typeof m==='object'&&!Array.isArray(m)&&
  Object.entries(m as Record<string,BadgeSpot>).every(([id,b])=>routes.has(id)&&!!b&&typeof b==='object'&&(b.hidden===undefined||typeof b.hidden==='boolean')&&offset(b.along)&&offset(b.across))
function validViews(p:Project,ids:Set<string>){
  const routes=new Set(p.routes.map(r=>r.id))
  const list=(l:unknown,known:Set<string>)=>l===undefined||Array.isArray(l)&&l.every(i=>known.has(i))
  return !!p.routeViews&&typeof p.routeViews==='object'&&!Array.isArray(p.routeViews)&&Object.entries(p.routeViews).every(([id,s])=>
    routes.has(id)&&!!s&&typeof s==='object'&&list(s.routes,routes)&&!s.routes?.includes(id)&&list(s.arrows,routes)&&list(s.hiddenStops,ids)&&
    (s.layout===undefined||layouts.includes(s.layout))&&(s.flipped===undefined||typeof s.flipped==='boolean')&&(s.connections===undefined||typeof s.connections==='boolean')&&
    validTurns(s.shape,-3,3,true)&&validTurns(s.arrowShapes,-4,3)&&validBadges(s.badges,routes)&&
    (s.detours===undefined||!!s.detours&&typeof s.detours==='object'&&!Array.isArray(s.detours)&&Object.values(s.detours).every(n=>Number.isInteger(n)&&Math.abs(n)<=8)))
}
