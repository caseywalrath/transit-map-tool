// A pill names the last change with Undo beside it, so the step back is in reach the moment it is
// wanted, moves included: just above the peek bar on a phone, at the foot of the map elsewhere. After an undo it names what was
// undone and offers Redo, with Undo still there to keep walking back. It shows for five seconds after
// the last change, waits out a drag, and gives way to a tap on the map, the raised sheet, drawing and
// the floating name and color fields.
import {type Project,type XY} from './model.ts'
import {describeChange,type Change} from './changeLabel.ts'
import {phone} from './breakpoints.ts'
import {svg,drawn,mac} from './dom.ts'
import {icon} from './ui.ts'
import {esc} from './render.ts'
import {p,undo,redo,shape,zoneDraft,tool,drag,camera} from './state.ts'
import {historyChange} from './projects.ts'
import {flyTo} from './camera.ts'

let seenUndo:Project|undefined,seenRedo:Project|undefined,seenRedos=0,undone=false,current:Change|undefined
// A change made while something else had the screen shows once that gives way.
let pill:HTMLElement|undefined,hideTimer=0,labelTimer=0,waiting=false
// On a larger screen a change made in the sidebar shows there, so only map edits get the pill.
const busy=()=>(phone()?drawn():!!document.activeElement?.closest('aside'))||!!shape||!!zoneDraft||tool==='line'||!!document.querySelector('.inlineName,.quickColor')

// Called after every render: a new step on either stack is a change to show.
export function syncUndoPill(){
  const u=undo.at(-1),r=redo.at(-1)
  if(u===seenUndo&&r===seenRedo){
    if(busy())hideUndoPill()
    else if(waiting){waiting=false;clearTimeout(labelTimer);labelTimer=window.setTimeout(show,150)}
    return
  }
  // An undo grows the redo stack; an edit clears it and a redo shrinks it.
  undone=redo.length>seenRedos
  seenUndo=u;seenRedo=r;seenRedos=redo.length
  // The label waits for the edit to settle, so a drag shows its pill once, after it ends.
  clearTimeout(labelTimer)
  labelTimer=window.setTimeout(show,150)
}
function show(){
  if(drag?.moving){labelTimer=window.setTimeout(show,150);return}
  if(busy()){hideUndoPill();waiting=true;return}
  waiting=false
  const last=undone?redo.at(-1):undo.at(-1)
  current=last&&(undone?describeChange(p,last):describeChange(last,p))
  if(!current){hideUndoPill();return}
  pill??=build()
  const key=mac?'⌘':'Ctrl '
  const undoBtn=undo.length?`<button type="button" data-pill="undo" aria-label="Undo" title="Undo (${key}Z)">${icon('undo',18)}${undone?'':'Undo'}</button>`:''
  const redoBtn=undone&&redo.length?`<button type="button" data-pill="redo" aria-label="Redo" title="Redo (${key}Shift Z)">${icon('redo',18)}Redo</button>`:''
  pill.innerHTML=`<span class="pillText">${undone?'Undid · ':''}${esc(current.label)}</span>${redoBtn}${undoBtn}`
  pill.hidden=false
  clearTimeout(hideTimer)
  hideTimer=window.setTimeout(hideUndoPill,5000)
}
function build(){
  const el=document.createElement('div')
  el.className='undoPill';el.setAttribute('role','status');el.hidden=true
  el.addEventListener('click',e=>{
    const act=(e.target as Element).closest<HTMLElement>('[data-pill]')?.dataset.pill
    if(!act)return
    const at=current?.at
    historyChange(act==='undo')
    if(at)reveal(at)
  })
  document.body.append(el)
  // A tap on the map means the moment for undo has passed.
  svg.addEventListener('pointerdown',()=>{waiting=false;hideUndoPill()},true)
  return el
}
export function hideUndoPill(){
  clearTimeout(hideTimer)
  if(pill)pill.hidden=true
}
// An undo or redo the map cannot see glides it into view.
function reveal(at:XY){
  const r=svg.getBoundingClientRect(),x=r.left+r.width/2+(at.x-camera.center.x)*camera.scale,y=r.top+r.height/2+(at.y-camera.center.y)*camera.scale
  if(x<r.left+24||x>r.right-24||y<r.top+24||y>r.bottom-120)flyTo(at,camera.scale,280)
}
