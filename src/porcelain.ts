import * as T from 'three'
import {featurePath,featureSamples} from './scenery.ts'
import {plus,scale,minus,length,pt,type XY} from './model.ts'
import {fonts} from './styles.ts'
import {streetPlan,streetSections,streetStyle,side,types,zoning,type Area,type Kind} from './neighborhoods.ts'
import {placeSites,stationPlan,type Station,type Site} from './stations.ts'
import type {World,Line} from './world.ts'
import {trafficPlan,trafficPose,streetMotion} from './traffic.ts'
import {bridgeLevel,footpaths} from './walking.ts'
import {passengers,doorOffset,type Figure} from './passengers.ts'
import {planLandmarks,type Place} from './landmarks.ts'

const white='#fffdf5',slate='#486079',water='#85d6e7'
const yaw=(dir:XY)=>Math.atan2(dir.x,dir.y)


// Batch repeated shapes by geometry, with per-instance colors for the sunlit porcelain faces.
class Parts{
  cubes:{matrix:T.Matrix4,color:T.Color}[]=[]
  crowns:typeof this.cubes=[]
  roofs:typeof this.cubes=[]
  roof(q:XY,y:number,w:number,d:number,angle:number){
    const matrix=new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(w+1,2.8,d+1)).setPosition(q.x,y,q.y)
    this.roofs.push({matrix,color:new T.Color('#adbcc9')})
  }
  box(q:XY,y:number,w:number,h:number,d:number,color:string,angle=0,round=false){
    const matrix=new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(w,h,d)).setPosition(q.x,y,q.y)
    const batch=round?this.crowns:this.cubes
    batch.push({matrix,color:new T.Color(color)})
  }
  finish(){
    const group=new T.Group()
    for(const list of [this.cubes,this.crowns,this.roofs]){
      if(!list.length)continue
      const geometry=list===this.roofs?new T.CylinderGeometry(1,1,1,3).rotateX(-Math.PI/2).scale(1/Math.sqrt(3),2/3,1).translate(0,1/3,0):
        list===this.cubes?new T.BoxGeometry():new T.DodecahedronGeometry(.56)
      const mesh=new T.InstancedMesh(geometry,new T.MeshLambertMaterial(),list.length)
      list.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
      mesh.castShadow=mesh.receiveShadow=true
      group.add(mesh)
    }
    return group
  }
}

export function disposeScene(group:T.Object3D){
  group.traverse(child=>{
    if(child instanceof T.InstancedMesh)child.dispose()
    if(child instanceof T.Mesh){
      child.geometry.dispose()
      child.material.map?.dispose()
      child.material.dispose()
    }
  })
  group.removeFromParent()
}

function polyline(points:XY[]){
  const path=new Path2D()
  for(const q of points)path.lineTo(q.x,q.y)
  return path
}

