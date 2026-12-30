// Emotes for two: a high five, a dap, and rock paper scissors. You pick one from the emote wheel and hold your hand out, and
// someone close joins in with E. On your own, a student does. The rules, and where the hands go, are in pairs-logic.js.
import { keyCap } from '../screen/bindings.js'
import { hash } from '../online/codes.js'
import { clamp, length, lerp, smooth, wrap } from '../engine/maths.js'
import { icon } from './emotes-icons.js'
import {
  ahead,
  ASKS,
  beats,
  before,
  BUMP,
  CHOOSE,
  CLOSE,
  DAP,
  FIVE,
  fits,
  hands,
  honest,
  KINDS,
  meeting,
  momentOf,
  outside,
  OWN_WIND,
  Pair,
  right,
  room,
  RPS,
  salted,
  seal,
  shoulder,
  SIGNS,
  stand,
  TITLES,
  verdict,
  waiting,
} from './pairs-logic.js'

const WALKS = 2.2, // m/s, at most, while stepping into place
  PICKS = ['KeyQ', 'KeyE', 'KeyF'], // rock, paper and scissors, under the hand that isn't on the mouse
  // Poses you may break off for this. Anything else means your hands or feet are busy.
  FREE = new Set(['', 'wave', 'clap', 'cheer', 'point', 'shrug', 'flex', 'dance', 'jacks', 'bow'])

