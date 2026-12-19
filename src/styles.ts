import type {Project,Route} from './model.ts'

export const palette = ['#f34652','#3076f6','#0cbb83','#ffa610','#9056ee','#12b8da','#f26ba9','#f87532','#164d94','#008e84','#ac5b42','#273249']
export const fonts = {
  'DM Sans':'DM,Arial,sans-serif',
  'Humanist':'Trebuchet MS,Segoe UI,sans-serif',
  'Grotesque':'Arial,Helvetica,sans-serif',
  'Serif':'Georgia,Times New Roman,serif',
  'Mono':'Consolas,Courier New,monospace'
}
export type Font = keyof typeof fonts
export type Theme = {
  name:string, font:Font, ink:string, width:number, radius:number, badge:number,
  stop:'ring'|'tick'|'disc'|'square', palette:string[], weight:number
}
export const themes:Record<string,Theme>={
  harbor:{name:'Harbor',font:'DM Sans',ink:'#192236',width:9.5,radius:20,badge:8,stop:'ring',weight:630,palette},
  tube:{name:'Underground',font:'Humanist',ink:'#11295c',width:7.5,radius:14,badge:3,stop:'tick',weight:700,
    palette:['#df291b','#123faa','#00866a','#ffb91d','#92207e','#00a6df','#ef9daf','#ec7618','#566e87','#00ac9a','#9d522a','#292838']},
  metro:{name:'Midtown',font:'Grotesque',ink:'#15191b',width:11,radius:0,badge:14,stop:'disc',weight:700,
    palette:['#ef352f','#0053a6','#008b53','#f9bd00','#a22b97','#129fc2','#d44077','#fa611a','#556780','#729a20','#89502b','#282c34']},
  atlas:{name:'Atlas',font:'Serif',ink:'#41372e',width:7,radius:55,badge:1,stop:'square',weight:600,
    palette:['#b94732','#366891','#40816c','#cf8627','#865872','#408b94','#ce7076','#c5602f','#425468','#6e8746','#936446','#41372e']},
  citrus:{name:'Citrus',font:'DM Sans',ink:'#243734',width:12,radius:50,badge:13,stop:'disc',weight:760,
    palette:['#ff6634','#247b93','#80bf30','#ffb412','#dd5382','#18b7ae','#e66759','#bf6623','#35476b','#23854b','#b35f42','#204340']},
  pastel:{name:'Sorbet',font:'Humanist',ink:'#483457',width:10,radius:65,badge:9,stop:'ring',weight:650,
    palette:['#f57996','#7a93ed','#51caa6','#ffc75b','#b987ed','#50c8e0','#fc80ce','#fa9759','#6482b8','#28a496','#c88869','#644a91']},
  signal:{name:'Signal',font:'Mono',ink:'#212c3e',width:8,radius:0,badge:1,stop:'square',weight:700,
    palette:['#e3375c','#3f57e7','#12a171','#f8900a','#863ce7','#239cd0','#d848a5','#ff6138','#254878','#258e73','#ad6555','#252b3e']},
  fjord:{name:'Fjord',font:'Grotesque',ink:'#12384b',width:8.5,radius:29,badge:5,stop:'tick',weight:660,
    palette:['#ce5262','#007393','#18a899','#e69638','#6868ac','#27acce','#bb74a4','#e76d4c','#235d91','#449d69','#907141','#14344e']}
}
export type StyleMods=Partial<Pick<Theme,'font'|'width'|'radius'|'stop'|'palette'>> & {paper?:string,ink?:string,nightPaper?:string,nightInk?:string}
export function validMods(m:StyleMods){
  const hex=(s:string)=>/^#[a-f0-9]{6}$/i.test(s)
  return !!m&&typeof m==='object'&&Object.keys(m).every(k=>['width','radius','stop','font','palette','paper','ink','nightPaper','nightInk'].includes(k))&&
    (m.font===undefined||Object.hasOwn(fonts,m.font))&&(!m.stop||['ring','tick','disc','square'].includes(m.stop))&&
    (m.width===undefined||Number.isFinite(m.width)&&m.width>=4&&m.width<=16)&&
    (m.radius===undefined||Number.isFinite(m.radius)&&m.radius>=0&&m.radius<=80)&&
    (m.palette===undefined||Array.isArray(m.palette)&&m.palette.length===12&&m.palette.every(hex))&&
    [m.ink,m.paper,m.nightPaper,m.nightInk].every(c=>c===undefined||hex(c))
}
export function mix(color:string,target:string,amount:number){
  return '#'+[1,3,5].map(i=>{
    const channel=(c:string)=>parseInt(c.slice(i,i+2),16)
    return Math.round(channel(color)*(1-amount)+channel(target)*amount).toString(16).padStart(2,'0')
  }).join('')
}
// Pair neighboring color families in each preset, then provide tints and shades.
export function additionalColors(base:string[]){
  const partner=[6,4,5,2,6,1,7,3,5,2,0,8]
  return [
    ...base.map((c,i)=>mix(c,base[partner[i]],.48)),
    ...base.map(c=>mix(c,'#ffffff',.36)),
    ...base.map(c=>mix(c,'#101828',.34))
  ]
}
export function parseHex(value:string){
  const hex=value.trim().replace(/^#/,'').toLowerCase()
  return /^[a-f0-9]{6}$/.test(hex)?'#'+hex:undefined
}
export const rgbValues=(color:string)=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16))
export function parseRGB(channels:string[]){
  if(channels.length!==3||!channels.every(c=>/^\d{1,3}$/.test(c)&&Number(c)<=255))return
  return '#'+channels.map(c=>Number(c).toString(16).padStart(2,'0')).join('')
}
export function preset(p:Project,key=p.style||'harbor'){
  const t=themes[key]
  if(!p.dark)return {...t,paper:'#fbfcff',dark:false}
  return {...t,paper:'#131d30',ink:'#edf3ff',dark:true,palette:t.palette.map(c=>mix(c,'#ffffff',.18))}
}
export function themeFor(p:Project,key=p.style||'harbor'){
  const theme=preset(p,key)
  const mods=key===(p.style||'harbor')?p.mods:p.savedMods?.[key]
  if(!mods)return theme
  const {ink,paper,nightInk,nightPaper,...rest}=mods
  return {...theme,...rest,ink:(p.dark?nightInk:ink)||theme.ink,paper:(p.dark?nightPaper:paper)||theme.paper}
}
export function chooseStyle(p:Project,key:string){
  const current=p.style||'harbor'
  if(current===key)return
  const saved=p.savedMods??={}
  if(p.mods)saved[current]=p.mods
  else delete saved[current]
  p.style=key
  p.mods=saved[key];delete saved[key]
}
export const paper=(p:Project)=>themeFor(p).paper
export type MapTheme=ReturnType<typeof themeFor>
export const lineColor=(p:Project,r:Route)=>
  (!r.customColor&&themeFor(p).palette[palette.indexOf(r.color)])||r.color

