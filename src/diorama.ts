import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {clamp,type Project,type ServiceDay} from './model.ts'
import {getPref,setPref} from './storage.ts'
import {icon} from './ui.ts'
import {esc} from './render.ts'
import {toast} from './dom.ts'
import {reducedMotion,phone} from './breakpoints.ts'
import {makeWorld,carPose,dwell,type World,type Line,type Pose} from './world.ts'
import {areasOf,streetStyle,types,type Kind} from './neighborhoods.ts'
import {ground,neighborhood,infrastructure,vehicle,disposeScene} from './porcelain.ts'
import {boardingTime} from './passengers.ts'

const modes={orbit:'Orbit',fly:'Fly',train:'Follow',cab:'Cab'}
type Mode=keyof typeof modes

export function explore(project:Project,day?:ServiceDay){
  const world=makeWorld(project,day)
  if(!world?.lines.length){toast('Show a route with at least two distinct points to explore in 3D.');return}
  const canvas=document.createElement('canvas')
  const context=canvas.getContext('webgl2',{antialias:true,alpha:false})
  if(!context){toast('Explore 3D needs WebGL 2. Enable hardware acceleration or try another browser.');return}
  const dialog=document.createElement('dialog')
  dialog.id='diorama'
  dialog.setAttribute('aria-label','Diorama mode')
  dialog.innerHTML=`
    <div class="cityLabels"></div>
    <div class="cityLabels cityConnection" hidden><span></span></div>
    <div class="cityTop">
      <button class="cityBack" aria-label="Back to map">${icon('back')}<span>Back to map</span></button>
      <div class="cityTitle"><strong>${esc(project.name)}</strong><span>Porcelain</span></div>
      <button class="citySettings" aria-controls="cityOptions" aria-expanded="false" aria-label="World settings">${icon('sliders')}<span>World settings</span></button>
    </div>
    <div id="cityOptions" hidden>
      <label>Urban density <output></output><input type="range" min="0" max="100" step="5"></label>
      <label><input id="cityNames" type="checkbox" checked> Station names</label>
      <label><input id="cityTraffic" type="checkbox" checked> Ambient traffic</label>
      <label><input id="cityPeople" type="checkbox" checked> Pedestrians</label>
      <label><input id="cityLandmarks" type="checkbox" checked> Landmarks</label>
      <button>${icon('dice')}Regenerate city</button>
      <fieldset class="cityAreas">
        <legend>Neighborhoods</legend>
        <label>District or station<select id="cityArea"></select></label>
        <label>Neighborhood type<select id="cityType" aria-describedby="cityPattern"></select></label>
        <p id="cityPattern"></p>
        <div id="stationDetails" aria-live="polite" hidden><strong></strong><span></span></div>
        <button id="cityFocus">${icon('focus')}View neighborhood</button>
        <button id="cityPlatform">${icon('train')}Watch platform</button>
      </fieldset>
      <fieldset class="cityAreas" id="cityPlaces">
        <legend>Landmarks</legend>
        <label>Destination<select id="cityDestination"></select></label>
        <button id="cityVisit">${icon('focus')}View landmark</button>
      </fieldset>
    </div>
    <div class="cityNav">
      <button aria-label="Zoom in">${icon('add')}</button>
      <button aria-label="Zoom out">${icon('minus')}</button>
      <button aria-label="Fit city">${icon('fit')}</button>
    </div>
    <div class="cityFlight" hidden>
      <button aria-label="Fly forward">${icon('up')}</button>
      <button aria-label="Fly backward">${icon('down')}</button>
    </div>
    <div class="cityBottom">
      <div class="cityHint"></div>
      <div class="cityBar">
        <div class="cityRide">
          <i></i>
          <div class="cityTrip">
            <select aria-label="Ride route"></select>
            <div class="cityNext"></div>
          </div>
          <button class="cityPlay"></button>
          <select aria-label="Playback speed">${[.5,1,2,4].map(s=>`<option value="${s}" ${s===1?'selected':''}>${s}×</option>`).join('')}</select>
        </div>
        <div class="cityModes" role="group" aria-label="Camera">
          ${Object.entries(modes).map(([key,name])=>`<button data-camera="${key}">${icon(key)}${name}</button>`).join('')}
        </div>
      </div>
    </div>`
  dialog.prepend(canvas)
  document.body.append(dialog)
  dialog.showModal()
  const renderer=new T.WebGLRenderer({canvas,context,antialias:true})
  const scene=new T.Scene()
  const events=new AbortController()
  dialog.onclose=()=>{
    events.abort()
    disposeScene(scene)
    renderer.dispose()
    renderer.forceContextLoss()
    dialog.remove()
  }
  dialog.querySelector<HTMLButtonElement>('.cityBack')!.onclick=()=>dialog.close()
  try{
    start(dialog,renderer,scene,world,project.id,events.signal)
  }catch(error){
    console.error(error)
    dialog.close()
    toast('Could not draw this city. Try a smaller network.')
  }
}

