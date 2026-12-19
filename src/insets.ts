import {type Inset,type XY,clamp,plus,minus,pt,scale} from './model.ts'

// Keep map features stationary while the frame reveals or clips more of the map.
export function resizeInset(i:Inset,edge:string,delta:XY){
  const west=edge.includes('w'),north=edge.includes('n')
  const width=clamp(i.width+(west?-delta.x:edge.includes('e')?delta.x:0),120,600)
  const height=clamp(i.height+(north?-delta.y:edge.includes('s')?delta.y:0),100,480)
  const dx=width-i.width,dy=height-i.height
  const frame=plus(i.frame,pt(west?-dx:0,north?-dy:0))
  const center=plus(i.center,scale(pt(west?-dx:dx,north?-dy:dy),.5/i.zoom))
  return {frame,center,width,height}
}

export function zoomInset(i:Inset,point:XY,factor:number){
  const zoom=clamp(i.zoom*factor,1,5)
  const offset=minus(point,plus(i.frame,pt(i.width/2,i.height/2)))
  return {zoom,center:plus(i.center,scale(offset,1/i.zoom-1/zoom))}
}

// Project the drag onto the frame diagonal. Source dimensions scale with 1/zoom.
export function resizeInsetSource(i:Inset,corner:string,delta:XY){
  const x=corner.includes('w')?-i.width:i.width
  const y=corner.includes('n')?-i.height:i.height
  const change=(delta.x*x+delta.y*y)/(x*x+y*y)
  const ratio=clamp(1/i.zoom+change,1/5,1)
  const center=plus(i.center,scale(pt(x,y),(ratio-1/i.zoom)/2))
  return {center,zoom:1/ratio}
}

export function insetSource(i:Inset){
  const width=i.width/i.zoom,height=i.height/i.zoom
  const x=i.center.x-width/2,y=i.center.y-height/2
  const {frame:f}=i
  const dx=f.x+i.width/2-i.center.x,dy=f.y+i.height/2-i.center.y
  const gapX=Math.abs(dx)-(width+i.width)/2,gapY=Math.abs(dy)-(height+i.height)/2
  const lines:[XY,XY][]=[]
  // Join facing edges only when the two rectangles are separate.
  if(gapX>0&&gapX>=gapY){
    const a=dx>0?x+width:x,b=dx>0?f.x:f.x+i.width
    lines.push([pt(a,y),pt(b,f.y)],[pt(a,y+height),pt(b,f.y+i.height)])
  }else if(gapY>0){
    const a=dy>0?y+height:y,b=dy>0?f.y:f.y+i.height
    lines.push([pt(x,a),pt(f.x,b)],[pt(x+width,a),pt(f.x+i.width,b)])
  }
  return {x,y,width,height,lines}
}

export function hiddenInSource(insets:Inset[]=[]){
  const areas=insets.filter(i=>i.visible&&(i.hideSourceStopLabels||i.hideSourceBadges))
    .map(i=>({...insetSource(i),labels:i.hideSourceStopLabels,badges:i.hideSourceBadges}))
  return (kind:'labels'|'badges',p:XY)=>areas.some(a=>a[kind]&&
    p.x>=a.x&&p.x<=a.x+a.width&&p.y>=a.y&&p.y<=a.y+a.height)
}
