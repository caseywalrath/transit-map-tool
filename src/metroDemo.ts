import {blank,newRoute,stopAt,pt,uid,week,palette,type Project,type Route,type Stop} from './model.ts'
import {feature,type Feature} from './features.ts'

// Meridian: an invented city laid out like a large metro. Radial lines meet at a few hubs inside
// a circle line, an express shares the east–west trunk and skips two stations, orbital lines run
// north and along the river, a bus feeds the west side and an airport express leaves from Central.
// Coordinates are in grid cells of 24 units; shared stations are found by position.
type Station=[number,number,string]
export function metroDemo():Project{
  const p=blank('Meridian Metro')
  const at=new Map<string,Stop>()
  function station([x,y,name]:Station){
    const key=x+','+y
    let s=at.get(key)
    if(!s){s=stopAt(pt(x*24,y*24),name);at.set(key,s);p.stops.push(s)}
    return s
  }
  function line(name:string,code:string,slot:number,mode:string,frequency:string,list:Station[],extra:Partial<Route>={}){
    const r:Route={...newRoute(p.routes.length),name,code,autoCode:false,color:palette[slot],mode,frequency,stops:list.map(q=>station(q).id),...extra}
    p.routes.push(r)
    return r
  }
  const central:Station=[24,17,'Central'],exchange:Station=[24,13,'Exchange']
  const westGate:Station=[16,17,'West Gate'],eastGate:Station=[32,17,'East Gate']
  const cathedral:Station=[20,17,'Cathedral'],market:Station=[28,17,'Market Hall']
  const belvedere:Station=[20,9,'Belvedere'],northGate:Station=[24,9,'North Gate'],observatory:Station=[28,9,'Observatory']
  const arsenal:Station=[32,21,'Arsenal'],southGate:Station=[24,25,'South Gate'],chancery:Station=[16,21,'Chancery']
  const ashgrove:Station=[16,5,'Ashgrove'],ridgeway:Station=[32,5,'Ridgeway'],upperHeath:Station=[24,5,'Upper Heath']
  const kingsmere:Station=[12,1,'Kingsmere'],elmPark:Station=[12,5,'Elm Park'],parkway:Station=[12,13,'Parkway']
  const foundry:Station=[12,17,'Foundry'],brickfields:Station=[12,25,'Brickfields'],millbrook:Station=[8,29,'Millbrook']
  const ferryLane:Station=[12,29,'Ferry Lane'],riverside:Station=[24,29,'Riverside'],saltmarsh:Station=[40,29,'Saltmarsh']
  const harborPoint:Station=[40,25,'Harbor Point'],airport:Station=[44,5,'Airport']

  line('Line 1 East–West','1',0,'Subway','4',[[2,17,'Westfield'],[7,17,'Orchard Row'],foundry,westGate,cathedral,central,market,eastGate,[36,17,'Canal Street'],[41,17,'Linden'],[46,17,'Eastport']])
  line('Line 2 North–South','2',1,'Subway','4',[[24,1,'Northfield'],upperHeath,northGate,exchange,central,[24,21,'Opera'],southGate,riverside,[24,33,'Southmoor']])
  line('Line 3 Kingsmere–Seawall','3',2,'Subway','5',[kingsmere,ashgrove,belvedere,exchange,market,arsenal,[36,25,'Shipyard'],saltmarsh,[44,33,'Seawall']])
  line('Line 4 Hilltop–Fernhill','4',3,'Subway','5',[[36,1,'Hilltop'],ridgeway,observatory,exchange,cathedral,chancery,brickfields,millbrook,[4,33,'Fernhill']])
  // The express runs on weekdays and passes Cathedral and Market Hall on the shared trunk.
  const express=line('Line 5 Express','5',4,'Rail','8',[[2,9,'Lakeside'],[8,9,'Willowmere'],parkway,westGate,cathedral,central,market,eastGate,[36,21,'Quayside'],harborPoint,[44,25,'Lighthouse']],{days:week.slice(0,5)})
  express.skipped=[station(cathedral).id,station(market).id]
  line('Circle Line','C',11,'Subway','6',[belvedere,northGate,observatory,[32,13,'Mint'],eastGate,arsenal,[28,25,'Old Docks'],southGate,[20,25,'Tannery'],chancery,westGate,[16,13,'Academy']],{loop:true})
  line('Northern Orbital','N',9,'Light rail','10',[[4,5,'Greenwood'],elmPark,ashgrove,upperHeath,ridgeway,[38,5,'Pinecrest'],airport])
  const airportExpress=line('Airport Express','AX',8,'Rail','15',[central,market,eastGate,[36,13,'Tech Park'],[40,9,'Convention Center'],airport])
  airportExpress.skipped=[station(market).id]
  line('Riverside Tram','R',5,'Tram','8',[[4,29,'Willow Bend'],millbrook,ferryLane,[18,29,'Botanic'],riverside,[30,29,'Boatworks'],saltmarsh,[46,29,'Bayfront']])
  line('Bus 42','42',6,'Bus','12',[kingsmere,elmPark,parkway,foundry,brickfields,ferryLane])
  // Hand-placed labels where several lines meet; the rest place themselves clear of the lines.
  const labels:[Station,number,number][]=[[foundry,-14,-20],[westGate,-16,22],[cathedral,-14,-22],[central,-15,21],[market,14,-20],
    [exchange,-18,0],[ridgeway,16,20],[airport,14,20],[harborPoint,15,19]]
  for(const [q,dx,dy] of labels)Object.assign(station(q),{auto:false,label:pt(dx,dy)})
  // A short walk joins the express terminus area at Harbor Point to Saltmarsh.
  p.transfers=[[station(harborPoint).id,station(saltmarsh).id]]

  const points=(list:number[][])=>list.map(([x,y])=>pt(x*24,y*24))
  const river:Feature={...feature('River'),name:'Meridian River',text:'Meridian River',width:34,curve:100,position:10,extend:true,
    points:points([[0,23.5],[6,22.6],[12,23.2],[18,22.4],[24,23],[30,22.2],[36,23.4],[42,26.4],[46,27.6],[49,30.4]])}
  const park:Feature={...feature('Park'),name:'Westwood Park',curve:30,points:points([[2,19.5],[8,19.5],[9,21],[8,21.6],[2,21.6]])}
  const commons:Feature={...feature('Park'),name:'Crown Commons',curve:30,points:points([[28.6,10.4],[31.2,13],[31.2,16.2],[28.8,16.2],[26.8,14],[26.2,11.8]])}
  const bay:Feature={...feature('Coast'),name:'Meridian Bay',curve:55,points:points([[44.8,34.5],[48.5,30.5],[52,30],[52,38],[42,38]])}
  p.features=[bay,park,commons,river]
  const note=(x:number,y:number,symbol:Project['notes'][number]['symbol'],text:string,color='#344766')=>
    p.notes.push({...pt(x*24,y*24),id:uid(),symbol,text,size:13,color})
  note(46.5,3,'Airport','Meridian International')
  note(20,2.4,'University','Meridian University')
  note(28.6,20.6,'Museum','City Museum')
  note(41,21,'Stadium','Harbor Stadium')
  note(5.5,20.5,'Park','Westwood Park','#138564')
  return p
}
