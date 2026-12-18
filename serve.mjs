import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
const types = { 'index.html':'text/html', 'mark.svg':'image/svg+xml', 'styles.css':'text/css', 'dist/app.js':'text/javascript' }
const port = Number(process.env.PORT || 4173)
createServer(async (request, response)=>{
  const name = request.url.split('?')[0].slice(1) || 'index.html'
  if(!Object.hasOwn(types,name)) return response.writeHead(404).end()
  try {
    const body = await readFile(new URL(name,import.meta.url))
    response.writeHead(200,{'Content-Type': types[name]+'; charset=utf-8', 'Cache-Control':'no-cache'}).end(body)
  } catch { response.writeHead(404).end() }
}).listen(port,'127.0.0.1',()=>console.log('Transit Map Builder at http://127.0.0.1:'+port))
