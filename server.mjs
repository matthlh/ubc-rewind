// UBC Rewind server: serves the map, stores memories in SQLite and media on disk.
import { createServer } from 'node:http'
import { createReadStream, mkdirSync, readFileSync } from 'node:fs'
import { stat, writeFile, unlink } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { createGzip } from 'node:zlib'
import { WebSocketServer } from 'ws'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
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
const VENDOR = {
  '/vendor/three/': 'node_modules/three/',
  '/vendor/ez-tree/': 'node_modules/@dgreenheck/ez-tree/build/',
  '/vendor/maplibre/': 'node_modules/maplibre-gl/dist/',
  '/vendor/exifr/': 'node_modules/exifr/dist/',
  '/vendor/hanken/': 'node_modules/@fontsource-variable/hanken-grotesk/files/',
  '/vendor/dseg/': 'node_modules/dseg/fonts/DSEG7-Classic/',
}
const MAX_UPLOAD = 60 * 1024 * 1024
// Pages carry one inline script, the import map. Allow exactly that text and nothing else.
const INLINE = [
  ...readFileSync(join(root, 'public/index.html'), 'utf8').matchAll(/<script type="importmap">([\s\S]*?)<\/script>/g),
]
  .map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`)
  .join(' ')
const KINDS = ['outside', 'inside', 'words']

class Problem extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

// Trust the bytes, not the file name or the declared type.
export function sniff(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: '.jpg', type: 'image' }
  if (b.length > 12 && b.toString('latin1', 4, 8) === 'ftyp')
    return { ext: b.toString('latin1', 8, 12) === 'qt  ' ? '.mov' : '.mp4', type: 'video' }
  if (b.length > 4 && b.readUInt32BE(0) === 0x1a45dfa3) return { ext: '.webm', type: 'video' }
  return null
}

export function createApp({ dataDir = join(root, 'data') } = {}) {
  const mediaDir = join(dataDir, 'media')
  mkdirSync(mediaDir, { recursive: true })
  const db = new DatabaseSync(join(dataDir, 'rewind.db'))
  db.exec(`CREATE TABLE IF NOT EXISTS memories (
    id TEXT PRIMARY KEY, campus TEXT NOT NULL, place_id TEXT NOT NULL, place_name TEXT NOT NULL,
    lng REAL, lat REAL, year INTEGER NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL,
    author TEXT NOT NULL, media TEXT, media_type TEXT, token_hash TEXT NOT NULL, created_at TEXT NOT NULL
  ); CREATE INDEX IF NOT EXISTS by_campus ON memories (campus, year);
  CREATE TABLE IF NOT EXISTS trails (id INTEGER PRIMARY KEY, campus TEXT NOT NULL, points TEXT NOT NULL, created_at TEXT NOT NULL);`)
  if (
    !db
      .prepare('PRAGMA table_info(memories)')
      .all()
      .some(c => c.name === 'facing')
  )
    db.exec('ALTER TABLE memories ADD COLUMN facing REAL')

  const sources = JSON.parse(readFileSync(join(root, 'campuses/sources.json'), 'utf8'))
  const campuses = Object.entries(sources).map(([id, s]) => ({ id, name: s.name, short: s.short }))
  const places = Object.fromEntries(
    campuses.map(({ id }) => {
      const file = JSON.parse(readFileSync(join(root, `public/campuses/${id}.json`), 'utf8'))
      return [id, new Map(file.buildings.features.map(f => [f.properties.id, f.properties]))]
    }),
  )
  const hash = t => createHash('sha256').update(t).digest('hex')
  const COLUMNS =
    'id, campus, place_id AS placeId, place_name AS placeName, lng, lat, facing, year, kind, body, author, media, media_type AS mediaType, created_at AS createdAt'

  async function add(req) {
    if (Number(req.headers['content-length'] || 0) > MAX_UPLOAD)
      throw new Problem(413, 'That file is over 60 MB. Trim the clip and try again.')
    const chunks = []
    let size = 0
    for await (const c of req) {
      size += c.length
      if (size > MAX_UPLOAD) throw new Problem(413, 'That file is over 60 MB. Trim the clip and try again.')
      chunks.push(c)
    }
    let form
    try {
      form = await new Response(Buffer.concat(chunks), {
        headers: { 'content-type': req.headers['content-type'] || '' },
      }).formData()
    } catch {
      throw new Problem(400, 'The form did not arrive in one piece. Try again.')
    }
    const text = (key, max) =>
      String(form.get(key) ?? '')
        .trim()
        .slice(0, max)

    const campus = text('campus', 20)
    if (!Object.hasOwn(places, campus)) throw new Problem(400, 'Unknown campus.')
    const kind = text('kind', 10)
    if (!KINDS.includes(kind)) throw new Problem(400, 'Choose outside, inside or words.')
    const year = Number(text('year', 4))
    if (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear())
      throw new Problem(400, 'Enter a year from 1900 to today.')
    if (form.get('permission') !== 'yes') throw new Problem(400, 'Confirm that you can share this.')

    let placeId = text('placeId', 60),
      placeName,
      lng = null,
      lat = null,
      facing = null
    const spot = () => {
      const x = Number(text('lng', 24) || NaN),
        y = Number(text('lat', 24) || NaN),
        f = Number(text('facing', 24) || NaN)
      if (Math.abs(x) <= 180 && Math.abs(y) <= 85) {
        lng = x
        lat = y
        facing = Number.isFinite(f) ? f : null
        return true
      }
    }
    if (placeId && !placeId.startsWith('pin-')) {
      const place = places[campus].get(placeId)
      if (!place) throw new Problem(400, 'That place is not on the map.')
      if (place.home) throw new Problem(400, 'Private homes are not open for memories.')
      placeName = place.name
      spot() // where on the building it hangs, if they chose
    } else if (placeId) {
      const pin = db
        .prepare('SELECT place_name, lng, lat, facing FROM memories WHERE campus = ? AND place_id = ? LIMIT 1')
        .get(campus, placeId)
      if (!pin) throw new Problem(400, 'That pin is no longer on the map.')
      placeName = pin.place_name
      lng = pin.lng
      lat = pin.lat
      facing = pin.facing
    } else {
      placeName = text('placeName', 80)
      if (!placeName) throw new Problem(400, 'Name the place.')
      if (!spot()) throw new Problem(400, 'Click the map to show where it was.')
      placeId = 'pin-' + randomUUID()
    }

    const body = text('body', 600)
    const file = form.get('file')
    let media = null,
      mediaType = null
    if (file && typeof file === 'object' && file.size) {
      const bytes = Buffer.from(await file.arrayBuffer())
      const found = sniff(bytes)
      if (!found) throw new Problem(415, 'Use a photo, or an MP4, MOV or WebM clip.')
      media = randomUUID() + found.ext
      mediaType = found.type
      await writeFile(join(mediaDir, media), bytes)
    }
    if (kind === 'words' && !body) throw new Problem(400, 'Write the memory first.')
    if (kind !== 'words' && !media) throw new Problem(400, 'Add a photo or clip.')

    const id = randomUUID(),
      token = randomBytes(24).toString('base64url')
    db.prepare(
      `INSERT INTO memories (id, campus, place_id, place_name, lng, lat, facing, year, kind, body, author, media, media_type, token_hash, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(
      id,
      campus,
      placeId,
      placeName,
      lng,
      lat,
      facing,
      year,
      kind,
      body,
      text('author', 60),
      media,
      mediaType,
      hash(token),
      new Date().toISOString(),
    )
    const memory = db.prepare(`SELECT ${COLUMNS} FROM memories WHERE id = ?`).get(id)
    live.tell(campus, { t: 'memory', memory })
    return { memory, token }
  }

  async function remove(id, token) {
    const row = db.prepare('SELECT media, token_hash FROM memories WHERE id = ?').get(id)
    if (!row) throw new Problem(404, 'That memory is already gone.')
    if (hash(token) !== row.token_hash) throw new Problem(403, 'Only the person who added this can remove it.')
    db.prepare('DELETE FROM memories WHERE id = ?').run(id)
    if (row.media) await unlink(join(mediaDir, row.media)).catch(() => {})
  }

  async function sendFile(req, res, base, name) {
    const path = normalize(join(base, name))
    if (!path.startsWith(normalize(base + sep))) throw new Problem(404, 'Not found')
    const info = await stat(path).catch(() => null)
    if (!info?.isFile()) throw new Problem(404, 'Not found')
    const headers = {
      'content-type': TYPES[extname(path)] ?? 'application/octet-stream',
      'accept-ranges': 'bytes',
      'cache-control': 'no-cache',
    }
    // Browsers ask for video in ranges, and Safari will not play without them.
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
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
    // Campus files and libraries are text, and shrink to about a quarter.
    if (
      status === 200 &&
      info.size > 4096 &&
      ['.json', '.js', '.mjs', '.css'].includes(extname(path)) &&
      /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')
    ) {
      res.writeHead(200, { ...headers, 'content-encoding': 'gzip', vary: 'accept-encoding' })
      if (req.method === 'HEAD') return res.end()
      createReadStream(path)
        .on('error', () => res.destroy())
        .pipe(createGzip({ level: 5 }))
        .pipe(res)
      return
    }
    headers['content-length'] = info.size ? end - start + 1 : 0
    res.writeHead(status, headers)
    if (req.method === 'HEAD' || !info.size) {
      res.end()
      return
    }
    createReadStream(path, { start, end })
      .on('error', () => res.destroy())
      .pipe(res)
  }

  const server = createServer(async (req, res) => {
    res.setHeader('x-content-type-options', 'nosniff')
    res.setHeader('referrer-policy', 'same-origin')
    res.setHeader(
      'content-security-policy',
      `default-src 'self'; script-src 'self' ${INLINE}; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; connect-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-src https://embed.reddit.com; frame-ancestors 'self'`,
    )
    const json = (status, value) =>
      res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value))
    try {
      const url = new URL(req.url, 'http://localhost')
      const path = decodeURIComponent(url.pathname)
      if (path === '/api/campuses' && req.method === 'GET') return json(200, campuses)
      if (path === '/api/memories' && req.method === 'GET')
        return json(
          200,
          db
            .prepare(`SELECT ${COLUMNS} FROM memories WHERE campus = ? ORDER BY year, created_at`)
            .all(url.searchParams.get('campus') ?? ''),
        )
      if (path === '/api/memories' && req.method === 'POST') return json(201, await add(req))
      if (path === '/api/trails' && req.method === 'GET')
        return json(
          200,
          db
            .prepare('SELECT points, created_at AS createdAt FROM trails WHERE campus = ? ORDER BY id DESC LIMIT 12')
            .all(url.searchParams.get('campus') ?? '')
            .map(t => ({ ...t, points: JSON.parse(t.points) })),
        )
      const one = /^\/api\/memories\/([\w-]+)$/.exec(path)
      if (one && req.method === 'DELETE') {
        await remove(one[1], String(req.headers['x-memory-token'] ?? ''))
        return json(200, { ok: true })
      }
      if (!['GET', 'HEAD'].includes(req.method)) throw new Problem(405, 'Not allowed')
      if (path.startsWith('/media/')) return await sendFile(req, res, mediaDir, path.slice(7))
      for (const [prefix, dir] of Object.entries(VENDOR))
        if (path.startsWith(prefix)) return await sendFile(req, res, join(root, dir), path.slice(prefix.length))
      return await sendFile(req, res, join(root, 'public'), path === '/' ? 'index.html' : path)
    } catch (error) {
      if (res.headersSent) return res.destroy()
      if (!(error instanceof Problem) && !(error instanceof URIError)) console.error(error)
      json(error.status ?? 500, {
        error: error instanceof Problem ? error.message : 'Something went wrong. Try again.',
      })
    }
  })
  const live = goLive(server, { campuses: places, db })
  server.on('close', () => {
    live.stop()
    db.close()
  })
  return server
}

