// Names one undo step for the phone's undo pill by comparing the project before and after it, so
// every edit is labeled ("Moved Market St", "Deleted 3 items") without each one naming itself.
import {type Project,type XY,mean} from './model.ts'

type Item={kind:string,name:string,obj:Record<string,unknown>,at?:XY}
function items(q:Project){
  const list=new Map<string,Item>()
  for(const r of q.routes)list.set(r.id,{kind:'route',name:r.name,obj:r})
  for(const s of q.stops)list.set(s.id,{kind:s.bend?'bend':'stop',name:s.bend?'a bend':s.name,obj:s,at:s})
  for(const n of q.notes)list.set(n.id,{kind:n.symbol?'landmark':'label',name:n.text||'a label',obj:n,at:n})
  for(const z of q.zones)list.set(z.id,{kind:'zone',name:z.name,obj:z,at:z.points.length?mean(z.points):undefined})
  for(const f of q.features)list.set(f.id,{kind:'shape',name:f.name,obj:f,at:f.points.length?mean(f.points):undefined})
  return list
}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
const placeKeys=new Set(['x','y','points','label','anchor','auto','markOffset','position'])
// The verb for one changed item, from the fields that changed; % stands for its name.
function verb(before:Item,after:Item){
  const keys=[...new Set([...Object.keys(before.obj),...Object.keys(after.obj)])].filter(k=>!same(before.obj[k],after.obj[k]))
  if(!keys.length)return
  // A stop's name moved on its own reads as its label moving.
  if(keys.every(k=>placeKeys.has(k)))return before.kind==='stop'&&!keys.some(k=>k==='x'||k==='y')?'Moved % label':'Moved'
  if(keys.every(k=>k==='name'||k==='text'))return 'Renamed'
  if(keys.every(k=>k==='color'||k==='customColor'))return 'Recolored'
  if(keys.every(k=>k==='hidden'||k==='visible'))return after.obj.hidden||after.obj.visible===false?'Hid':'Showed'
  return 'Edited'
}
const count=(n:number,list:Item[])=>{
  const kind=list[0].kind
  return list.every(i=>i.kind===kind)?`${n} ${kind}s`:`${n} items`
}
export type Change={label:string,at?:XY}
// What changed from before to after, or nothing when the two projects match on the map.
export function describeChange(before:Project,after:Project):Change|undefined{
  const a=items(before),b=items(after)
  const removed=[...a.keys()].filter(id=>!b.has(id)).map(id=>a.get(id)!)
  const added=[...b.keys()].filter(id=>!a.has(id)).map(id=>b.get(id)!)
  const changed:{item:Item,verb:string}[]=[]
  for(const [id,item] of b){
    const old=a.get(id)
    const v=old&&verb(old,item)
    if(v)changed.push({item,verb:v})
  }
  // Adding or deleting a stop also edits its routes; the stop is what the step is about.
  if(added.length)return {label:added.length===1?'Added '+added[0].name:'Added '+count(added.length,added),at:added[0].at}
  if(removed.length)return {label:removed.length===1?'Deleted '+removed[0].name:'Deleted '+count(removed.length,removed),at:removed[0].at}
  if(changed.length===1){const {item,verb}=changed[0];return {label:verb.includes('%')?verb.replace('%',item.name):verb+' '+item.name,at:item.at}}
  if(changed.length){
    const v=changed[0].verb.replace(' % label',''),list=changed.map(c=>c.item)
    return {label:(changed.every(c=>c.verb.replace(' % label','')===v)?v:'Edited')+' '+count(list.length,list),at:list.find(i=>i.at)?.at}
  }
  if(!same(before,after))return {label:'Changed map settings'}
}
