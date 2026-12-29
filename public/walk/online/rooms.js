// Who is walking around right now, and what each of them may do and hear. The server runs this, and so does the browser
// of someone who hosts a lobby, so the rules are the same in both. It does not know how messages travel: live.mjs brings
// them over WebSockets, and direct.js straight from other browsers.
import { cleanWear } from '../people/costumes.js'
import { cleanChosen } from '../people/look-logic.js'
import { Ping } from './ping.js'
import { SHARED } from './props.js'
import { clean, isClean, line as text } from './words.js'
import { apart as gap } from '../engine/maths.js'
import { timeNow } from '../crowd/clock-logic.js'

export const PULSE = 100 // ms between rounds of positions
export const WHY = ['harassment', 'hate', 'sexual', 'spam', 'voice', 'other'] // what someone can be reported for
// How often you hear about someone who moved, by how far away they are: [metres, pulses]. Past the last, every 2 s.
const PACE = [
  [70, 1],
  [200, 4],
]
const FAR = 20
const MOST = 48 // people in one message. In a bigger crowd, the longest waiting go first
// Messages from one person: so many a second, and so many at once after a bad connection. The walk sends about 10 a
// second. Past that they are ignored, and someone who keeps flooding is cut off.
const TALK = { rate: 40, burst: 120, flood: -600 }
const CHAT = { gap: 800, most: 6, within: 12e3, same: 3 } // one line per gap, most of them within that long, and no repeating
const HELLO = 10000 // ms to say hi after connecting
const PROVE = 3000 // ms an older line has to show it is still there, once the same person comes in again
const EARSHOT = 90 // metres. Voice is never set up between people further apart than this
const LINES = 60 // chat lines a lobby remembers, for reports
const REMEMBER = 10 * 60e3 // ms chat lines, and people who left, can still be reported
const BIG = 2048 // bytes in a message, except when setting up voice

const near = v => Number.isFinite(v) && Math.abs(v) < 5000
const word = v => typeof v === 'string' && /^[a-z-]{1,16}$/.test(v)
const cleanLook = v => (Number.isFinite(v) ? Math.abs(v | 0) % 100000 : 0)
const name = v => {
  const n = text(v, 24)
  return isClean(n) ? n : ''
}

