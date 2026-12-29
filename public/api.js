import { CAMPUSES, MAX_UPLOAD } from './lib.js'
import { viewOf } from './walk/screen/record-data.js'

// The game runs in one of three ways:
//   its own server sent this page (npm start)     players and what they leave are both on that server
//   plain files, with a game server elsewhere     players are on that server. What you leave stays in this browser
//   plain files alone                             players host lobbies themselves, if MEET is set
// scripts/build-site.mjs writes the tags that say which.
const tag = name => globalThis.document?.querySelector(`meta[name="${name}"]`)?.content ?? ''
export const SOLO = Boolean(tag('rewind-solo')) // what you leave is saved in this browser, and only you see it

// The game server, as wss://name.example, or '' if there is none or it does not answer. Asked once, before anything else
// starts, so the game is one thing or the other from the first moment and never changes halfway.
const PATIENCE = 2500 // ms
// A friend is hosting this lobby in their own browser. The server has never heard of it.
const byFriend = (meet, hash) => Boolean(meet) && /\/~b-/.test(hash)
export async function pick({ server, meet, hash = '', ask = fetch }) {
  if (!server || byFriend(meet, hash)) return ''
  const there = await ask(`${server.replace(/^ws/, 'http')}/api/health`, { signal: AbortSignal.timeout(PATIENCE) })
    .then(r => r.ok)
    .catch(() => false)
  // With no other way to play together, keep trying the server.
  return there || !meet ? server : ''
}
const page = globalThis.location
export const SERVER = SOLO
  ? await pick({ server: tag('rewind-server'), meet: tag('rewind-meet'), hash: page.hash })
  : page
    ? `${page.protocol === 'https:' ? 'wss' : 'ws'}://${page.host}`
    : ''
// There is a game server, but this page was opened for a friend's own lobby and never asked it. Loading again without the
// invite does.
export const PASSED = SOLO && Boolean(tag('rewind-server')) && byFriend(tag('rewind-meet'), page.hash)
// Where browsers are introduced to each other, so players can host lobbies themselves. Empty if there is no such place, or
// if there is a server to do it better.
export const MEET = SOLO && !SERVER ? tag('rewind-meet') : ''
export const ALONE = SOLO && !MEET && !SERVER // no way to play with anyone
export const mediaUrl = m => m.src ?? `/media/${m.media}`

let opened
const store = () =>
  (opened ??= new Promise((done, fail) => {
    const r = indexedDB.open('ubc-rewind', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('memories', { keyPath: 'id' })
    r.onsuccess = () => done(r.result)
    r.onerror = () => {
      opened = null
      fail(r.error)
    }
  }))
// Waits until it is safely on disk. A full disk is only noticed at the end, after the request itself has worked.
const run = async (mode, act) => {
  const tx = (await store()).transaction('memories', mode),
    r = act(tx.objectStore('memories'))
  return new Promise((done, fail) => {
    tx.oncomplete = () => done(r.result)
    tx.onerror = tx.onabort = () => fail(tx.error ?? r.error)
  })
}
const answer = (body, status = 200) => ({ ok: status < 400, status, json: async () => body })
const urls = new Map()
const show = ({ blob, ...m }) => {
  if (blob && !urls.has(m.id)) urls.set(m.id, URL.createObjectURL(blob))
  return blob ? { ...m, src: urls.get(m.id) } : m
}

// Turns the form into the same shape the server would answer with, or says what is missing.
export function readForm(data, places, old = [], now = new Date()) {
  const text = (k, max) =>
      String(data.get(k) ?? '')
        .trim()
        .slice(0, max),
    num = k => {
      const v = text(k, 24)
      return v && Number.isFinite(Number(v)) ? Number(v) : null
    }
  const file = data.get('file'),
    blob = file && typeof file === 'object' && file.size ? file : null,
    kind = text('kind', 10),
    body = text('body', 600),
    year = Number(text('year', 4))
  if (!Number.isInteger(year) || year < 1900 || year > now.getFullYear())
    return { error: 'Enter a year from 1900 to today.' }
  if (kind === 'words' ? !body : !blob)
    return { error: kind === 'words' ? 'Write the memory first.' : 'Add a photo or clip.' }
  if (blob && (blob.size > MAX_UPLOAD || !/^(image|video)\//.test(blob.type)))
    return { error: 'Use a photo or clip under 60 MB.' }
  let placeId = text('placeId', 60),
    placeName,
    lng = num('lng'),
    lat = num('lat'),
    facing = num('facing')
  const pin = placeId.startsWith('pin-') && old.find(m => m.placeId === placeId)
  if (pin) ({ placeName, lng, lat, facing } = pin)
  else if (placeId) {
    const place = places.get(placeId)
    if (!place) return { error: 'That place is not on the map.' }
    if (place.home) return { error: 'Private homes are not open for memories.' }
    placeName = place.name
  } else {
    placeName = text('placeName', 80)
    if (!placeName || lng === null || lat === null)
      return { error: placeName ? 'Click the map to show where it was.' : 'Name the place.' }
    placeId = `pin-${crypto.randomUUID()}`
  }
  const id = crypto.randomUUID()
  return {
    memory: {
      id,
      campus: text('campus', 20),
      placeId,
      placeName,
      lng,
      lat,
      facing,
      year,
      kind,
      view: viewOf(kind, text('view', 10)),
      body,
      author: text('author', 60),
      media: blob ? id : null,
      mediaType: blob ? blob.type.split('/')[0] : null,
      createdAt: now.toISOString(),
      ...(blob && { blob }),
    },
  }
}

async function solo(path, { method = 'GET', body } = {}) {
  const url = new URL(path, 'http://x'),
    campus = url.searchParams.get('campus')
  if (url.pathname === '/api/campuses') return answer(CAMPUSES)
  if (url.pathname === '/api/trails') return answer([])
  // Private windows can refuse storage. The walk should still open.
  const all = await run('readonly', s => s.getAll()).catch(() => [])
  if (method === 'GET')
    return answer(
      all
        .filter(m => m.campus === campus)
        .sort((a, b) => a.year - b.year || a.createdAt.localeCompare(b.createdAt))
        .map(show),
    )
  if (method === 'DELETE') {
    const id = url.pathname.split('/').pop()
    await run('readwrite', s => s.delete(id))
    URL.revokeObjectURL(urls.get(id))
    urls.delete(id)
    return answer({ ok: true })
  }
  const file = await (await fetch(`/campuses/${/^[a-z]+$/.exec(body.get('campus'))?.[0]}.json`)).json(),
    got = readForm(body, new Map(file.buildings.features.map(f => [f.properties.id, f.properties])), all)
  if (got.error) return answer(got, 400)
  try {
    await run('readwrite', s => s.put(got.memory))
  } catch {
    return answer({ error: 'This browser would not save it. It may be a private window, or out of space.' }, 507)
  }
  return answer({ memory: show(got.memory), token: 'mine' }, 201)
}
export const api = (path, options) => {
  if (!SOLO) return fetch(path, options)
  if (path.startsWith('/api/lobbies')) return fetch(SERVER.replace(/^ws/, 'http') + path, options)
  return solo(path, options)
}
// What a player wrote in the suggestions box, for the game server. Sent as plain text, or a browser on another address would
// first ask the server whether it may.
export const suggest = sent =>
  fetch(`${SERVER.replace(/^ws/, 'http')}/api/suggestions`, {
    method: 'POST',
    body: JSON.stringify(sent),
    signal: AbortSignal.timeout(10e3),
  })