export type ModeStyle = {width:number,stop:number,pattern:'Solid'|'Dashed'|'Dotted'}
export function modeStyle(p:Project,mode:string):ModeStyle{
  if(p.modeHierarchy!==false){
    const custom=p.modeStyles?.[mode]
    if(custom)return custom
    if(mode==='Bus')return {width:75,stop:85,pattern:'Solid'}
  }
  return {width:100,stop:100,pattern:'Solid'}
}
export function validModeStyle(style:ModeStyle){
  return !!style&&Number.isFinite(style.width)&&style.width>=40&&style.width<=140&&
    Number.isFinite(style.stop)&&style.stop>=60&&style.stop<=135&&
    ['Solid','Dashed','Dotted'].includes(style.pattern)
}
// Round line caps extend half a stroke into each end of the gap.
export function dashArray(pattern:ModeStyle['pattern'],width:number){
  const w=Math.max(4,width)
  return pattern==='Dashed'?w*1.65+' '+w*1.65:pattern==='Dotted'?'.01 '+w*1.78:'none'
}

export const landmarks=['Landmark','Airport','Hospital','University','Museum','Park','Stadium','Ferry','Parking','Shopping','Hotel','Library','Star'] as const
export type Landmark=typeof landmarks[number]
export const gridSizes=[8,12,24,36,48]
export const gridNames=['Fine','Small','Medium','Large','Wide']
export const gridIndex=(n:number)=>gridSizes.reduce((best,g,i)=>Math.abs(g-n)<Math.abs(gridSizes[best]-n)?i:best,0)
export const gridName=(n:number)=>gridNames[gridIndex(n)]
