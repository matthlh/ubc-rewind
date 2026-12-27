// Who is walking around right now. Positions are passed on, never tied to a name on disk.
import { WebSocketServer } from 'ws'
import { Lobbies } from './lobbies.mjs'
import { Props, SHARED } from './props.mjs'
import { WHY } from './reports.mjs'
import { clean, isClean, line as text } from './words.mjs'
import { cleanWear } from './public/walk/costumes.js'

const PULSE = 100 // ms between rounds of positions
// How often you hear about someone who moved, by how far away they are: [metres, pulses]. Past the last, every 2 s.
const PACE = [
  [70, 1],
  [200, 4],
]
const FAR = 20
const MOST = 48 // people in one message. In a bigger crowd, the longest waiting go first
const CROWD = 600 // connections at once
const PER_LINE = 200 // connections at once from one network address. A whole residence can share one
// Messages from one person: so many a second, and so many at once after a bad connection. The walk sends about 10 a
// second. Past that they are ignored, and someone who keeps flooding is cut off.
const TALK = { rate: 40, burst: 120, flood: -600 }
const CHAT = { gap: 800, most: 6, within: 12e3, same: 3 } // one line per gap, most of them within that long, and no repeating
const HELLO = 10000 // ms to say hi after connecting
const STEP = 1000 // ms between the points of a trail
const EARSHOT = 90 // metres. Voice is never set up between people further apart than this
const LINES = 60 // chat lines a lobby remembers, for reports
const REMEMBER = 10 * 60e3 // ms chat lines, and people who left, can still be reported
const BIG = 2048 // bytes in a message, except when setting up voice

const near = v => Number.isFinite(v) && Math.abs(v) < 5000
const word = v => typeof v === 'string' && /^[a-z-]{1,16}$/.test(v)
const name = v => {
  const n = text(v, 24)
  return isClean(n) ? n : ''
}
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

