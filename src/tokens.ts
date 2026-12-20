// Editor overlays drawn in SVG (handles, snap markers, selection boxes, the text caret) take the
// interface accent from styles.css, so they follow dark mode. Exports never draw these overlays,
// so they never need the variable to resolve outside the page.
export const accent='var(--violet)'