// Paint the map and a matching occupancy mask once. Lots query pixels instead of scanning every road.
export function ground(world:World,areas:Area[],overrides:Map<string,Kind>,seed:number){
  const kindAt=zoning(areas,overrides)
  const {width,depth,scenery,lines}=world
  function layer(resolution:number){
    const canvas=document.createElement('canvas')
    canvas.width=Math.ceil(width*resolution);canvas.height=Math.ceil(depth*resolution)
    const ctx=canvas.getContext('2d')!
    ctx.scale(resolution,resolution)
    ctx.translate(width/2,depth/2)
    ctx.lineJoin=ctx.lineCap='round'
    return ctx
  }
  const paper=layer(2),mask=layer(1)
  function stroke(ctx:CanvasRenderingContext2D,path:Path2D,color:string,w:number){
    ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke(path)
  }
  for(const f of [...scenery].reverse()){
    const path=new Path2D(featurePath(f))
    if(['Park','Lake','Coast'].includes(f.kind)){
      const park=f.kind==='Park'
      stroke(paper,path,white,4)
      paper.fillStyle=park?'#b4deb4':water;paper.fill(path)
      mask.fillStyle=park?'lime':'blue';mask.fill(path)
    }else if(['River','Stream','Road','Highway','Path'].includes(f.kind)){
      const wet=f.kind==='River'||f.kind==='Stream'
      if(f.extend&&f.points.length>1){
        for(const end of [f.points[0],f.points.at(-1)!]){
          path.moveTo(end.x,end.y);path.lineTo(Math.sign(end.x)*width/2,end.y)
        }
      }
      const w=Math.max(2,f.width)
      if(wet||f.kind==='Path'){
        stroke(paper,path,white,w+5)
        stroke(paper,path,wet?water:'#c6cecf',w)
      }
      if(wet)stroke(paper,path,'#72ccdf',w*.72)
      if(wet||f.kind==='Path')stroke(mask,path,wet?'blue':'red',w+3)
    }
  }
  for(const line of lines)if(line.ferry){
    const path=polyline(line.guidePoints)
    stroke(paper,path,water,15)
    stroke(mask,path,'blue',15)
  }
  const exclusion=layer(1)
  exclusion.save()
  exclusion.resetTransform()
  exclusion.drawImage(mask.canvas,0,0)
  exclusion.restore()
  const readMask=()=>mask.getImageData(0,0,mask.canvas.width,mask.canvas.height).data
  let pixels=readMask()
  const index=(x:number,z:number)=>Math.floor(z+depth/2)*mask.canvas.width+Math.floor(x+width/2)
  function zone(x:number,z:number){
    if(Math.abs(x)>=width/2-2||Math.abs(z)>=depth/2-2)return 'reserved'
    const i=4*index(x,z)
    if(!pixels[i+3])return 'lot'
    return pixels[i+1]>128?'park':'reserved'
  }
  // Reserve only protected scenery for the street growth pass. Routes and stations are
  // starting points for roads but remain off limits to the later building pass.
  const open=(q:XY)=>zone(q.x,q.y)==='lot'
  const roads=scenery.filter(f=>f.kind==='Road'||f.kind==='Highway').map(f=>({points:featureSamples(f),width:f.width,highway:f.kind==='Highway'}))
  const streets=streetPlan(world,kindAt,open,seed,roads)
  paper.globalCompositeOperation='destination-over'
  mask.globalCompositeOperation='destination-over'
  const paths=streets.flatMap(s=>streetSections(s,kindAt)).map(s=>({...s,path:polyline(s.points)}))
  // White sidewalks, red carriageways, black obstacles. The original scenery
  // mask keeps protected parks and waterways out of the walking network.
  const walking=layer(1)
  for(const s of paths)if(s.walk)stroke(walking,s.path,'white',s.width+2*s.walk)
  for(const s of paths)stroke(walking,s.path,'red',s.width)
  for(const s of paths)if(s.rank==='Highway')stroke(walking,s.path,'black',s.width+2)
  walking.save()
  walking.resetTransform()
  walking.drawImage(mask.canvas,0,0)
  walking.restore()
  // Draw markings first, then pavement and continuous sidewalks behind all intersecting roads.
  for(const street of streets){
    const {path,role,turnaround}=street
    if(turnaround){
      const bulb=new Path2D()
      bulb.arc(turnaround.x,turnaround.y,5.4,0,Math.PI*2)
      paper.fillStyle='#c5cdcf';paper.fill(bulb)
      stroke(mask,bulb,'red',4);mask.fillStyle='red';mask.fill(bulb)
      stroke(paper,bulb,white,3)
    }
    if(role==='highway'||role==='local')continue
    const crossings=role==='corridor'?street.stations:street.crossings
    for(const d of crossings){
      const style=streetStyle(street,kindAt(path.at(d)))
      for(const sign of [-1,1]){
        const along=d+sign*9
        if(along<2||along>path.total-2)continue
        const q=path.at(along),dir=path.heading(along)
        paper.save()
        paper.translate(q.x,q.y);paper.rotate(Math.atan2(dir.y,dir.x))
        paper.fillStyle=white
        for(let i=1;i<style.width;i+=1.5)paper.fillRect(-1.6,i-style.width/2,3.2,.8)
        paper.restore()
      }
    }
  }
  for(const {path,rank} of paths){
    if(rank==='Local'||rank==='Pier access')continue
    if(rank==='Highway'||rank==='Boulevard'){
      stroke(paper,path,rank==='Highway'?'#e6c47d':'#92bf97',1.6)
      stroke(paper,path,white,2.2)
    }else{
      paper.setLineDash([3,4]);stroke(paper,path,white,.65);paper.setLineDash([])
    }
  }
  for(const {path,width:w,walk,rank} of paths){
    const color=rank==='Local'?'#c5cdcf':rank==='Collector'?'#afbfc6':'#92a6b2'
    stroke(paper,path,color,w)
    stroke(mask,path,'red',w+2*walk)
  }
  for(const {path,width:w,walk} of paths)stroke(paper,path,white,w+2*walk)
  mask.globalCompositeOperation='source-over'
  for(const line of lines){
    stroke(mask,polyline(line.guidePoints),'red',15)
    stroke(exclusion,polyline(line.guidePoints),'red',18)
    if(line.bus||line.ferry)stroke(walking,polyline(line.guidePoints),line.ferry?'black':'magenta',line.ferry?10:9)
    else for(let d=4;d<line.guide.total;d+=17){
      const q=line.guide.at(d)
      walking.fillStyle='black'
      walking.beginPath();walking.arc(q.x,q.y,2.6,0,Math.PI*2);walking.fill()
    }
  }
  const stations=stationPlan(world,kindAt)
  function reserve({at,dir,w,d}:Site){
    walking.save()
    walking.translate(at.x,at.y);walking.rotate(Math.atan2(dir.y,dir.x))
    walking.fillStyle='black';walking.fillRect(-d/2,-w/2,d,w)
    walking.restore()
    for(const ctx of [mask,exclusion]){
      const pad=ctx===mask?1:3
      ctx.save()
      ctx.translate(at.x,at.y);ctx.rotate(Math.atan2(dir.y,dir.x))
      ctx.fillStyle='red';ctx.fillRect(-d/2-pad,-w/2-pad,d+2*pad,w+2*pad)
      ctx.restore()
    }
  }
  for(const station of stations.values())for(const service of station.services){
    if(service.platform)reserve(service.platform.footprint)
  }
  pixels=readMask()
  placeSites(stations,open)
  for(const station of stations.values()){
    if(station.site){
      reserve(station.site)
    }
    mask.beginPath();mask.arc(station.at.x,station.at.y,station.services.length>1?22:12,0,Math.PI*2)
    mask.fillStyle='red';mask.fill()
  }
  const map=walking.getImageData(0,0,mask.canvas.width,mask.canvas.height).data
  function surface(q:XY){
    if(Math.abs(q.x)>width/2-2||Math.abs(q.y)>depth/2-2)return 'blocked'
    const i=4*index(q.x,q.y)
    if(map[i+3]<100)return 'land'
    if(map[i]>160&&map[i+2]>160&&map[i+1]<75)return 'busway'
    if(map[i+1]>180&&map[i]<80)return 'land'
    if(map[i+2]>185&&map[i]<80)return 'water'
    if(map[i]<145)return 'blocked'
    return map[i+1]>125?'sidewalk':'pavement'
  }
  const {links,walkers}=footpaths(stations,surface,seed)
  const piers=new Parts()
  paper.save()
  paper.globalCompositeOperation='source-over'
  const edges=new Path2D(),centers=new Path2D()
  for(const {points,kind,bridge} of links){
    const w=kind==='street'?1.85:2.6
    stroke(mask,polyline(points),'red',w+1)
    if(bridge)for(const i of [bridge.from,bridge.to]){
      const q=points[i]
      piers.box(q,3.4,2.9,6.8,2.9,'#87b4c7')
      piers.box(q,6.9,3.2,.32,3.2,white)
      piers.box(q,1,3,2,1.2,slate)
      exclusion.beginPath();exclusion.arc(q.x,q.y,4.5,0,Math.PI*2);exclusion.fill()
    }
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],mid=scale(plus(a,b),.5)
      if(bridge&&i>bridge.from&&i<=bridge.to){
        const delta=minus(b,a),angle=yaw(delta),span=length(delta)
        piers.box(mid,bridgeLevel-.19,2.7,.38,span+.95,white,angle)
        for(const sign of [-1,1]){
          const edge=plus(mid,scale(side(delta),sign*1.23/span))
          piers.box(edge,bridgeLevel+.53,.19,1.06,span+.3,'#87b4c7',angle)
          piers.box(edge,bridgeLevel+1.1,.22,.11,span+.3,slate,angle)
        }
      }else if(surface(mid)==='water'){
        const delta=minus(b,a)
        piers.box(mid,.17,2.9,.38,length(delta)+1.2,'#dbbb93',yaw(delta))
        piers.box(mid,.38,2.95,.06,.14,white,yaw(delta))
      }else if(surface(mid)==='pavement'){
        // Stripe the part of the route that actually crosses a carriageway.
        paper.save()
        paper.translate(mid.x,mid.y);paper.rotate(Math.atan2(b.y-a.y,b.x-a.x))
        paper.fillStyle=white;paper.fillRect(-.38,-1.55,.76,3.1)
        paper.restore()
      }else{
        const path=kind==='street'?edges:centers
        path.moveTo(a.x,a.y);path.lineTo(b.x,b.y)
      }
    }
  }
  stroke(paper,edges,white,2.55)
  stroke(paper,centers,white,3.3)
  stroke(paper,edges,'#e1cbaa',1.85)
  stroke(paper,centers,'#ddb990',2.6)
  paper.restore()
  pixels=readMask()
  paper.fillStyle='#efeee5'
  paper.fillRect(-width/2,-depth/2,width,depth)
  const texture=new T.CanvasTexture(paper.canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  const plane=new T.Mesh(new T.PlaneGeometry(width,depth),new T.MeshLambertMaterial({map:texture}))
  plane.rotation.x=-Math.PI/2
  plane.receiveShadow=true
  const base=new Parts()
  base.box(pt(),-4,width,6,depth,'#f7f5ee')
  base.box(pt(),-8,width-5,2,depth-5,'#bdcbd4')
  const group=base.finish()
  group.add(plane)
  group.add(stationModels(stations))
  group.add(piers.finish())
  const blocked=exclusion.getImageData(0,0,mask.canvas.width,mask.canvas.height).data
  const cars=trafficPlan(streets,kindAt,q=>Math.abs(q.x)<width/2-3&&Math.abs(q.y)<depth/2-3&&
    blocked[index(q.x,q.y)*4+3]===0,seed)
  const motion=streetMotion([...cars,...walkers])
  const riders=passengers(world,stations,walkers,motion.agents.slice(cars.length))
  const traffic=roadVehicles(cars),pedestrians=walkingFigures(riders.capacity)
  group.add(traffic.mesh,pedestrians.mesh)
  function move(delta:number,elapsed:number){
    motion.advance(delta,traffic.mesh.visible,pedestrians.mesh.visible)
    const poses=riders.update(elapsed)
    traffic.move(motion.agents)
    pedestrians.move(riders.figures)
    return poses
  }
  return {group,zone,kindAt,streets,index,stations,traffic,pedestrians,move,riders}
}

