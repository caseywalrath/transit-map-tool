import {pt,uid,dropBadgePlacement,type XY,type Lettering,type Project} from './model.ts'

export const presets={
  River:    {area:false,color:'#b2defb',width:28,curve:90,opacity:100},
  Stream:   {area:false,color:'#93cef4',width:8, curve:85,opacity:100},
  Lake:     {area:true, color:'#b9e3fd',width:0, curve:85,opacity:100},
  Coast:    {area:true, color:'#c5e7fc',width:0, curve:55,opacity:100},
  Park:     {area:true, color:'#dcf4e5',width:0, curve:25,opacity:100},
  Mountains:{area:true, color:'#ece6d9',width:0, curve:60,opacity:100},
  District: {area:true, color:'#bfa2ee',width:0, curve:0, opacity:60},
  Road:     {area:false,color:'#dce1ec',width:6, curve:25,opacity:100},
  Highway:  {area:false,color:'#eac684',width:10,curve:50,opacity:100},
  Boundary: {area:false,color:'#8a85a5',width:2, curve:0, opacity:95},
  Path:     {area:false,color:'#a5abc3',width:5, curve:0, opacity:100},
  Polygon:  {area:true, color:'#f0b3c6',width:1, curve:0, opacity:80}
}
export type Kind=keyof typeof presets
export type Feature=Lettering & {
  id:string,kind:Kind,name:string,points:XY[],visible:boolean,locked:boolean,exported:boolean,
  color:string,outline:string,width:number,curve:number,opacity:number,dashed:boolean,filled:boolean,
  text:string,label:XY,follow:boolean,position:number,labelColor:string,decoration:boolean,snap:boolean,extend?:boolean,markOffset?:XY
}
export const groups=['labels','transit','zones','base'] as const
export type Group=typeof groups[number]
export const minimum=(kind:Kind)=>presets[kind].area?3:2
export const canEdit=(p:Project,g:Group)=>!p.locked?.includes(g)&&!p.hidden?.includes(g)&&(g!=='base'||p.scenery)
export function feature(kind:Kind,n=1):Feature{
  const {area,color,width,curve,opacity}=presets[kind]
  const water=['River','Stream','Lake','Coast'].includes(kind)
  return {id:uid(),kind,name:kind+' '+n,points:[],visible:true,locked:false,exported:true,
    color,width,curve,opacity,outline:water?'#84c6ed':kind==='Park'?'#8aceaa':kind==='Mountains'?'#c9bda6':color,dashed:kind==='Boundary',filled:true,
    text:'',label:pt(),follow:!area,position:50,labelColor:water?'#4483ab':kind==='Park'?'#378566':kind==='Mountains'?'#7a6a55':'#646985',
    decoration:kind==='Park'||kind==='River',snap:!water&&kind!=='Park'&&kind!=='Mountains',size:13}
}
// Keep roads above areas by default. The stored order takes priority thereafter.
export function insertFeature(p:Project,f:Feature){
  const i=presets[f.kind].area?p.features.findIndex(k=>presets[k.kind].area):0
  p.features.splice(i<0?p.features.length:i,0,f)
}
export function harborScenery(){
  const points=(list:number[][])=>list.map(([x,y])=>pt(x,y))
  const river:Feature={...feature('River'),name:'Harbor River',text:'Harbor River',color:'#c5e7fc',width:35,curve:100,
    labelColor:'#508bb5',position:34,size:13,extend:true,
    points:points([[24,400],[78,400],[125,403],[167,419],[254,481],[310,493],[380,493],[442,474],[527,395],[590,375],[655,357],[750,295],[812,278],[918,278],[982,278]])}
  const west:Feature={...feature('Park'),name:'Garden Park',curve:32,markOffset:pt(15,16),points:points([[255,170],[309,116],[374,116],[374,184],[336,222],[255,222]])}
  const east:Feature={...feature('Park'),name:'Hillcrest Park',curve:33,markOffset:pt(8,5),points:points([[606,32],[606,18],[678,18],[678,62],[640,100],[562,100],[562,58],[588,32]])}
  return [river,west,east]
}
export function prepare(p:Project){
  p.features??=p.scenery?harborScenery():[]
  return dropBadgePlacement(p)
}
export function validFeature(f:Feature){
  const inRange=(x:number,max:number)=>Number.isFinite(x)&&x>=0&&x<=max
  return Object.hasOwn(presets,f.kind)&&typeof f.text==='string'&&
    inRange(f.width,180)&&inRange(f.opacity,100)&&inRange(f.position,100)&&inRange(f.curve,100)&&
    (f.markOffset===undefined||!!f.markOffset&&Number.isFinite(f.markOffset.x)&&Number.isFinite(f.markOffset.y))&&
    Array.isArray(f.points)&&f.points.length>=minimum(f.kind)
}
