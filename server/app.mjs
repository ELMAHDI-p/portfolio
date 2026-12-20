import { readFileSync } from 'node:fs'
import { configured, digest, lifetime, token, verify } from './auth.mjs'
import { schema, categories, validate, Problem, mediaPath } from './fields.mjs'
import { initial, render } from './render.mjs'

const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' https: blob:; style-src 'self' 'unsafe-inline'"
}
const ui = name => readFileSync('server/ui/' + name, 'utf8')
const response = (body, type, headers, status = 200) => new Response(body, {
  status, headers: {...privateHeaders, 'Content-Type': type + '; charset=utf-8', ...headers}
})
const json = (body, status = 200, headers) => response(JSON.stringify(body), 'application/json', headers, status)
const reject = (status, message) => { throw new Problem(status, message) }
const sessionName = local => local ? 'portfolio-local' : '__Host-portfolio'
function cookie(value, local) {
  return { 'Set-Cookie': sessionName(local) + '=' + value + '; Path=/; Max-Age=' +
    (value ? lifetime : 0) + '; HttpOnly; SameSite=Strict' + (local ? '' : '; Secure') }
}

async function sessionKey(request, store, local, hash) {
  if (!configured(hash)) return
  const prefix = sessionName(local) + '='
  const value = request.headers.get('cookie')?.split(/;\s*/).find(c => c.startsWith(prefix))?.slice(prefix.length)
  if (!/^[a-f0-9]{64}$/.test(value || '')) return
  const key = 'session-' + digest(value)
  const session = (await store.get(key))?.data
  if (!session) return
  if (session.expires <= Date.now() || session.version !== digest(hash)) {
    await store.remove(key)
    return
  }
  return key
}

async function readBody(request, max) {
  if (Number(request.headers.get('content-length')) > max) reject(413, 'File or content is too large.')
  const buffers = []
  let size = 0
  if (request.body) for await (const chunk of request.body) {
    size += chunk.length
    if (size > max) reject(413, 'File or content is too large.')
    buffers.push(chunk)
  }
  return Buffer.concat(buffers)
}

async function payload(request, limit = 1000000) {
  const body = await readBody(request, limit)
  try { return JSON.parse(body.toString('utf8')) }
  catch { reject(400, 'Invalid request.') }
}

async function login(request, store, local, hash, ip) {
  if (!configured(hash)) reject(503, 'The owner must configure the admin password on this server first.')
  const input = await payload(request, 2048)
  const key = 'attempt-' + digest(ip || 'unknown')
  const previous = await store.get(key)
  const now = Date.now()
  const window = previous?.data.until > now ? previous.data : { count: 0, until: now + 10 * 60000 }
  // Reserve a slot before scrypt, including when requests arrive at the same time.
  if (window.count >= 6) reject(429, 'Too many attempts. Try again in ten minutes.')
  window.count++
  if (!await store.put(key, window, previous?.etag)) reject(429, 'Please wait and try again.')
  if (!await verify(input?.password, hash)) reject(401, 'Incorrect password. Please try again.')
  const value = token()
  const saved = await store.put('session-' + digest(value), { expires: now + lifetime * 1000, version: digest(hash) })
  if (!saved) reject(503, 'Please try signing in again.')
  await store.remove(key)
  return json({ok: true}, 200, cookie(value, local))
}

const imageTypes = {jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp'}
async function upload(request, store) {
  const bytes = await readBody(request, 3000000)
  let ext
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') ext = 'jpg'
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') ext = 'png'
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') ext = 'webp'
  if (!ext || bytes.length < 32 || request.headers.get('content-type') !== imageTypes[ext]) {
    reject(400, 'Choose a JPG, PNG or WebP image up to 3 MB.')
  }
  const name = digest(bytes) + '.' + ext
  await store.putImage(name, bytes)
  return json({src: '/media/' + name})
}

let cached
async function route(request, {store, hash, local = false, ip}) {
  const url = new URL(request.url)
  const path = url.pathname.replace(/\/$/, '') || '/'
  const method = request.method
  const get = method === 'GET' || method === 'HEAD'
  if (!get && method !== 'POST') reject(405, 'Unsupported method.')
  if (get && (path === '/' || path === '/index.html')) {
    const saved = (await store.get('portfolio'))?.data
    const revision = saved?.revision || 'original'
    if (cached?.revision !== revision) cached = {revision, html: render(saved ? validate(saved.content) : initial)}
    return new Response(cached.html, {headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin'
    }})
  }
  const imageMatch = path.match(mediaPath)
  if (get && imageMatch) {
    const image = await store.getImage(path.slice(7))
    if (!image) reject(404, 'Image not found.')
    return new Response(image, {headers: {
      'Content-Type': imageTypes[imageMatch[1]], 'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Security-Policy': "default-src 'none'; sandbox"
    }})
  }
  if (path !== '/admin' && !path.startsWith('/admin/')) reject(404, 'Not found.')
  if (!get) {
    if (request.headers.get('origin') !== url.origin) reject(403, 'Request origin denied.')
    if (path === '/admin/preview') {
      if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) reject(415, 'Invalid preview.')
    } else {
      if (request.headers.get('x-portfolio') !== 'editor') reject(403, 'Missing editor header.')
      if (path !== '/admin/upload' && request.headers.get('content-type') !== 'application/json') reject(415, 'Expected JSON.')
    }
    if (path === '/admin/login') return login(request, store, local, hash, ip)
  }
  if (get && path === '/admin/theme.css') return response(ui('theme.css'), 'text/css')
  if (get && path === '/admin/login.js') return response(ui('login.js'), 'text/javascript')
  const key = await sessionKey(request, store, local, hash)
  if (get && path === '/admin') return response(ui(key ? 'editor.html' : 'login.html'), 'text/html')
  if (!key) reject(401, 'Sign in again to continue.')
  if (get && path === '/admin/editor.js') return response(ui('editor.js'), 'text/javascript')
  if (get && path === '/admin/content') {
    const saved = (await store.get('portfolio'))?.data
    return json({schema, categories, local, revision: saved?.revision || 'original', content: saved?.content || initial})
  }
  if (!get && path === '/admin/logout') {
    await store.remove(key)
    return json({ok: true}, 200, cookie('', local))
  }
  if (!get && path === '/admin/upload') return upload(request, store)
  if (!get && path === '/admin/preview') {
    const form = new URLSearchParams((await readBody(request, 3000000)).toString('utf8'))
    let content
    try { content = JSON.parse(form.get('content')) } catch { reject(400, 'Invalid preview.') }
    return response(render(validate(content), true), 'text/html', {
      'X-Frame-Options': 'SAMEORIGIN',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; object-src 'none'; form-action 'none'"
    })
  }
  if (!get && path === '/admin/validate') {
    const input = await payload(request)
    return json({content: validate(input?.content)})
  }
  if (!get && path === '/admin/save') {
    const input = await payload(request)
    const content = validate(input?.content)
    const current = await store.get('portfolio')
    const revision = token()
    if ((current?.data.revision || 'original') !== input.revision ||
        !await store.put('portfolio', {revision, content}, current?.etag)) {
      reject(409, 'A newer version was saved elsewhere. Copy your changes before reloading this page.')
    }
    return json({revision, content})
  }
  reject(404, 'Not found.')
}

export async function handle(request, options) {
  try { return await route(request, options) }
  catch (error) {
    if (error instanceof Problem) return json({error: error.message, path: error.path}, error.status)
    console.error('Portfolio request failed', error.name, error.code || 'internal error')
    return json({error: 'The server could not complete this request. Please try again.'}, 500)
  }
}
