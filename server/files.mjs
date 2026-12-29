// Sending files and lists to browsers: compressed, in parts for video, and not at all if they already have them.
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { pipeline } from 'node:stream'
import { promisify } from 'node:util'
import { gzip } from 'node:zlib'
import { Problem } from './http.mjs'
import { lightTrees, SMALL_TREES, smallPhoto, TREES } from './site.mjs'

const squeeze = promisify(gzip)
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
  '.hdr': 'application/octet-stream',
  '.mov': 'video/quicktime',
}
// The tree library with small photos is made from the whole one, so it is not on the disk.
const onDisk = path => (path.endsWith(SMALL_TREES) ? path.replace(SMALL_TREES, TREES) : path)
async function load(path) {
  const body = await readFile(onDisk(path))
  if (path.endsWith(SMALL_TREES)) return lightTrees(body.toString(), smallPhoto)
  return path.endsWith(TREES) ? lightTrees(body.toString()) : body
}
const TEXT = ['.html', '.js', '.mjs', '.css', '.json', '.svg']
const MAX_PACKED = 48 * 1024 * 1024 // bytes of compressed files kept ready in memory

// forever: a folder whose files never change, so browsers may keep them.
export function makeFiles({ forever }) {
  // Compressed copies of our own text files, made once each. The least recently used go when there are too many.
  const packed = new Map()
  let held = 0
  async function pack(path, tag) {
    const old = packed.get(path)
    if (old?.tag === tag) {
      packed.delete(path)
      packed.set(path, old)
      return old.body
    }
    const entry = {
      tag,
      size: 0,
      body: load(path).then(b => squeeze(b, { level: 6 })),
    }
    held -= old?.size ?? 0
    packed.delete(path)
    packed.set(path, entry)
    try {
      const { length } = await entry.body
      if (packed.get(path) === entry) held += entry.size = length
    } catch (error) {
      if (packed.get(path) === entry) packed.delete(path)
      throw error
    }
    for (const [key, { size }] of packed) {
      if (held <= MAX_PACKED) break
      packed.delete(key)
      held -= size
    }
    return entry.body
  }
  const takesGzip = req => /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')
  // True if the browser already has this exact copy, and has been told so.
  function unchanged(req, res, headers) {
    const have = req.headers['if-none-match']
    if (!have?.split(/,\s*/).some(t => t.replace(/^W\//, '') === headers.etag)) return false
    res.writeHead(304, headers).end()
    return true
  }
  async function sendJson(req, res, body) {
    const zip = body.length > 4096 && takesGzip(req),
      etag = `"${createHash('sha1').update(body).digest('base64url')}${zip ? '-gz' : ''}"`,
      headers = { 'content-type': TYPES['.json'], 'cache-control': 'no-cache', vary: 'accept-encoding', etag }
    if (unchanged(req, res, headers)) return
    if (zip) headers['content-encoding'] = 'gzip'
    res.writeHead(200, headers).end(zip ? await squeeze(body) : body)
  }

  async function sendFile(req, res, base, name) {
    const path = normalize(join(base, name))
    if (!path.startsWith(normalize(base + sep))) throw new Problem(404, 'Not found')
    const info = await stat(onDisk(path)).catch(() => null)
    if (!info?.isFile()) throw new Problem(404, 'Not found')
    const ext = extname(path),
      zip = TEXT.includes(ext) && info.size > 1024 && !req.headers.range && takesGzip(req),
      tag = `${info.size.toString(36)}-${Math.round(info.mtimeMs).toString(36)}`
    const headers = {
      'content-type': TYPES[ext] ?? 'application/octet-stream',
      'accept-ranges': 'bytes',
      // Check for a newer copy every time, which costs a few bytes. Uploads never change: a new one gets a new name.
      'cache-control': base === forever ? 'private, max-age=31536000, immutable' : 'no-cache',
      etag: `"${tag}${zip ? '-gz' : ''}"`,
    }
    if (TEXT.includes(ext)) headers.vary = 'accept-encoding'
    if (unchanged(req, res, headers)) return
    if (zip) {
      const body = await pack(path, tag)
      res.writeHead(200, { ...headers, 'content-encoding': 'gzip', 'content-length': body.length })
      return res.end(req.method === 'HEAD' ? undefined : body)
    }
    // Browsers ask for video in ranges, and Safari will not play without them.
    const fresh = !req.headers['if-range'] || req.headers['if-range'] === headers.etag
    const range = fresh && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
    let start = 0,
      end = info.size - 1,
      status = 200
    if (range && (range[1] || range[2])) {
      start = range[1] ? Number(range[1]) : Math.max(0, info.size - Number(range[2]))
      if (range[1] && range[2]) end = Math.min(end, Number(range[2]))
      if (start > end) {
        res.writeHead(416, { 'content-range': `bytes */${info.size}` }).end()
        return
      }
      status = 206
      headers['content-range'] = `bytes ${start}-${end}/${info.size}`
    }
    headers['content-length'] = info.size ? end - start + 1 : 0
    res.writeHead(status, headers)
    if (req.method === 'HEAD' || !info.size) {
      res.end()
      return
    }
    // Closes the file too when someone stops watching halfway.
    pipeline(createReadStream(onDisk(path), { start, end }), res, () => {})
  }
  return { sendFile, sendJson }
}
