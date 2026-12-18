import { build } from 'esbuild'
import { readFile, copyFile, writeFile } from 'node:fs/promises'
const font = 'node_modules/@fontsource-variable/dm-sans/'
const face = await readFile(font + 'files/dm-sans-latin-wght-normal.woff2')
await build({
  entryPoints:['src/app.ts'], outfile:'dist/app.js', bundle:true,
  format:'iife', target:'es2022', minify:true, legalComments:'eof',
  define:{FONT_DATA:JSON.stringify(face.toString('base64'))}
})
await copyFile(font+'LICENSE','dist/DM-Sans-LICENSE.txt')
await copyFile('node_modules/lucide/LICENSE','dist/lucide-LICENSE.txt')
await copyFile('node_modules/fflate/LICENSE','dist/fflate-LICENSE.txt')
const logo = 'data:image/svg+xml;base64,'+(await readFile('mark.svg')).toString('base64')
const css = await readFile('styles.css','utf8')
const js = (await readFile('dist/app.js','utf8')).replaceAll('mark.svg',logo)
const licenses = await Promise.all(['DM-Sans','lucide','fflate'].map(pkg=>readFile('dist/'+pkg+'-LICENSE.txt','utf8')))
const standalone = (await readFile('index.html','utf8'))
  .replace('mark.svg',logo)
  .replace('<link rel="stylesheet" href="styles.css">',()=>'<style>'+css+'</style>')
  .replace('<script defer src="dist/app.js"></script>','')
  .replace('</body>',()=>'<script>'+js+'</script>\n<!--\n'+licenses.join('\n')+'\n-->\n</body>')
await writeFile('Transit Map Builder.html',standalone)
