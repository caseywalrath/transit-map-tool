import {additionalColors,parseHex,parseRGB,rgbValues,type MapTheme} from './styles.ts'
import {textColor} from './model.ts'
import {icon} from './ui.ts'

export function colors(title:string,current:string,theme:MapTheme){
  const swatches=(items:string[])=>items.map(c=>{
    const picked=c.toLowerCase()===current.toLowerCase()
    return `<button type="button" data-act="color" style="background:${c};color:${textColor(c)}" aria-label="${c}" data-color="${c}" aria-pressed="${picked}" class="${picked?'picked':''}">${icon('check',16)}</button>`
  }).join('')
  return `<details class="color-picker"><summary><i style="background:${current}"></i>${title}<span>${current.toUpperCase()}</span>${icon('down',15)}</summary>
    <div class="color-head">
      <label for="customColor">${title}</label>
      <span class="color-well" data-tip="Choose a custom color" style="color:${textColor(current)}">
        <input id="customColor" type="color" aria-label="Custom color" name="color" value="${current}">${icon('pipette',15)}
      </span>
      <button type="button" data-act="palette" aria-controls="moreColors" aria-expanded="false">${icon('add',15)}More colors</button>
    </div>
    <div class="colors">${swatches(theme.palette)}</div>
    <div id="moreColors" hidden>
      <strong>${theme.name} palette</strong>
      <div class="colors">${swatches(additionalColors(theme.palette))}</div>
      <div class="color-values">
        <label>Hex<input type="text" data-hex aria-label="Hex color" autocomplete="off" spellcheck="false" maxlength="7" value="${current.toUpperCase()}"></label>
        ${rgbValues(current).map((n,i)=>`<label>${'RGB'[i]}<input type="text" data-channel aria-label="${['Red','Green','Blue'][i]}" inputmode="numeric" maxlength="3" value="${n}"></label>`).join('')}
      </div>
    </div>
  </details>`
}
function syncFields(picker:HTMLElement,value:string,editing?:Element|null){
  picker.querySelector<HTMLElement>('summary i')!.style.background=value
  picker.querySelector<HTMLElement>('summary span')!.textContent=value.toUpperCase()
  picker.querySelector<HTMLElement>('.color-well')!.style.color=textColor(value)
  const hex=picker.querySelector<HTMLInputElement>('[data-hex]')!
  if(editing!==hex)hex.value=value.toUpperCase()
  const rgb=rgbValues(value)
  picker.querySelectorAll<HTMLInputElement>('[data-channel]').forEach((field,i)=>{
    if(editing!==field)field.value=String(rgb[i])
  })
  for(const b of picker.querySelectorAll<HTMLElement>('[data-color]')){
    const selected=b.dataset.color!.toLowerCase()===value
    b.classList.toggle('picked',selected)
    b.setAttribute('aria-pressed',String(selected))
  }
}
// All entry methods feed the same named input and the inspector's undo handling.
export function installColorPicker(inspector:HTMLFormElement){
  inspector.addEventListener('click',e=>{
    const button=(e.target as Element).closest<HTMLButtonElement>('.color-picker button')
    if(!button)return
    const picker=button.closest<HTMLElement>('.color-picker')!
    if(button.dataset.act==='palette'){
      const more=picker.querySelector<HTMLElement>('#moreColors')!
      more.hidden=!more.hidden
      button.setAttribute('aria-expanded',String(!more.hidden))
      button.innerHTML=more.hidden?icon('add',15)+'More colors':icon('minus',15)+'Fewer colors'
      if(!more.hidden)picker.scrollIntoView({block:'nearest'})
    }else if(button.dataset.color){
      const color=picker.querySelector<HTMLInputElement>('[name=color]')!
      color.value=button.dataset.color
      color.dispatchEvent(new Event('input',{bubbles:true}))
    }
  })
  inspector.addEventListener('input',e=>{
    const field=e.target as HTMLInputElement
    const picker=field.closest<HTMLElement>('.color-picker')
    if(!picker)return
    const color=picker.querySelector<HTMLInputElement>('[name=color]')!
    if(field===color){syncFields(picker,color.value,document.activeElement);return}
    const next=field.hasAttribute('data-hex')?parseHex(field.value):
      parseRGB([...picker.querySelectorAll<HTMLInputElement>('[data-channel]')].map(f=>f.value))
    field.setAttribute('aria-invalid',String(!next))
    if(!next)return
    color.value=next
    // Bubble a single edit without normalizing the active text field mid-keystroke.
    color.dispatchEvent(new Event('input',{bubbles:true}))
  })
  inspector.addEventListener('keydown',e=>{
    const field=e.target as HTMLInputElement
    if(e.key==='Enter'&&field.matches('[data-hex],[data-channel]')){
      e.preventDefault()
      if(field.getAttribute('aria-invalid')==='true')field.select()
      else field.blur()
    }
  })
  inspector.addEventListener('focusout',e=>{
    const field=e.target as HTMLInputElement
    if(!field.matches('[data-hex],[data-channel]'))return
    const picker=field.closest<HTMLElement>('.color-picker')!
    field.removeAttribute('aria-invalid')
    syncFields(picker,picker.querySelector<HTMLInputElement>('[name=color]')!.value)
  })
}