function start(dialog:HTMLDialogElement,renderer:T.WebGLRenderer,scene:T.Scene,world:World,id:string,signal:AbortSignal){
  const find=<E extends HTMLElement=HTMLElement>(selector:string)=>dialog.querySelector<E>(selector)!
  const canvas=renderer.domElement
  const camera=new T.PerspectiveCamera(43,1,.3,5000)
  const orbit=new OrbitControls(camera,canvas)
  let dirty=true
  function invalidate(){dirty=true}
  orbit.addEventListener('change',invalidate)
  orbit.minDistance=22
  orbit.maxDistance=6500
  orbit.maxPolarAngle=Math.PI*.48
  orbit.screenSpacePanning=false
  orbit.mouseButtons={LEFT:T.MOUSE.PAN,MIDDLE:T.MOUSE.ROTATE,RIGHT:null}
  const sky=new T.Color('#d4e9f5')
  scene.background=sky
  scene.fog=new T.Fog(sky,400,1390)
  const sun=new T.DirectionalLight('#fff5df',2.05)
  sun.position.set(-440,760,340)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-680,right:680,top:680,bottom:-680,near:1,far:1800})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias=.34
  sun.shadow.bias=-.00015
  renderer.shadowMap.enabled=true
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.type=T.PCFSoftShadowMap
  scene.add(sun,new T.HemisphereLight('#e4f1ff','#e0ddec',1.85))
  const areas=areasOf(world)
  const area=find<HTMLSelectElement>('#cityArea'),type=find<HTMLSelectElement>('#cityType')
  const overrides=new Map<string,Kind>()
  const areaKey=(key:string)=>'diorama-area:'+id+':'+key
  for(const item of areas){
    const value=getPref(areaKey(item.key))
    if(value&&Object.hasOwn(types,value))overrides.set(item.key,value as Kind)
    area.add(new Option((item.polygon?'District · ':'')+item.name,item.key))
  }
  area.selectedIndex=Math.max(0,areas.findIndex(a=>a.automatic==='Downtown'))
  const selectedArea=()=>areas[area.selectedIndex]
  type.add(new Option('Automatic',''))
  for(const kind of Object.keys(types))type.add(new Option(kind,kind))
  function showArea(){
    const current=selectedArea()
    type.options[0].text='Automatic · '+current.automatic
    type.value=overrides.get(current.key)??''
    const station=current.polygon?undefined:land.stations.get(current.key.slice('stop:'.length))
    const kind=station?.kind??overrides.get(current.key)??current.automatic
    find('#cityPattern').textContent=types[kind].description
    find('#stationDetails').hidden=!station
    find('#cityPlatform').hidden=!station?.services.some(s=>s.platform)
    if(station){
      const streets=station.modes.map(mode=>streetStyle({role:mode==='Ferry'?'landing':'corridor',mode,width:0},kind).rank)
      find('#stationDetails strong').textContent=station.type
      find('#stationDetails span').textContent=station.modes.join(' + ')+' · '+[...new Set(streets)].join(' / ')
    }
  }
  find('.cityAreas').hidden=!areas.length
  area.onchange=showArea
  type.onchange=()=>{
    const key=selectedArea().key
    if(type.value)overrides.set(key,type.value as Kind)
    else overrides.delete(key)
    setPref(areaKey(key),type.value)
    populate(true)
  }
  scene.add(infrastructure(world))
  const density=find<HTMLInputElement>('input[type=range]')
  const names=find<HTMLInputElement>('#cityNames')
  names.onchange=invalidate
  const traffic=find<HTMLInputElement>('#cityTraffic'),people=find<HTMLInputElement>('#cityPeople')
  for(const [key,input] of [['traffic',traffic],['people',people]] as const){
    const pref='diorama-'+key+':'+id
    input.checked=getPref(pref)!=='off'
    input.onchange=()=>{
      land.traffic.mesh.visible=traffic.checked
      land.pedestrians.mesh.visible=people.checked
      setPref(pref,input.checked?'on':'off')
      invalidate()
    }
  }
  const seedKey='diorama-seed:'+id,densityKey='diorama-density:'+id
  let seed=Number(getPref(seedKey))||2971
  density.value=getPref(densityKey)??'75'
  const landmarks=find<HTMLInputElement>('#cityLandmarks')
  const landmarkKey='diorama-landmarks:'+id
  const destination=find<HTMLSelectElement>('#cityDestination')
  landmarks.checked=getPref(landmarkKey)!=='off'
  landmarks.onchange=()=>{
    setPref(landmarkKey,landmarks.checked?'on':'off')
    populate()
  }
  let blocks:ReturnType<typeof neighborhood>
  let land:ReturnType<typeof ground>
  function populate(replan=false){
    if(replan){
      if(land)disposeScene(land.group)
      land=ground(world,areas,overrides,seed)
      land.traffic.mesh.visible=traffic.checked
      land.pedestrians.mesh.visible=people.checked
      scene.add(land.group)
      if(areas.length)showArea()
    }
    if(blocks)disposeScene(blocks.group)
    blocks=neighborhood(world,land,seed,density.valueAsNumber/100,landmarks.checked)
    scene.add(blocks.group)
    const previous=destination.value
    destination.replaceChildren(...blocks.places.map(p=>new Option(p.name)))
    if(blocks.places.some(p=>p.name===previous))destination.value=previous
    find('#cityPlaces').hidden=!blocks.places.length
    renderer.shadowMap.needsUpdate=true
    invalidate()
    setPref(seedKey,String(seed))
    setPref(densityKey,density.value)
  }
  populate(true)
  density.oninput=()=>find('output').textContent=density.value+'%'
  density.dispatchEvent(new Event('input'))
  density.onchange=()=>populate()
  find<HTMLButtonElement>('#cityOptions > button').onclick=()=>{
    seed=Math.floor(Math.random()*2147483646)+1
    populate(true)
  }
  const options=find('#cityOptions'),settings=find('.citySettings')
  function showSettings(show:boolean){
    options.hidden=!show
    settings.setAttribute('aria-expanded',String(show))
  }
  settings.onclick=()=>showSettings(options.hidden)

  const route=find<HTMLSelectElement>('.cityTrip select')
  const speed=find<HTMLSelectElement>('.cityRide > select')
  const play=find('.cityPlay'),status=find('.cityNext')
  const vehicles=world.lines.flatMap((line,i)=>{
    route.add(new Option(line.name,String(i)))
    return (line.bus||line.ferry?[0]:[-6,6]).map(offset=>{
      const {model,open}=vehicle(line,offset)
      // Keep the large static shadow map cached as the vehicles move.
      model.traverse(part=>part.castShadow=false)
      scene.add(model)
      return {model,i,offset,open}
    })
  })
  let selected=Math.max(0,world.lines.findIndex(l=>l.name==='Harbor Line'))
  let mode:Mode='orbit',paused=reducedMotion(),elapsed=0
  const keys=new Set<string>()
  const direction=new T.Vector3()
  function select(index:number){
    selected=index
    route.selectedIndex=index
    find('i').style.backgroundColor=world.lines[index].color
  }
  select(selected)
  function playback(){
    play.innerHTML=icon(paused?'play':'pause')
    play.setAttribute('aria-label',paused?'Play':'Pause')
  }
  playback()
  play.onclick=()=>{paused=!paused;playback()}
  const [closer,farther,fit]=dialog.querySelectorAll<HTMLButtonElement>('.cityNav button')
  function zoom(factor:number){
    camera.position.sub(orbit.target).multiplyScalar(factor).add(orbit.target)
    orbit.update()
  }
  closer.onclick=()=>zoom(.75)
  farther.onclick=()=>zoom(1.33)
  const hint=find('.cityHint')
  function cameraMode(next:Mode,whole=false){
    invalidate()
    showSettings(false)
    mode=next
    keys.clear()
    orbit.enabled=mode==='orbit'
    find('.cityNav').hidden=!orbit.enabled
    find('.cityFlight').hidden=mode!=='fly'
    hint.hidden=mode==='train'||mode==='cab'
    hint.textContent=mode==='fly'?'Drag to look · WASD to fly · Q / E for height':
      'Left-drag to pan · Middle-drag to tilt and rotate · Right-drag for height · Scroll to zoom'
    if(matchMedia('(pointer: coarse)').matches)hint.textContent=mode==='fly'?'Drag to look · Hold arrows to fly':'Drag to orbit · Pinch to zoom'
    for(const b of dialog.querySelectorAll<HTMLButtonElement>('[data-camera]')){
      b.setAttribute('aria-pressed',String(b.dataset.camera===mode))
    }
    const riding=mode==='train'||mode==='cab'
    camera.fov=riding?68:43
    camera.near=.3
    camera.far=mode==='orbit'?8000:1800
    camera.updateProjectionMatrix()
    if(mode==='orbit'){
      const span=Math.max(world.width/camera.aspect,world.depth)
      const distance=whole?span*1.7:Math.min(1080,span*.89)
      orbit.target.set(0,0,0)
      camera.position.set(.32,.71,.68).normalize().multiplyScalar(distance)
      orbit.update()
    }else if(mode==='fly'){
      camera.position.set(0,85,world.depth*.4)
      camera.lookAt(0,10,0)
      camera.rotation.reorder('YXZ')
    }
    scene.fog=new T.Fog(sky,riding?120:400,riding?650:1390)
  }
  fit.onclick=()=>cameraMode('orbit',true)
  find('#cityVisit').onclick=()=>{
    const {at,kind,dir}=blocks.places[destination.selectedIndex]
    cameraMode('orbit')
    const tower=kind==='Tower'
    orbit.target.set(at.x,tower?42:7,at.y)
    const distance=(tower?195:120)*(phone()?1.55:1)
    camera.position.set(dir.x+.42*dir.y,tower ? .55:1.15,dir.y-.42*dir.x).normalize().multiplyScalar(distance).add(orbit.target)
    orbit.update()
  }
  find('#cityFocus').onclick=()=>{
    cameraMode('orbit')
    const {at}=selectedArea()
    orbit.target.set(at.x,0,at.y)
    const distance=phone()?410:265
    camera.position.set(.25,.8,.55).normalize().multiplyScalar(distance).add(orbit.target)
    orbit.update()
  }
  find('#cityPlatform').onclick=()=>{
    const station=land.stations.get(selectedArea().key.slice('stop:'.length))
    const services=station?.services.filter(s=>s.platform)
    const service=services?.find(s=>s.line.routeId===world.lines[selected].routeId)??services?.[0]
    if(!service?.platform)return
    if(service.line.routeId!==world.lines[selected].routeId)select(world.lines.indexOf(service.line))
    cameraMode('orbit')
    const {at,w,dir}=service.platform
    const across=w/2+.65,back=phone()?35:23
    orbit.target.set(at.x-dir.y*across,service.line.level+1.88,at.y+dir.x*across)
    const shift=service.platform.compact?1:3.6
    camera.position.copy(orbit.target).add(new T.Vector3(dir.x*back+dir.y*shift,2.35,dir.y*back-dir.x*shift))
    orbit.update()
  }
  for(const b of dialog.querySelectorAll<HTMLButtonElement>('[data-camera]')){
    b.onclick=()=>cameraMode(b.dataset.camera as Mode)
  }
  route.onchange=()=>{
    select(route.selectedIndex)
    cameraMode(mode==='cab'?'cab':'train')
  }
  function resize(){
    invalidate()
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.5))
    renderer.setSize(dialog.clientWidth,dialog.clientHeight,false)
    camera.aspect=dialog.clientWidth/dialog.clientHeight
    camera.updateProjectionMatrix()
  }
  window.addEventListener('resize',resize,{signal})
  resize()
  cameraMode('orbit')
  const flight=dialog.querySelectorAll<HTMLButtonElement>('.cityFlight button')
  flight.forEach((b,i)=>{
    const key=i?'s':'w'
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys.add(key)}
    b.onlostpointercapture=()=>keys.delete(key)
  })
  dialog.onkeydown=e=>{
    e.stopPropagation()
    if(e.key==='Escape'&&!options.hidden){e.preventDefault();showSettings(false);return}
    if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return
    if(mode==='fly')keys.add(e.key.toLowerCase())
  }
  dialog.onkeyup=e=>{e.stopPropagation();keys.delete(e.key.toLowerCase())}
  window.addEventListener('blur',()=>keys.clear(),{signal})
  function fly(dt:number){
    const move=(positive:string,negative:string)=>Number(keys.has(positive))-Number(keys.has(negative))
    camera.translateZ(move('s','w')*dt*65)
    camera.translateX(move('d','a')*dt*65)
    camera.position.y=clamp(camera.position.y+move('e','q')*dt*42,3,550)
    camera.position.x=clamp(camera.position.x,-world.width/2,world.width/2)
    camera.position.z=clamp(camera.position.z,-world.depth/2,world.depth/2)
  }
  const ray=new T.Raycaster(),tabletop=new T.Plane(new T.Vector3(0,1,0))
  function pointerRay(e:PointerEvent){
    camera.updateMatrixWorld()
    ray.setFromCamera(new T.Vector2(2*e.clientX/canvas.clientWidth-1,1-2*e.clientY/canvas.clientHeight),camera)
    return ray
  }
  function groundPoint(e:PointerEvent){
    const sight=pointerRay(e).ray
    // A ray close to the horizon would send the city flying on a small drag.
    return sight.direction.y<-.25?sight.intersectPlane(tabletop,new T.Vector3()):null
  }
  let press:{pointerId:number,button:number,x:number,y:number,anchor:T.Vector3|null,moved:boolean}|undefined
  canvas.addEventListener('pointerdown',e=>{
    showSettings(false)
    if(!e.isPrimary){press=undefined;return}
    if(mode==='orbit'&&e.button===1)e.preventDefault() // Suppress browser autoscroll.
    // Choose the gesture before OrbitControls handles the press. Keep its regular
    // pan near the horizon and its modified left-drag shortcut for rotation.
    const pan=mode==='orbit'&&e.button===0&&e.pointerType!=='touch'&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey
    const anchor=pan?groundPoint(e):null
    orbit.mouseButtons.LEFT=anchor?null:T.MOUSE.PAN
    press={pointerId:e.pointerId,button:e.button,x:e.clientX,y:e.clientY,anchor,moved:false}
    if(mode==='fly')canvas.setPointerCapture(e.pointerId)
  },{capture:true})
  canvas.onpointermove=e=>{
    if(!press||press.pointerId!==e.pointerId)return
    const dx=e.clientX-press.x,dy=e.clientY-press.y
    if(Math.hypot(dx,dy)>5)press.moved=true
    if(mode==='fly'){
      camera.rotation.y-=dx*.005
      camera.rotation.x=clamp(camera.rotation.x-dy*.005,-1.5,1.5)
      invalidate()
      press.x=e.clientX
      press.y=e.clientY
    }else if(mode==='orbit'&&press.anchor&&press.moved){
      const at=groundPoint(e)
      if(!at)return
      const shift=press.anchor.clone().sub(at)
      camera.position.add(shift)
      orbit.target.add(shift)
      orbit.update()
    }else if(mode==='orbit'&&press.button===2){
      // Lift both ends of the view together. Three.js uses Y for elevation.
      const scale=2*orbit.getDistance()*Math.tan(camera.fov*Math.PI/360)/canvas.clientHeight
      const height=clamp(orbit.target.y-dy*scale,0,550)
      camera.position.y+=height-orbit.target.y
      orbit.target.y=height
      orbit.update()
      press.y=e.clientY
    }
  }
  canvas.onpointercancel=canvas.onlostpointercapture=()=>press=undefined
  canvas.onpointerup=e=>{
    const start=press
    press=undefined
    if(mode!=='orbit'||!start||start.moved||start.pointerId!==e.pointerId||start.button!==0||e.button!==0)return
    if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>5)return
    const hit=pointerRay(e).intersectObjects(vehicles.map(v=>v.model),true)[0]
    const car=vehicles.find(v=>v.model===hit?.object.parent)
    if(car){select(car.i);cameraMode('train')}
  }

  const labels=stationLabels(find('.cityLabels'),world)
  const connection=find('.cityConnection'),tag=find('.cityConnection span')
  const anchor=new T.Vector3()
  function showTransfer(){
    if(mode!=='orbit'||orbit.getDistance()>75||!people.checked||!names.checked)return false
    const {slots,figures}=land.riders
    for(const {rider,walk} of slots){
      if(!rider||!walk.to||walk.from?.line.routeId!==world.lines[selected].routeId)continue
      const figure=figures.find(f=>f.id===rider.id)
      if(!figure)continue
      anchor.set(figure.at.x,figure.y+2,figure.at.y)
      if(anchor.distanceTo(camera.position)>85)continue
      anchor.project(camera)
      const x=Math.round((1+anchor.x)*innerWidth/2),y=Math.round((1-anchor.y)*innerHeight/2)
      if(Math.abs(anchor.z)>1||x<70||x>innerWidth-70||y<110||y>innerHeight-130)continue
      const text='To '+walk.to.line.name
      if(tag.textContent!==text)tag.textContent=text
      tag.style.setProperty('--line',walk.to.line.color)
      tag.style.transform=`translate(${x}px, ${y}px) translate(-50%, -125%)`
      return true
    }
    return false
  }
  function ride(line:Line,pose:Pose){
    const {at,forward,here,next}=pose
    const visit=land.riders.runs[selected].visit
    const phase=visit&&people.checked&&pose.stopped!==undefined?
      (pose.stopped<boardingTime?(visit.alighting.length?'Alighting':'At'):visit.boarding.length?'Boarding':'At'):'At'
    const text=here?phase+' · '+here.name:next?'Next · '+next.name:line.mode
    if(status.textContent!==text)status.textContent=text
    if(mode!=='train'&&mode!=='cab')return
    direction.set(forward.x,0,forward.y)
    if(mode==='cab'){
      const eye=carPose(line,pose,line.ferry?5:line.bus?4:9)
      const ahead=carPose(line,pose,line.ferry?17:line.bus?16:21)
      camera.position.set(eye.at.x,line.level+3.23,eye.at.y)
      camera.lookAt(ahead.at.x,line.level+3,ahead.at.y)
    }else{
      const behind=line.at(pose.distance+(pose.reverse?34:-34))
      const gap=Math.max(0,34-Math.hypot(behind.x-at.x,behind.y-at.y))
      camera.position.set(behind.x,line.level+18,behind.y).addScaledVector(direction,-gap)
      camera.lookAt(at.x+forward.x*12,line.level+2,at.y+forward.y*12)
    }
  }
  let last=performance.now(),frame=0
  function draw(now:number){
    frame=requestAnimationFrame(draw)
    const dt=clamp((now-last)/1000,0,.25)
    last=now
    if(paused&&!dirty&&!keys.size)return
    dirty=false
    const delta=paused?0:dt*Number(speed.value)
    elapsed+=delta
    if(mode==='fly')fly(dt)
    if(mode==='orbit'&&scene.fog instanceof T.Fog){
      const distance=orbit.getDistance()
      // Preserve depth precision between the tabletop, water and road surfaces at city scale.
      const near=Math.max(.3,(distance-110)*.25)
      if(camera.near!==near){camera.near=near;camera.updateProjectionMatrix()}
      scene.fog.near=distance*.85
      scene.fog.far=scene.fog.near+1120
    }
    const poses=land.move(delta,elapsed)
    ride(world.lines[selected],poses[selected])
    for(const {model,i,offset,open} of vehicles){
      const line=world.lines[i],{at,forward}=carPose(line,poses[i],offset)
      const door=land.riders.runs[i].visit?.doors.find(d=>d.offset===offset)
      const t=poses[i].stopped??0
      open(door?.side??0,door?.gap??0,clamp(Math.min(t,dwell-t)/.22,0,1))
      model.position.set(at.x,line.level+.22,at.y)
      model.rotation.y=Math.atan2(forward.x,forward.y)
      model.visible=true
      if(mode==='cab'){
        // At same-level crossings a passing vehicle can otherwise envelop the lens.
        const x=camera.position.x-at.x,z=camera.position.z-at.y
        const inside=Math.abs(camera.position.y-line.level-2)<3&&
          Math.abs(x*forward.y-z*forward.x)<(line.ferry?3.6:2.6)&&
          Math.abs(x*forward.x+z*forward.y)<(line.ferry?9:7)
        model.visible=i!==selected&&!inside
      }
    }
    renderer.render(scene,camera)
    connection.hidden=!showTransfer()
    labels(camera,names.checked&&mode!=='cab'&&(mode!=='orbit'||orbit.getDistance()>42),selected,mode==='orbit')
  }
  signal.addEventListener('abort',()=>{cancelAnimationFrame(frame);orbit.dispose()})
  draw(last)
}

