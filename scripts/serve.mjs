// Minimal static server for dist/ with permissive embedding headers.
// Guarantees CORS + Cross-Origin-Resource-Policy so ES modules load inside
// proxied preview iframes (vite preview omits Access-Control-Allow-Origin).
import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { join, extname, normalize } from 'node:path'

const ROOT = join(process.cwd(), 'dist')
const PORT = Number(process.env.PORT || 5173)
const HOST = process.env.HOST || '0.0.0.0'

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
}

const BASE_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Cross-Origin-Resource-Policy': 'cross-origin',
  'Cache-Control': 'no-cache',
}

async function resolve(urlPath) {
  let p = decodeURIComponent(urlPath.split('?')[0])
  if (p === '/') p = '/index.html'
  const full = normalize(join(ROOT, p))
  if (!full.startsWith(ROOT)) return null
  try {
    const s = await stat(full)
    if (s.isDirectory()) return join(full, 'index.html')
    return full
  } catch {
    return null
  }
}

const server = http.createServer(async (req, res) => {
  try {
    let file = await resolve(req.url || '/')
    if (!file) file = join(ROOT, 'index.html') // SPA fallback
    let data = await readFile(file)
    const type = TYPES[extname(file)] || 'application/octet-stream'
    // Strip `crossorigin` so the module/stylesheet load as plain same-origin
    // in embedded preview iframes (avoids any CORS gating of execution).
    if (extname(file) === '.html') {
      data = Buffer.from(data.toString().replace(/\s+crossorigin(="[^"]*")?/g, ''), 'utf8')
    }
    res.writeHead(200, { ...BASE_HEADERS, 'Content-Type': type, 'Content-Length': data.length })
    res.end(data)
  } catch {
    res.writeHead(404, { ...BASE_HEADERS, 'Content-Type': 'text/plain' })
    res.end('404')
  }
})

server.listen(PORT, HOST, () => {
  console.log(`FREQUNZY static preview on http://${HOST}:${PORT}/`)
})
