import {type Project,type XY,pt} from './model.ts'
import {planStops,simplifyStops} from './simplify.ts'
import {straightenNetwork,gridLayout,compact} from './schematic.ts'
import {alignToGrid} from './gridAlign.ts'
import {radialCompress,radialMap,fitScale,bandCompress,shortenRuns,closeGaps,mapSpan,typicalGap,areaIndex,trafficCentre,carrier,positions,type Radial} from './compress.ts'

// The Simplify network steps in order: stops, then compression, then lines.
// Every run starts from the map as it was when the panel opened, so moving a
// slider back undoes its effect, and each step's result is kept until a
// setting it depends on changes, so a later slider reruns only what follows it.

export type Lines='geo'|'straight'|'grid'
// Sliders are percentages. Runs is the longest run as a share of the map's longer side, with `runsOff` meaning no limit.
export type SimplifySettings={detail:number,thin:boolean,outskirts:number,core:number,gaps:number,runs:number,lines:Lines,close:boolean}
export const runsOff=100,runsMin=2
export const presets:{[name:string]:SimplifySettings}={
  geographic:{detail:50,thin:true,outskirts:0,core:50,gaps:0,runs:runsOff,lines:'geo',close:true},
  tidy:{detail:40,thin:true,outskirts:30,core:60,gaps:20,runs:runsOff,lines:'straight',close:true},
  diagram:{detail:25,thin:true,outskirts:60,core:50,gaps:40,runs:15,lines:'straight',close:true},
  poster:{detail:10,thin:true,outskirts:80,core:40,gaps:60,runs:8,lines:'grid',close:true},
}
export const presetOf=(s:SimplifySettings)=>Object.keys(presets).find(name=>{
  const q=presets[name]
  return (Object.keys(q) as (keyof SimplifySettings)[]).every(k=>q[k]===s[k])
})
export type RunStats={kept:number,total:number,removed:number,area:number,ms:number,failed:number,closed:number,partial:boolean}

type Stage<T>={key:string,project:Project}&T
export class SimplifyRun{
  source:Project
  total:number
  // The radial compression centre, in the map's coordinates before any step.
  centre:XY
  private stops?:Stage<{kept:number,removed:number}>
  private squeezed?:Stage<{before:Map<string,XY>,pre:Map<string,XY>,ring:Radial,area:number}>
  private laid?:Stage<{ms:number,failed:number,closed:number}>
  private last?:Map<string,XY>
  constructor(source:Project){
    this.source=structuredClone(source)
    this.total=planStops(this.source,1).total
    this.centre=trafficCentre(this.source)
  }
  resetCentre(){this.centre=trafficCentre(this.source)}
  private keys(s:SimplifySettings){
    const stops=[s.detail,s.thin,this.source.grid,this.source.snap].join('|')
    const squeeze=[stops,s.outskirts,s.core,s.gaps,s.runs,this.centre.x,this.centre.y].join('|')
    return {stops,squeeze,lines:[squeeze,s.lines,s.close].join('|')}
  }
  private stageStops(s:SimplifySettings){
    const key=this.keys(s).stops
    if(this.stops?.key!==key){
      const project=structuredClone(this.source)
      const {stations,removed}=simplifyStops(project,s.detail/100,s.thin)
      this.stops={key,project,kept:stations,removed}
    }
    return this.stops
  }
  private stageSqueeze(s:SimplifySettings){
    const stops=this.stageStops(s)
    const key=this.keys(s).squeeze
    if(this.squeezed?.key!==key){
      const project=structuredClone(stops.project),before=positions(project)
      // Never shorter than two typical station gaps, so a small map's spurs keep room for their stops.
      if(s.runs<runsOff)shortenRuns(project,Math.max(mapSpan(project)*s.runs/100,2*typicalGap(project)))
      // Both later steps hold the centre still, carried to where the earlier steps put it.
      bandCompress(project,s.gaps/100,carrier(before,positions(project))(this.centre))
      const pre=positions(project)
      const ring=radialCompress(project,s.outskirts/100,s.core/100,carrier(before,pre)(this.centre))
      const was=areaIndex(stops.project)
      this.squeezed={key,project,before,pre,ring,area:was?areaIndex(project)/was-1:0}
    }
    return this.squeezed
  }
  private stageLines(s:SimplifySettings){
    const squeezed=this.stageSqueeze(s)
    const key=this.keys(s).lines
    if(this.laid?.key!==key){
      const project=structuredClone(squeezed.project),start=performance.now()
      let failed=0,closed=0
      if(s.lines==='straight')straightenNetwork(project)
      if(s.lines==='grid')failed=gridLayout(project).failed
      if(s.lines==='geo')this.align(project,s)
      const grid=project.grid||12
      if(s.close&&s.lines!=='geo')closed=closeGaps(project,2*grid,grid)
      this.laid={key,project,ms:performance.now()-start,failed,closed}
    }
    return this.laid
  }
  // Compression alone would leave stops between grid points and tilt straight lines. While the map snaps
  // to its grid, geographic lines go back on it; the 45° layouts already place stops on it.
  private align(project:Project,s:SimplifySettings){
    if(project.snap&&(s.outskirts||s.gaps||s.runs<runsOff))alignToGrid(this.stops!.project,project)
  }
  // Whether the lines step already has a result for these settings.
  ready(s:SimplifySettings){return this.laid?.key===this.keys(s).lines}
  // The map for these settings. With `lines` false, stops at compression: fast enough to follow a slider.
  run(s:SimplifySettings,lines=true):{project:Project,stats:RunStats}{
    const stops=this.stageStops(s),squeezed=this.stageSqueeze(s)
    const laid=lines?this.stageLines(s):undefined
    const project=structuredClone((laid||squeezed).project)
    if(!laid&&s.lines==='geo')this.align(project,s)
    // Until the lines are laid out, show the stops at the scale the layout will use.
    if(!laid&&s.lines!=='geo')compact(project,(s.lines==='grid'?6:4)*(project.grid||12))
    if(s.lines!=='geo'||s.outskirts||s.gaps||s.runs<runsOff)project.street.on=false
    this.last=positions(project)
    return {project,stats:{kept:stops.kept,total:this.total,removed:stops.removed,area:squeezed.area,
      ms:laid?.ms||0,failed:laid?.failed||0,closed:laid?.closed||0,partial:!laid}}
  }
  // The centre handle and the edge of the core, placed on the latest result.
  // The layout moves stops a little each, so a best-fit scale and shift stands
  // in for it: the handle and the ring move smoothly instead of jittering.
  private onMap(){return fitScale(positions(this.squeezed!.project),this.last!)}
  centreOnMap(){return this.onMap().forward(this.squeezed!.ring.centre)}
  coreOnMap(points=64){
    const ring=this.squeezed!.ring,r=radialMap(ring).f(ring.sigma),map=this.onMap()
    return Array.from({length:points},(_,i)=>map.forward(pt(ring.centre.x+r*Math.cos(i/points*Math.PI*2),ring.centre.y+r*Math.sin(i/points*Math.PI*2))))
  }
  // From the latest result back to the original coordinates, fixed at the time of the call so a drag stays steady.
  fromMap(){
    const map=this.onMap(),radial=radialMap(this.squeezed!.ring),back=carrier(this.squeezed!.pre,this.squeezed!.before)
    return (q:XY)=>back(radial.inverse(map.inverse(q)))
  }
}
