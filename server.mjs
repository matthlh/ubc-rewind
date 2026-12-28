// UBC Rewind server: serves the map, stores memories in SQLite and media on disk.
import { createServer } from 'node:http'
import { createReadStream, mkdirSync, readFileSync } from 'node:fs'
import { readFile, stat, unlink, writeFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, randomUUID, createHash, timingSafeEqual } from 'node:crypto'
import { pipeline } from 'node:stream'
import { promisify } from 'node:util'
import { gzip } from 'node:zlib'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { goLive, welcome } from './live.mjs'
import { MAX_UPLOAD } from './public/lib.js'
import { voiceSettings } from './relay.mjs'
import { Safety } from './reports.mjs'
import { lightTrees, rules, TREES, VENDOR } from './site.mjs'

const root = fileURLToPath(new URL('.', import.meta.url))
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
const TEXT = ['.html', '.js', '.mjs', '.css', '.json', '.svg']
const TOO_BIG = 'That file is over 60 MB. Trim the clip and try again.'
const TOO_BUSY = 'A lot of people are adding things right now. Try again in a minute.'
const MAX_ARRIVING = 240 * 1024 * 1024 // for all uploads at once, since each is held in memory until it is checked
const MAX_PACKED = 48 * 1024 * 1024 // bytes of compressed files kept ready in memory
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
  if (b.length > 12 && b.toString('latin1', 4, 8) === 'ftyp') {
    const brand = b.toString('latin1', 8, 12)
    // iPhone photos start the same way as MP4 clips, and would never play.
    if (/^(hei|hev|avi[fs]|mif1|msf1)/.test(brand)) return null
    return { ext: brand === 'qt  ' ? '.mov' : '.mp4', type: 'video' }
  }
  if (b.length > 4 && b.readUInt32BE(0) === 0x1a45dfa3) return { ext: '.webm', type: 'video' }
  return null
}

function locate(asked) {
  try {
    const url = new URL(asked, 'http://localhost')
    return { path: decodeURIComponent(url.pathname), query: url.searchParams }
  } catch {
    throw new Problem(400, 'That address does not make sense.')
  }
}

// The whole of an upload. Past the limit the rest is read and dropped, so the browser stays to hear why.
function receive(req, take, most = MAX_UPLOAD) {
  if (Number(req.headers['content-length'] || 0) > most) throw new Problem(413, TOO_BIG)
  return new Promise((done, fail) => {
    let chunks = [],
      size = 0
    const refuse = problem => {
      chunks = null
      fail(problem)
    }
    req.on('data', c => {
      if (!chunks) return
      size += c.length
      if (size > most) return refuse(new Problem(413, TOO_BIG))
      if (!take(c.length)) return refuse(new Problem(503, TOO_BUSY))
      chunks.push(c)
    })
    req.on('end', () => chunks && done(Buffer.concat(chunks)))
    req.on('error', () => fail(new Problem(400, 'The form did not arrive in one piece. Try again.')))
  })
}