// Project names to screen space, preferring transfers and the selected line when labels compete.
function stationLabels(container:HTMLElement,world:World){
  const seen=new Set<string>()
  const labels=world.lines.flatMap((line,index)=>line.calls.flatMap(call=>{
    if(seen.has(call.id))return []
    seen.add(call.id)
    const node=document.createElement('span')
    node.textContent=call.name
    node.style.setProperty('--line',line.color)
    container.append(node)
    return [{node,index,hub:call.hub,anchor:new T.Vector3(call.at.x,line.level+9,call.at.y)}]
  }))
  const pos=new T.Vector3()
  return (camera:T.Camera,show:boolean,route:number,overview:boolean)=>{
    container.hidden=!show
    if(!show)return
    const spots:{x:number,y:number}[]=[]
    const priority=(l:typeof labels[number])=>Number(l.hub)*2+Number(l.index===route)
    labels.sort((a,b)=>priority(b)-priority(a))
    for(const l of labels){
      pos.copy(l.anchor).project(camera)
      const x=Math.round((pos.x+1)*innerWidth/2),y=Math.round((1-pos.y)*innerHeight/2)
      const hidden=pos.z>1||pos.z< -1||x<65||x>innerWidth-65||y<116||y>innerHeight-118||
        spots.length>=(phone()?4:10)||(!overview&&l.index!==route&&!l.hub)||
        spots.some(p=>Math.abs(x-p.x)<140&&Math.abs(y-p.y)<58)
      l.node.hidden=hidden
      if(!hidden){
        l.node.style.transform=`translate(${x}px,${y}px) translate(-50%, -145%)`
        spots.push({x,y})
      }
    }
  }
}
