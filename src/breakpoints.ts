// Screen widths and media features used from TypeScript. The width breakpoints must match the
// media queries in styles.css, which cannot read these values.
/** At this width and below the sidebar is a drawer over the map and a tap only selects. */
export const NARROW_MAX=930
/** At this width and below the sidebar is a sheet at the bottom and the bar is docked. */
export const PHONE_MAX=740
// Outside a browser (unit tests under Node) every query reads as not matching.
const query=(q:string):MediaQueryList=>typeof matchMedia==='function'?matchMedia(q):
  {matches:false,media:q,onchange:null,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){},dispatchEvent:()=>false}
export const narrowQuery=query(`(max-width:${NARROW_MAX}px)`)
export const phoneQuery=query(`(max-width:${PHONE_MAX}px)`)
export const coarseQuery=query('(pointer:coarse)')
export const reducedMotionQuery=query('(prefers-reduced-motion:reduce)')
export const narrow=()=>narrowQuery.matches
export const phone=()=>phoneQuery.matches
export const coarse=()=>coarseQuery.matches
export const reducedMotion=()=>reducedMotionQuery.matches