// One draw call for moving cars, vans, glass and tires. Their shadows stay
// out of the cached shadow map used by buildings and elevated structures.
function roadVehicles(cars:ReturnType<typeof trafficPlan>){
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),cars.length*5)
  mesh.frustumCulled=false
  mesh.receiveShadow=true
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const matrix=new T.Matrix4(),body=new T.Matrix4(),size=new T.Vector3()
  cars.forEach(({color,van},i)=>{
    const palette=[color,'#45637a',van?white:color,'#36465b','#36465b']
    palette.forEach((c,j)=>mesh.setColorAt(5*i+j,new T.Color(c)))
  })
  function move(agents:ReturnType<typeof streetMotion>['agents']){
    if(!mesh.visible)return
    let index=0
    function part(y:number,z:number,w:number,h:number,d:number){
      matrix.makeScale(w,h,d).setPosition(0,y,z).premultiply(body)
      mesh.setMatrixAt(index++,matrix)
    }
    for(const [i,car] of cars.entries()){
      const {at,dir,size:s}=trafficPose(car,agents[i].d)
      body.makeRotationY(yaw(dir)).scale(size.setScalar(s)).setPosition(at.x,0,at.y)
      part(.63,0,1.75,.8,car.van?4.5:3.9)
      part(1.24,-.1,1.55,.56,car.van?3.6:2.35)
      if(car.van)part(1.55,-.7,1.72,1.1,2.94)
      else part(1.56,-.16,1.57,.16,2.15)
      for(const end of [-1,1])part(.36,1.24*end,1.83,.67,.65)
    }
    mesh.instanceMatrix.needsUpdate=true
  }
  return {mesh,move}
}

