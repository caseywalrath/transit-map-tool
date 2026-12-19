// Small touches of character: names for new stops and routes, and the wording of failures.
import type {Project} from './model.ts'

type Pool={first:string[],last:string[],join?:string,lead?:string[]}
const city:Pool={
  first:['Thistle','Juniper','Copper','Maple','Heron','Lantern','Willow','Bramble','Orchard','Kettle','Foxglove','Pebble','Cobble','Larch','Wren',
    'Clover','Mulberry','Badger','Quill','Lark','Acorn','Tinker','Button','Puddle','Marble','Biscuit','Teasel','Otter','Sparrow','Hazel'],
  last:['Lane','Cross','Green','Hill','Gate','Market','Wharf','Square','Row','Park','Junction','Bridge','Yard','Terrace','Mews','Heights','Fields',
    'Corner','Quay','Common','Street','Circus','Walk','End'],
  lead:['Upper','Lower','Old','New','North','South','East','West','Little','Great']}
// Old English place names run together: Ashford, Thornwick, Nether Holtby.
const shire:Pool={
  first:['Ash','Elder','Thorn','Bar','Wold','Mere','Fen','Holt','Brack','Wyn','Hart','Oak','Stan','Sel','Dun','Ald','Wil','Kings','Bran','Rush','Mill','Combe'],
  last:['ford','stead','wick','ham','mere','combe','by','thorpe','hythe','ley','burgh','dale','holm','field','bury','ton','well','worth'],
  join:'',lead:['Nether','Upper','Long','Much','Little','Great']}
const neon:Pool={
  first:['Neon','Chrome','Kilo','Vector','Static','Cobalt','Synth','Hex','Ion','Laser','Quartz','Flux','Echo','Volt','Nova','Zero'],
  last:['Plaza','Arcade','Stack','Block','Exchange','Spire','Node','Terminal','Market','Sector','Tower','Strip','Hub','Ring']}
const board:Pool={
  first:['Capacitor','Resistor','Diode','Relay','Crystal','Logic','Solder','Jumper','Clock','Signal','Copper','Silicon'],
  last:['Row','Bank','Pad','Junction','Bay','Header','Rail','Via','Array','Socket','Gate','Bus']}
const arcade:Pool={
  first:['Coin','Warp','Boss','Bonus','Turbo','Power','Joy','Pixel','Combo','Byte','Sprite','Extra Life','High Score','Level Up'],
  last:['Castle','Cave','Zone','Gate','Valley','Tower','Island','Village','Fortress','Dungeon','Bridge','Lagoon']}
const frost:Pool={
  first:['Frost','Pine','Holly','Snow','Ivy','Sleigh','Cocoa','Mitten','Ember','Cinder','Icicle','Spruce','Robin','Juniper','Tinsel'],
  last:['Hollow','Lane','Hill','Lodge','Glen','Ridge','Green','Gate','Cottage','Pass','Crossing','Brook']}
const spooky:Pool={
  first:['Raven','Gloom','Bone','Cobweb','Lantern','Bat','Moon','Crypt','Mist','Grave','Pumpkin','Crow','Hemlock','Owl'],
  last:['Lane','Manor','Hollow','Hill','Row','Bridge','Gate','Yard','Moor','Wood','Marsh','End']}
const garden:Pool={
  first:['Blossom','Petal','Plum','Willow','Lotus','Jade','Maple','Moon','Lantern','Silk','Iris','Peach','Camellia','Crane'],
  last:['Garden','Bridge','Lane','Pond','Hill','Gate','Grove','Terrace','Pavilion','Steps','Court','Walk']}
const pools:Record<string,Pool>={rohan:shire,parchment:shire,cyberpunk:neon,circuit:board,pixel:arcade,winter:frost,halloween:spooky,blossom:garden}

// A fresh name for a new stop, in keeping with the map's style and unlike any stop already on the map.
export function stopName(p:Project,random=Math.random){
  const pool=pools[p.style||'']||city,used=new Set(p.stops.map(s=>s.name.toLowerCase()))
  const pick=(list:string[])=>list[Math.floor(random()*list.length)]
  for(let i=0;i<40;i++){
    const name=(pool.lead&&random()<.18?pick(pool.lead)+' ':'')+pick(pool.first)+(pool.join??' ')+pick(pool.last)
    if(!used.has(name.toLowerCase()))return name
  }
  return 'Stop '+(1+p.stops.filter(s=>!s.bend).length)
}