// safety: a Safety from reports.mjs. voice: from relay.mjs, or null for no voice.
// header: where a proxy in front puts the visitor's address, such as x-forwarded-for. Leave it out if there is none.
export function goLive(server, { campuses, safety, voice = null, onWalk = () => {}, ...options }) {
  const { crowd = CROWD, perLine = PER_LINE, hello = HELLO, step = STEP, header, seats, fill, chat = CHAT } = options
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 })
  const people = new Map(),
    props = new Props(),
    lobbies = new Lobbies({ key: safety.key, seats, fill, now: safety.now }),
    lines = new Map() // how many connections each network address has
  let nextId = 1,
    pulse = 0

  // The last address in the header is the one our own proxy wrote. Anything before it came from the visitor.
  const addressOf = req =>
    (header &&
      String(req.headers[header] ?? '')
        .split(',')
        .at(-1)
        .trim()) ||
    req.socket.remoteAddress ||
    ''
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {})
    // Only pages from this same site may connect.
    let same = false
    try {
      same = new URL(req.headers.origin).host === req.headers.host
    } catch {}
    if (req.url !== '/live' || !same || wss.clients.size >= crowd) return socket.destroy()
    const address = addressOf(req)
    if ((lines.get(address) ?? 0) >= perLine) return socket.destroy()
    wss.handleUpgrade(req, socket, head, ws => {
      lines.set(address, (lines.get(address) ?? 0) + 1)
      ws.on('close', () => {
        const left = lines.get(address) - 1
        if (left) lines.set(address, left)
        else lines.delete(address)
      })
      wss.emit('connection', ws, address)
    })
  })

  // False if the line is too backed up to take more, so the caller can try again later.
  const post = (ws, line) => {
    if (ws.readyState !== 1 || ws.bufferedAmount > 65536) return false
    ws.send(line)
    return true
  }
  const send = (p, m) => post(p.ws, JSON.stringify(m))
  // Everyone in a lobby. from: leave them out, and anyone who blocked them or whom they blocked. to: only these.
  function share(lobby, m, from, to = () => true) {
    const line = JSON.stringify(m)
    for (const p of lobby.people.values()) if (p !== from && !(from && p.hidden.has(from.id)) && to(p)) post(p.ws, line)
  }
  // Everyone on a campus, whatever lobby they are in: something was left there for good.
  const tell = (campus, m) => {
    const line = JSON.stringify(m)
    for (const p of people.values()) if (p.lobby.campus === campus) post(p.ws, line)
  }
  const who = p => ({
    t: 'who',
    id: p.id,
    name: p.name,
    look: p.look,
    ...(p.wear && { wear: p.wear }),
    ...(p.voice && { voice: true }),
  })
  const rules = lobby => share(lobby, { t: 'rules', ...lobby.rules() })
  // Who you have muted here, and everyone you have blocked, here or not.
  function shuts(me) {
    const mutes = [...me.lobby.people.values()].filter(p => me.mutes.has(p.uid)).map(p => p.id),
      blocks = safety
        .shuts(me.uid)
        .filter(s => s.kind === 'block')
        .map(s => ({ ref: s.id, name: s.name }))
    if (mutes.length || blocks.length || me.told) send(me, { t: 'shut', mutes, blocks })
    me.told = mutes.length + blocks.length > 0
  }
  function refuse(ws, m) {
    post(ws, JSON.stringify({ t: 'no', ...m }))
    ws.close(4000, m.why)
  }

  function enter(ws, m, address) {
    const own = safety.meet(m.pass, address),
      make = m.make === true,
      room = typeof m.room === 'string' ? m.room : '',
      until = make || room.startsWith('h-') ? 0 : safety.out(own)
    if (until) return void refuse(ws, { why: 'removed', until, pass: own.pass })
    const got = lobbies.find(m.campus, { make, room }, own)
    if (got.no) return void refuse(ws, { why: got.no, pass: own.pass })
    const { lobby } = got
    const me = {
      id: nextId++,
      ws,
      ...own,
      lobby,
      invited: got.invited,
      since: Date.now(),
      name: name(m.name),
      look: Number.isFinite(m.look) ? Math.abs(m.look | 0) % 100000 : 0,
      wear: cleanWear(m.wear),
      x: 0,
      z: 0,
      row: null, // what others are sent: [id, x, y, z, turn, pose?] as text
      moved: 0, // the pulse that row last changed in
      heard: new Map(), // id of someone else: the pulse I was last sent their row in
      hidden: new Set(), // id of everyone here I blocked, or who blocked me. We do not exist for each other
      mutes: new Set(),
      blocks: new Set(),
      trail: [],
      said: [], // when, for the last few lines
      last: '', // the last line, and how often in a row
      times: 0,
      did: 0,
      voice: false,
      talking: false,
      toggled: 0,
      talked: 0,
      wore: 0,
    }
    for (const s of safety.shuts(me.uid)) (s.kind === 'block' ? me.blocks : me.mutes).add(s.whom)
    lobbies.enter(lobby, me)
    people.set(me.id, me)
    send(me, {
      t: 'room',
      id: me.id,
      name: me.name,
      pass: me.pass,
      room: lobby.code,
      open: lobby.open,
      seats: lobby.seats,
      voice: voice && (voice.hidden ? 'relay' : 'direct'),
      ...(got.moved && { moved: true }),
      ...lobby.rules(),
    })
    for (const p of lobby.people.values())
      if (p !== me) {
        if (p.blocks.has(me.uid) || me.blocks.has(p.uid)) hide(me, p)
        else send(me, who(p))
      }
    share(lobby, who(me), me)
    if (!lobby.open) rules(lobby)
    shuts(me)
    for (const p of lobby.people.values()) if (p !== me && p.mutes.has(me.uid)) shuts(p)
    for (const m of props.enter(lobby, me)) send(me, m)
    return me
  }
  const hide = (a, b) => {
    a.hidden.add(b.id)
    b.hidden.add(a.id)
  }
  // Puts two people out of each other's sight, or back into it.
  function part(a, b) {
    if (a.hidden.has(b.id)) return
    hide(a, b)
    for (const [p, o] of [
      [a, b],
      [b, a],
    ]) {
      p.heard.delete(o.id)
      send(p, { t: 'bye', id: o.id })
    }
  }
  function rejoin(a, b) {
    if (!a.hidden.has(b.id) || a.blocks.has(b.uid) || b.blocks.has(a.uid)) return
    a.hidden.delete(b.id)
    b.hidden.delete(a.id)
    send(a, who(b))
    send(b, who(a))
  }
  const all = (lobby, uid) => [...lobby.people.values()].filter(p => p.uid === uid)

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
      // What it changes in this lobby, if it is something everyone shares: whether to pass it on, and who else to tell what.
      const { pass, back = [], all: everyone = [] } = props.act(me.lobby, me, m.k, n),
        said = { t: 'do', id: me.id, k: m.k, n, to: Number.isInteger(m.to) ? m.to : 0 }
      // Even people who blocked each other share one ball and one E, so they hear where those went.
      if (pass) SHARED.has(m.k) ? share(me.lobby, said, null, p => p !== me) : share(me.lobby, said, me)
      for (const b of back) send(me, b)
      for (const a of everyone) share(me.lobby, a)
    },
    // A change of costume, for everyone already here. People who arrive later hear it in who.
    wear(me, m) {
      const wear = cleanWear(m.wear)
      if (wear === me.wear || Date.now() - me.wore <= 300) return
      Object.assign(me, { wear, wore: Date.now() })
      share(me.lobby, { t: 'wear', id: me.id, wear }, me)
    },
    say(me, m) {
      const words = clean(text(m.text, 140)),
        now = Date.now(),
        { lobby } = me
      if (!words) return
      if (lobby.hushed.has(me.uid)) return void send(me, { t: 'unsaid', why: 'hushed' })
      me.said = me.said.filter(t => now - t < chat.within)
      const again = words.toLowerCase() === me.last ? me.times + 1 : 1
      if (now - (me.said.at(-1) ?? 0) <= chat.gap || me.said.length >= chat.most || again > chat.same)
        return void send(me, { t: 'unsaid', why: 'slow' })
      me.said.push(now)
      me.last = words.toLowerCase()
      me.times = again
      lobby.lines = (lobby.lines ?? []).slice(1 - LINES)
      lobby.lines.push({ at: now, uid: me.uid, id: me.id, name: me.name, text: words })
      share(lobby, { t: 'say', id: me.id, text: words }, me, p => !p.mutes.has(me.uid))
    },

    /* ---------- For yourself ---------- */
    mute: (me, m) => shut(me, m, 'mute'),
    block: (me, m) => shut(me, { to: m.to }, 'block'),
    // Someone from your list of blocked people, who may not be here now.
    unblock(me, m) {
      const uid = Number.isInteger(m.ref) && safety.openOne(me.uid, m.ref)
      if (!uid) return
      for (const mine of of(me.uid)) {
        mine.blocks.delete(uid)
        for (const p of all(mine.lobby, uid)) rejoin(mine, p)
        shuts(mine)
      }
    },
    report(me, m) {
      const { lobby } = me,
        now = Date.now(),
        them = lobby.people.get(m.to) ?? lobby.gone?.get(m.to),
        say = r => send(me, { t: 'told', id: m.to, ...r })
      if (!Number.isInteger(m.to) || !them || !WHY.includes(m.why)) return void say({ no: 'gone' })
      const heard = (lobby.lines ?? []).filter(l => now - l.at < REMEMBER),
        got = safety.report({
          by: me,
          about: them,
          why: m.why,
          words: text(m.words, 300),
          lines: heard.slice(-30).map(l => ({ at: l.at, name: l.name, text: l.text, them: l.uid === them.uid })),
          lobby: lobby.open ? 'public' : 'private',
          size: lobby.size,
          counts: lobby.open && Boolean(me.row) && now - me.since >= safety.rules.stay,
          // Everyone who came by invite counts as one, so a group of friends cannot vote someone out.
          group: me.invited ? lobby.code : '',
        })
      say(got.no ? { no: got.no } : { ok: true })
      if (got.until) sendOut(them.uid, got.until)
    },

    /* ---------- For the host of a private lobby ---------- */
    lock: (me, m) => lobbies.lock(me.lobby, me, m.on) && rules(me.lobby),
    hush(me, m) {
      if (!lobbies.hush(me.lobby, me, m.to, m.on)) return
      const { uid } = me.lobby.people.get(m.to)
      if (m.on) for (const p of all(me.lobby, uid)) says.talk(p, { on: false })
      rules(me.lobby)
    },
    host: (me, m) => lobbies.handOver(me.lobby, me, m.to) && rules(me.lobby),
    kick(me, m) {
      const p = lobbies.kick(me.lobby, me, m.to)
      if (!p) return
      for (const q of p.uid === me.uid ? [p] : all(me.lobby, p.uid)) {
        refuse(q.ws, { why: 'kicked' })
        leave(q)
      }
    },

    /* ---------- Voice. The sound goes between browsers. Only the messages that connect them come through here ---------- */
    async voice(me, m) {
      const on = m.on === true
      if (!voice || on === me.voice || (on && Date.now() - me.toggled < 1000)) return
      me.voice = on
      me.talking = false
      me.toggled = Date.now()
      share(me.lobby, { t: 'voice', id: me.id, on }, me)
      if (!on) return
      try {
        send(me, { t: 'ice', ...(await voice()) })
      } catch (error) {
        console.error('Voice settings did not load', error)
        send(me, { t: 'ice', failed: true })
      }
    },
    talk(me, m) {
      const on = m.on === true
      // Said again every so often while they talk, for people who have just come close.
      if (!me.voice || (!on && !me.talking) || (on && Date.now() - me.talked < (me.talking ? 1000 : 100))) return
      if (on && me.lobby.hushed.has(me.uid)) return void send(me, { t: 'unsaid', why: 'hushed' })
      me.talking = on
      me.talked = Date.now()
      share(me.lobby, { t: 'talk', id: me.id, on }, me, p => !on || (gap(p, me) < EARSHOT && !p.mutes.has(me.uid)))
    },
    rtc(me, m) {
      const p = me.lobby.people.get(m.to)
      if (!p || p === me || !me.voice || !p.voice || !['offer', 'answer', 'ice', 'want', 'bye'].includes(m.k)) return
      if (me.hidden.has(p.id) || me.mutes.has(p.uid) || p.mutes.has(me.uid)) return
      if (!me.row || !p.row || gap(me, p) > EARSHOT) return
      const s = typeof m.s === 'string' ? m.s.slice(0, 7000) : ''
      send(p, { t: 'rtc', from: me.id, k: m.k, s })
    },
  }
  const of = uid => [...people.values()].filter(p => p.uid === uid)
  function shut(me, m, kind) {
    const them = me.lobby.people.get(m.to)
    if (!them || them === me || me.hidden.has(them.id)) return
    const on = m.on !== false
    if (on) safety.shut(me.uid, them.uid, kind, them.name)
    else safety.open(me.uid, them.uid)
    for (const mine of of(me.uid)) {
      mine.mutes.delete(them.uid)
      if (on) (kind === 'block' ? mine.blocks : mine.mutes).add(them.uid)
      if (on && kind === 'block') for (const p of all(mine.lobby, them.uid)) if (p !== mine) part(mine, p)
      shuts(mine)
    }
  }
  // Out of every public lobby they are in. Private ones are up to their host.
  function sendOut(uid, until) {
    for (const p of of(uid))
      if (p.lobby.open) {
        refuse(p.ws, { why: 'removed', until })
        leave(p)
      }
  }
  function leave(me) {
    if (!people.delete(me.id)) return
    const { lobby } = me,
      now = Date.now(),
      changed = lobbies.leave(lobby, me)
    share(lobby, { t: 'bye', id: me.id }, me)
    for (const p of lobby.people.values()) {
      p.heard.delete(me.id)
      p.hidden.delete(me.id)
    }
    // Someone who says something awful and leaves can still be reported.
    lobby.gone ??= new Map()
    for (const [id, g] of lobby.gone) if (now - g.at > REMEMBER || lobby.gone.size > 100) lobby.gone.delete(id)
    lobby.gone.set(me.id, { uid: me.uid, net: me.net, name: me.name, at: now })
    for (const m of props.leave(lobby, me)) share(lobby, m)
    if (changed) rules(lobby)
    onWalk(lobby.campus, me.trail)
  }

  wss.on('connection', (ws, address) => {
    let me = null,
      done = false,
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
      if (left < 0 || done) return
      let m
      try {
        m = JSON.parse(raw)
      } catch {
        return
      }
      if (typeof m?.t !== 'string' || (raw.length > BIG && m.t !== 'rtc')) return
      if (me) {
        if (people.has(me.id) && Object.hasOwn(says, m.t)) says[m.t](me, m)
      } else if (m.t === 'hi' && typeof m.campus === 'string' && Object.hasOwn(campuses, m.campus)) {
        clearTimeout(late)
        me = enter(ws, m, address)
        done = !me
      }
    })
    ws.on('close', () => {
      clearTimeout(late)
      if (me) leave(me)
    })
  })

  // Send each person only who has moved since they last heard, and hear less often about people far away.
  function round() {
    for (const lobby of lobbies.all.values()) {
      const here = [...lobby.people.values()].filter(p => p.row)
      for (const me of here) {
        let due = []
        for (const o of here) {
          if (o === me) continue
          const heard = me.heard.get(o.id) ?? -Infinity
          if (o.moved <= heard || me.hidden.has(o.id)) continue
          const d = gap(o, me),
            wait = PACE.find(([reach]) => d < reach)?.[1] ?? FAR
          if (pulse - heard >= wait) due.push({ o, late: (pulse - heard) / wait })
        }
        if (!due.length) continue
        if (due.length > MOST) due = due.sort((a, b) => b.late - a.late || 0).slice(0, MOST)
        if (post(me.ws, `{"t":"all","people":[${due.map(({ o }) => o.row).join()}]}`))
          for (const { o } of due) me.heard.set(o.id, pulse)
      }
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
    sendOut,
    lobbies: campus => lobbies.list(campus),
    get size() {
      return people.size
    },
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