function walkingFigures(capacity:number){
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),capacity*7)
  mesh.frustumCulled=false
  mesh.receiveShadow=true
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const body=new T.Matrix4(),part=new T.Matrix4(),size=new T.Vector3()
  const coats=['#be554d','#24847d','#455579','#eb9a44','#67549b','#2379b3','#ae476d']
  const colors=new T.Color()
  const ids=new Int32Array(capacity).fill(-1)
  function move(figures:Figure[]){
    if(!mesh.visible)return
    let index=0
    function box(x:number,y:number,z:number,w:number,h:number,d:number,angle=0){
      part.makeRotationX(angle).scale(size.set(w,h,d)).setPosition(x,y,z).premultiply(body)
      mesh.setMatrixAt(index++,part)
    }
    for(const [i,{id,at,y,dir,size:s,stride}] of figures.entries()){
      if(ids[i]!==id){
        ids[i]=id
        const coat=coats[id%coats.length]
        const skin=['#ecc49f','#a56f52','#dca179','#825840'][id%4]
        const hair=id%3?'#383c4c':'#744834'
        const palette=[coat,skin,hair,slate,coat,slate,coat]
        palette.forEach((c,j)=>mesh.setColorAt(7*i+j,colors.set(c)))
      }
      body.makeRotationY(yaw(dir)).scale(size.setScalar(s)).setPosition(at.x,y,at.y)
      box(0,1.04,0,.58,.79,.41)
      box(0,1.64,0,.45,.46,.43)
      box(0,1.86,-.02,.49,.15,.49)
      for(const sign of [-1,1]){
        box(sign*.15,.36,sign*stride*.34,.22,.75,.26,-sign*stride)
        box(sign*.36,1,-sign*stride*.29,.15,.68,.21,sign*stride)
      }
    }
    mesh.count=index
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    mesh.instanceMatrix.needsUpdate=true
  }
  return {mesh,move}
}