// Who is walking around right now. Positions are passed on, never tied to a name on disk.
function goLive(server, { campuses, db }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 })
  const people = new Map()
  let nextId = 1
  server.on('upgrade', (req, socket, head) => {
    // Only pages from this same site may connect.
    let same = false
    try {
      same = new URL(req.headers.origin).host === req.headers.host
    } catch {}
    if (req.url !== '/live' || !same) return socket.destroy()
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws))
  })
  const send = (ws, m) => {
    if (ws.readyState === 1 && ws.bufferedAmount < 65536) ws.send(JSON.stringify(m))
  }
  const tell = (campus, m, except) => {
    for (const p of people.values()) if (p.campus === campus && p.id !== except) send(p.ws, m)
  }
  const near = v => Number.isFinite(v) && Math.abs(v) < 5000
  wss.on('connection', ws => {
    let me = null
    ws.alive = true
    ws.on('pong', () => {
      ws.alive = true
    })
    ws.on('error', () => {})
    ws.on('message', raw => {
      let m
      try {
        m = JSON.parse(raw)
      } catch {
        return
      }
      if (m?.t === 'hi' && !me && Object.hasOwn(campuses, m.campus)) {
        me = {
          id: nextId++,
          ws,
          campus: m.campus,
          name: String(m.name ?? '')
            .trim()
            .slice(0, 24),
          look: Math.abs(Number(m.look) | 0) % 100000,
          at: null,
          act: '',
          trail: [],
          said: 0,
          did: 0,
        }
        const who = p => ({ t: 'who', id: p.id, name: p.name, look: p.look })
        for (const p of people.values()) if (p.campus === me.campus) send(ws, who(p))
        people.set(me.id, me)
        tell(me.campus, who(me), me.id)
      } else if (me && m?.t === 'at' && [m.x, m.y, m.z, m.r].every(near)) {
        me.at = [m.x, m.y, m.z, m.r].map(v => Math.round(v * 100) / 100)
        me.act = typeof m.a === 'string' && /^[a-z-]{1,16}$/.test(m.a) ? m.a : ''
      }
      // Something you did that others should see, like a push: a short name, up to six numbers, and maybe who it was aimed at.
      else if (
        me &&
        m?.t === 'do' &&
        typeof m.k === 'string' &&
        /^[a-z-]{1,16}$/.test(m.k) &&
        Date.now() - me.did > 100
      ) {
        me.did = Date.now()
        tell(
          me.campus,
          {
            t: 'do',
            id: me.id,
            k: m.k,
            n: (Array.isArray(m.n) ? m.n : [])
              .slice(0, 6)
              .map(Number)
              .map(v => (near(v) ? v : 0)),
            to: Number.isInteger(m.to) ? m.to : 0,
          },
          me.id,
        )
      } else if (me && m?.t === 'say' && Date.now() - me.said > 800) {
        const text = String(m.text ?? '')
          .trim()
          .slice(0, 140)
        if (text) {
          me.said = Date.now()
          tell(me.campus, { t: 'say', id: me.id, text }, me.id)
        }
      }
    })
    ws.on('close', () => {
      if (!me) return
      people.delete(me.id)
      tell(me.campus, { t: 'bye', id: me.id })
      // A real walk leaves a trace for the next person. No name is kept.
      const far = me.trail.reduce((s, p, i, a) => {
        const d = i ? Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) : 0
        return s + (d < 12 ? d : 0)
      }, 0)
      if (far > 40 && db.isOpen) {
        db.prepare('INSERT INTO trails (campus, points, created_at) VALUES (?,?,?)').run(
          me.campus,
          JSON.stringify(me.trail),
          new Date().toISOString(),
        )
        db.prepare(
          'DELETE FROM trails WHERE campus = ? AND id NOT IN (SELECT id FROM trails WHERE campus = ? ORDER BY id DESC LIMIT 60)',
        ).run(me.campus, me.campus)
      }
    })
  })
  const pulse = setInterval(() => {
    for (const campus of Object.keys(campuses)) {
      const here = [...people.values()].filter(p => p.campus === campus && p.at)
      for (const p of here) {
        const others = here.filter(o => o !== p).map(o => [o.id, ...o.at, ...(o.act ? [o.act] : [])])
        if (others.length) send(p.ws, { t: 'all', people: others })
      }
    }
  }, 100)
  const breadcrumbs = setInterval(() => {
    for (const p of people.values())
      if (p.at && p.trail.length < 600) {
        const last = p.trail.at(-1)
        // Standing still is not worth replaying.
        if (!last || Math.hypot(last[0] - p.at[0], last[1] - p.at[2]) > 0.4) p.trail.push([p.at[0], p.at[2]])
      }
  }, 1000)
  const check = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) ws.terminate()
      else {
        ws.alive = false
        ws.ping()
      }
    }
  }, 20000)
  return {
    tell,
    stop() {
      for (const t of [pulse, breadcrumbs, check]) clearInterval(t)
      for (const ws of wss.clients) ws.terminate()
      wss.close()
    },
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = Number(process.env.PORT || 4173)
  // Local only until there is a review queue. See README, "Before you share it".
  createApp(process.env.DATA_DIR ? { dataDir: process.env.DATA_DIR } : {}).listen(port, '127.0.0.1', () =>
    console.log(`UBC Rewind is at http://localhost:${port}`),
  )
}
