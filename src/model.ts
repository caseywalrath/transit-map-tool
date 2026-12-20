import {palette,themes,fonts,landmarks,type Font,type Landmark} from './styles.ts'
import {type Feature,type Group,groups,harborScenery,validFeature} from './features.ts'
import {type StyleMods,validMods,type ModeStyle,validModeStyle} from './styles.ts'
export {palette}
export type XY = {x:number,y:number}
export type Lettering = {font?:Font,size?:number,bold?:boolean}
// trips and timepoint come from a GTFS import and feed stop simplification.
export type Stop = XY & Lettering & {id:string, name:string, label:XY, hidden?:boolean, bend?:boolean, auto?:boolean, anchor?:'start'|'middle'|'end', trips?:number, timepoint?:boolean}
export type Route = {
  id:string, code:string, name:string, color:string, mode:string, days:string[], frequency:string,
  visible:boolean, stops:string[], hideCode?:boolean, skipped?:string[], customColor?:boolean,
  autoCode?:boolean, loop?:boolean
}
// A zone's fill strength in percent: five steps from the faint default up to a solid tint.
export const zoneFills=[10,20,30,45,60]
export const zoneFill=(z:{opacity?:number})=>(z.opacity??zoneFills[0])/100
// Space between routes sharing a corridor, as a share of the lane width there: None, Small and Medium.
export const laneGaps=[0,.3,.6],laneGapNames=['None','Small','Medium']
export type Zone = Lettering & {days?:string[],id:string, name:string, type:string, color:string, opacity?:number, points:XY[], visible:boolean, label:XY}
export type Note = XY & Lettering & {id:string, text:string, size:number, color:string, symbol?:Landmark, hidden?:boolean}
export type Street = {on:boolean, lat:number, lon:number, z:number, opacity:number}
export const insetStyles=['Classic','Lifted','Double','Dashed'] as const
export const insetVisibility=['hideStopLabels','hideBadges','hideSourceStopLabels','hideSourceBadges'] as const
export type Inset=Partial<Record<typeof insetVisibility[number],boolean>>&{showSource?:boolean,style?:typeof insetStyles[number],center:XY,frame:XY,width:number,height:number,zoom:number,visible:boolean}
export type Project = {
  version:1, id:string, name:string, routes:Route[], stops:Stop[], zones:Zone[], notes:Note[],
  insets?:Inset[],badgeScale?:number,laneGap?:number,grid:number, dots:boolean, snap:boolean, labels:boolean, codes:boolean, scenery:boolean, street:Street, style?:string,
  features:Feature[],stamp?:'draft'|'approved',locked?:Group[],hidden?:Group[],vehicles?:boolean,dark?:boolean,mods?:StyleMods,savedMods?:Record<string,StyleMods>
  modeHierarchy?:boolean,modeStyles?:Record<string,ModeStyle>
  legend?:Legend, transfers?:[string,string][], laneSwaps?:string[], angles?:boolean
}
export type Legend={on:boolean,x:number,y:number,title?:string,byMode?:boolean,symbols?:boolean,zones?:boolean}
// A lane swap applies wherever two routes share a corridor; the key is order independent.
export const swapKey=(a:string,b:string)=>[a,b].sort().join('|')
export function dropTransfers(p:Project){
  const ids=new Set(p.stops.map(s=>s.id))
  if(p.transfers)p.transfers=p.transfers.filter(([a,b])=>a!==b&&ids.has(a)&&ids.has(b))
}
export type Settings = {view:'network'|'route', routeId:string, serviceDay?:ServiceDay, flipped?:boolean, connections?:boolean, layout:'drawn'|'horizontal'|'vertical', sx:number, sy:number, hiddenStops?:string[]}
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
export function setService(r:Route,id:string,on:boolean){
  r.skipped=(r.skipped||[]).filter(i=>i!==id)
  if(!on)r.skipped.push(id)
}
// WCAG relative luminance of a #rrggbb color.
export const luminance = (color:string)=>{
  const [r,g,b]=[1,3,5].map(i=>{const c=parseInt(color.slice(i,i+2),16)/255;return c<=.03928?c/12.92:((c+.055)/1.055)**2.4})
  return .2126*r+.7152*g+.0722*b
}
// Text on a route or marker color: white while it keeps at least 3:1 contrast, the WCAG minimum for
// bold text (badge codes are bold), otherwise dark. Picking the higher contrast outright would put
// dark text on reds and oranges, where white reads better than the formula suggests.
export const textColor = (color:string)=>{
  const l=luminance(color)
  return Number.isNaN(l)||1.05/(l+.05)>=3?'#fff':'#182134'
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
export function removeRoute(p:Project,r:Route){
  p.routes=p.routes.filter(k=>k!==r)
  const ids=new Set(r.stops)
  for(const k of p.routes)for(const id of k.stops)ids.delete(id)
  p.stops=p.stops.filter(s=>!ids.has(s.id))
  dropTransfers(p)
}
export function removeStop(p:Project,id:string){
  p.stops=p.stops.filter(s=>s.id!==id)
  for(const r of p.routes){
    r.stops=r.stops.filter(v=>v!==id)
    if(r.skipped)setService(r,id,true)
  }
  dropTransfers(p)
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
    (v.badgeScale===undefined||Number.isFinite(v.badgeScale)&&v.badgeScale>=60&&v.badgeScale<=150)&&
    (v.mods===undefined||validMods(v.mods))&&
    (v.modeHierarchy===undefined||typeof v.modeHierarchy==='boolean')&&
    (v.modeStyles===undefined||!!v.modeStyles&&typeof v.modeStyles==='object'&&!Array.isArray(v.modeStyles)&&
      Object.entries(v.modeStyles).every(([mode,m])=>modes.includes(mode)&&validModeStyle(m)))&&
    (v.savedMods===undefined||!!v.savedMods&&typeof v.savedMods==='object'&&Object.entries(v.savedMods).every(([k,m])=>Object.hasOwn(themes,k)&&validMods(m)))&&
    [v.locked,v.hidden].every(list=>list===undefined||Array.isArray(list)&&list.every(g=>groups.includes(g)))&&
    (v.features===undefined||Array.isArray(v.features)&&v.features.every(f=>validFeature(f)&&lettering(f)&&
      id(f.id)&&str(f.name)&&pos(f.label)&&f.points.every(pos)&&[f.color,f.outline,f.labelColor].every(color)))&&
    v.stops.every(s=>lettering(s)&&id(s.id)&&str(s.name)&&pos(s)&&pos(s.label)&&(!s.anchor||['start','middle','end'].includes(s.anchor))&&(s.trips===undefined||Number.isFinite(s.trips))&&(s.timepoint===undefined||typeof s.timepoint==='boolean'))&&
    v.routes.every(r=>id(r.id)&&str(r.name)&&str(r.code)&&modes.includes(r.mode)&&str(r.frequency)&&color(r.color)&&
      r.days.every(str)&&r.stops.every(i=>ids.has(i))&&(!r.skipped||r.skipped.every(i=>r.stops.includes(i))))&&
    v.zones.every(z=>lettering(z)&&id(z.id)&&str(z.name)&&str(z.type)&&(z.days===undefined||Array.isArray(z.days)&&z.days.every(str))&&(z.opacity===undefined||zoneFills.includes(z.opacity))&&color(z.color)&&z.points.length>=3&&z.points.every(pos)&&pos(z.label))&&
    v.notes.every(n=>lettering(n)&&id(n.id)&&pos(n)&&str(n.text)&&Number.isFinite(n.size)&&color(n.color)&&
      (n.symbol===undefined||landmarks.includes(n.symbol)))&&
    (v.legend===undefined||!!v.legend&&pos(v.legend)&&typeof v.legend.on==='boolean'&&(v.legend.title===undefined||str(v.legend.title)))&&
    (v.transfers===undefined||Array.isArray(v.transfers)&&v.transfers.every(t=>Array.isArray(t)&&t.length===2&&t.every(i=>ids.has(i))))&&
    (v.stamp===undefined||v.stamp==='draft'||v.stamp==='approved')&&
    (v.laneSwaps===undefined||Array.isArray(v.laneSwaps)&&v.laneSwaps.every(str))&&
    v.routes.every(r=>r.loop===undefined||typeof r.loop==='boolean')&&
    [v.street.lat,v.street.lon,v.street.z,v.street.opacity].every(Number.isFinite)
}