export function neighborhood(world:World,land:ReturnType<typeof ground>,seed:number,density:number,landmarks:boolean){
  const parts=new Parts()
  const {zone,index,streets,kindAt}=land
  const {width,depth}=world
  const occupied=new Uint8Array(Math.ceil(width)*Math.ceil(depth))
  // Seed each frontage independently so changing one building doesn't reroll the rest of the city.
  let state=seed
  function startLot(x:number,z:number){
    state=seed^Math.imul(Math.round(x*10),73856093)^Math.imul(Math.round(z*10),19349663)
  }
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  const leaves=['#77bd99','#a3d4a2','#65b5a2','#bedb93']
  function tree(q:XY,size:number){
    parts.box(q,size*.4,.7,size*.8,.7,'#988f7f')
    parts.box(q,size,size*.82,size*1.3,size*.82,leaves[Math.floor(random()*4)],random()*6,true)
  }
  // Check the rotated footprint against the road and scenery mask before claiming the lot.
  function claim(q:XY,dir:XY,w:number,d:number){
    if(zone(q.x,q.y)!=='lot'||occupied[index(q.x,q.y)])return false
    const cells=[]
    for(let a=-w/2;a<=w/2;a++)for(let b=-d/2;b<=d/2;b++){
      const x=q.x+a*dir.x+b*dir.y,z=q.y+a*dir.y-b*dir.x
      const i=index(x,z)
      if(occupied[i]||zone(x,z)!=='lot')return false
      cells.push(i)
    }
    for(const i of cells)occupied[i]=1
    return true
  }
  const places=landmarks?planLandmarks(world,land.stations,claim):[]
  for(const place of places)buildLandmark(parts,place)
  function building(q:XY,dir:XY,w:number,d:number,kind:Kind){
    const angle=yaw(dir)+Math.PI/2
    const lot=(x:number,z:number)=>plus(q,plus(scale(dir,x),scale(side(dir),z)))
    const box=(y:number,width:number,h:number,depth:number,color:string,x=0,z=0)=>
      parts.box(lot(x,z),y,width,h,depth,color,angle)
    const facade=random()<.5?white:'#f3f4f2'
    if(kind==='Suburban'||kind==='Residential'){
      const pair=kind==='Residential',h=pair?7:4+random()*2
      const homes=pair?2:1
      for(let i=0;i<homes;i++){
        const x=pair?(i-.5)*w/2:0
        box(h/2,w/homes,h,d,facade,x)
        parts.roof(lot(x,0),h,w/homes,d,angle)
        box(1.4,1.6,2.8,.3,slate,x,-d/2)
        for(const sign of [-1,1])box(h*.58,w/homes*.22,1.5,.25,'#afc6d2',x+sign*w/homes*.29,-d/2)
      }
      box(.08,2,.15,3,white,0,-d/2-1.5)
    }else if(kind==='Industrial'){
      box(4,w,8,d,'#e1e5e5')
      for(const i of [-1,0,1]){
        box(8.5,w*.27,1,d*.86,white,w*i*.32)
        box(2.3,4,4.6,.35,'#91a4b3',w*i*.28,-d/2)
      }
      box(10,1.4,13,1.4,slate,w*.37,d*.35)
    }else if(kind==='Waterfront'){
      for(let i=0;i<3;i++){
        box(2+i*4,w,4,d-3*i,facade,0,i*1.5)
        box(4+i*4,w+.6,.5,d-3*i+1,white,0,i*1.5)
        box(2.3+i*4,w*.87,1.8,.3,'#b2d5d9',0,-d/2+3*i)
      }
    }else{
      const tower=kind==='Downtown'
      const h=tower?24+Math.round(random()**2*13)*4:12+Math.round(random()*3)*4
      box(h/2,w,h,d,facade)
      for(let y=5;y<h-1;y+=4)box(y,w+.1,1.55,d+.1,'#ccdce4')
      box(h,w+.6,.8,d+.6,white)
      box(h+1.5,w*.67,3,d*.64,'#e2e6e5')
      if(tower){
        box(3,w+1,6,d+1,white)
        box(h+4,w*.48,4,d*.48,facade)
        if(h>48)box(h+8,.55,9,.55,slate)
      }else{
        box(1.7,w*.91,3,.35,'#91abba',0,-d/2)
        box(3.4,w,.55,1.6,random()<.5?'#8cc6bc':'#edb185',0,-d/2-.5)
      }
    }
  }
  for(const street of streets)for(const sign of [-1,1]){
    if(street.role==='highway')continue
    const path=street.path
    let distance=0
    while(distance<path.total){
      const start=path.at(distance)
      startLot(start.x,start.y+sign)
      const kind=kindAt(start),profile=types[kind]
      const w=Math.round(profile.front*(.8+.3*random())),d=Math.round(profile.depth*(.8+.3*random()))
      const mid=distance+w/2
      distance+=w+(kind==='Suburban'?8:3)
      if(mid>path.total)break
      const dir=scale(path.heading(mid),sign)
      const style=streetStyle(street,kind)
      const setback=kind==='Suburban'?6:2.5
      const edge=Math.max(street.role==='corridor'?7.5:0,style.width/2+style.walk)
      const q=plus(path.at(mid),scale(side(dir),edge+setback+d/2))
      const fill=random()<density*profile.coverage
      if(fill&&claim(q,dir,w+2,d+2))building(q,dir,w,d,kind)
    }
  }
  // Plant the outer sidewalk edge where a building, platform or junction hasn't claimed it.
  for(const street of streets){
    if(street.role==='local'||street.role==='highway')continue
    const {path}=street
    for(let d=12;d<path.total;d+=16){
      const at=path.at(d),kind=kindAt(at),style=streetStyle(street,kind)
      if(style.rank!=='Boulevard'&&kind!=='Waterfront')continue
      const normal=side(path.heading(d))
      for(const sign of [-1,1]){
        const q=plus(at,scale(normal,sign*(style.width/2+style.walk+2)))
        if(claim(q,normal,2,2))tree(q,4)
      }
    }
  }
  for(let x=-width/2+6;x<width/2;x+=8)for(let z=-depth/2+6;z<depth/2;z+=8){
    startLot(x,z)
    const q=pt(x+random()*6,z+random()*6)
    const area=zone(q.x,q.y)
    if(area==='reserved'||occupied[index(q.x,q.y)])continue
    const kind=kindAt(q)
    const chance=area==='park' ? .9 : kind==='Suburban' ? .33 : kind==='Industrial' ? .035 : .13
    if(random()<chance&&(area==='park'||claim(q,pt(1,0),4,4)))tree(q,3+random()*6)
  }
  return {group:parts.finish(),places}
}

// The local +Z axis runs along each vehicle and platform.
export function infrastructure(world:World){
  const parts=new Parts()
  for(const line of world.lines){
    const {level,bus,color,ferry,guide}=line
    for(const s of guide.segments){
      const angle=yaw(s.dir),size=s.to-s.from,q=guide.at(s.from+size/2)
      if(ferry)continue
      parts.box(q,level-.8,8,1.45,size+.6,white,angle)
      parts.box(q,level,7,.22,size+.32,color,angle)
      for(const sign of [-1,1]){
        const edge=plus(q,scale(side(s.dir),sign*(bus?2.9:1.32)))
        parts.box(edge,level+.16,bus ? .24 : .32,.14,size+.2,bus?white:slate,angle)
      }
    }
    for(let d=4;d<guide.total;d+=17){
      if(ferry)parts.box(guide.at(d),.1,1,.16,3,color,yaw(guide.heading(d)))
      else if(!bus){
        const q=guide.at(d)
        if(!world.lines.some(l=>(l.bus||l.ferry)&&length(minus(l.guide.at(l.guide.nearest(q)),q))<6))
          parts.box(q,level/2,3,level,2.8,'#d7dedf',yaw(guide.heading(d)))
      }
    }
  }
  return parts.finish()
}

// A station's X axis points out from its boarding edge. Z follows the route.
function localParts(parts:Parts,at:XY,dir:XY){
  const normal=side(dir),angle=yaw(dir)
  const point=(x:number,z:number)=>plus(at,plus(scale(normal,x),scale(dir,z)))
  function box(x:number,y:number,z:number,w:number,h:number,d:number,color:string){
    parts.box(point(x,z),y,w,h,d,color,angle)
  }
  return {point,box,angle}
}

