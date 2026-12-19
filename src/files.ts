import {type Drawing} from './geometry.ts'
import {scenery} from './scenery.ts'
import {paper} from './styles.ts'
import {insetArt,artwork,fontFace,type Camera} from './render.ts'
import {type Settings,type Project} from './model.ts'

export async function exportMap(p:Project,v:Settings,d:Drawing,c:Camera,data:FormData){
  const format=String(data.get('format')),ratio=Number(data.get('resolution'))
  const full=data.get('area')==='full',transparent=data.has('transparent')&&format!=='jpeg'
  const base=!d.single&&data.has('scenery')?scenery(p):''
  const art=base+artwork(p,v,d)+insetArt(p,v,d,base)
  // Measure only visible, exportable artwork, without editor handles or street tiles.
  const measure=document.createElementNS('http://www.w3.org/2000/svg','g')
  measure.setAttribute('visibility','hidden')
  measure.innerHTML=art.replaceAll('terrain-','measure-')
  document.querySelector('#canvas')!.appendChild(measure)
  // The frame defines inset bounds. getBBox also counts the clipped map outside it.
  for(const extra of measure.querySelectorAll('.riverEnds,.insetContent'))extra.remove()
  const box=measure.getBBox()
  measure.remove()
  let w=c.w/c.scale,h=c.h/c.scale,x=c.center.x-w/2,y=c.center.y-h/2
  if(full&&(box.width||box.height)){
    const pad=base?Math.max(40,...p.features.filter(f=>f.visible&&f.exported).map(f=>f.width/2+8)):40
    x=box.x-pad;y=box.y-pad;w=box.width+pad*2;h=box.height+pad*2
  }
  const factor=Math.min(format==='svg'?1:ratio,8192/Math.max(w,h))
  const width=Math.ceil(w*factor),height=Math.ceil(h*factor)
  const content=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${w} ${h}" font-family="DM,Arial,sans-serif">
    <style>${fontFace}</style>${transparent?'':`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${paper(p)}"/>`}
    ${art.replace(/ data-(kind|id|i)="[^"]*"/g,'')}</svg>`
  let blob=new Blob([content],{type:'image/svg+xml;charset=utf-8'})
  if(format!=='svg'){
    const image=new Image(),canvas=document.createElement('canvas')
    canvas.width=width;canvas.height=height;image.src=URL.createObjectURL(blob)
    try{
      await image.decode();canvas.getContext('2d')!.drawImage(image,0,0)
      blob=await new Promise<Blob>((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(),'image/'+format,.95))
    }finally{URL.revokeObjectURL(image.src)}
  }
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=(p.name+(d.single?' - '+d.routes[0].name:''))+'.'+format
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
