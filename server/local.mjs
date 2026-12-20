import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname } from 'node:path'
import { handle } from './app.mjs'
import { localStore } from './local-store.mjs'

if (existsSync('.env.admin')) process.loadEnvFile('.env.admin')
const port = Number(process.env.PORT || 4177)
const host = '127.0.0.1:' + port
const store = localStore(process.env.PORTFOLIO_DATA || '.portfolio-data')
const types = {'.css':'text/css', '.js':'text/javascript', '.jpg':'image/jpeg', '.png':'image/png',
  '.svg':'image/svg+xml', '.woff2':'font/woff2', '.txt':'text/plain'}

createServer(async (req, res) => {
  try {
    if (![host, 'localhost:' + port].includes(req.headers.host) || !/^\/(?![\\/])/.test(req.url)) {
      res.writeHead(403).end()
      return
    }
    const origin = 'http://' + req.headers.host
    const url = new URL(req.url, origin)
    if (url.origin !== origin) return res.writeHead(403).end()
    if (/^\/(assets\/[\w.-]+|script\.js|styles\.css)$/.test(url.pathname) && ['GET','HEAD'].includes(req.method)) {
      const type = types[extname(url.pathname)]
      const file = 'dist' + url.pathname
      if (!type || !existsSync(file)) return res.writeHead(404).end()
      res.writeHead(200, {'Content-Type': type, 'X-Content-Type-Options': 'nosniff'}).end(readFileSync(file))
      return
    }
    const request = new Request(url, {
      method: req.method, headers: req.headers, duplex: 'half',
      body: ['GET','HEAD'].includes(req.method) ? undefined : req
    })
    const reply = await handle(request, {
      local: true, store, ip: req.socket.remoteAddress, hash: process.env.PORTFOLIO_PASSWORD_HASH
    })
    res.writeHead(reply.status, Object.fromEntries(reply.headers))
    res.end(Buffer.from(await reply.arrayBuffer()))
  } catch (error) {
    console.error('Local request failed', error.name)
    res.writeHead(500).end()
  }
}).listen(port, '127.0.0.1', () => console.log('Portfolio  http://' + host + '/\nEditor     http://' + host + '/admin'))