// Use the same instanced primitives and palette as the neighborhood around each site.
function buildLandmark(parts:Parts,{kind,at,dir,w,d}:Place){
  const {box,point,angle}=localParts(parts,at,dir)
  const glass='#80b9d0',coral='#df7651',gold='#efa853',stone='#d5dfe4',grass='#87c49a'
  const crown=(x:number,y:number,z:number,size:number,h:number,color:string)=>
    parts.box(point(x,z),y,size,h,size,color,angle,true)
  box(0,.18,0,w,.36,d,kind==='Park'?grass:white)
  if(kind==='Stadium'){
    box(0,.45,0,w*.74,.2,d*.66,grass)
    box(0,.58,0,.25,.06,d*.63,white)
    for(const end of [-1,1]){
      for(let i=0;i<3;i++){
        const h=2.4+i*2,color=i===1?glass:stone
        box(0,h/2,end*d*(.32+i*.063),w*.78,h,d*.066,color)
        box(end*w*(.34+i*.055),h/2,0,w*.06,h,d*.65,color)
      }
      box(0,8,end*d*.41,w*.82,.7,d*.19,white)
      box(end*w*.435,8,0,w*.14,.7,d*.67,white)
      box(end*w*.29,1,0,.6,1.4,4,white)
      for(const z of [-1,1]){
        box(end*w*.44,6,z*d*.39,.48,12,.48,slate)
        box(end*w*.44,12,z*d*.39,3.3,1.6,.65,white)
      }
    }
  }else if(kind==='Airport'){
    box(0,3,-d*.22,w*.93,6,d*.44,glass)
    box(0,6,-d*.22,w,.7,d*.51,white)
    for(const x of [-1,1])box(x*w*.32,2,1,2,4,6,stone)
    const x=w*.32
    box(x,11,-4,3.4,22,3.4,white)
    box(x,21,-4,6,3,6,slate)
    box(x,23,-4,7,.7,7,white)
    box(x,25,-4,.28,4,.28,coral)
    // A small aircraft on the apron.
    box(0,1.1,5,w*.57,1.45,1.6,stone)
    box(0,1.2,5,2,.55,d*.48,glass)
    box(-w*.25,2.1,5,1.8,2.7,.45,coral)
    box(-w*.22,1.3,5,1,.4,4,coral)
  }else if(kind==='Beacon'||kind==='Ferry'){
    for(let i=0;i<5;i++)box(0,2+4*i,0,6-i*.55,4,6-i*.55,i%2?coral:white)
    box(0,20,0,6,.7,6,slate)
    box(0,22,0,3.5,3.5,3.5,'#ffdc91')
    crown(0,24,0,5,3,coral)
    box(0,26,0,.25,3,.25,slate)
  }else if(kind==='Crane'){
    for(const side of [-1,1]){
      box(-3,9,side*3,2,18,1.6,gold)
      box(-3,2,side*3,8,1.3,2.4,slate)
    }
    box(-3,18,0,5,4,8,slate)
    box(0,21,0,w,2,2,gold)
    box(w*.33,16,0,.3,9,.3,slate)
    box(w*.33,11,0,2,1,1,coral)
    for(const x of [-1,0,1])box(x*5,1.4,5,4.6,2.8,2.5,x===0?coral:glass)
  }else if(kind==='Tower'||kind==='Star'||kind==='Landmark'){
    const height=kind==='Tower'?84:28
    box(0,height/2,0,4,height,4,stone)
    for(const end of [-1,1])box(2*end,height*.4,0,1,height*.8,5,white)
    for(const dy of [-1,1])box(0,height+dy*2,0,w*.85,1,w*.85,white)
    box(0,height,0,w*.78,3.4,w*.78,slate)
    box(0,height+6,0,2.5,8,2.5,glass)
    box(0,height+13,0,.5,10,.5,coral)
    crown(0,height+18,0,1.6,1.6,gold)
  }else if(kind==='Park'){
    box(0,.55,0,w*.43,.5,d*.43,white)
    box(0,.85,0,w*.36,.15,d*.36,water)
    box(0,2,0,.65,3,.65,water)
    for(const x of [-1,1])for(const z of [-1,1]){
      box(x*w*.32,2,z*d*.32,.7,4,.7,slate)
      crown(x*w*.32,5,z*d*.32,5,6,'#66aa8d')
    }
  }else if(kind==='Museum'||kind==='Library'||kind==='University'){
    box(0,1,0,w,2,d,stone)
    box(0,6,-1,w*.84,8,d*.63,kind==='University'?'#d89c80':glass)
    for(let i=-3;i<=3;i++)box(i*w*.13,6,d*.38,1.15,8,1.15,white)
    box(0,10,0,w,1,d*.94,white)
    parts.roof(at,10.5,w-1,d*.93,angle)
    if(kind==='Museum')crown(0,12,-2,10,10,'#77b7ae')
    if(kind==='University'){
      box(0,14,0,5,10,5,white)
      box(0,18,0,4,2,5.1,slate)
      parts.roof(at,19,5,5,angle)
    }
  }else{
    const floors=kind==='Hotel'?10:kind==='Hospital'?5:3
    for(let i=0;i<floors;i++){
      box(0,2+4*i,0,w*.87,4,d*.8,kind==='Parking'?slate:glass)
      box(0,4+4*i,0,w,1,d,white)
    }
    if(kind==='Hospital'){
      box(0,21,0,9,1,2.7,coral)
      box(0,21,0,2.7,1,9,coral)
    }else box(0,3,d*.43,w,.65,3,kind==='Parking'?slate:gold)
  }
}