// lobbies: a Lobbies. safety: a Safety from reports.mjs, or a Keeper from keeper.js. props: a Props.
// voice: an async function that gives { servers, hidden }, or null for no voice. With voice.friends, only private lobbies have it.
// only: the code of the one lobby there is, when a browser hosts it. Whatever lobby people ask for, they get that one.
export function makeRooms({
  campuses,
  lobbies,
  safety,
  props,
  voice = null,
  only = '',
  onWalk = () => {},
  ...options
}) {
  const { hello = HELLO, chat = CHAT } = options
  const people = new Map()
  let nextId = 1,
    pulse = 0

  // False if the line is too backed up to take more, so the caller can try again later.
  const post = (ws, line) => {
    if (ws.readyState !== 1 || ws.bufferedAmount > 65536) return false
    ws.send(line)
    return true
  }
  const send = (p, message) => post(p.ws, JSON.stringify(message))
  // Everyone in a lobby. from: leave them out, and anyone who blocked them or whom they blocked. to: only these.
  function share(lobby, message, from, to = () => true) {
    const line = JSON.stringify(message)
    for (const p of lobby.people.values()) if (p !== from && !(from && p.hidden.has(from.id)) && to(p)) post(p.ws, line)
  }
  // Everyone on a campus, whatever lobby they are in: something was left there for good.
  const tell = (campus, message) => {
    const line = JSON.stringify(message)
    for (const p of people.values()) if (p.lobby.campus === campus) post(p.ws, line)
  }
  const who = p => ({
    t: 'who',
    id: p.id,
    name: p.name,
    look: p.look,
    ...(p.chosen && { chosen: p.chosen }),
    ...(p.wear && { wear: p.wear }),
    ...(p.voice && { voice: true }),
  })
  const rules = lobby => share(lobby, { t: 'rules', now: timeNow(), ...lobby.rules() })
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
  function refuse(ws, message) {
    post(ws, JSON.stringify({ t: 'no', ...message }))
    ws.close(4000, message.why)
  }

  function enter(ws, message, address) {
    const own = safety.meet(message.pass, address),
      make = !only && message.make === true,
      room = only || (typeof message.room === 'string' ? message.room : ''),
      until = make || room.startsWith('h-') ? 0 : safety.out(own)
    if (until) return void refuse(ws, { why: 'removed', until, pass: own.pass })
    const got = lobbies.find(message.campus, { make, room }, own)
    if (got.no) return void refuse(ws, { why: got.no, pass: own.pass })
    const { lobby } = got
    const me = {
      id: nextId++,
      ws,
      ...own,
      lobby,
      invited: got.invited,
      since: Date.now(),
      name: name(message.name),
      look: cleanLook(message.look),
      chosen: cleanChosen(message.chosen), // the parts of it they chose themselves
      wear: cleanWear(message.wear),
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
      looked: 0,
      ping: new Ping(),
      asked: 0,
      alive: 0, // when anything last came from them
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
      voice: voiceIn(lobby) && (voice.hidden ? 'relay' : 'direct'),
      ...(got.moved && { moved: true }),
      now: timeNow(), // so everyone here has the same time, however wrong their own clock is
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
    for (const message of props.enter(lobby, me)) send(me, message)
    for (const p of all(lobby, me.uid)) if (p !== me) prove(p)
    return me
  }
  // Someone is here twice. It may be a second window, which answers. If their connection dropped, the old line never will,
  // and everyone would see a frozen copy of them until it was noticed.
  function prove(p) {
    if (!p.ws.probe) return
    const asked = performance.now()
    if (p.ws.readyState === 1) p.ws.probe(0)
    const late = setTimeout(() => people.has(p.id) && p.alive < asked && p.ws.terminate(), PROVE)
    late.unref?.() // so it never keeps the server from stopping
  }
  const voiceIn = lobby => (voice?.friends && lobby.open ? null : voice)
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
    at(me, message) {
      if (![message.x, message.y, message.z, message.r].every(near)) return
      const at = [message.x, message.y, message.z, message.r].map(v => Math.round(v * 100) / 100),
        row = JSON.stringify([me.id, ...at, ...(word(message.a) ? [message.a] : [])])
      if (row === me.row) return
      Object.assign(me, { x: at[0], z: at[2], row, moved: pulse })
    },
    // Something you did that others should see, like a push: a short name, up to six numbers, and maybe who it was aimed at.
    do(me, message) {
      const now = Date.now()
      if (!word(message.k) || now <= me.did) return
      me.did = Math.max(me.did, now - 300) + 100 // ten a second, or three at once when a slow line catches up
      const n = (Array.isArray(message.n) ? message.n : []).slice(0, 6).map(v => (near(v) ? v : 0))
      // What it changes in this lobby, if it is something everyone shares: whether to pass it on, and who else to tell what.
      const { pass, back = [], all: everyone = [] } = props.act(me.lobby, me, message.k, n),
        said = { t: 'do', id: me.id, k: message.k, n, to: Number.isInteger(message.to) ? message.to : 0 }
      // Even people who blocked each other share one ball and one E, so they hear where those went.
      if (pass) SHARED.has(message.k) ? share(me.lobby, said, null, p => p !== me) : share(me.lobby, said, me)
      for (const b of back) send(me, b)
      for (const a of everyone) share(me.lobby, a)
    },
    // A change of costume, for everyone already here. People who arrive later hear it in who.
    wear(me, message) {
      const wear = cleanWear(message.wear)
      if (wear === me.wear || Date.now() - me.wore <= 300) return
      Object.assign(me, { wear, wore: Date.now() })
      share(me.lobby, { t: 'wear', id: me.id, wear }, me)
    },
    // Other looks, from the wardrobe. A game from before choices only sends the number, and then that is all of it.
    look(me, message) {
      const look = cleanLook(message.look),
        chosen = cleanChosen(message.chosen)
      if ((look === me.look && chosen === me.chosen) || Date.now() - me.looked <= 300) return
      Object.assign(me, { look, chosen, looked: Date.now() })
      share(me.lobby, { t: 'look', id: me.id, look, ...(chosen && { chosen }) }, me)
    },
    say(me, message) {
      const words = clean(text(message.text, 140)),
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

    /* ---------- How good everyone's connection is ---------- */
    // The answer to a question from round, where the line can't answer by itself.
    pong: (me, message) => me.ping.back(message.n, performance.now()),
    // Told only to someone who is looking at the list, so nobody else pays for it.
    pings(me) {
      if (Date.now() - me.asked < 900) return
      me.asked = Date.now()
      const known = [...me.lobby.people.values()].filter(p => p.ping.ms !== null && !me.hidden.has(p.id))
      send(me, { t: 'pings', of: known.map(p => [p.id, p.ping.ms]) })
    },

    /* ---------- For yourself ---------- */
    mute: (me, message) => shut(me, message, 'mute'),
    block: (me, message) => shut(me, { to: message.to }, 'block'),
    // Someone from your list of blocked people, who may not be here now.
    unblock(me, message) {
      const uid = Number.isInteger(message.ref) && safety.openOne(me.uid, message.ref)
      if (!uid) return
      for (const mine of of(me.uid)) {
        mine.blocks.delete(uid)
        for (const p of all(mine.lobby, uid)) rejoin(mine, p)
        shuts(mine)
      }
    },
    report(me, message) {
      const { lobby } = me,
        now = Date.now(),
        them = lobby.people.get(message.to) ?? lobby.gone?.get(message.to),
        say = r => send(me, { t: 'told', id: message.to, ...r })
      if (!Number.isInteger(message.to) || !them || !WHY.includes(message.why)) return void say({ no: 'gone' })
      const heard = (lobby.lines ?? []).filter(l => now - l.at < REMEMBER),
        got = safety.report({
          by: me,
          about: them,
          why: message.why,
          words: text(message.words, 300),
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
    lock: (me, message) => lobbies.lock(me.lobby, me, message.on) && rules(me.lobby),
    year: (me, message) => lobbies.rewind(me.lobby, me, message.year) && rules(me.lobby),
    time: (me, message) => lobbies.time(me.lobby, me, message.ahead) && rules(me.lobby),
    hush(me, message) {
      if (!lobbies.hush(me.lobby, me, message.to, message.on)) return
      const { uid } = me.lobby.people.get(message.to)
      if (message.on) for (const p of all(me.lobby, uid)) says.talk(p, { on: false })
      rules(me.lobby)
    },
    host: (me, message) => lobbies.handOver(me.lobby, me, message.to) && rules(me.lobby),
    kick(me, message) {
      const p = lobbies.kick(me.lobby, me, message.to)
      if (!p) return
      for (const q of p.uid === me.uid ? [p] : all(me.lobby, p.uid)) {
        refuse(q.ws, { why: 'kicked' })
        leave(q)
      }
    },

    // The host is going, and nobody takes over. Everyone else first, so there is never a next host to tell.
    close(me) {
      if (me.lobby.open || me.lobby.host !== me.id) return
      for (const p of [...me.lobby.people.values()].filter(p => p !== me)) {
        refuse(p.ws, { why: 'ended' })
        leave(p)
      }
    },

    /* ---------- Voice. The sound goes between browsers. Only the messages that connect them come through here ---------- */
    async voice(me, message) {
      const on = message.on === true
      if (!voiceIn(me.lobby) || on === me.voice || (on && Date.now() - me.toggled < 1000)) return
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
    talk(me, message) {
      const on = message.on === true
      // Said again every so often while they talk, for people who have just come close.
      if (!me.voice || (!on && !me.talking) || (on && Date.now() - me.talked < (me.talking ? 1000 : 100))) return
      if (on && me.lobby.hushed.has(me.uid)) return void send(me, { t: 'unsaid', why: 'hushed' })
      me.talking = on
      me.talked = Date.now()
      share(me.lobby, { t: 'talk', id: me.id, on }, me, p => !on || (gap(p, me) < EARSHOT && !p.mutes.has(me.uid)))
    },
    rtc(me, message) {
      const p = me.lobby.people.get(message.to)
      if (!p || p === me || !me.voice || !p.voice || !['offer', 'answer', 'ice', 'want', 'bye'].includes(message.k))
        return
      if (me.hidden.has(p.id) || me.mutes.has(p.uid) || p.mutes.has(me.uid)) return
      if (!me.row || !p.row || gap(me, p) > EARSHOT) return
      const s = typeof message.s === 'string' ? message.s.slice(0, 7000) : ''
      send(p, { t: 'rtc', from: me.id, k: message.k, s })
    },
  }
  const of = uid => [...people.values()].filter(p => p.uid === uid)
  function shut(me, message, kind) {
    const them = me.lobby.people.get(message.to)
    if (!them || them === me || me.hidden.has(them.id)) return
    const on = message.on !== false
    if (on) safety.shut(me.uid, them.uid, kind, them.name)
    else safety.open(me.uid, them.uid)
    for (const mine of of(me.uid)) {
      mine.mutes.delete(them.uid)
      if (on && kind === 'block') block(mine, them.uid)
      else if (on) mine.mutes.add(them.uid)
      shuts(mine)
    }
  }
  function block(mine, uid) {
    mine.blocks.add(uid)
    for (const p of all(mine.lobby, uid)) if (p !== mine) part(mine, p)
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
    for (const message of props.leave(lobby, me)) share(lobby, message)
    if (changed) rules(lobby)
    onWalk(lobby.campus, me.trail)
  }

  // Someone connected. ws is a WebSocket, or anything with the same readyState, bufferedAmount, send, close and terminate.
  // With probe(n) too, their ping is measured: send n to the other end, and call pong when it comes back.
  // Call hear with each message from them, and gone when the line closes.
  function connect(ws, address) {
    let me = null,
      done = false,
      left = TALK.burst,
      last = Date.now()
    const late = setTimeout(() => ws.terminate(), hello)
    return {
      hear(raw) {
        const now = Date.now()
        left = Math.min(TALK.burst, left + ((now - last) / 1000) * TALK.rate) - 1
        last = now
        if (left < TALK.flood) return ws.terminate()
        if (left < 0 || done) return
        let message
        try {
          message = JSON.parse(raw)
        } catch {
          return
        }
        if (typeof message?.t !== 'string' || (raw.length > BIG && message.t !== 'rtc')) return
        if (me) {
          me.alive = performance.now()
          if (people.has(me.id) && Object.hasOwn(says, message.t)) says[message.t](me, message)
        } else if (
          message.t === 'hi' &&
          typeof message.campus === 'string' &&
          Object.hasOwn(campuses, message.campus)
        ) {
          clearTimeout(late)
          me = enter(ws, message, address)
          done = !me
        }
      },
      pong(n) {
        if (!me) return
        me.alive = performance.now()
        says.pong(me, { n })
      },
      gone() {
        clearTimeout(late)
        if (me) leave(me)
      },
    }
  }

  // Send each person only who has moved since they last heard, and hear less often about people far away.
  function round() {
    const now = performance.now()
    for (const p of people.values()) {
      const n = p.ws.probe && p.ws.readyState === 1 && p.ping.ask(now)
      if (n) p.ws.probe(n)
    }
    for (const lobby of lobbies.all.values()) {
      const here = [...lobby.people.values()].filter(p => p.row)
      for (const me of here) sendMoves(me, here)
    }
    pulse++
  }
  function sendMoves(me, here) {
    let due = []
    for (const o of here) {
      if (o === me) continue
      const heard = me.heard.get(o.id) ?? -Infinity
      if (o.moved <= heard || me.hidden.has(o.id)) continue
      const d = gap(o, me),
        wait = PACE.find(([reach]) => d < reach)?.[1] ?? FAR
      if (pulse - heard >= wait) due.push({ o, late: (pulse - heard) / wait })
    }
    if (!due.length) return
    // Too many for one message: whoever is most overdue goes first.
    if (due.length > MOST) due = due.sort((a, b) => b.late - a.late || 0).slice(0, MOST)
    const sent = post(me.ws, `{"t":"all","people":[${due.map(({ o }) => o.row).join()}]}`)
    if (sent) for (const { o } of due) me.heard.set(o.id, pulse)
  }
  function breadcrumbs() {
    for (const p of people.values())
      if (p.row && p.trail.length < 600) {
        const last = p.trail.at(-1)
        // Standing still is not worth replaying.
        if (!last || Math.hypot(last[0] - p.x, last[1] - p.z) > 0.4) p.trail.push([p.x, p.z])
      }
  }
  return {
    connect,
    round,
    breadcrumbs,
    tell,
    sendOut,
    get size() {
      return people.size
    },
    // Everyone leaves. why: what to tell them, or nothing if they should try to come back.
    empty(why) {
      for (const p of [...people.values()]) {
        if (why) refuse(p.ws, { why })
        leave(p)
      }
    },
  }
}
