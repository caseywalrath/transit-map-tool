import { build } from 'esbuild'
import { readFile, copyFile, writeFile } from 'node:fs/promises'
const font = 'node_modules/@fontsource-variable/dm-sans/'
const face = await readFile(font + 'files/dm-sans-latin-wght-normal.woff2')
// Faces for the fixed map styles: one Latin file each, keyed by CSS family name.
const extras = {
  'IM Fell English':'@fontsource/im-fell-english/files/im-fell-english-latin-400-normal.woff2',
  'Orbitron':'@fontsource/orbitron/files/orbitron-latin-700-normal.woff2',
  'Share Tech Mono':'@fontsource/share-tech-mono/files/share-tech-mono-latin-400-normal.woff2',
  'VT323':'@fontsource/vt323/files/vt323-latin-400-normal.woff2',
  'Jost':'@fontsource-variable/jost/files/jost-latin-wght-normal.woff2',
  'Federo':'@fontsource/federo/files/federo-latin-400-normal.woff2',
  'Patrick Hand':'@fontsource/patrick-hand/files/patrick-hand-latin-400-normal.woff2',
  'Mountains of Christmas':'@fontsource/mountains-of-christmas/files/mountains-of-christmas-latin-700-normal.woff2',
  'Creepster':'@fontsource/creepster/files/creepster-latin-400-normal.woff2',
  'Zen Maru Gothic':'@fontsource/zen-maru-gothic/files/zen-maru-gothic-latin-500-normal.woff2',
  'Almendra':'@fontsource/almendra/files/almendra-latin-400-normal.woff2',
  'Uncial Antiqua':'@fontsource/uncial-antiqua/files/uncial-antiqua-latin-400-normal.woff2',
  'Marcellus':'@fontsource/marcellus/files/marcellus-latin-400-normal.woff2',
  'Marcellus SC':'@fontsource/marcellus-sc/files/marcellus-sc-latin-400-normal.woff2'
}
const extraData = {}
for (const [family, file] of Object.entries(extras)) extraData[family] = (await readFile('node_modules/' + file)).toString('base64')
const fontLicenses = Object.entries(extras).map(([family, file]) => [family, 'node_modules/' + file.split('/files/')[0] + '/LICENSE'])
await build({
  entryPoints:['src/app.ts'], outfile:'dist/app.js', bundle:true,
  format:'iife', target:'es2022', minify:true, legalComments:'eof',
  define:{FONT_DATA:JSON.stringify(face.toString('base64')),EXTRA_FONTS:JSON.stringify(extraData)}
})
await copyFile(font+'LICENSE','dist/DM-Sans-LICENSE.txt')
await copyFile('node_modules/lucide/LICENSE','dist/lucide-LICENSE.txt')
await copyFile('node_modules/fflate/LICENSE','dist/fflate-LICENSE.txt')
await copyFile('node_modules/three/LICENSE','dist/three-LICENSE.txt')
const fontNotice = (await Promise.all(fontLicenses.map(async ([family, file]) => family + '\n\n' + await readFile(file, 'utf8')))).join('\n\n')
await writeFile('dist/fonts-LICENSE.txt', fontNotice)
// Keep the embedded files identical on Windows checkouts and Linux CI.
const readText = async file => (await readFile(file,'utf8')).replaceAll('\r\n','\n')
const logo = 'data:image/svg+xml;base64,'+Buffer.from(await readText('mark.svg')).toString('base64')
const css = await readText('styles.css')
const js = (await readFile('dist/app.js','utf8')).replaceAll('mark.svg',logo)
const licenses = await Promise.all(['DM-Sans','fonts','lucide','fflate','three'].map(pkg=>readFile('dist/'+pkg+'-LICENSE.txt','utf8')))
const standalone = (await readText('index.html'))
  .replace('mark.svg',logo)
  // The single file has no manifest or icon files beside it.
  .replace(/\n  <link rel="(manifest|apple-touch-icon)"[^>]*>/g,'')
  .replace('<link rel="stylesheet" href="styles.css">',()=>'<style>'+css+'</style>')
  .replace('<script defer src="dist/app.js"></script>','')
  .replace('</body>',()=>'<script>'+js+'</script>\n<!--\n'+licenses.join('\n')+'\n-->\n</body>')
await writeFile('Transit Map Builder.html',standalone)