function forecourt(parts:Parts,station:Station,site:Site){
  const {at,w,d,dir}=site
  const {box,point,angle}=localParts(parts,at,dir)
  const {facility,services,kind}=station
  const colors=[...new Set(services.map(s=>s.line.color))]
  const wood='#dbbb93',glass='#96c2d0'
  box(0,.15,0,w,.3,d,facility==='parking'?'#a5b1bd':kind==='Waterfront'?wood:white)
  // A freestanding marker carries a stripe for every serving route.
  const marker=-w/2+1,corner=d/2-1.3
  box(marker,3,corner,.7,6,1.6,slate)
  colors.forEach((color,i)=>box(marker,6.5+i,corner,1,1,2,color))
  if(facility==='parking'){
    const count=Math.floor((d-2)/3.2)
    const rows=w>13?[-1,1]:[1]
    for(const row of rows)for(let i=0;i<count;i++){
      const z=(i-(count-1)/2)*3.2,x=row*(w/2-2.8)
      box(x,.34,z-1.5,5,.07,.16,white)
      if((i+row)%3===0)continue
      box(x,1,z,4,1.2,2.1,i%2?white:slate)
      box(x,1.9,z,2.4,.7,1.9,glass)
    }
    box(marker,6.7+colors.length,corner,1,1.2,2.4,'#3973c5')
  }else if(facility==='hall'){
    const height=kind==='Downtown'?11:7
    box(1,height/2,0,w-4,height,d-3,glass)
    for(const end of [-1,1]){
      for(let z=-d/2+2;z<=d/2-2;z+=3)box(1+end*(w/2-2),height/2,z,.5,height,.5,white)
    }
    box(.5,height,0,w-1,.7,d-1,white)
    if(kind==='Industrial')parts.roof(point(1,0),height+.3,w-4,d-3,angle)
    else{
      box(1,height+.6,0,w*.52,.8,d*.75,glass)
      for(let z=-d*.35;z<=d*.35;z+=2)box(1,height+1,z,w*.58,.4,.33,white)
    }
    colors.forEach((color,i)=>box(.5,height-1-i*.65,0,w-2,.55,d-2,color))
    box(-w/2+1.5,4,0,3,.5,d*.6,white)
    if(kind==='Downtown'){
      const x=w/2-2,z=d/2-2
      box(x,9,z,3.8,18,3.8,white)
      box(x,18,z,4.4,.7,4.4,slate)
      for(const sign of [-1,1]){
        box(x,15.4,z+sign*1.91,2.8,2.8,.1,slate)
        box(x-.32,15.4,z+sign*2,.85,.2,.15,white)
        box(x,15.85,z+sign*2,.2,1,.15,white)
      }
    }
  }else{
    // Open waiting plaza, or a timber ferry pavilion with a pitched roof.
    for(const z of [-d*.31,d*.31]){
      box(0,.8,z,w*.54,1,1.3,wood)
      for(const x of [-w*.26,w*.26])box(x,2.6,z,.4,5,.4,slate)
    }
    box(0,5.2,0,w*.66,.45,d*.8,colors[0])
    if(facility==='pier')parts.roof(at,5.4,w*.65,d*.8,angle)
    else for(let z=-d*.38;z<=d*.38;z+=1.5)box(0,5.6,z,w*.72,.45,.6,white)
  }
}

