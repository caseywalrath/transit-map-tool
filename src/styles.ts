import type {Project,Route} from './model.ts'

export const palette = ['#f34652','#3076f6','#0cbb83','#ffa610','#9056ee','#12b8da','#f26ba9','#f87532','#164d94','#008e84','#ac5b42','#273249']
// Default colors for new map text: navy for landmarks, slate for labels.
export const landmarkInk=palette[8],labelInk=palette[11]
export const fonts = {
  'DM Sans':'DM,Arial,sans-serif',
  'Humanist':'Trebuchet MS,Segoe UI,sans-serif',
  'Grotesque':'Arial,Helvetica,sans-serif',
  'Serif':'Georgia,Times New Roman,serif',
  'Mono':'Consolas,Courier New,monospace',
  // Bundled faces, used by the fixed styles and offered for custom styles too.
  'IM Fell':"'IM Fell English',Georgia,serif",
  'Orbitron':'Orbitron,Arial,sans-serif',
  'Share Tech Mono':"'Share Tech Mono',Consolas,monospace",
  'VT323':'VT323,Consolas,monospace',
  'Jost':'Jost,Arial,sans-serif',
  'Federo':'Federo,Georgia,serif',
  'Patrick Hand':"'Patrick Hand',Trebuchet MS,sans-serif",
  'Mountains of Christmas':"'Mountains of Christmas',Georgia,serif",
  'Creepster':'Creepster,Impact,sans-serif',
  'Zen Maru Gothic':"'Zen Maru Gothic',Trebuchet MS,sans-serif",
  'Almendra':'Almendra,Georgia,serif',
  'Uncial Antiqua':"'Uncial Antiqua',Georgia,serif",
  'Marcellus':'Marcellus,Georgia,serif',
  'Marcellus SC':"'Marcellus SC',Georgia,serif"
}
export type Font = keyof typeof fonts
export type StopShape='ring'|'tick'|'disc'|'square'|'hex'|'cross'|'diamond'|'block'|'snow'|'petal'|'pumpkin'|'town'|'city'|'via'|'scribble'
// A fixed style draws more than a preset: its own paper texture, line treatment,
// badge shape, lettering and basemap colors. Its settings cannot be customized.
export type Furniture='cartouche'|'dragons'|'ships'|'dimension'|'stamp'|'score'|'start'|'sideTitle'|'sunburst'|'tape'|'coffee'|'doodles'|'cobwebs'|'icicles'|'title'|'ranges'|'tickets'|'silkscreen'|'components'|'landmarks'
export type Bespoke={
  paper:string, dark:boolean,
  texture?:'grain'|'fine'|'neon'|'blueprint'|'pixels'|'stars'|'dots'|'snow'|'petals'|'fog'|'pcb',
  vignette?:string,
  line?:'glow'|'gold'|'wobble'|'pixel'|'frost'|'marker'|'mono'|'cars'|'trace',
  badge?:'chip'|'shapes'|'pixel'|'outline'|'car'|'ic',
  caps?:boolean, tracking?:number, textScale?:number,
  fill?:string, gold?:string,
  water:string, park:string,
  ornament?:'compass'|'titleblock'|'frame'|'rule'|'board'|'pcb',
  // How vehicles look and move; the default is a plain colored disc.
  vehicle?:'pulse'|'knight'|'ring'|'pixel'|'dimension'|'train'|'pencil'|'sled'|'bat'|'petals'|'shapes'|'pieces'|'signal',
  // Editor-only motion over the map, never exported.
  ambient?:'snow'|'petals'|'fog'|'twinkle'|'candle'|'flicker'|'leds',
  // Decorations on the frame and the map.
  furniture?:Furniture[],
  // Lettering extras: leader lines to stops, or a large colored first letter.
  leaders?:boolean, initials?:boolean,
  // The glow on a hovered station, and the effect shown when the style is chosen.
  hover?:string, transition?:'crt'|'scroll'|'ink'|'rails'|'boot',
  // Months (1–12) when a seasonal style is suggested.
  season?:number[],
  // accent colors interchange labels and marks; forest draws parks as small trees; hatch rules still water,
  // in ink or, with 'light', in pale ripples; stipple dots parks.
  accent?:string, forest?:boolean, hatch?:boolean|'light', stipple?:boolean,
  // regions letters zone names in the accent color, widely spaced, in regionFont when given.
  regions?:boolean, regionFont?:Font,
  // pour fills parks with a cross-hatched copper pour.
  pour?:boolean,
  // hills draws mountains, drawn or raised as ranges, as rounded hummocks instead of peaks.
  hills?:boolean,
  // pencil draws the basemap as fine line work: outlined rivers, contoured shores, double-lined highways and hand-drawn mountains.
  // grain sets how strong the paper's speckle is (default .5).
  pencil?:boolean, grain?:number,
  // scrawl hatches water and parks in loose strokes inside a doubled outline and tilts each stop name a little.
  scrawl?:boolean
}
export type Theme = {
  name:string, font:Font, ink:string, width:number, radius:number, badge:number,
  stop:StopShape, palette:string[], weight:number, bespoke?:Bespoke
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
    palette:['#ce5262','#007393','#18a899','#e69638','#6868ac','#27acce','#bb74a4','#e76d4c','#235d91','#449d69','#907141','#14344e']},
  parchment:{name:'Vellum',font:'IM Fell',ink:'#3b2a1a',width:7,radius:40,badge:3,stop:'ring',weight:400,
    palette:['#9b2f24','#2f4f7a','#4f6b3a','#c08a2e','#6b3f5e','#3f7a78','#b5655a','#a5582a','#2b3a55','#5d7a4a','#7a4b2a','#4a3524'],
    bespoke:{paper:'#f1e4c6',dark:false,texture:'grain',vignette:'#7a4a1e',line:'wobble',fill:'#f8efda',water:'#c3cfc0',park:'#d3cf9f',ornament:'compass',
      vehicle:'knight',ambient:'candle',furniture:['cartouche','dragons','ships'],hover:'#4a2a10',transition:'scroll'}},
  cyberpunk:{name:'Chiba',font:'Orbitron',ink:'#e9f6ff',width:6,radius:16,badge:0,stop:'hex',weight:700,
    palette:['#ff2a6d','#05d9e8','#39ff14','#ffe600','#b026ff','#00fff0','#ff6ec7','#ff8a00','#7a5cff','#00ff9c','#ff4d4d','#d1f7ff'],
    bespoke:{paper:'#0b0717',dark:true,texture:'neon',line:'glow',badge:'chip',caps:true,tracking:.5,textScale:.84,water:'#10233f',park:'#122a1d',
      vehicle:'pulse',ambient:'flicker',hover:'#05d9e8',transition:'crt'}},
  blueprint:{name:'Corbusier',font:'Share Tech Mono',ink:'#eaf4ff',width:4.5,radius:24,badge:0,stop:'cross',weight:400,
    palette:['#f4f9ff','#d6ecff','#bfe0ff','#fff4cc','#e6dcff','#c9f4ff','#ffe0ec','#ffe3c9','#aac8ec','#d2f5e3','#f0d9c8','#e9eef5'],
    bespoke:{paper:'#123f73',dark:true,texture:'blueprint',line:'mono',badge:'outline',caps:true,tracking:1,water:'#1a4f8a',park:'#174878',ornament:'titleblock',
      vehicle:'dimension',furniture:['dimension','stamp'],leaders:true,hover:'#ffffff',transition:'ink'}},
  pixel:{name:'Miyamoto',font:'VT323',ink:'#fcfcfc',width:8,radius:0,badge:0,stop:'block',weight:400,
    palette:['#e40058','#0058f8','#00a800','#f8b800','#6844fc','#3cbcfc','#f878f8','#f87858','#0000bc','#00a844','#ac7c00','#bcbcbc'],
    bespoke:{paper:'#1b1a2e',dark:true,texture:'pixels',line:'pixel',badge:'pixel',textScale:1.4,water:'#1c2a6b',park:'#123d1c',
      vehicle:'pixel',furniture:['score','start'],hover:'#f8b800',transition:'crt'}},
  bauhaus:{name:'Dessau',font:'Jost',ink:'#1a1a1a',width:13,radius:0,badge:0,stop:'disc',weight:600,
    palette:['#d62718','#1f4ea3','#f2b705','#1a1a1a','#e86a1f','#3d8f5f','#c23b7a','#7a8a99','#14317a','#a01c12','#b38b00','#4d4d4d'],
    bespoke:{paper:'#f3ecdc',dark:false,texture:'fine',badge:'shapes',caps:true,tracking:.6,fill:'#fbf7ee',water:'#cdd6da',park:'#dcd5b2',
      vehicle:'shapes',furniture:['sideTitle'],hover:'#d62718',transition:'ink'}},
  deco:{name:'Moderne',font:'Federo',ink:'#f3e6c4',width:7,radius:30,badge:2,stop:'diamond',weight:400,
    palette:['#c0392b','#2e86c1','#1e8449','#d4ac0d','#8e44ad','#17a589','#cb4f8a','#d35400','#5d6d7e','#7d9f2a','#a04000','#e8d9b0'],
    bespoke:{paper:'#0d1a33',dark:true,texture:'stars',line:'gold',badge:'outline',caps:true,tracking:.8,gold:'#d4af37',water:'#122648',park:'#13302b',ornament:'frame',
      vehicle:'train',ambient:'twinkle',furniture:['sunburst'],hover:'#d4af37',transition:'ink'}},
  sketch:{name:'Doodle',font:'Patrick Hand',ink:'#2b2b33',width:8,radius:45,badge:7,stop:'scribble',weight:400,
    palette:['#e63946','#1d6fd6','#2a9d55','#f4a300','#8e44c9','#13a7c7','#ef5da8','#f2701d','#24427a','#1b8a7a','#9c5b3c','#3a3a44'],
    bespoke:{paper:'#fbfaf5',dark:false,texture:'dots',line:'marker',scrawl:true,textScale:1.15,fill:'#ffffff',water:'#d3e6f4',park:'#d9edd2',
      vehicle:'pencil',furniture:['tape','coffee','doodles'],hover:'#2b2b33',transition:'ink'}},
  winter:{name:'Solstice',font:'Mountains of Christmas',ink:'#1d3557',width:8,radius:40,badge:9,stop:'snow',weight:700,
    palette:['#c1121f','#1d6fb8','#2a8c6a','#d4a017','#6a4c93','#3aa6c9','#d6557d','#e07a3f','#22406a','#4d8f7a','#8c5a3c','#33415c'],
    bespoke:{paper:'#eef5fb',dark:false,texture:'snow',vignette:'#9fc3e0',line:'frost',textScale:1.08,water:'#cfe4f2',park:'#dce9e3',
      vehicle:'sled',ambient:'snow',furniture:['icicles'],hover:'#7fb6e0',transition:'ink',season:[12,1,2]}},
  halloween:{name:'Hallows',font:'Creepster',ink:'#ffcf8a',width:7,radius:24,badge:6,stop:'pumpkin',weight:400,
    palette:['#ff7518','#8f3fd6','#6bd425','#ffd23f','#c2185b','#29b6c6','#ff5ab4','#ff9a3c','#5b3fa8','#3fae6a','#b5651d','#e0d6eb'],
    bespoke:{paper:'#120a18',dark:true,texture:'fog',vignette:'#000000',line:'glow',textScale:1.12,tracking:.6,water:'#1d1836',park:'#18240f',
      vehicle:'bat',ambient:'fog',furniture:['cobwebs'],hover:'#ff7518',transition:'ink',season:[10]}},
  blossom:{name:'Hanami',font:'Zen Maru Gothic',ink:'#5a3d4b',width:9,radius:60,badge:13,stop:'petal',weight:500,
    palette:['#e8537a','#6d8fd6','#6fbf8f','#f2b84b','#b07ad9','#5fc0cf','#f48fb1','#f4a07a','#7b6b9e','#4fa58a','#b07b6a','#6b4b5b'],
    bespoke:{paper:'#fff6f8',dark:false,texture:'petals',fill:'#ffffff',water:'#dcebf5',park:'#e5f1dc',
      vehicle:'petals',ambient:'petals',hover:'#e8537a',transition:'ink',season:[3,4]}},
  // Black ink and red uncial lettering on white, after the hand-drawn maps of Tolkien's books.
  rohan:{name:'Rohan',font:'Uncial Antiqua',ink:'#1b1815',width:3.8,radius:35,badge:1,stop:'town',weight:400,
    palette:['#b3261e','#1b1815','#2f5d3a','#7a5a1e','#28405e','#6b2a3a','#8a3a12','#2f4f4f','#4a3b2a','#5b6b2e','#5b4a6b','#6e6658'],
    bespoke:{paper:'#fdfcf8',dark:false,line:'wobble',badge:'outline',textScale:1,fill:'#fdfcf8',
      water:'#fdfcf8',park:'#fdfcf8',ornament:'rule',accent:'#b3261e',forest:true,hatch:true,pencil:true,regions:true,
      vehicle:'ring',furniture:['title','ranges','landmarks'],hover:'#b3261e',transition:'scroll'}},
  // A railway board game of around 1900: routes as rows of train-car spaces between city dots,
  // names in semibold, a destination-ticket legend and car pieces that lay the track.
  grandtour:{name:'Wien',font:'Marcellus',ink:'#2b241e',width:11,radius:28,badge:3,stop:'city',weight:600,
    palette:['#c8392e','#2f6aad','#3f8a4a','#e9bb2c','#7b4fa0','#f4efe2','#c4609a','#e07a2c','#2b2723','#9a948a','#8a5a34','#5a4a3c'],
    bespoke:{paper:'#efe2c4',dark:false,texture:'grain',grain:.2,vignette:'#b08a52',line:'cars',badge:'car',fill:'#f7eed6',
      water:'#a7beb5',park:'#dcdbb0',ornament:'board',accent:'#9b3a2e',hatch:'light',stipple:true,hills:true,
      regions:true,regionFont:'Marcellus SC',vehicle:'pieces',furniture:['tickets','ranges'],hover:'#9b3a2e',transition:'rails'}},
  // A printed circuit board: routes as copper traces with 45° corners on green solder mask, plated vias
  // and gold pads for stations, chip badges, silkscreen lettering and parts on open ground.
  circuit:{name:'Flux',font:'Share Tech Mono',ink:'#eef3e6',width:6,radius:18,badge:0,stop:'via',weight:400,
    palette:['#ff5a4e','#4aa8ff','#8ef06a','#ffc23a','#b98cff','#4fe3e0','#ff7fbf','#e8874f','#c9d1d6','#e8c15a','#c08452','#9fb0b8'],
    bespoke:{paper:'#0f3d27',dark:true,texture:'pcb',vignette:'#03120a',line:'trace',badge:'ic',caps:true,tracking:.6,textScale:.95,
      fill:'#0b2e1d',gold:'#d9b25a',water:'#123a44',park:'#164a30',pour:true,accent:'#f2d16b',regions:true,ornament:'pcb',
      vehicle:'signal',ambient:'leds',furniture:['silkscreen','components'],hover:'#ffe08a',transition:'boot'}}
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
// Each base color's range beyond itself: a pale and a light tint, then a dark shade, each set in palette order.
export function additionalColors(base:string[]){
  return [
    ...base.map(c=>mix(c,'#ffffff',.62)),
    ...base.map(c=>mix(c,'#ffffff',.32)),
    ...base.map(c=>mix(c,'#101828',.34))
  ]
}
// The palette slots in hue order, for showing swatches; new routes still take colors in palette order.
export const hueOrder=[0,7,3,2,9,5,1,8,4,6,10,11]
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
  if(t.bespoke)return {...t,paper:t.bespoke.paper,dark:t.bespoke.dark}
  if(!p.dark)return {...t,paper:'#fbfcff',dark:false}
  return {...t,paper:'#131d30',ink:'#edf3ff',dark:true,palette:t.palette.map(c=>mix(c,'#ffffff',.18))}
}
export function themeFor(p:Project,key=p.style||'harbor'){
  const theme=preset(p,key)
  const mods=key===(p.style||'harbor')?p.mods:p.savedMods?.[key]
  if(!mods||theme.bespoke)return theme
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
// The fill inside station markers and other hollow marks.
export const fillOf=(t:{dark:boolean,paper:string,bespoke?:Bespoke})=>t.bespoke?.fill||(t.dark?t.paper:'white')
export type MapTheme=ReturnType<typeof themeFor>
export function lineColor(p:Project,r:Route){
  const t=themeFor(p),i=palette.indexOf(r.color)
  if(!t.bespoke)return (!r.customColor&&t.palette[i])||r.color
  // A fixed style keeps to its own palette: a custom color takes the nearest preset slot.
  return t.palette[!r.customColor&&i>=0?i:nearestSlot(r.color)]
}
function nearestSlot(color:string){
  const c=rgbValues(color)
  let best=0,distance=Infinity
  palette.forEach((q,i)=>{const d=rgbValues(q).reduce((sum,v,k)=>sum+(v-c[k])**2,0);if(d<distance){distance=d;best=i}})
  return best
}

export const badgeKinds=['Solid','Lined','Outlined'] as const
export type BadgeKind=typeof badgeKinds[number]
export type ModeStyle = {width:number,stop:number,pattern:'Solid'|'Dashed'|'Dotted',badge?:BadgeKind}
export function modeStyle(p:Project,mode:string):ModeStyle{
  if(p.modeHierarchy!==false){
    const custom=p.modeStyles?.[mode]
    if(custom)return custom
  }
  return {width:100,stop:100,pattern:'Solid'}
}
// Badges tell modes apart: a white center for buses and ferries, an inner line for BRT, solid for the rest.
export function badgeKind(p:Project,mode:string):BadgeKind{
  if(p.modeHierarchy===false)return 'Solid'
  return p.modeStyles?.[mode]?.badge??(mode==='BRT'?'Lined':mode==='Bus'||mode==='Ferry'?'Outlined':'Solid')
}
export function validModeStyle(style:ModeStyle){
  return !!style&&Number.isFinite(style.width)&&style.width>=40&&style.width<=140&&
    Number.isFinite(style.stop)&&style.stop>=60&&style.stop<=135&&
    ['Solid','Dashed','Dotted'].includes(style.pattern)&&(style.badge===undefined||badgeKinds.includes(style.badge))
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
// Seasonal styles are flagged during their months.
export const inSeason=(t:{bespoke?:{season?:number[]}},date=new Date())=>!!t.bespoke?.season?.includes(date.getMonth()+1)
