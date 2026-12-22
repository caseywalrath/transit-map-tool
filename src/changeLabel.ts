// Names one undo step for the phone's undo pill by comparing the project before and after it, so
// every edit is labeled ("Moved Market St", "Deleted 3 items") without each one naming itself.
import {type Project,type Branch,type XY,type RouteView,mean} from './model.ts'

type Item={kind:string,name:string,obj:Record<string,unknown>,at?:XY}
function items(q:Project){
  const list=new Map<string,Item>()
  for(const r of q.routes)list.set(r.id,{kind:'route',name:r.name,obj:r})
  // The bend a pulled-out arrow sits on reads as the arrow.
  const tips=new Map<string,string>()
  for(const r of q.routes){
    if(r.ends?.start==='arrow')tips.set(r.stops[0],r.name)
    if(r.ends?.end==='arrow')tips.set(r.stops.at(-1)!,r.name)
    for(const b of r.branches||[])if(b.end==='arrow')tips.set(b.stops.at(-1)!,branchName(q,b))
  }
  for(const s of q.stops)list.set(s.id,{kind:s.bend?'bend':'stop',name:!s.bend?s.name:tips.has(s.id)?'the arrow on '+tips.get(s.id):'a bend',obj:s,at:s})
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
  if(added.length===1&&added[0].name.startsWith('the arrow on ')&&added[0].kind==='bend')return {label:'Extended '+added[0].name,at:added[0].at}
  if(added.length)return {label:added.length===1?'Added '+added[0].name:'Added '+count(added.length,added),at:added[0].at}
  if(removed.length)return {label:removed.length===1?'Deleted '+removed[0].name:'Deleted '+count(removed.length,removed),at:removed[0].at}
  const branched=branchChange(before,after)
  if(branched&&changed.length===1)return {label:branched}
  if(changed.length===1){const {item,verb}=changed[0];return {label:verb.includes('%')?verb.replace('%',item.name):verb+' '+item.name,at:item.at}}
  if(changed.length){
    const v=changed[0].verb.replace(' % label',''),list=changed.map(c=>c.item)
    return {label:(changed.every(c=>c.verb.replace(' % label','')===v)?v:'Edited')+' '+count(list.length,list),at:list.find(i=>i.at)?.at}
  }
  if(!same(before.routeViews,after.routeViews))return {label:viewChange(before,after)}
  if(!same(before,after))return {label:'Changed map settings'}
}

// Branch edits name the branch: "Added branch To Littleton", "Dotted To US 36".
function branchName(q:Project,b:Branch){
  if(b.name)return b.name
  const last=[...b.stops].reverse().map(id=>q.stops.find(s=>s.id===id)).find(s=>s&&!s.bend)
  return last?'To '+last.name:'branch'
}
function branchChange(before:Project,after:Project){
  for(const r of after.routes){
    const old=before.routes.find(k=>k.id===r.id)
    if(!old||same(old.branches,r.branches))continue
    const a=old.branches||[],b=r.branches||[]
    const added=b.find(x=>!a.some(y=>y.id===x.id)),gone=a.find(x=>!b.some(y=>y.id===x.id))
    if(added&&!gone)return 'Added branch '+branchName(after,added)
    if(gone&&!added)return 'Deleted branch '+branchName(before,gone)
    const edited=b.find(x=>!same(x,a.find(y=>y.id===x.id)))
    if(!edited)continue
    const was=a.find(y=>y.id===edited.id)!
    if(edited.pattern!==was.pattern&&edited.pattern)return edited.pattern+' '+branchName(after,edited)
    return 'Edited '+branchName(after,edited)
  }
}
function viewChange(before:Project,after:Project){
  for(const r of after.routes){
    const a=before.routeViews?.[r.id],b=after.routeViews?.[r.id]
    if(same(a,b))continue
    const added=(b?.routes||[]).find(id=>!a?.routes?.includes(id)),removed=(a?.routes||[]).find(id=>!b?.routes?.includes(id))
    const name=(id:string)=>after.routes.find(k=>k.id===id)?.name||'a route'
    if(added)return 'Added '+name(added)+' to Route view'
    if(removed)return 'Removed '+name(removed)+' from Route view'
    if(same(a?.shape,b?.shape)&&same(a?.arrowShapes,b?.arrowShapes)&&!same(a?.detours,b?.detours)){
      const ids=new Set([...Object.keys(a?.detours||{}),...Object.keys(b?.detours||{})].filter(k=>a?.detours?.[k]!==b?.detours?.[k]).map(k=>k.split('@')[0]))
      return ids.size===1?'Moved the path of '+name([...ids][0]):'Reset the shape of '+r.name
    }
    if(!same(a?.shape,b?.shape)||!same(a?.arrowShapes,b?.arrowShapes)){
      // One stretch or arrow changed names its stop; a reset names only the route.
      const keys=(x?:Record<string,unknown>,y?:Record<string,unknown>)=>[...new Set([...Object.keys(x||{}),...Object.keys(y||{})])].filter(k=>!same(x?.[k],y?.[k]))
      const stops=keys(a?.shape,b?.shape),tips=keys(a?.arrowShapes,b?.arrowShapes)
      const at=stops.length+tips.length===1?(stops[0]||tips[0].split('@')[1]).split('-visit-')[0]:undefined
      const place=at&&after.stops.find(s=>s.id===at)?.name
      if(!b?.shape&&!b?.arrowShapes&&!place)return 'Reset the shape of '+r.name
      // Several lengths changed with every turn kept: Reset distances.
      const turns=(x?:RouteView)=>JSON.stringify([x?.shape,x?.arrowShapes].map(m=>Object.entries(m||{}).map(([k,t])=>[k,t.turn,t.bends?.map(q=>q.turn)])))
      if(stops.length+tips.length>1&&turns(a)===turns(b))return 'Reset distances on '+r.name
      // A bend added or removed in a diagram, while the stretch keeps a shape.
      const bends=(x?:RouteView)=>x?.shape?.[stops[0]]?.bends?.length||0
      if(place&&stops.length===1&&b?.shape?.[stops[0]]&&bends(a)!==bends(b))return (bends(b)>bends(a)?'Added a bend to ':'Removed a bend from ')+r.name+' toward '+place
      return place?'Turned '+r.name+' at '+place:'Shaped '+r.name
    }
    if(!same(a?.arrows,b?.arrows))return 'Changed arrows on '+r.name
    return 'Changed Route view of '+r.name
  }
  return 'Changed Route view'
}