// Words for each preset line color, so a route is named for the color it is drawn in.
const shades:[string,string[]][]=[
  ['#f34652',['Cherry','Ruby','Poppy','Cardinal']],['#3076f6',['Cobalt','Harbor','Bluebell','Sapphire']],
  ['#0cbb83',['Jade','Mint','Fern','Emerald']],['#ffa610',['Saffron','Marigold','Honey','Amber']],
  ['#9056ee',['Violet','Lavender','Amethyst','Iris']],['#12b8da',['Lagoon','Glacier','Kingfisher','Aqua']],
  ['#f26ba9',['Flamingo','Peony','Blossom','Rose']],['#f87532',['Tangerine','Apricot','Ember','Pumpkin']],
  ['#164d94',['Midnight','Navy','Indigo','Admiral']],['#008e84',['Teal','Juniper','Spruce','Seaglass']],
  ['#ac5b42',['Copper','Cinnamon','Terracotta','Chestnut']],['#273249',['Slate','Coal','Graphite','Thunder']]]
const rgb=(hex:string)=>{const n=parseInt(hex.replace('#','').padEnd(6,'0').slice(0,6),16);return [n>>16,n>>8&255,n&255]}
function colorWords(color:string){
  const [r,g,b]=rgb(color)
  let best=shades[0][1],far=Infinity
  for(const [hex,words] of shades){const [R,G,B]=rgb(hex),d=(R-r)**2+(G-g)**2+(B-b)**2;if(d<far){far=d;best=words}}
  return best
}
// What a route of each mode is called after its color word.
const kinds:Record<string,string[]>={Rail:['Line','Express','Link'],Subway:['Line','Express','Link'],'Light rail':['Line','Link','Express'],
  Tram:['Tram','Line','Link'],Bus:['Bus','Shuttle','Hopper'],BRT:['Rapid','Express','Line'],Ferry:['Ferry','Clipper','Crossing'],Other:['Line','Link','Shuttle']}
const kindsOf=(mode:string)=>kinds[mode]||kinds.Other
const allWords=new Set(shades.flatMap(([,w])=>w))
const allKinds=new Set(Object.values(kinds).flat())
const taken=(p:Project,skip?:string)=>new Set(p.routes.filter(r=>r.id!==skip).map(r=>r.name.toLowerCase()))

// The name a new route starts with: the first word for its color that no other route has taken.
export function routeName(p:Project,color:string,mode='Rail',skip?:string){
  const used=taken(p,skip),kind=kindsOf(mode)[0]
  for(const word of colorWords(color))if(!used.has(`${word} ${kind}`.toLowerCase()))return `${word} ${kind}`
  const base=`${colorWords(color)[0]} ${kind}`
  for(let i=2;;i++)if(!used.has(`${base} ${i}`.toLowerCase()))return `${base} ${i}`
}
// Another name for the route, at random, for the dice beside its name field.
export function rerollRoute(p:Project,color:string,mode:string,current:string,skip?:string,random=Math.random){
  const used=taken(p,skip),words=colorWords(color),list=kindsOf(mode)
  const options=words.flatMap(w=>list.map(k=>`${w} ${k}`)).filter(n=>n!==current&&!used.has(n.toLowerCase()))
  return options.length?options[Math.floor(random()*options.length)]:current
}
// A name given by color follows the route when its color or mode changes; a name the user wrote stays.
function parts(name:string){
  const m=name.match(/^(\S+) (\S+)(?: (\d+))?$/)
  return m&&allWords.has(m[1])&&allKinds.has(m[2])?{word:m[1],kind:m[2]}:undefined
}
export function recolorName(p:Project,name:string,color:string,mode:string,skip?:string){
  const k=parts(name)
  if(!k||colorWords(color).includes(k.word))return name
  return routeName(p,color,mode,skip)
}
export function remodeName(name:string,from:string,to:string){
  const k=parts(name),i=k?kindsOf(from).indexOf(k.kind):-1
  return k&&i>=0?name.replace(` ${k.kind}`,' '+kindsOf(to)[Math.min(i,kindsOf(to).length-1)]):name
}

// Failures are told as service disruptions, with the plain cause after.
const excuses=['Signal failure','Points failure','Leaves on the line','Minor delays','A slight hold-up']
export function delay(message:string,random=Math.random){
  const plain=/^[A-Z][a-z]/.test(message)?message[0].toLowerCase()+message.slice(1):message
  return `${excuses[Math.floor(random()*excuses.length)]}: ${plain}`
}
