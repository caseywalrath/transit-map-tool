// Ambient motion for the fixed styles: snow, petals, fog, stars, candlelight and neon
// flicker, drawn on a canvas over the editor. It is never part of an export.
import type {Bespoke} from './styles.ts'
import {reducedMotionQuery} from './breakpoints.ts'

type Kind=NonNullable<Bespoke['ambient']>
type Mote={x:number,y:number,r:number,v:number,phase:number,spin:number}
let kind:Kind|undefined,frame=0,last=0,time=0,motes:Mote[]=[],flickerAt=0
// top keeps marks clear of a toolbar over the map. A small screen gets fewer motes, fewer frames and
// a canvas no sharper than twice its size in CSS pixels, so the motion costs less on a phone.
let top=0,small=false
let canvas:HTMLCanvasElement|undefined,fog:HTMLCanvasElement|undefined
const reduced=reducedMotionQuery

function layer(){
  if(canvas)return canvas
  canvas=document.createElement('canvas')
  canvas.id='ambient'
  canvas.setAttribute('aria-hidden','true')
  document.querySelector('#canvas')!.after(canvas)
  return canvas
}
function fit(c:HTMLCanvasElement){
  // Soft light and fog lose nothing drawn at one pixel to the point.
  const w=c.clientWidth,h=c.clientHeight,r=Math.min(window.devicePixelRatio||1,kind==='candle'||kind==='fog'?1:2)
  small=w*h<500000
  if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}
  const g=c.getContext('2d')!
  g.setTransform(r,0,0,r,0,0)
  return {g,w,h}
}
function seed(w:number,h:number){
  const share=Math.min(1,Math.max(.4,w*h/(1100*720)))
  const count=kind==='fog'?Math.max(4,Math.round(7*share)):Math.round((kind==='snow'?110:kind==='petals'?30:kind==='twinkle'?70:0)*share)
  motes=Array.from({length:count},()=>({x:Math.random()*w,y:Math.random()*h,r:Math.random(),v:Math.random(),phase:Math.random()*Math.PI*2,spin:Math.random()*2-1}))
}
// A soft fog bank, drawn once and stamped about.
function fogSprite(){
  if(fog)return fog
  fog=document.createElement('canvas');fog.width=fog.height=256
  const g=fog.getContext('2d')!
  for(let i=0;i<9;i++){
    const x=60+Math.random()*136,y=80+Math.random()*96,r=50+Math.random()*60
    const grad=g.createRadialGradient(x,y,0,x,y,r)
    grad.addColorStop(0,'rgba(178,160,205,.16)');grad.addColorStop(1,'rgba(178,160,205,0)')
    g.fillStyle=grad;g.fillRect(0,0,256,256)
  }
  return fog
}
function paint(dt:number){
  const c=layer(),{g,w,h}=fit(c)
  if(motes.length===0&&kind!=='candle'&&kind!=='flicker'&&kind!=='leds')seed(w,h)
  g.clearRect(0,0,w,h)
  switch(kind){
    case 'snow':
      for(const m of motes){
        m.y+=(18+m.v*34)*dt;m.x+=Math.sin(time*.8+m.phase)*12*dt
        if(m.y>h+4){m.y=-4;m.x=Math.random()*w}
        const r=.9+m.r*2.1
        g.fillStyle='rgba(120,160,200,.28)';g.beginPath();g.arc(m.x,m.y,r+.9,0,7);g.fill()
        g.fillStyle='rgba(255,255,255,.95)';g.beginPath();g.arc(m.x,m.y,r,0,7);g.fill()
      }
      break
    case 'petals':
      for(const m of motes){
        m.y+=(14+m.v*20)*dt;m.x+=(Math.sin(time*.9+m.phase)*24+10)*dt
        if(m.y>h+8||m.x>w+8){m.y=-8;m.x=Math.random()*w*1.1-w*.1}
        g.save();g.translate(m.x,m.y);g.rotate(time*m.spin*1.6+m.phase);g.scale(1,.55+.45*Math.sin(time*2+m.phase))
        g.fillStyle=m.r>.5?'rgba(248,187,208,.9)':'rgba(244,143,177,.85)';g.strokeStyle='rgba(232,83,122,.45)'
        g.beginPath();g.ellipse(0,0,4+m.r*2,2.4+m.r,0,0,7);g.fill();g.stroke();g.restore()
      }
      break
    case 'fog':{
      const sprite=fogSprite()
      for(const m of motes){
        m.x+=(6+m.v*10)*dt
        const size=(320+m.r*360)*Math.min(1,Math.max(.55,Math.max(w,h)/1100))
        if(m.x>w+size/2)m.x=-size/2
        g.globalAlpha=.55+.45*Math.sin(time*.3+m.phase)
        g.drawImage(sprite,m.x-size/2,m.y-size/3,size,size*.66)
      }
      g.globalAlpha=1
      break
    }
    case 'twinkle':
      for(const m of motes){
        const a=Math.max(0,Math.sin(time*(1+m.v*2.5)+m.phase))**6
        if(a<.02)continue
        const r=1.5+m.r*3.5
        g.fillStyle=`rgba(245,230,176,${a})`
        g.beginPath();g.moveTo(m.x,m.y-r);g.quadraticCurveTo(m.x,m.y,m.x+r,m.y);g.quadraticCurveTo(m.x,m.y,m.x,m.y+r);g.quadraticCurveTo(m.x,m.y,m.x-r,m.y);g.quadraticCurveTo(m.x,m.y,m.x,m.y-r);g.fill()
      }
      break
    case 'candle':{
      // Warm light that wavers, with the corners in shadow.
      const flick=.5+.25*Math.sin(time*7.3)+.15*Math.sin(time*13.1+1)+.1*Math.sin(time*23.7+2)
      const grad=g.createRadialGradient(w*.5,h*.45,Math.min(w,h)*.2,w*.5,h*.5,Math.max(w,h)*.75)
      grad.addColorStop(0,`rgba(255,190,90,${.02+flick*.03})`);grad.addColorStop(1,`rgba(70,40,10,${.06+flick*.05})`)
      g.fillStyle=grad;g.fillRect(0,0,w,h)
      break
    }
    case 'leds':{
      // Status lights at the top of the board: power steady, activity flickering, link blinking. Now and
      // then a trace carries a burst of current and glows.
      const lights:[string,string,number][]=[['PWR','#7dff6a',1],['ACT','#ffb43a',Math.random()<.45?1:.15],['LNK','#4aa8ff',Math.sin(time*3.2)>0?1:.12]]
      lights.forEach(([name,color,on],i)=>{
        const x=150+i*44,y=top+26
        const glow=g.createRadialGradient(x,y,0,x,y,12)
        glow.addColorStop(0,color+Math.round(on*.55*255).toString(16).padStart(2,'0'));glow.addColorStop(1,color+'00')
        g.fillStyle=glow;g.fillRect(x-12,y-12,24,24)
        g.globalAlpha=.25+on*.75;g.fillStyle=color;g.fillRect(x-3.5,y-2.5,7,5);g.globalAlpha=1
        g.fillStyle='rgba(238,243,230,.7)';g.font='9px "Share Tech Mono",monospace';g.textAlign='center';g.fillText(name,x,y+14)
      })
      if(time>flickerAt){
        flickerAt=time+2+Math.random()*3
        const routes=document.querySelectorAll<SVGGElement>('#art [data-kind="route"]')
        const glow=small?'brightness(1.6)':'brightness(1.6) drop-shadow(0 0 3px #ffe08a)'
        routes[Math.floor(Math.random()*routes.length)]?.animate([{filter:'none'},{filter:glow},{filter:'none'}],{duration:520,easing:'ease-out'})
      }
      break
    }
    case 'flicker':{
      // Scan lines with a rolling bright band, and now and then a stuttering neon line.
      g.fillStyle='rgba(255,255,255,.022)'
      for(let y=0;y<h;y+=3)g.fillRect(0,y,w,1)
      const band=(time*90)%(h+160)-80
      const grad=g.createLinearGradient(0,band-60,0,band+60)
      grad.addColorStop(0,'rgba(5,217,232,0)');grad.addColorStop(.5,'rgba(5,217,232,.05)');grad.addColorStop(1,'rgba(5,217,232,0)')
      g.fillStyle=grad;g.fillRect(0,band-60,w,120)
      if(time>flickerAt){
        flickerAt=time+1.2+Math.random()*2.4
        const routes=document.querySelectorAll<SVGGElement>('#art [data-kind="route"]')
        const pick=routes[Math.floor(Math.random()*routes.length)]
        pick?.animate([{opacity:1},{opacity:.25},{opacity:1},{opacity:.5},{opacity:1}],{duration:260,easing:'steps(5)'})
      }
      break
    }
  }
}
function loop(now:number){
  frame=requestAnimationFrame(loop)
  if(now-last<(small?40:32))return
  const dt=Math.min(.1,(now-last)/1000);last=now;time+=dt
  paint(dt)
}
// Starts, switches or stops the ambient layer. Called on every redraw, so it only acts on a change.
export function ambient(next:Kind|undefined,inset=0){
  top=inset
  if(reduced.matches)next=undefined
  if(next===kind)return
  kind=next;motes=[]
  cancelAnimationFrame(frame)
  const c=layer()
  c.hidden=!kind
  if(!kind){c.getContext('2d')!.clearRect(0,0,c.width,c.height);return}
  last=performance.now()-40;frame=requestAnimationFrame(loop)
}