export default function make(game) {
  const { THREE, me, body, camera, others, land, walls, state, phone, calm, el, $ } = game,
    offers = new Map(), // id: { kind, until }, other players with a hand out
    shows = new Map(), // id of whoever asked: { pair, a, b }, two other players at it
    asked = { text: '', d: 0, act: join },
    pull = { text: 'Pull your hand away', d: -1, act: pullAway },
    lower = { text: 'Put your hand down', d: 0, act: () => stop() },
    still = { text: '', d: -1, act() {} },
    line = el('span'),
    seconds = el('span', { ariaHidden: 'true' }), // or a screen reader would read every one of them out
    say = el('p', { className: 'pair-say drawn', role: 'status', hidden: true }, line, seconds),
    signs = SIGNS.map((s, i) => {
      const b = el('button', { type: 'button', tabIndex: -1, onclick: () => pick(i) }, icon(s))
      if (!phone) b.append(keyCap(PICKS[i]))
      b.append(s[0].toUpperCase() + s.slice(1))
      return b
    }),
    row = el('div', { className: 'pair-pick drawn', hidden: true }, ...signs)
  $('hud').append(say, row)

  let asking = null, // { kind, t, wait, again } while your hand is out
    mine = null, // { pair, you: 'a' or 'b', them, ... } while you are in one
    said = 0, // who you said yes to, and when that runs out
    saidFor = 0,
    clock = 0,
    side = 0, // how far the camera has swung round to watch
    sideOf = 1,
    loose = false // you have let go of the walking keys since it began

  /* ---------- Bodies ---------- */
  const you = {
    body,
    name: 'You',
    at: () => me.pos,
    here: () => !body.userData.limp && !game.ride?.kind && (me.act === 'pair' || me.act === ''),
    // Walks for you, around whatever is in the way.
    go(to, dt) {
      const [vx, vz] = towards(me.pos, to)
      me.vx = vx
      me.vz = vz
      game.glide(dt)
      // They stand a little to your right, so in first person you look that way.
      me.yaw += wrap(to.yaw - (me.third ? 0 : 0.2) - me.yaw) * (1 - Math.exp(-dt * 11))
      me.act = 'pair'
    },
    free() {
      if (me.act === 'pair') me.act = ''
      body.userData.pair = null
    },
  }
  const player = id => {
    const p = others.people.get(id)
    return {
      id,
      body: p.body,
      name: p.name || 'They',
      at: () => p.body.position,
      here: () => others.people.get(id) === p,
      // Their own browser walks them there too. This only smooths out what the line does to it.
      go(to) {
        if (!p.to) return
        const at = p.body.position,
          [vx, vz] = towards(at, to),
          x = at.x + vx / 9,
          z = at.z + vz / 9
        p.to = { x, y: p.to.y + land.at(x, z) - land.at(p.to.x, p.to.z), z, r: to.yaw }
        p.body.userData.pose('pair')
      },
      free() {
        p.body.userData.pair = null
        p.body.userData.pose(p.act === 'pair' ? '' : (p.act ?? ''))
      },
    }
  }
  const student = entry => {
    const p = entry.pos
    return {
      body: entry.body,
      student: true,
      name: entry.name,
      at: () => entry.pos,
      here: () => game.crowd.has(entry) && entry.pos === p && !entry.body.userData.limp,
      go(to, dt) {
        ;[p.wx, p.wz] = towards(p, to)
        p.yaw += wrap(to.yaw - p.yaw) * (1 - Math.exp(-dt * 9))
      },
      free() {
        entry.body.userData.pair = null
        if (entry.pos === p) entry.join(false)
      },
    }
  }
  function towards(at, to) {
    const dx = to.x - at.x,
      dz = to.z - at.z,
      d = length(dx, dz),
      k = Math.min(9, WALKS / (d || 1))
    return [dx * k, dz * k]
  }
  const place = (who, yaw, mid, plan) => {
    who.body.userData.pair = outside(plan, yaw, mid)
  }
  // Moves two people through it. The meeting point is halfway between where they really are on this screen, however late
  // either of them is, so the hands always meet.
  function play({ pair, a, b, raised }, dt) {
    const at = room(pair)
    a.go(stand(pair.spot, 'a', at), dt)
    b.go(stand(pair.spot, 'b', at), dt)
    const p = a.at(),
      q = b.at(),
      mid = { x: (p.x + q.x) / 2, y: (shoulder(a.body) + shoulder(b.body)) / 2, z: (p.z + q.z) / 2 }
    for (const [who, yaw, mine, theirs, already] of [
      [a, pair.spot.yaw, pair.a, pair.b, raised.a],
      [b, pair.spot.yaw + Math.PI, pair.b, pair.a, raised.b],
    ]) {
      const plan = hands(pair, mine, theirs, { already, wind: who === you && !me.third ? OWN_WIND : 1 }),
        // Until they get there their hand stays by them, not by the middle.
        k = pair.stage === 'near' ? smooth(0.4, 1, pair.t / pair.near) : 1,
        now = who === you ? me.yaw : who.body.rotation.y,
        own = k < 1 && before(who.at(), shoulder(who.body), now, pair)
      place(
        who,
        k < 1 ? now + wrap(yaw - now) * k : yaw,
        k < 1 ? { x: lerp(own.x, mid.x, k), y: lerp(own.y, mid.y, k), z: lerp(own.z, mid.z, k) } : mid,
        plan,
      )
    }
  }

  /* ---------- Asking ---------- */
  const able = () => state.started && !body.userData.limp && !game.ride?.kind && (me.act === 'pair' || FREE.has(me.act))
  const myId = () => game.lobby?.id ?? others.id ?? 0,
    tell = (k, n, to) => others.ws && game.tell(k, n, to)
  game.pair = name => {
    const kind = KINDS.indexOf(name)
    if (kind < 0 || mine) return false
    if (game.hands?.item) return (game.toast('Put down what you are holding first'), false)
    if (!able()) return (game.toast('Stand still with nothing in the way first'), false)
    asking = { kind, t: 0, again: 0 }
    me.act = 'pair'
    return true
  }
  const playersNear = far =>
    [...others.people.entries()].filter(
      ([, p]) =>
        p.body.visible && Math.abs(p.body.position.y - me.pos.y) < 0.7 && p.body.position.distanceTo(me.pos) < far,
    )
  function someStudent() {
    let best = null,
      least = CLOSE + 0.8
    for (const s of game.crowd) {
      if (!s.join || !s.pos) continue
      const d = length(s.pos.x - me.pos.x, s.pos.z - me.pos.z)
      if (d < least && Math.abs(s.body.position.y - me.pos.y) < 0.6 && clear(s.pos)) {
        least = d
        best = s
      }
    }
    return best?.join(true) ? best : null
  }
  // Nothing solid between you and them.
  const clear = at => {
    const dx = at.x - me.pos.x,
      dz = at.z - me.pos.z,
      d = length(dx, dz)
    return d < 0.1 || !walls.look(me.pos.x, me.pos.z, dx / d, dz / d, d, state.year)
  }

  /* ---------- Being in one ---------- */
  function begin(kind, spot, near, a, b, yours) {
    // How many seconds each has had a hand up for. Whoever asked has had it up a while.
    const raised = { a: yours === 'a' ? (asking?.t ?? 0) : 9, b: yours === 'b' ? (asking?.t ?? 0) : 0 }
    asking = null
    said = 0
    loose = false
    mine = {
      raised,
      pair: new Pair(kind, spot, near),
      a,
      b,
      yours,
      theirs: yours === 'a' ? 'b' : 'a',
      them: yours === 'a' ? b : a,
    }
    // Watch from whichever side has more room, and fewer people in the way.
    const [rx, rz] = right(spot.yaw),
      free = s => {
        let room = walls.look(spot.x, spot.z, rx * s, rz * s, 3, state.year)?.t ?? 3
        for (const { pos } of game.crowd) {
          const dx = pos.x - spot.x,
            dz = pos.z - spot.z,
            out = (dx * rx + dz * rz) * s
          if (out > 0.4 && out < 3 && length(dx, dz) < 3.2) room -= 1
        }
        return room
      }
    sideOf = free(1) >= free(-1) ? 1 : -1
  }
  // Ends it for you. tellThem is false when they already know.
  function stop(tellThem = true) {
    if (asking) {
      asking = null
      tell('pair-off', [])
    }
    if (mine) {
      const { a, b, them } = mine
      if (tellThem && them.id) tell('pair-off', [], them.id)
      a.free()
      b.free()
      mine = null
    }
    if (me.act === 'pair') me.act = ''
    body.userData.pair = null
    row.hidden = say.hidden = true
    document.body.classList.remove('pairing')
  }
  function join() {
    const o = offers.get(asked.id)
    if (!o || !able()) return
    if (game.hands?.item) return game.toast('Put down what you are holding first')
    said = asked.id
    saidFor = clock + 3
    tell('pair-yes', [o.kind], asked.id)
  }
  function pullAway() {
    if (mine?.pair.kind !== FIVE || !mine.pair.choose(mine.yours, 1)) return
    say.textContent = 'You will pull away'
  }
  function pick(i) {
    if (mine?.pair.kind !== RPS || mine.picked !== undefined) return
    mine.picked = i
    signs.forEach((b, n) => b.classList.toggle('on', n === i))
    if (mine.them.student) return void mine.pair.choose(mine.yours, i)
    const now = mine
    now.salt = salted()
    seal(myId(), i, now.salt, hash).then(
      lock => {
        if (mine !== now) return
        now.locked = true
        tell('pair-lock', lock, now.them.id)
        swap()
      },
      () => mine === now && stop(),
    )
  }
  // Once each has the other's fingerprint, it is safe to say what you picked.
  function swap() {
    if (!mine.locked || !mine.seen || mine.shown) return
    mine.shown = true
    tell('pair-show', [mine.picked, ...mine.salt], mine.them.id)
    mine.pair.choose(mine.yours, mine.picked)
  }

  /* ---------- What the others say ---------- */
  function hear(id, message) {
    const { k, n, to } = message
    if (!k?.startsWith('pair-') || !fits(k, n)) return
    const p = others.people.get(id)
    if (!p) return
    const partner = mine?.them.id === id,
      watched = [...shows.values()].find(s => s.a.id === id || s.b.id === id)
    if (k === 'pair-ask') offers.set(id, { kind: n[0], until: clock + 6, from: offers.get(id)?.from ?? clock })
    else if (k === 'pair-off') {
      offers.delete(id)
      if (partner && !mine.pair.met) {
        game.toast(`${mine.them.name} left`)
        stop(false)
      }
      if (watched) unwatch(watched)
    } else if (k === 'pair-yes') {
      if (to !== myId() || !asking || asking.kind !== n[0] || p.body.position.distanceTo(me.pos) > CLOSE + 2.5) return
      // You both said yes to each other. The one who was here first leads.
      if (said === id && myId() > id) return
      const { spot, near } = meeting(me.pos, p.body.position, n[0])
      tell('pair-on', [n[0], spot.x, spot.z, spot.yaw, near], id)
      offers.delete(id)
      begin(n[0], spot, near, you, player(id), 'a')
    } else if (k === 'pair-on') {
      const [kind, x, z, yaw, near] = n
      offers.delete(id)
      offers.delete(to)
      if (to === myId()) {
        const ok = said === id && clock < saidFor && !mine && able() && length(x - me.pos.x, z - me.pos.z) < CLOSE + 2
        if (!ok) return tell('pair-off', [], id)
        // They began when they sent this, and we are that much behind, so walk a little quicker.
        begin(kind, { x, z, yaw }, Math.max(0.4, near - 0.1), player(id), you, 'b')
      } else if (others.people.has(to) && !watched && to !== id)
        shows.set(id, {
          pair: new Pair(kind, { x, z, yaw }, near),
          a: player(id),
          b: player(to),
          raised: { a: 9, b: 0 },
        })
    } else if (k === 'pair-go') {
      if (partner && mine.pair.kind === FIVE) mine.pair.choose(mine.theirs, n[0])
      else if (watched?.pair.kind === FIVE) watched.pair.choose(watched.a.id === id ? 'a' : 'b', n[0])
    } else if (k === 'pair-lock') {
      if (!partner || mine.pair.kind !== RPS || mine.seen) return
      mine.seen = n
      swap()
    } else if (k === 'pair-show') {
      if (watched?.pair.kind === RPS) watched.pair.choose(watched.a.id === id ? 'a' : 'b', n[0])
      if (!partner || mine.pair.kind !== RPS || !mine.seen) return
      const now = mine
      honest(mine.seen, id, n[0], n.slice(1), hash).then(ok => {
        if (mine !== now) return
        if (ok) now.pair.choose(now.theirs, n[0])
        else stop()
      }, stop)
    }
  }
  function unwatch(s) {
    for (const [id, one] of shows) if (one === s) shows.delete(id)
    if (s.a.here()) s.a.free()
    if (s.b.here()) s.b.free()
  }

  /* ---------- Sound ---------- */
  let ctx = null
  // A burst of hiss through a filter: high and short for a slap, low and soft for a clasp or a shoulder.
  function smack(pitch, long, loud) {
    if (navigator.userActivation?.hasBeenActive === false) return
    try {
      ctx ??= new AudioContext()
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
      const n = Math.ceil(ctx.sampleRate * long),
        data = ctx.createBuffer(1, n, ctx.sampleRate),
        d = data.getChannelData(0),
        s = ctx.createBufferSource(),
        f = ctx.createBiquadFilter(),
        g = ctx.createGain()
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 5
      f.type = 'bandpass'
      f.frequency.value = pitch
      f.Q.value = 0.8
      g.gain.value = loud
      s.buffer = data
      s.connect(f).connect(g).connect(ctx.destination)
      s.start()
    } catch {}
  }
  function sounds(s, was, near) {
    const { pair } = s
    if (pair.stage !== 'act' || near <= 0) return
    const past = t => was < t && pair.t >= t
    if (pair.kind === FIVE && past(momentOf(FIVE)) && !pair.a && !pair.b) smack(1500, 0.13, 0.9 * near)
    if (pair.kind === DAP && past(momentOf(DAP))) smack(800, 0.12, 0.5 * near)
    if (pair.kind === DAP && past(BUMP)) smack(170, 0.16, 0.7 * near)
  }

  /* ---------- Every frame ---------- */
  function words() {
    const { pair, them, yours, theirs } = mine,
      name = them.name
    if (pair.kind === RPS) {
      if (pair.stage === 'near') return ''
      if (pair.stage === 'pick') return mine.picked === undefined ? 'Pick one:' : `Waiting for ${name}`
      const beat = Math.floor((pair.t / momentOf(RPS)) * 3)
      if (beat < 3) return `${beat + 1}`
      const won = beats(pair[yours], pair[theirs])
      return `${verdict(pair[yours], pair[theirs])}. ${won ? (won > 0 ? 'You won.' : `${name} won.`) : 'A tie.'}`
    }
    if (pair.kind === FIVE) {
      if (pair.stage === 'ready') return pair[yours] ? 'You will pull away' : ''
      if (!pair.met) return ''
      if (pair[theirs]) return pair[yours] ? 'You both pulled away' : `${name} pulled away`
      return pair[yours] ? 'You pulled away' : ''
    }
    return ''
  }
  function show(text, left = '') {
    if (line.textContent !== text) line.textContent = text
    if (seconds.textContent !== left) seconds.textContent = left
    if (say.hidden === Boolean(text)) say.hidden = !text
  }
  function ask(dt, moving) {
    asking.t += dt
    if ((asking.again -= dt) <= 0) {
      asking.again = 3
      tell('pair-ask', [asking.kind])
    }
    if (me.act !== 'pair' || !able() || asking.t > ASKS) return stop()
    const mid = { x: 0, y: shoulder(body), z: 0 },
      { gap, left } = room({ kind: asking.kind }),
      at = stand({ x: 0, z: 0, yaw: me.yaw }, 'a', { gap, left })
    mid.x = me.pos.x - at.x
    mid.z = me.pos.z - at.z
    place(you, me.yaw, mid, waiting(asking.kind, asking.t))
    // Real people come first: a student only steps in once nobody nearby has.
    if (!moving && asking.t > (playersNear(9).length ? 5 : 0.8)) {
      const s = someStudent()
      if (s) {
        const them = student(s),
          { spot, near } = meeting(me.pos, them.at(), asking.kind),
          kind = asking.kind
        tell('pair-off', [])
        begin(kind, spot, near, you, them, 'a')
        return
      }
    }
    show(asking.t > 1.2 ? `${TITLES[asking.kind]}? Get close to someone` : '')
  }
  function step(dt, { f, s, jump }) {
    const { pair, them, yours, theirs } = mine,
      was = pair.t,
      stage = pair.stage,
      push = Math.hypot(f, s) > 0.3 || jump
    if (!push) loose = true
    if ((push && loose) || !you.here() || !them.here()) return stop()
    pair.step(dt)
    if (pair.over) {
      if (pair.why === 'slow') game.toast('They took too long')
      // Both sides finish by themselves, so nobody needs telling.
      return stop(pair.why === 'slow')
    }
    if (pair.kind === FIVE && pair.shut && !mine.sent) {
      mine.sent = true
      pair.choose(yours, 0)
      if (them.id) tell('pair-go', [pair[yours]], them.id)
      // Students mean it, nearly every time.
      else pair.choose(theirs, Math.random() < 0.15 ? 1 : 0)
    }
    if (pair.kind === RPS && pair.stage === 'pick') {
      if (them.student && pair.t > 0.7) pair.choose(theirs, Math.floor(Math.random() * 3))
      if (pair.t > CHOOSE) pick(Math.floor(Math.random() * 3))
    }
    // Something was in the way, and they never got close enough to touch.
    if (stage === 'near' && pair.stage !== 'near' && length(you.at().x - them.at().x, you.at().z - them.at().z) > 1.9) {
      game.toast('Something is in the way')
      return stop()
    }
    play(mine, dt)
    sounds(mine, pair.stage === stage ? was : 0, 1)
    const choosing = pair.kind === RPS && pair.stage === 'pick',
      left = Math.max(1, Math.ceil(CHOOSE - pair.t))
    show(words(), choosing && mine.picked === undefined ? ` ${left}s` : '')
    if (row.hidden === choosing) {
      row.hidden = !choosing
      for (const b of signs) b.classList.remove('on')
    }
    document.body.classList.toggle('pairing', !(pair.kind === FIVE && pair.stage === 'ready' && !pair[yours]))
  }
  const eye = new THREE.Vector3(),
    look = new THREE.Vector3(),
    aim = new THREE.Matrix4(),
    turn = new THREE.Quaternion(),
    UP = new THREE.Vector3(0, 1, 0)
  let spot = null

  return {
    hear,
    move(dt, input) {
      clock += dt
      for (const [id, o] of offers) if (clock > o.until || !others.people.has(id)) offers.delete(id)
      // Other people's, seen from outside.
      for (const s of [...shows.values()]) {
        const was = s.pair.t,
          stage = s.pair.stage
        s.pair.step(dt)
        if (s.pair.over || !s.a.here() || !s.b.here()) {
          unwatch(s)
          continue
        }
        play(s, dt)
        const d = length(s.pair.spot.x - me.pos.x, s.pair.spot.z - me.pos.z)
        sounds(s, s.pair.stage === stage ? was : 0, d > 25 ? 0 : 1 / (1 + d * d * 0.05))
      }
      // And the hands of those still waiting.
      for (const [id, o] of offers) {
        const p = others.people.get(id),
          ud = p.body.userData
        if (p.act !== 'pair') {
          ud.pair = null
          continue
        }
        const { gap, left } = room({ kind: o.kind }),
          yaw = p.body.rotation.y,
          at = stand({ x: 0, z: 0, yaw }, 'a', { gap, left }),
          { x, z } = p.body.position
        place(p, yaw, { x: x - at.x, y: shoulder(p.body), z: z - at.z }, waiting(o.kind, clock - o.from))
      }
      if (asking) ask(dt, Math.hypot(input.f, input.s) > 0.1)
      if (!mine) return false
      step(dt, input)
      return Boolean(mine)
    },
    // Seeing yourself from behind, your own back would hide the best part. So the view swings round to the side, and back.
    camera(dt) {
      if (mine && !calm) spot = mine.pair.spot
      side = clamp(side + (mine && me.third && !calm ? dt : -dt) * 1.6)
      if (!spot || side <= 0) return
      const k = smooth(0, 1, side),
        [rx, rz] = right(spot.yaw),
        [fx, fz] = ahead(spot.yaw),
        far = 2.5,
        y = land.at(spot.x, spot.z)
      eye.set(spot.x + rx * sideOf * far - fx * 0.7, y + 1.62, spot.z + rz * sideOf * far - fz * 0.7)
      look.set(spot.x, y + 1.22, spot.z)
      turn.setFromRotationMatrix(aim.lookAt(eye, look, UP))
      camera.position.lerp(eye, k)
      camera.quaternion.slerp(turn, k)
    },
    offer() {
      if (mine) {
        const { pair, yours } = mine
        return pair.kind === FIVE && pair.stage === 'ready' && !pair.shut && !pair[yours] ? pull : still
      }
      if (!able()) return null
      let best = asking ? lower : null
      for (const [id, o] of offers) {
        const p = others.people.get(id),
          d = p.body.position.distanceTo(me.pos)
        if (d > CLOSE || Math.abs(p.body.position.y - me.pos.y) > 0.7 || p.act !== 'pair') continue
        if ((best === asked && asked.d <= d * 0.1) || !clear(p.body.position)) continue
        asked.id = id
        // Ahead of anything lying around: they are waiting for you.
        asked.d = d * 0.1
        asked.text = `${TITLES[o.kind]}${p.name ? ` with ${p.name}` : ''}`
        best = asked
      }
      return best
    },
    key(code) {
      const i = PICKS.indexOf(code)
      if (i < 0 || mine?.pair.stage !== 'pick') return false
      pick(i)
      return true
    },
    fresh() {
      offers.clear()
      shows.clear()
      if (asking || (mine && !mine.them.student)) stop(false)
    },
  }
}
