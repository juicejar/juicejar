// npm start: builds the website and shows it at http://localhost:4173. Reload the page to see your changes.
import { createReadStream, existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'
import { normalize } from 'node:path/posix'
import { fileURLToPath } from 'node:url'
import { build } from './build.mjs'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.txt': 'text/plain', '.svg': 'image/svg+xml' }

createServer(async (request, response) => {
  const path = normalize(new URL(request.url, 'http://localhost').pathname)
  try {
    if (path === '/') await build(dist)
  } catch (error) {
    response.writeHead(500, { 'content-type': 'text/plain' }).end(`The build failed:\n\n${error.stack}`)
    return
  }
  const file = join(dist, path === '/' ? 'index.html' : path)
  if (!file.startsWith(dist) || !existsSync(file)) return response.writeHead(404).end('Not found')
  response.writeHead(200, { 'content-type': `${TYPES[extname(file)] ?? 'application/octet-stream'}; charset=utf-8`, 'cache-control': 'no-store' })
  createReadStream(file).pipe(response)
}).listen(4173, () => console.log('Open http://localhost:4173'))
