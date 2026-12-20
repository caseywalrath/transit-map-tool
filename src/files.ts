import {type Drawing} from './geometry.ts'
import {scenery} from './scenery.ts'
import {themeFor,fonts} from './styles.ts'
import {paperArt,ornament,furniture,furnitureInfo,furnitureMargin} from './bespoke.ts'
import {insetArt,artwork,fontFaces,type Camera} from './render.ts'
import {type Settings,type Project} from './model.ts'
import {coarse} from './breakpoints.ts'

export async function exportMap(p:Project,v:Settings,d:Drawing,c:Camera,data:FormData):Promise<'shared'|'saved'|'cancelled'>{
  const format=String(data.get('format')),ratio=Number(data.get('resolution'))
  const full=data.get('area')==='full',transparent=data.has('transparent')&&format!=='jpeg'
  const base=!d.single&&data.has('scenery')?scenery(p):''
  // A full export places badges for the whole map at its own size; the current view keeps the badges seen on screen.
  const view=full?{scale:1}:{scale:c.scale,box:{x:c.center.x-c.w/2/c.scale,y:c.center.y-c.h/2/c.scale,w:c.w/c.scale,h:c.h/c.scale}}
  const art=base+artwork(p,v,d,undefined,undefined,false,false,undefined,view)+insetArt(p,v,d,base)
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
    // A fixed style's ornament gets its own margin, so it never covers the map.
    // So does its furniture, measured in the same unit the ornament and furniture are drawn in.
    const ornament=themeFor(p).bespoke?.ornament,u=Math.min(w,h)/52,m=furnitureMargin(themeFor(p),p)
    // The circuit board's mounting holes reach further in than a frame's corners.
    const edge=ornament==='pcb'?5:ornament==='frame'||ornament==='rule'||ornament==='board'?2.5:0
    if(edge){x-=u*edge;y-=u*edge;w+=u*edge*2;h+=u*edge*2}
    else if(ornament){m.top=Math.max(m.top,8.5)}
    x-=u*m.left;y-=u*m.top;w+=u*(m.left+m.right);h+=u*(m.top+m.bottom)
  }
  const factor=Math.min(format==='svg'?1:ratio,8192/Math.max(w,h))
  const width=Math.ceil(w*factor),height=Math.ceil(h*factor)
  // A fixed style adds its paper texture under the map and its ornament over the frame.
  const theme=themeFor(p),area={x,y,w,h}
  const texture=theme.bespoke&&!transparent?paperArt(theme,area,"exportPaper",factor):''
  const u=Math.min(w,h)/52,info=furnitureInfo(p,true),single=!!d.single
  const frame=theme.bespoke?ornament(theme,area,u,p.name)+(single?'':furniture(theme,area,u,info,'over')):''
  const under=theme.bespoke&&!single?furniture(theme,area,u,info,'under'):''
  const body=texture+under+art.replace(/ data-(kind|id|i)="[^"]*"/g,'')+frame
  const content=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${w} ${h}" font-family="${fonts['DM Sans']}">
    <style>${fontFaces(body)}</style>${transparent?'':`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${theme.paper}"/>`}
    ${body}</svg>`
  let blob=new Blob([content],{type:'image/svg+xml;charset=utf-8'})
  if(format!=='svg'){
    const image=new Image(),canvas=document.createElement('canvas')
    canvas.width=width;canvas.height=height;image.src=URL.createObjectURL(blob)
    try{
      await image.decode();canvas.getContext('2d')!.drawImage(image,0,0)
      blob=await new Promise<Blob>((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(),'image/'+format,.95))
    }finally{URL.revokeObjectURL(image.src)}
  }
  const name=(p.name+(d.single?' - '+d.routes[0].name:''))+'.'+format
  // On a touch screen the image goes to the share sheet (Photos, Messages, Mail), where the browser
  // allows it; a refusal, such as an expired tap, falls back to the download.
  const file=new File([blob],name,{type:blob.type})
  if(coarse()&&navigator.canShare?.({files:[file]}))try{
    await navigator.share({files:[file],title:p.name});return 'shared'
  }catch(error){if((error as Error).name==='AbortError')return 'cancelled'}
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  return 'saved'
}
