// Device preferences in local storage. The published site shares its origin with every other
// project on the same github.io account, so each key carries the app's prefix. Projects
// themselves are stored under `transit-map-v1:` (see app.ts).
const prefPrefix='transit-map-pref:'
const legacy=['sheetHeight','exportChoice','gestureHint']
// Move preferences saved before keys were prefixed, once.
try{
  for(const name of legacy){
    const old=localStorage.getItem(name)
    if(old===null)continue
    if(localStorage.getItem(prefPrefix+name)===null)localStorage.setItem(prefPrefix+name,old)
    localStorage.removeItem(name)
  }
}catch{}
/** Reads a preference, or null when it is missing or storage is unavailable. */
export function getPref(name:string){
  try{return localStorage.getItem(prefPrefix+name)}catch{return null}
}
/** Saves a preference, ignoring storage that is full or unavailable. */
export function setPref(name:string,value:string){
  try{localStorage.setItem(prefPrefix+name,value)}catch{}
}
