// A small explicit rule set: the dense one-rule-per-line style is not enforced, only that styles.css
// takes its colors, type, radii, shadows, motion and layers from the design tokens at the top of the file.
const token = prefix => `var\\(--${prefix}[\\w-]*\\)`
const tokens = (prefix, extra = '') => new RegExp(`^(${token(prefix)}${extra})$`)
const list = (prefix, extra = '') => new RegExp(`^(${extra}${token(prefix)})(\\s*,\\s*${token(prefix)})*$`)

export default {
  rules: {
    // Colors are tokens: hex and named colors live only between the stylelint-disable comments around :root and :root.dark.
    'color-no-hex': true,
    'color-named': 'never',
    'color-no-invalid-hex': true,
    'declaration-property-value-allowed-list': {
      'font-size': [tokens('fs-'), '0', 'inherit'],
      'font-weight': [tokens('fw-'), 'inherit'],
      'z-index': [tokens('z-'), '0', 'auto'],
      'border-radius': [/^((var\(--r-[\w-]+\)|0|inherit|50%)(\s+|$))+$/],
      'box-shadow': [list('(shadow|ring)-', ''), 'none', 'inherit']
    },
    // Durations and easing curves are tokens too; 0s and keywords such as ease-out stay free.
    'declaration-property-value-disallowed-list': {
      '/^(transition|animation)(-delay|-duration|-timing-function)?$/': [/(?<![\w.-])(\d*\.\d+|[1-9]\d*)m?s\b/, /cubic-bezier\(/]
    },
    'block-no-empty': true,
    'declaration-block-no-duplicate-properties': [true, { ignore: ['consecutive-duplicates-with-different-values'] }],
    'no-duplicate-selectors': true,
    'property-no-unknown': true,
    'unit-no-unknown': true,
    'function-calc-no-unspaced-operator': true
  }
}
