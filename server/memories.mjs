// What people leave behind: photos, clips and notes, and the paths they walked. Words go in SQLite, files on disk.
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { viewOf } from '../public/walk/screen/record-data.js'
import { Problem, receive } from './http.mjs'

const MAX_ARRIVING = 240 * 1024 * 1024 // for all uploads at once, since each is held in memory until it is checked
const KINDS = ['outside', 'inside', 'words']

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

// A JPEG without anything that could say where, when or with what it was taken. The game redraws photos before sending them,
// which drops all that, but not everything has to come from the game. Of the notes beside the picture, only what is needed
// to show its colours stays. Everything after its end goes: phones put a second picture there, with notes of its own.
// Null if it does not read as a JPEG.
export function clean(b) {
  const keep = [b.subarray(0, 2)]
  for (let i = 2; i < b.length;) {
    if (b[i] !== 0xff) return null
    const kind = b[i + 1]
    if (kind === 0xff) {
      i++ // padding
      continue
    }
    if (kind === 0xd9) {
      keep.push(b.subarray(i, i + 2))
      break
    }
    if (i + 4 > b.length) return null
    let end = i + 2 + b.readUInt16BE(i + 2)
    if (end < i + 4 || end > b.length) return null
    // The picture itself follows, up to the next mark. FF 00 and the numbered restarts are part of it.
    if (kind === 0xda)
      for (end = b.indexOf(0xff, end); ; end = b.indexOf(0xff, end + 2)) {
        if (end < 0 || end + 1 >= b.length) end = b.length
        else if (b[end + 1] === 0 || (b[end + 1] >= 0xd0 && b[end + 1] <= 0xd7)) continue
        break
      }
    const note = (kind >= 0xe0 && kind <= 0xef) || kind === 0xfe,
      says = name => b.toString('latin1', i + 4, i + 4 + name.length) === name
    if (
      !note ||
      (kind === 0xe0 && says('JFIF\0')) ||
      (kind === 0xe2 && says('ICC_PROFILE\0')) ||
      (kind === 0xee && says('Adobe'))
    )
      keep.push(b.subarray(i, end))
    i = end
  }
  return Buffer.concat(keep)
}

export const hash = t => createHash('sha256').update(t).digest('hex')

// places: every building of each campus, by id. open: false when nobody may add anything.
// onAdd(campus, memory): called for each new one, so people walking there see it at once.
export function makeMemories({ db, places, mediaDir, open, onAdd }) {
  db.exec(`CREATE TABLE IF NOT EXISTS memories (
    id TEXT PRIMARY KEY, campus TEXT NOT NULL, place_id TEXT NOT NULL, place_name TEXT NOT NULL,
    lng REAL, lat REAL, year INTEGER NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL,
    author TEXT NOT NULL, media TEXT, media_type TEXT, token_hash TEXT NOT NULL, created_at TEXT NOT NULL
  ); DROP INDEX IF EXISTS by_campus;
  CREATE INDEX IF NOT EXISTS by_time ON memories (campus, year, created_at);
  CREATE INDEX IF NOT EXISTS by_place ON memories (campus, place_id);
  CREATE TABLE IF NOT EXISTS trails (id INTEGER PRIMARY KEY, campus TEXT NOT NULL, points TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS trails_by_campus ON trails (campus, id);`)
  // Columns that came later. What was left before them has nothing there.
  const columns = db
    .prepare('PRAGMA table_info(memories)')
    .all()
    .map(c => c.name)
  for (const [name, type] of [
    ['facing', 'REAL'],
    ['view', 'TEXT'],
  ])
    if (!columns.includes(name)) db.exec(`ALTER TABLE memories ADD COLUMN ${name} ${type}`)

  const COLUMNS =
    'id, campus, place_id AS placeId, place_name AS placeName, lng, lat, facing, year, kind, view, body, author, media, media_type AS mediaType, created_at AS createdAt'

  const sql = {
    list: db.prepare(`SELECT ${COLUMNS} FROM memories WHERE campus = ? ORDER BY year, created_at`),
    one: db.prepare(`SELECT ${COLUMNS} FROM memories WHERE id = ?`),
    pin: db.prepare('SELECT place_name, lng, lat, facing FROM memories WHERE campus = ? AND place_id = ? LIMIT 1'),
    owner: db.prepare('SELECT campus, media, token_hash FROM memories WHERE id = ?'),
    add: db.prepare(
      `INSERT INTO memories (id, campus, place_id, place_name, lng, lat, facing, year, kind, view, body, author, media, media_type, token_hash, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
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
  function list(campus) {
    if (!Object.hasOwn(places, campus)) return Buffer.from('[]')
    if (!lists.has(campus)) lists.set(campus, Buffer.from(JSON.stringify(sql.list.all(campus))))
    return lists.get(campus)
  }
  // The points are already JSON. No need to read them only to write them again.
  function trails(campus) {
    const rows = sql.trails.all(campus)
    return Buffer.from(`[${rows.map(t => `{"createdAt":"${t.createdAt}","points":${t.points}}`)}]`)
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

  let arriving = 0
  async function add(req) {
    if (!open) throw new Problem(403, 'Leaving things here is switched off for now.')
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
    const raw = file && typeof file === 'object' && file.size ? Buffer.from(await file.arrayBuffer()) : null
    const found = raw && sniff(raw)
    const bytes = found?.type === 'image' ? clean(raw) : raw
    if (raw && (!found || !bytes)) throw new Problem(415, 'Use a photo, or an MP4, MOV or WebM clip.')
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
        viewOf(kind, text('view', 10)),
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
    onAdd(campus, memory)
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

  return { list, trails, keepWalk, add, remove }
}