// players: settings for live.mjs, such as crowd, the most connections at once.
// secret: what opens the reports. Without one of 16 letters or more, nobody can read them over the web.
// posts: false stops people leaving photos and notes, so strangers can be let in before there is a review queue.
export function createApp({
  dataDir = join(root, 'data'),
  players = {},
  secret = '',
  voice = voiceSettings({}),
  posts = true,
  safety: limits = {},
} = {}) {
  const mediaDir = join(dataDir, 'media')
  mkdirSync(mediaDir, { recursive: true })
  const db = new DatabaseSync(join(dataDir, 'rewind.db'))
  db.exec(`CREATE TABLE IF NOT EXISTS memories (
    id TEXT PRIMARY KEY, campus TEXT NOT NULL, place_id TEXT NOT NULL, place_name TEXT NOT NULL,
    lng REAL, lat REAL, year INTEGER NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL,
    author TEXT NOT NULL, media TEXT, media_type TEXT, token_hash TEXT NOT NULL, created_at TEXT NOT NULL
  ); DROP INDEX IF EXISTS by_campus;
  CREATE INDEX IF NOT EXISTS by_time ON memories (campus, year, created_at);
  CREATE INDEX IF NOT EXISTS by_place ON memories (campus, place_id);
  CREATE TABLE IF NOT EXISTS trails (id INTEGER PRIMARY KEY, campus TEXT NOT NULL, points TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS trails_by_campus ON trails (campus, id);`)
  if (
    !db
      .prepare('PRAGMA table_info(memories)')
      .all()
      .some(c => c.name === 'facing')
  )
    db.exec('ALTER TABLE memories ADD COLUMN facing REAL')

  const safety = new Safety(db, limits)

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

  const sql = {
    list: db.prepare(`SELECT ${COLUMNS} FROM memories WHERE campus = ? ORDER BY year, created_at`),
    one: db.prepare(`SELECT ${COLUMNS} FROM memories WHERE id = ?`),
    pin: db.prepare('SELECT place_name, lng, lat, facing FROM memories WHERE campus = ? AND place_id = ? LIMIT 1'),
    owner: db.prepare('SELECT campus, media, token_hash FROM memories WHERE id = ?'),
    add: db.prepare(
      `INSERT INTO memories (id, campus, place_id, place_name, lng, lat, facing, year, kind, body, author, media, media_type, token_hash, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ),
    remove: db.prepare('DELETE FROM memories WHERE id = ?'),
    trails: db.prepare('SELECT points, created_at AS createdAt FROM trails WHERE campus = ? ORDER BY id DESC LIMIT 12'),
    walked: db.prepare('INSERT INTO trails (campus, points, created_at) VALUES (?,?,?)'),
    forget: db.prepare(
      'DELETE FROM trails WHERE campus = ?1 AND id <= (SELECT id FROM trails WHERE campus = ?1 ORDER BY id DESC LIMIT 1 OFFSET 60)',
    ),
  }
  // Everyone who opens the walk asks for the same list, so keep the answer until it changes.
  const lists = new Map()
  function memories(campus) {
    if (!Object.hasOwn(places, campus)) return Buffer.from('[]')
    if (!lists.has(campus)) lists.set(campus, Buffer.from(JSON.stringify(sql.list.all(campus))))
    return lists.get(campus)
  }
  // A real walk leaves a trace for the next person. No name is kept.
  function keepWalk(campus, trail) {
    const far = trail.reduce((s, p, i, a) => {
      const d = i ? Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) : 0
      return s + (d < 12 ? d : 0)
    }, 0)
    if (far <= 40 || !db.isOpen) return
    sql.walked.run(campus, JSON.stringify(trail), new Date().toISOString())
    sql.forget.run(campus)
  }

  /* ---------- Reports, for whoever runs the site ---------- */
  function mayRead(req) {
    if (secret.length < 16) throw new Problem(404, 'Not found')
    const sent = Buffer.from(hash(String(req.headers.authorization ?? '').replace(/^Bearer /, '')))
    if (!timingSafeEqual(sent, Buffer.from(hash(secret)))) throw new Problem(401, 'That is not the secret.')
  }
  async function judge(req, id) {
    let asked
    try {
      asked = JSON.parse(await receive(req, () => true, 1000))
    } catch {}
    if (!['done', 'remove', 'lift', 'unfair'].includes(asked?.act)) throw new Problem(400, 'Say what to do.')
    const got = safety.judge(id, asked.act, asked.hours)
    if (!got) throw new Problem(404, 'That report is gone.')
    if (got.until) live.sendOut(got.uid, got.until)
  }

  let arriving = 0
  async function add(req) {
    if (!posts) throw new Problem(403, 'Leaving things here is switched off for now.')
    // A page on another site could otherwise post here from a visitor's browser.
    const { origin, host } = req.headers
    if (origin && (!URL.canParse(origin) || new URL(origin).host !== host)) throw new Problem(403, 'Not allowed')
    let mine = 0
    const take = n => {
      if (arriving + n > MAX_ARRIVING) return false
      arriving += n
      mine += n
      return true
    }
    try {
      return await save(req, await receive(req, take))
    } finally {
      arriving -= mine
    }
  }
  async function save(req, sent) {
    let form
    try {
      form = await new Response(sent, {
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
      const pin = sql.pin.get(campus, placeId)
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
    const bytes = file && typeof file === 'object' && file.size ? Buffer.from(await file.arrayBuffer()) : null
    const found = bytes && sniff(bytes)
    if (bytes && !found) throw new Problem(415, 'Use a photo, or an MP4, MOV or WebM clip.')
    if (kind === 'words' && !body) throw new Problem(400, 'Write the memory first.')
    if (kind !== 'words' && !bytes) throw new Problem(400, 'Add a photo or clip.')

    const id = randomUUID(),
      token = randomBytes(24).toString('base64url'),
      media = found && randomUUID() + found.ext
    if (media) await writeFile(join(mediaDir, media), bytes)
    try {
      sql.add.run(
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
        found && found.type,
        hash(token),
        new Date().toISOString(),
      )
    } catch (error) {
      if (media) await unlink(join(mediaDir, media)).catch(() => {})
      throw error
    }
    lists.delete(campus)
    const memory = sql.one.get(id)
    live.tell(campus, { t: 'memory', memory })
    return { memory, token }
  }

  async function remove(id, token) {
    const row = sql.owner.get(id)
    if (!row) throw new Problem(404, 'That memory is already gone.')
    if (hash(token) !== row.token_hash) throw new Problem(403, 'Only the person who added this can remove it.')
    sql.remove.run(id)
    lists.delete(row.campus)
    if (row.media) await unlink(join(mediaDir, row.media)).catch(() => {})
  }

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
      body: readFile(path).then(b => squeeze(path.endsWith(TREES) ? lightTrees(b.toString()) : b, { level: 6 })),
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
    const info = await stat(path).catch(() => null)
    if (!info?.isFile()) throw new Problem(404, 'Not found')
    const ext = extname(path),
      zip = TEXT.includes(ext) && info.size > 1024 && !req.headers.range && takesGzip(req),
      tag = `${info.size.toString(36)}-${Math.round(info.mtimeMs).toString(36)}`
    const headers = {
      'content-type': TYPES[ext] ?? 'application/octet-stream',
      'accept-ranges': 'bytes',
      // Check for a newer copy every time, which costs a few bytes. Uploads never change: a new one gets a new name.
      'cache-control': base === mediaDir ? 'private, max-age=31536000, immutable' : 'no-cache',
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
    pipeline(createReadStream(path, { start, end }), res, () => {})
  }

  const policy = `${rules(readFileSync(join(root, 'public/index.html'), 'utf8'))}; frame-ancestors 'self'`
  const server = createServer(async (req, res) => {
    res.setHeader('x-content-type-options', 'nosniff')
    res.setHeader('referrer-policy', 'same-origin')
    res.setHeader('cross-origin-resource-policy', 'same-origin')
    res.setHeader('content-security-policy', policy)
    const json = (status, value) =>
      res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value))
    try {
      const { path, query } = locate(req.url)
      // The two things a page on another of our sites asks for. See SITES in docs/HOSTING.md.
      if (['/api/lobbies', '/api/health'].includes(path)) {
        res.setHeader('vary', 'origin')
        if (welcome(req, players.sites)) res.setHeader('access-control-allow-origin', req.headers.origin)
      }
      if (path === '/api/campuses' && req.method === 'GET') return json(200, campuses)
      if (path === '/api/memories' && req.method === 'GET')
        return await sendJson(req, res, memories(query.get('campus') ?? ''))
      if (path === '/api/memories' && req.method === 'POST') return json(201, await add(req))
      if (path === '/api/trails' && req.method === 'GET') {
        // The points are already JSON. No need to read them only to write them again.
        const rows = sql.trails.all(query.get('campus') ?? '')
        const body = rows.map(t => `{"createdAt":"${t.createdAt}","points":${t.points}}`)
        return await sendJson(req, res, Buffer.from(`[${body}]`))
      }
      if (path === '/api/lobbies' && req.method === 'GET') return json(200, live.lobbies(query.get('campus') ?? ''))
      if (path === '/api/health' && req.method === 'GET') return json(200, { ok: true, people: live.size })
      const report = /^\/api\/reports(?:\/(\d{1,12}))?$/.exec(path)
      if (report) {
        res.setHeader('cache-control', 'no-store')
        mayRead(req)
        if (!report[1] && req.method === 'GET') return json(200, safety.list(query.get('all') === 'yes'))
        if (report[1] && req.method === 'POST') {
          await judge(req, Number(report[1]))
          return json(200, { ok: true })
        }
      }
      const one = /^\/api\/memories\/([\w-]+)$/.exec(path)
      if (one && req.method === 'DELETE') {
        await remove(one[1], String(req.headers['x-memory-token'] ?? ''))
        return json(200, { ok: true })
      }
      if (!['GET', 'HEAD'].includes(req.method)) throw new Problem(405, 'Not allowed')
      if (path.startsWith('/media/')) return await sendFile(req, res, mediaDir, path.slice(7))
      const [, name, rest] = /^\/vendor\/([^/]+)\/(.+)$/.exec(path) ?? []
      if (Object.hasOwn(VENDOR, name)) return await sendFile(req, res, join(root, VENDOR[name]), rest)
      return await sendFile(req, res, join(root, 'public'), path === '/' ? 'index.html' : path)
    } catch (error) {
      if (res.headersSent) return res.destroy()
      if (error instanceof Problem) return json(error.status, { error: error.message })
      console.error(error)
      json(500, { error: 'Something went wrong. Try again.' })
    }
  })
  const live = goLive(server, { ...players, campuses: places, safety, voice, onWalk: keepWalk })
  const daily = setInterval(() => safety.tidy(), 24 * 3600e3)
  daily.unref()
  server.once('close', () => {
    live.stop()
    clearInterval(daily)
    db.close()
  })
  // Open connections would keep close() waiting for ever, so let everyone go first.
  let stopping
  server.stop = () =>
    (stopping ??= new Promise(done => {
      live.stop()
      server.close(done)
      server.closeAllConnections()
    }))
  return server
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  // Every setting is explained in docs/HOSTING.md.
  const { env } = process,
    port = Number(env.PORT || 4173),
    host = env.HOST || '127.0.0.1' // only this computer, unless told otherwise
  const app = createApp({
    ...(env.DATA_DIR && { dataDir: env.DATA_DIR }),
    secret: env.ADMIN_SECRET ?? '',
    posts: env.POSTS !== 'off',
    voice: voiceSettings(env),
    players: {
      ...(env.MAX_PLAYERS && { crowd: Number(env.MAX_PLAYERS) }),
      ...(env.MAX_PER_ADDRESS && { perLine: Number(env.MAX_PER_ADDRESS) }),
      ...(env.SITES && { sites: env.SITES }),
      ...(env.ADDRESS_HEADER && { header: env.ADDRESS_HEADER.toLowerCase() }),
    },
  })
  app.listen(port, host, () => console.log(`UBC Rewind is at http://localhost:${port}`))
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, async () => {
      await app.stop()
      process.exit()
    })
}
