// The Export map dialog.
import {exportMap} from './files.ts'
import {delay} from './whimsy.ts'
import {coarse} from './breakpoints.ts'
import {getPref,setPref} from './storage.ts'
import {toast} from './dom.ts'
import {p,v,d,camera,single} from './state.ts'
import {modal} from './modal.ts'

// Export opens with the choices made last time on this device. The first export starts with
// PNG on a touch screen, which phones can share, and SVG elsewhere.
type ExportChoice={format:string,area:string,resolution:string,transparent:boolean,scenery:boolean}
function lastExport():ExportChoice{
  const first={format:coarse()?'png':'svg',area:'full',resolution:'2',transparent:false,scenery:true}
  try{return {...first,...JSON.parse(getPref('exportChoice')||'{}')}}catch{return first}
}
export function exportDialog(){
  const c=lastExport(),basemap=!!(p.scenery&&p.features.length&&!single())
  const opt=(value:string,label:string,now:string)=>`<option value="${value}" ${now===value?'selected':''}>${label}</option>`
  modal('Export map',`<label>File format<select name="format">${opt('svg','SVG · Vector',c.format)}${opt('png','PNG · Image',c.format)}${opt('jpeg','JPEG · Image',c.format)}</select></label>
    <label>Area<select name="area">${opt('full','Entire '+(single()?'route':'network'),c.area)}${opt('screen','Current view',c.area)}</select></label>
    <label>Image resolution<select name="resolution">${['1','2','4'].map(n=>opt(n,n+'×',c.resolution)).join('')}</select></label>
    <label class="checkline"><input type="checkbox" name="transparent" ${c.transparent?'checked':''}>Transparent background (SVG, PNG)</label>
    ${basemap?`<label class="checkline"><input type="checkbox" name="scenery" ${c.scenery?'checked':''}>Include basemap</label>`:''}`,'Export',async fd=>{
      const choice:ExportChoice={format:String(fd.get('format')),area:String(fd.get('area')),resolution:String(fd.get('resolution')),transparent:fd.has('transparent'),scenery:basemap?fd.has('scenery'):c.scenery}
      setPref('exportChoice',JSON.stringify(choice))
      try{const done=await exportMap(p,v,d,camera,fd);if(done!=='cancelled')toast(done==='shared'?'Map shared':'Map exported')}catch{toast(delay('the export never arrived. Try a lower resolution.'))}
    })
}