// A short transition when the map style changes.
export function styleTransition(el:SVGSVGElement,kind:Bespoke['transition']|'fade'){
  if(reduced.matches)return
  const frames:Record<string,Keyframe[]>={
    crt:[{transform:'scale(1,.006)',filter:'brightness(4)'},{transform:'scale(1,.006)',filter:'brightness(4)',offset:.25},{transform:'scale(1,1)',filter:'brightness(1.6)',offset:.7},{transform:'scale(1,1)',filter:'brightness(1)'}],
    scroll:[{clipPath:'inset(0 0 100% 0)'},{clipPath:'inset(0 0 0% 0)'}],
    // Track laid from west to east, in short steps like cars set down one by one.
    rails:[{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0% 0 0)'}],
    // A board powering up: dark, a surge, a dip and then steady.
    boot:[{filter:'brightness(.15)'},{filter:'brightness(1.9)',offset:.18},{filter:'brightness(.55)',offset:.34},{filter:'brightness(1.35)',offset:.55},{filter:'brightness(1)'}],
    ink:[{clipPath:'circle(0% at 50% 50%)'},{clipPath:'circle(75% at 50% 50%)'}],
    fade:[{opacity:.35},{opacity:1}]
  }
  el.style.transformOrigin='50% 50%'
  el.animate(frames[kind||'fade'],{duration:kind==='crt'?520:kind==='scroll'||kind==='rails'?760:kind==='boot'?620:kind==='ink'?650:280,easing:kind==='crt'?'ease-out':kind==='rails'?'steps(9,end)':'cubic-bezier(.3,.7,.2,1)'})
}
// Miyamoto labels type themselves out when the style is chosen.
export function typeOut(el:SVGSVGElement){
  if(reduced.matches)return
  const labels=[...el.querySelectorAll<SVGTextElement>('#art text.label')].map(t=>({t,text:t.textContent||''}))
  if(!labels.length)return
  const start=performance.now(),longest=Math.max(...labels.map(l=>l.text.length))
  const step=(now:number)=>{
    const n=Math.floor((now-start)/38)
    let live=false
    for(const l of labels)if(l.t.isConnected){l.t.textContent=l.text.slice(0,n);live=true}
    if(live&&n<longest)requestAnimationFrame(step)
    else for(const l of labels)if(l.t.isConnected)l.t.textContent=l.text
  }
  for(const l of labels)l.t.textContent=''
  requestAnimationFrame(step)
}
