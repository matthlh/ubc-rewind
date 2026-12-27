// Who is walking around right now. Positions are passed on, never tied to a name on disk.
import { WebSocketServer } from 'ws'
import { Props } from './props.mjs'

const PULSE = 100 // ms between rounds of positions
// How often you hear about someone who moved, by how far away they are: [metres, pulses]. Past the last, every 2 s.
const PACE = [
  [70, 1],
  [200, 4],
]
const FAR = 20
const MOST = 48 // people in one message. In a bigger crowd, the longest waiting go first
const CROWD = 400 // connections at once
// Messages from one person: so many a second, and so many at once after a bad connection. The walk sends about 10 a
// second. Past that they are ignored, and someone who keeps flooding is cut off.
const TALK = { rate: 40, burst: 120, flood: -600 }
const HELLO = 10000 // ms to say hi after connecting
const STEP = 1000 // ms between the points of a trail

const near = v => Number.isFinite(v) && Math.abs(v) < 5000
const word = v => typeof v === 'string' && /^[a-z-]{1,16}$/.test(v)
const text = (v, most) => (typeof v === 'string' ? v.trim().slice(0, most) : '')

export function goLive(server, { campuses, onWalk = () => {}, crowd = CROWD, hello = HELLO, step = STEP }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 })
  const people = new Map(),
    props = new Props()
  let nextId = 1,
    pulse = 0

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {})
    // Only pages from this same site may connect.
    let same = false
    try {
      same = new URL(req.headers.origin).host === req.headers.host
    } catch {}
    if (req.url !== '/live' || !same || wss.clients.size >= crowd) return socket.destroy()
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws))
  })

  // False if the line is too backed up to take more, so the caller can try again later.
  const post = (ws, line) => {
    if (ws.readyState !== 1 || ws.bufferedAmount > 65536) return false
    ws.send(line)
    return true
  }
  const tell = (campus, m, except) => {
    const line = JSON.stringify(m)
    for (const p of people.values()) if (p.campus === campus && p.id !== except) post(p.ws, line)
  }
  const who = p => JSON.stringify({ t: 'who', id: p.id, name: p.name, look: p.look })

  function enter(ws, m) {
    const me = {
      id: nextId++,
      ws,
      campus: m.campus,
      name: text(m.name, 24),
      look: Number.isFinite(m.look) ? Math.abs(m.look | 0) % 100000 : 0,
      x: 0,
      z: 0,
      row: null, // what others are sent: [id, x, y, z, turn, pose?] as text
      moved: 0, // the pulse that row last changed in
      heard: new Map(), // id of someone else: the pulse I was last sent their row in
      trail: [],
      said: 0,
      did: 0,
    }
    for (const p of people.values()) if (p.campus === me.campus) post(ws, who(p))
    people.set(me.id, me)
    const line = who(me)
    for (const p of people.values()) if (p.campus === me.campus && p !== me) post(p.ws, line)
    for (const m of props.enter(me.campus, me)) post(ws, JSON.stringify(m))
    return me
  }
  const says = {
    at(me, m) {
      if (![m.x, m.y, m.z, m.r].every(near)) return
      const at = [m.x, m.y, m.z, m.r].map(v => Math.round(v * 100) / 100),
        row = JSON.stringify([me.id, ...at, ...(word(m.a) ? [m.a] : [])])
      if (row === me.row) return
      Object.assign(me, { x: at[0], z: at[2], row, moved: pulse })
    },
    // Something you did that others should see, like a push: a short name, up to six numbers, and maybe who it was aimed at.
    do(me, m) {
      const now = Date.now()
      if (!word(m.k) || now <= me.did) return
      me.did = Math.max(me.did, now - 300) + 100 // ten a second, or three at once when a slow line catches up
      const n = (Array.isArray(m.n) ? m.n : []).slice(0, 6).map(v => (near(v) ? v : 0))
      const { pass, back = [], all = [] } = props.act(me.campus, me, m.k, n)
      if (pass) tell(me.campus, { t: 'do', id: me.id, k: m.k, n, to: Number.isInteger(m.to) ? m.to : 0 }, me.id)
      for (const b of back) post(me.ws, JSON.stringify(b))
      for (const a of all) tell(me.campus, a)
    },
    say(me, m) {
      const line = text(m.text, 140)
      if (!line || Date.now() - me.said <= 800) return
      me.said = Date.now()
      tell(me.campus, { t: 'say', id: me.id, text: line }, me.id)
    },
  }
  function leave(me) {
    if (!people.delete(me.id)) return
    for (const p of people.values()) p.heard.delete(me.id)
    tell(me.campus, { t: 'bye', id: me.id })
    for (const m of props.leave(me.campus, me)) tell(me.campus, m)
    onWalk(me.campus, me.trail)
  }

  wss.on('connection', ws => {
    let me = null,
      left = TALK.burst,
      last = Date.now()
    ws.alive = true
    const late = setTimeout(() => ws.terminate(), hello)
    ws.on('pong', () => {
      ws.alive = true
    })
    ws.on('error', () => {})
    ws.on('message', raw => {
      const now = Date.now()
      left = Math.min(TALK.burst, left + ((now - last) / 1000) * TALK.rate) - 1
      last = now
      if (left < TALK.flood) return ws.terminate()
      if (left < 0) return
      let m
      try {
        m = JSON.parse(raw)
      } catch {
        return
      }
      if (typeof m?.t !== 'string') return
      if (me) {
        if (Object.hasOwn(says, m.t)) says[m.t](me, m)
      } else if (m.t === 'hi' && typeof m.campus === 'string' && Object.hasOwn(campuses, m.campus)) {
        clearTimeout(late)
        me = enter(ws, m)
      }
    })
    ws.on('close', () => {
      clearTimeout(late)
      if (me) leave(me)
    })
  })

  // Send each person only who has moved since they last heard, and hear less often about people far away.
  function round() {
    const crowds = Map.groupBy(
      [...people.values()].filter(p => p.row),
      p => p.campus,
    )
    for (const here of crowds.values())
      for (const me of here) {
        let due = []
        for (const o of here) {
          if (o === me) continue
          const heard = me.heard.get(o.id) ?? -Infinity
          if (o.moved <= heard) continue
          const d = Math.hypot(o.x - me.x, o.z - me.z),
            wait = PACE.find(([reach]) => d < reach)?.[1] ?? FAR
          if (pulse - heard >= wait) due.push({ o, late: (pulse - heard) / wait })
        }
        if (!due.length) continue
        if (due.length > MOST) due = due.sort((a, b) => b.late - a.late || 0).slice(0, MOST)
        if (post(me.ws, `{"t":"all","people":[${due.map(({ o }) => o.row).join()}]}`))
          for (const { o } of due) me.heard.set(o.id, pulse)
      }
    pulse++
  }
  function breadcrumbs() {
    for (const p of people.values())
      if (p.row && p.trail.length < 600) {
        const last = p.trail.at(-1)
        // Standing still is not worth replaying.
        if (!last || Math.hypot(last[0] - p.x, last[1] - p.z) > 0.4) p.trail.push([p.x, p.z])
      }
  }
  function check() {
    for (const ws of wss.clients) {
      if (!ws.alive) ws.terminate()
      else {
        ws.alive = false
        ws.ping()
      }
    }
  }
  const timers = [setInterval(round, PULSE), setInterval(breadcrumbs, step), setInterval(check, 20000)]
  let stopped = false
  return {
    tell,
    stop() {
      if (stopped) return
      stopped = true
      timers.forEach(clearInterval)
      // Keep the walks of everyone still here, while there is somewhere to put them.
      for (const p of [...people.values()]) leave(p)
      for (const ws of wss.clients) ws.terminate()
      wss.close()
    },
  }
}