function stationModels(stations:Map<string,Station>){
  const parts=new Parts(),signs=new T.Group()
  for(const station of stations.values()){
    if(station.site)forecourt(parts,station,station.site)
    for(const service of station.services){
      const {line,call}=service
      const {level,color,mode,ferry,bus}=line
      if(!service.platform)continue
      const {at,dir,d:span,w:width,compact}=service.platform
      const express=mode==='BRT',local=mode==='Bus'||mode==='Tram'
      const {point,box,angle}=localParts(parts,at,dir)
      const half=width/2,deck=level+.72
      const timber='#d6af83',glass='#a6ccda'
      const large=station.services.length>1||station.kind==='Downtown'
      const shelter=span*(large ? .91 : local ? .54 : .74)
      const top=deck+(large?6:4.8)
      const boardwalk=ferry||station.kind==='Waterfront'
      box(0,deck-.4,0,width,.8,span,boardwalk?timber:white)
      box(-half+.42,deck+.06,0,.36,.12,span,ferry?white:'#ffbf54')
      box(-half,deck-.4,0,.12,.42,span,color)
      if(compact){
        // Slim island with a central spine, leaving both edges clear for passing trains.
        box(0,deck/2,-span/2+.72,width-.22,deck,1.4,glass)
        box(0,1,-span/2,.9,2,.12,slate)
        for(const end of [-1,1]){
          box(0,deck+2.25,end*span*.32,.22,4.5,.3,slate)
          if(!ferry)box(0,(deck-.8)/2,end*span*.32,1.4,deck-.8,1.2,'#d6dee1')
        }
        box(0,deck+4.6,0,width,.32,span*.8,color)
        box(0,deck+4.85,0,width,.18,span*.81,white)
        box(0,deck+1.7,0,.14,3.4,span*.5,glass)
        continue
      }
      if(ferry){
        for(const end of [-1,1]){
          box(0,deck-.9,end*span*.34,width-.8,.8,2,slate)
          box(-half+.65,deck+.56,end*span*.41,.65,1.1,.65,slate)
        }
      }else if(bus){
        box(0,deck/2-.4,0,width-.35,deck-.8,span-.3,'#d4dfe2')
        // Zebra crossing at the approach to a surface stop.
        const cross=line.at(call.distance),bearing=line.heading(call.distance)
        for(let x=-3;x<=3;x++)parts.box(plus(cross,scale(side(bearing),x)),level+.14,0.53,.05,2.7,white,yaw(bearing))
      }else{
        for(const end of [-1,1])box(.5,deck/2,end*span*.33,2,deck,1.7,'#d6dee1')
        // An elevator core and a flight down from the outer edge of the deck.
        box(half-1,deck/2+1,span*.34,2.3,deck+2,2.8,glass)
      }
      const entry=-span/2+.85
      const surface=bus||ferry
      const steps=surface?4:16
      for(let i=0;i<steps;i++){
        const t=(i+.5)/steps,h=deck*(1-i/steps)
        const x=half+(surface?2.4*t:.85),z=entry+(surface?0:9.6*t)
        box(x,h/2,z,surface ? .61:1.8,h,surface?1.7:.61,boardwalk?timber:white)
      }
      if(boardwalk){
        for(let z=-span/2;z<span/2;z+=1.2)box(0,deck+.01,z,width,.04,.07,'#bb916d')
        box(half-.1,deck+1.4,1,.18,.22,span-2,slate)
        for(let z=-span/2+2;z<=span/2;z+=3)box(half-.1,deck+.7,z,.17,1.4,.17,slate)
      }
      const postX=half-.6
      for(const end of [-1,1])box(postX,(top+deck)/2,end*shelter*.4,.35,top-deck,.4,slate)
      box(postX,deck+1.9,0,.2,3.8,shelter*.78,glass)
      box(postX-.8,deck+.65,0,1.15,1.3,Math.min(5,shelter*.55),timber)
      box(0,top,0,width,.55,shelter,color)
      box(0,top+.4,0,width+.25,.32,shelter+.4,white)
      if(mode==='Rail'||mode==='Subway'||station.kind==='Industrial'){
        parts.roof(at,top+.55,width-.4,shelter,angle)
      }else if(express||large){
        for(let z=-shelter*.4;z<=shelter*.4;z+=2.25)box(0,top+.69,z,width+.4,.35,.5,color)
      }
      if(express||mode==='Subway'){
        for(const z of [-1,1])box(0,deck+.9,z*span*.36,1.2,1.8,.75,slate)
      }
      const canvas=document.createElement('canvas')
      canvas.width=256;canvas.height=48
      const ctx=canvas.getContext('2d')!
      ctx.fillStyle='#273951';ctx.fillRect(0,0,256,48)
      ctx.fillStyle=white;ctx.font='bold 30px '+fonts['DM Sans'];ctx.textAlign='center'
      ctx.fillText(call.name,128,35,240)
      const map=new T.CanvasTexture(canvas)
      map.colorSpace=T.SRGBColorSpace
      const board=new T.Mesh(new T.BoxGeometry(width,1.1,.15),new T.MeshBasicMaterial({map}))
      const sign=point(0,-shelter/2)
      board.position.set(sign.x,top-.8,sign.y)
      board.rotation.y=angle
      signs.add(board)
    }
  }
  signs.add(parts.finish())
  return signs
}

export function vehicle(line:Line,offset:number){
  const parts=new Parts()
  const {color,bus,ferry}=line
  const w=ferry?5:3.9,d=ferry?13:11.5
  parts.box(pt(),1.9,w,3,d,color)
  parts.box(pt(),2.48,w+.07,1.4,d+.08,'#25435c')
  parts.box(pt(),3.58,w,.48,d,white)
  parts.box(pt(),3.95,w*.56,.32,d*.55,'#ccd8de')
  for(const i of [-1,1]){
    for(const j of [-1,1]){
      parts.box(pt(i*1.28,j*d/2),1.32,.66,.44,.2,j===1?'#fff5b0':'#ff634b')
      if(bus)parts.box(pt(i*1.82,j*3.6),.72,.58,1.32,1.32,'#203044',0,true)
    }
    for(let k=-4;k<=4;k+=2)parts.box(pt(i*w/2,k),2.48,.16,1.5,.2,white)
  }
  parts.box(pt(),.88,w+.08,.28,d+.12,white)
  if(ferry){
    parts.box(pt(),.5,6,1,16,white)
    parts.box(pt(),4.7,3,1.6,4,color)
    parts.box(pt(),6,.24,3,.24,slate)
  }else if(!bus)parts.box(pt(),.46,3,.6,10,slate)
  const z=doorOffset(offset)
  for(const sign of [-1,1]){
    parts.box(pt(sign*(w/2+.105),z),1.84,.08,2.74,2.05,'#142c42')
    parts.box(pt(sign*(w/2+.16),z),3.21,.09,.11,2.15,'#ffc565')
  }
  const group=parts.finish()
  const panels=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),10)
  group.add(panels)
  const matrix=new T.Matrix4()
  let previous=NaN
  function open(side:number,gap:number,amount:number){
    if(previous===amount*side)return
    previous=amount*side
    let index=0
    function box(x:number,y:number,at:number,width:number,height:number,depth:number,paint:string){
      panels.setMatrixAt(index,matrix.makeScale(width,height,depth).setPosition(x,y,at))
      panels.setColorAt(index++,new T.Color(paint))
    }
    for(const sign of [-1,1]){
      const slide=side===sign?amount:0
      for(const end of [-1,1]){
        const at=z+end*(.5+slide)
        box(sign*(w/2+.18),1.82,at,.065,2.62,.94,white)
        box(sign*(w/2+.23),2.28,at,.05,1.22,.73,slate)
      }
      if(slide>0)box(sign*(w/2+gap*slide/2),.46,z,gap*slide+.25,.12,2.15,'#f5c56e')
    }
    panels.count=index
    panels.instanceMatrix.needsUpdate=true
    panels.instanceColor!.needsUpdate=true
  }
  open(0,0,0)
  return {model:group,open}
}
