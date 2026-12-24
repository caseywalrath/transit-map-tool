// The Grid panel at the lower right of the map and the help button beside it.
import {moving} from './vehicles.ts'
import {gridName,gridNames,gridIndex,gridSizes} from './styles.ts'
import {icon,btn} from './ui.ts'
import {coarse} from './breakpoints.ts'
import {$} from './dom.ts'
import {setDrawer} from './sheet.ts'
import {setting} from './panels.ts'
import {p} from './state.ts'

function viewControls(id:string){
  return `<div class="view-head"><strong>Grid</strong></div>
    <label for="${id}">Size <output for="${id}" data-grid-name></output></label>
    <input id="${id}" data-grid-size type="range" min="0" max="${gridSizes.length-1}" step="1">
    <div class="ticks" aria-hidden="true">${gridNames.map(()=>'<i></i>').join('')}</div>
    <div class="grid-ends" aria-hidden="true"><span>${gridNames[0]}</span><span>${gridNames.at(-1)}</span></div>`+
    setting('dots','grid','Show',p.dots)+setting('snap','magnet','Snap',p.snap)+setting('angles','angles','Draw lines at 45°',!!p.angles)
}
// Keep the lower-right controls mounted during redraws so a drag keeps its pointer and focus.
$('bottom').innerHTML=`<button id="explore" class="float" aria-haspopup="dialog">${icon('box')}Explore 3D</button>
  <div id="viewDock" class="float">
    <button id="viewButton" class="view-btn" data-act="view" aria-label="Grid" aria-controls="viewPanel" aria-expanded="false">
      ${icon('sliders',17)}<span>Grid</span>${icon('up',15)}
    </button>
    <div id="viewPanel" class="float" role="group" aria-label="Grid" hidden>
      <div class="view-body">${viewControls('gridSize')}</div>
    </div>
  </div>${btn('help','help',coarse()?'Gestures':'Keyboard shortcuts  ?','float help','',20)}`
export const viewDock=$('viewDock'),viewButton=$('viewButton'),viewPanel=$('viewPanel')
export function syncGrid(){
  const name=gridName(p.grid)
  for(const field of document.querySelectorAll<HTMLInputElement>('[data-grid-size]')){
    field.value=String(gridIndex(p.grid))
    field.setAttribute('aria-valuetext',name)
  }
  for(const label of document.querySelectorAll('[data-grid-name]'))if(label.textContent!==name)label.textContent=name
  const states={dots:p.dots,snap:p.snap,labels:p.labels,codes:p.codes,vehicles:moving(p),street:p.street.on,legend:!!p.legend?.on,angles:!!p.angles}
  for(const [key,on] of Object.entries(states)){
    for(const button of document.querySelectorAll(`.switch[data-act="${key}"]`))button.setAttribute('aria-checked',String(on))
  }
}
export function showViewPanel(open:boolean){
  viewPanel.hidden=!open
  viewButton.setAttribute('aria-expanded',String(open))
  if(open){
    setDrawer(false)
    $('gridSize').focus({preventScroll:true})
  }
}
