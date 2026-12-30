// Things lying around campus to pick up, carry and throw. items-logic.js has the list and how they fly.
// E picks up, H puts down, and a click throws: hold it for a harder throw. Walking into a ball kicks it.
// E or a click as something flies to you catches it.
import * as THREE from 'three'
import { closest, inside } from '../buildings/campus.js'
import { AWAY, Flight, Hands, hits, ITEMS, KINDS, loose, meets, Misses, throwSpeed } from './items-logic.js'
import { INKS } from './marker-logic.js'
import { clamp } from '../engine/maths.js'
import { ball, box, build, painted, tube } from '../engine/shapes.js'
import { note, whoosh } from '../engine/sounds.js'
import { lunch } from './toys.js'

const SEE = 55, // metres
  CLOSE = 1.9,
  FULL = 0.9, // seconds of holding the button for the hardest throw
  OUT = 0.45, // how far in front of you it leaves your hand
  SNAP = 0.16, // seconds for something to settle into a hand
  TAP = 0.12, // and before the bar for it shows, so that a quick click has none
  WATCH = 1.2, // seconds you follow a throw you aimed
  WAIT = 2, // seconds to hear that somebody else had it first
  UP = new THREE.Vector3(0, 1.6, -0.4), // hands ready for a catch, from your feet
  IN = new THREE.Vector3(0.14, 1.36, -0.46) // and with it in them, where you can see it

/* ---------- What they look like. Middle at the origin, lowest point at -r ---------- */
const ring = (r, rx, ry, colour) => painted(new THREE.TorusGeometry(r, 0.0035, 5, 32).rotateX(rx).rotateY(ry), colour)
// tape.js stands these by doors too.
export const cone = () => [
  box(0.36, 0.03, 0.36, 0, -0.225, 0, 0xe2601b),
  tube(0.13, 0.095, 0.15, 0, -0.21, 0, 0xe2601b, 18),
  tube(0.095, 0.068, 0.12, 0, -0.06, 0, 0xf4f4f0, 18),
  tube(0.068, 0.028, 0.18, 0, 0.06, 0, 0xe2601b, 18),
]
const MADE = {
  basketball: () => [
    ball(0.12, 1, 1, 1, 0, 0, 0, 0xd2691f),
    ...[
      [0.119, 0, 0],
      [0.119, 0, Math.PI / 2],
      [0.119, Math.PI / 2, 0],
    ].map(r => ring(...r, 0x2a1a12)),
  ],
  soccer: () => [
    ball(0.11, 1, 1, 1, 0, 0, 0, 0xf4f4f0),
    // A dark patch on each corner of a twenty-sided solid, which is where a football has them.
    ...[...new THREE.IcosahedronGeometry(0.105).attributes.position.array]
      .flatMap((_, i, a) => (i % 3 ? [] : [[a[i], a[i + 1], a[i + 2]]]))
      .filter((p, i, a) => a.findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 0.01) === i)
      .map(p =>
        painted(
          new THREE.CircleGeometry(0.036, 5).lookAt(new THREE.Vector3(...p)).translate(...p.map(v => v * 1.04)),
          0x1c2023,
        ),
      ),
  ],
  disc: () => [
    tube(0.137, 0.12, 0.02, 0, -0.01, 0, 0xe94f37, 28),
    tube(0.075, 0.075, 0.003, 0, 0.0095, 0, 0xf6e7c1, 24),
  ],
  backpack: () => [
    ball(0.19, 0.82, 1.1, 0.52, 0, 0.04, 0, 0x35608a),
    ball(0.13, 0.95, 0.8, 0.5, 0, -0.045, -0.085, 0x2a4c6e),
    box(0.05, 0.012, 0.03, 0, 0.255, 0, 0x1c2023),
    ...[-0.08, 0.08].map(x => box(0.035, 0.27, 0.02, x, 0.03, 0.1, 0x1c2023, -0.1)),
  ],
  notebook: () => [
    box(0.18, 0.004, 0.24, 0, 0.008, 0, 0x2f6fb3),
    box(0.172, 0.014, 0.232, 0.002, 0, 0, 0xf7f3e8),
    box(0.18, 0.004, 0.24, 0, -0.008, 0, 0x2f6fb3),
    box(0.012, 0.022, 0.236, -0.088, 0, 0, 0x1c2023),
  ],
  cup: () => [
    tube(0.028, 0.038, 0.105, 0, -0.06, 0, 0xf3efe4, 16),
    tube(0.0345, 0.0375, 0.045, 0, -0.03, 0, 0x8a6844, 16),
    tube(0.041, 0.038, 0.012, 0, 0.044, 0, 0x23282b, 16),
  ],
  cone,
  marker: ink => [
    painted(new THREE.CylinderGeometry(0.0105, 0.0105, 0.1, 12).rotateX(Math.PI / 2).translate(0, 0, 0.012), 0xf4f4f0),
    painted(
      new THREE.CylinderGeometry(0.0115, 0.0115, 0.016, 12).rotateX(Math.PI / 2).translate(0, 0, 0.066),
      INKS[ink],
    ),
    painted(
      new THREE.CylinderGeometry(0.004, 0.009, 0.026, 10).rotateX(-Math.PI / 2).translate(0, 0, -0.05),
      INKS[ink],
    ),
  ],
  wrap: lunch,
}
// Where each sits in your hand: metres out of the palm, along the fingers and up, then how far it is tipped.
const HELD = {
  basketball: [0.135, 0.08, 0],
  soccer: [0.125, 0.08, 0],
  disc: [0.02, 0.17, 0],
  backpack: [0.02, 0.07, -0.27],
  notebook: [0.035, 0.1, 0, Math.PI / 2],
  cup: [0.045, 0.075, 0.02],
  cone: [0.25, 0.08, 0],
  marker: [0.03, 0.1, 0.01],
  wrap: [0.045, 0.08, 0.01],
}
// Your own, seen through your eyes: high enough to see, low enough to see past.
const SEEN = { backpack: [0.02, 0.07, -0.12], cone: [0.1, 0.08, -0.1] }

export default function make(game) {
  if (game.id !== 'ubcv') return {}
  const { scene, me, body, land, walls, buildings, state, others, phone, canvas, el, $, store } = game,
    shapes = new Map(),
    toHand = new THREE.Vector3(),
    out = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    tilt = new THREE.Euler(0, 0, 0, 'YXZ'),
    palms = new Hands(),
    misses = new Misses()
  let clock = 0,
    mine = null, // what you hold
    near = null,
    look = 0,
    since = 0, // when the button went down, 0 for up
    swing = 0,
    coming = null, // { in, jump, flight } for whatever you could catch next
    settled = 0, // when a press means something new again after a catch
    thrown = 0,
    watched = 0, // until when you watch what you threw
    mark = null // the one the guide is asking for
  const list = ITEMS.map(([kind, x, z, ink = 0], i) => ({
    i,
    kind,
    ink,
    k: KINDS[kind],
    home: { x, z },
    x,
    y: land.at(x, z) + KINDS[kind].r,
    z,
    by: 0, // 0 nobody, 'me', or a player's number
    until: 0, // when it goes home, or 0 if it is home
    flight: null,
    start: [0, 0], // where that began
    ease: 1, // how far it is into the hand that took it, from `left`
    left: null,
    asked: 0, // until when somebody else may turn out to have it
    was: null, // the flight you caught it from
    late: null, // where it stopped, heard while waiting to know
    goal: null, // where whoever threw it says it stopped
    body: null, // who is holding it
    mesh: null,
    spin: 0,
  }))
  const shape = o => {
    const key = `${o.kind}${o.ink}`
    if (!shapes.has(key)) shapes.set(key, build(...MADE[o.kind](o.ink)))
    const mesh = shapes.get(key).clone()
    mesh.castShadow = o.k.r > 0.1
    mesh.rotation.set(0, o.i * 1.7, 0, 'YXZ')
    scene.add(mesh)
    return mesh
  }
  const bodyOf = by => (by === 'me' ? body : others.people.get(by)?.body)

  /* ---------- Changing hands ---------- */
  function free(o) {
    if (o.body) o.body.userData.holding = 0
    if (o === mine) {
      mine = null
      since = 0
      buttons()
    }
    o.body = null
    o.by = 0
  }
  function hold(o, by) {
    if (by === 'me' && mine) return
    for (const q of list) if (q !== o && q.by === by) lay(q, q.x, -99, q.z) // nobody holds two
    free(o)
    Object.assign(o, { by, flight: null, goal: null, until: Infinity, was: null, late: null })
    Object.assign(o, { ease: 0, left: { x: o.x, y: o.y, z: o.z }, asked: by === 'me' ? clock + WAIT : 0 })
    if (by === 'me') {
      mine = o
      buttons()
    }
  }
  // On the ground. A y below the sea means wherever the ground is.
  function lay(o, x, y, z, age = 0) {
    free(o)
    const ground = land.at(x, z) + o.k.r
    Object.assign(o, { x, y: y < 0 ? ground : y, z, flight: null, goal: null, until: clock + AWAY - age })
  }
  function goHome(o) {
    lay(o, o.home.x, -99, o.home.z)
    o.until = 0
  }
  function fly(o, by, n) {
    free(o)
    o.flight = Object.assign(new Flight(o.kind, ...n), { by, hit: new Set() })
    o.start = [n[0], n[2]]
    Object.assign(o, { goal: null, until: clock + AWAY, x: n[0], y: n[1], z: n[2] })
  }
  const round = v => Math.round(v * 1000) / 1000

  function take(o) {
    if (mine || o.by) return
    hold(o, 'me')
    game.tell('grab', [o.i])
    note(300, 520, 0.09, { loud: 0.03 })
    const seen = store.get('rewind-hands', 0)
    // The guide says it already.
    if (!phone && seen < 4 && !(game.guide?.on && o.kind !== 'marker')) {
      store.set('rewind-hands', seen + 1)
      game.toast(
        o.kind === 'marker'
          ? `Hold the mouse button to draw on walls and the ground. ${game.keyName('KeyQ')} puts it down.`
          : `Click to throw, and hold for a harder throw. ${game.keyName('KeyQ')} puts it down.`,
      )
    }
  }
  // Hands up. Whether that catches anything is settled as it flies: see each().
  function reach() {
    if (mine || !able() || !palms.press(clock)) return
    if (coming) misses.press(coming)
    me.act = 'catch'
    swing = 0.6
  }
  // What went wrong with a catch. Only the first times: see Misses.
  function explain(why) {
    if (!why) return
    const how = phone ? 'Tap Catch' : `Press ${game.keyName('KeyE')}`
    if (why === 'jump') game.toast(`That one was too high. Jump, then ${how[0].toLowerCase()}${how.slice(1)}.`)
    else game.toast(`Too ${why}. ${how} just before it reaches you.`)
  }
  const able = () => state.started && !body.userData.limp && !game.ride?.kind && me.act !== 'lift' && me.act !== 'sit'
  function caught(o, f) {
    const n = [o.i, f.x, f.y, f.z, ...o.start].map(round)
    hold(o, 'me')
    misses.forget()
    o.was = f
    game.tell('catch', n)
    me.act = 'catch'
    swing = 0.3
    settled = clock + 0.35
    slap(o)
  }
  // Somebody else had it, or it was never really there, so it carries on as if you had missed.
  function slip(o) {
    const { was, late } = o
    if (late) return lay(o, ...late.slice(1))
    if (!was) return goHome(o)
    free(o)
    was.still = false
    Object.assign(o, { x: was.x, y: was.y, z: was.z, flight: was, until: clock + AWAY })
  }
  function slap(o) {
    const loud = 0.07 * clamp(1 - Math.hypot(o.x - me.pos.x, o.z - me.pos.z) / 30)
    if (loud > 0.002) o.k.rolls ? note(230, 120, 0.06, { loud }) : whoosh(0.05, 1500, loud)
  }
  function release(v, power) {
    const o = mine,
      sin = Math.sin(me.yaw),
      cos = Math.cos(me.yaw),
      from = {
        x: me.pos.x - sin * OUT + cos * 0.18,
        y: me.pos.y + 1.5,
        z: me.pos.z - cos * OUT - sin * 0.18,
        ox: me.pos.x,
        oz: me.pos.z,
      }
    // Your arm may be through a wall, but what you throw is not.
    world.block(from, o.k.r)
    if (o.kind === 'basketball' && power >= 0) v = game.hoops?.aim(from, v, power) ?? v
    const n = [from.x, from.y, from.z, ...v].map(round)
    fly(o, 'me', n)
    game.tell('throw', n)
  }
  function toss(power) {
    if (!mine || body.userData.limp) return
    release(throwSpeed(me.yaw, me.pitch, power, [me.vx, me.vz]), power)
    if (!me.act || me.act === 'catch') {
      me.act = 'throw'
      swing = 0.45
    }
    whoosh(0.18, 700 + power * 900, 0.03 + power * 0.05)
    thrown++
    game.award?.('first-throw')
  }
  function drop() {
    if (mine) release([-Math.sin(me.yaw) * 0.9, 0.4, -Math.cos(me.yaw) * 0.9])
  }
  // The marker goes back to its place, wherever you are.
  function home() {
    if (!mine) return
    game.tell('home', [mine.i])
    goHome(mine)
  }
  game.hands = {
    get item() {
      return mine
    },
    // How many times you have really thrown something. Putting it down is not one.
    get thrown() {
      return thrown
    },
    // Something in the list to draw a ring around, or null. guide.js sets it.
    set mark(o) {
      mark = o
    },
    drop,
    home,
    hold: o => take(o),
    list,
  }

  /* ---------- The world, for a ball ----------
     Each of these moves the ball p out of one thing, if it is touching it, and gives the way out as [x, y, z], or null. */
  // Something round and solid, narrower at the top.
  function offLump(lump, p, r) {
    const d = Math.hypot(p.x - lump.x, p.z - lump.z),
      up = (p.y - lump.base) / lump.top,
      wide = lump.low + (lump.high - lump.low) * clamp(up)
    if (d > wide + r || p.y > lump.base + lump.top + r || up < 0) return null
    if ((p.oy ?? p.y) >= lump.base + lump.top - 0.02 && d < lump.high + r) {
      p.y = lump.base + lump.top + r
      return [0, 1, 0]
    }
    const nx = (p.x - lump.x) / (d || 1),
      nz = (p.z - lump.z) / (d || 1)
    p.x = lump.x + nx * (wide + r)
    p.z = lump.z + nz * (wide + r)
    return [nx * 0.98, 0.2, nz * 0.98]
  }
  function offWall(w, p, r) {
    const near = closest(w, p.x, p.z),
      side = (p.x - near.x) * w.nx + (p.z - near.z) * w.nz
    if (near.d >= r || side < -0.6) return null
    const k = r - (side >= 0 ? near.d : -near.d)
    p.x += w.nx * k
    p.z += w.nz * k
    return [w.nx, 0, w.nz]
  }
  function offTrunk([x, z, thick], p, r) {
    const dx = p.x - x,
      dz = p.z - z,
      d = Math.hypot(dx, dz) || 0.001
    if (thick < 0 || d >= thick + r) return null
    p.x = x + (dx / d) * (thick + r)
    p.z = z + (dz / d) * (thick + r)
    return [dx / d, 0, dz / d]
  }
  // Coming down on a roof.
  function ontoRoof(p, r) {
    for (const b of buildings) {
      const top = b.floor + b.height + r,
        inBox = p.x >= b.box[0] && p.x <= b.box[1] && p.z >= b.box[2] && p.z <= b.box[3]
      if (b.year > state.year || p.y > top || !inBox || !inside(b, p.x, p.z)) continue
      p.y = top
      return [0, 1, 0]
    }
    return null
  }
  const world = {
    ground: (x, z, y) => land.at(x, z, y),
    open: { ground: (x, z, y) => land.at(x, z, y) }, // with nothing in the way, for looking a moment ahead
    // p: the ball, which this moves out of whatever it hit. r: how big it is. Gives the way out of what it hit, or null.
    block(p, r) {
      const hoop = game.hoops?.block(p, r)
      if (hoop) return hoop
      let out = null
      for (const lump of game.lumps ?? []) out = offLump(lump, p, r) ?? out
      const low = land.at(p.x, p.z)
      for (const c of walls.near(p.x, p.z, 0.8)) {
        const rooms = c.indoors
        if (rooms?.year <= state.year && p.y <= rooms.floor + rooms.height) out = rooms.indoors.stop(p, r) ?? out
        for (const { w, b } of c.walls) {
          if (b.year > state.year || b.indoors || p.y > b.floor + b.height) continue
          out = offWall(w, p, r) ?? out
        }
        if (p.y < low + 3) for (const trunk of c.trunks) out = offTrunk(trunk, p, r) ?? out
      }
      // Indoors there is a ceiling instead of a roof.
      const lid = game.lid?.(p.x, p.z, p.y) ?? Infinity
      if (p.y < lid + 1 && p.y > lid - r) {
        p.y = lid - r
        return out ?? [0, -1, 0]
      }
      if (out || p.y < low + 2.5 || p.vy > 0 || (lid < Infinity && p.y < lid)) return out
      return ontoRoof(p, r)
    },
    // Who it hits, after every step. Each person once a throw.
    each(f) {
      game.hoops?.follow(f)
      if (!mine && able() && palms.close(f, stand(0), clock)) {
        f.caught = f.still = true
        return
      }
      for (const q of beside) {
        if (f.hit.has(q.key) || (q.key === 'me' && f.by === 'me' && f.t < 0.7) || (q.key === f.by && f.t < 0.7))
          continue
        const power = hits(f, q.x, q.y, q.z)
        if (!power) continue
        f.hit.add(q.key)
        q.hit?.(f.vx * 0.32, f.vz * 0.32, power)
        const dx = f.x - q.x,
          dz = f.z - q.z,
          d = Math.hypot(dx, dz) || 1
        f.off(dx / d, 0.15, dz / d, 0.3)
        f.knock = Math.max(f.knock, 4)
      }
    },
  }
  // Where you will be t seconds from now, if you keep on as you are.
  function stand(t) {
    const ground = me.pos.y - me.up,
      up = me.up > (me.on ?? 0) + 0.01 ? Math.max(me.on ?? 0, me.up + me.vy * t - 6 * t * t) : me.up
    return { x: me.pos.x + me.vx * t, y: ground + up, z: me.pos.z + me.vz * t, yaw: me.yaw }
  }
  // What you could catch next, for the prompt.
  function watch() {
    coming = null
    if (mine || !able()) return
    for (const o of list) {
      const f = o.flight
      if (!f || !loose(f, Infinity) || Math.hypot(f.x - me.pos.x, f.z - me.pos.z) > 30) continue
      const m = meets(f, stand, world.open)
      if (m && !(coming && coming.in <= m.in)) coming = Object.assign(m, { flight: f })
    }
  }
  // Hands follow what is flying at them, on you and on everyone else.
  function aim(b, by) {
    const ud = b.userData
    ud.goal = UP
    if (list.some(o => o.by === by)) ud.goal = IN
    else {
      let best = 5
      for (const { flight: f } of list) {
        const d = f ? Math.hypot(f.x - b.position.x, f.y - b.position.y - 1.4, f.z - b.position.z) : best
        if (d >= best) continue
        best = d
        const sin = Math.sin(b.rotation.y),
          cos = Math.cos(b.rotation.y),
          dx = f.x - b.position.x,
          dz = f.z - b.position.z,
          near = Math.min(1, 0.62 / (Math.hypot(dx, dz) || 1))
        ud.goal = new THREE.Vector3(
          (dx * cos - dz * sin) * near,
          clamp(f.y - b.position.y, 0.7, 2.15),
          Math.min(-0.15, (dx * sin + dz * cos) * near),
        )
      }
    }
  }
  const beside = []
  function gather(f) {
    beside.length = 0
    const close = p => Math.abs(p.x - f.x) < 4 && Math.abs(p.z - f.z) < 4
    if (state.started && close(me.pos))
      beside.push({ key: 'me', x: me.pos.x, y: me.pos.y, z: me.pos.z, hit: game.struck })
    for (const [id, p] of others.people)
      if (p.body.visible && close(p.body.position)) beside.push({ key: id, ...xyz(p.body.position) })
    for (const c of game.crowd) {
      const p = c.pos
      if (close(p))
        beside.push({ key: c, x: p.x, y: p.y ?? land.at(p.x, p.z), z: p.z, hit: f.by === 'me' ? c.shove : null })
    }
  }
  const xyz = p => ({ x: p.x, y: p.y, z: p.z })

  /* ---------- Buttons ---------- */
  const meter = el('div', { className: 'power', hidden: true }, el('i')),
    fill = meter.firstChild
  $('hud').append(meter)
  const press = () => {
    // One click too many after a catch does nothing. Held a moment longer, it is the start of a throw.
    if (mine && mine.kind !== 'marker') since = Math.max(clock, settled) || 0.001
  }
  const letGo = () => {
    if (since && mine && clock >= since) {
      if (aiming()) watched = clock + WATCH
      toss(clamp((clock - since) / FULL))
    }
    since = 0
  }
  // Holding the button to aim, or following what you aimed. You can't aim at what is behind the camera, so not from the front.
  const aiming = () => Boolean(since && mine && clock - since > TAP)
  ;(game.fromBehind ??= []).push(() => aiming() || clock < watched)
  game.hands.press = press
  game.hands.letGo = letGo
  document.addEventListener('pointerdown', e => {
    if (e.button === 0 && e.pointerType === 'mouse' && document.pointerLockElement === canvas)
      mine ? press() : coming ? reach() : explain(misses.late(clock))
  })
  document.addEventListener('pointerup', e => e.pointerType === 'mouse' && letGo())
  addEventListener('blur', () => {
    since = 0
  })
  // A tap counts when the finger lands, not when it lifts.
  $('prompt').addEventListener('pointerdown', () => coming && reach())
  let throwing, dropping
  if (phone) {
    throwing = game.button('Throw', () => {})
    dropping = game.button('Drop', drop)
    throwing.addEventListener('pointerdown', e => {
      throwing.setPointerCapture(e.pointerId)
      press()
    })
    throwing.addEventListener('pointerup', letGo)
    throwing.addEventListener('pointercancel', () => {
      since = 0
    })
    throwing.addEventListener('contextmenu', e => e.preventDefault())
    buttons()
  }
  function buttons() {
    if (!phone || !throwing) return
    throwing.hidden = !mine || mine.kind === 'marker'
    dropping.hidden = !mine
  }

  /* ---------- A ring around what E would pick up, and around the ball the guide means ----------
     It always faces you and shows through the grass. */
  const hoop = new THREE.RingGeometry(0.88, 1, 40)
  const halo = opacity => {
    const look = { color: 0xffffff, transparent: true, opacity, depthTest: false, depthWrite: false, fog: false }
    const mesh = new THREE.Mesh(hoop, new THREE.MeshBasicMaterial({ ...look, toneMapped: false }))
    mesh.visible = false
    mesh.renderOrder = 5
    scene.add(mesh)
    return mesh
  }
  const picked = halo(0.6),
    meant = halo(0.9)
  // It never gets too small to see from far off.
  function circle(mesh, o, swell, see = SEE) {
    const far = o ? Math.hypot(o.x - me.pos.x, o.z - me.pos.z) : Infinity
    mesh.visible = far < see
    if (!mesh.visible) return
    mesh.position.set(o.x, o.y, o.z)
    mesh.quaternion.copy(game.camera.quaternion)
    mesh.scale.setScalar(Math.max(o.k.r + 0.1, far * 0.025) * swell)
  }
  function rings() {
    const o = mark && !mark.by && !game.busy() ? mark : null,
      next = game.busy() ? null : state.offer?.item
    // What the guide means shows from however far it is, or the card asks for something you can't find.
    circle(meant, o, game.calm ? 1 : 1 + 0.08 * Math.sin(clock * 4), Infinity)
    circle(picked, next && !next.by && next !== o ? next : null, 1)
  }

  /* ---------- Every frame ---------- */
  // Slow and down by your feet. Anything higher is to catch.
  const low = o => o.flight.speed <= 5 && (o.flight.down || o.y - land.at(o.x, o.z, o.y) < 0.5)
  function choose() {
    near = null
    let best = CLOSE
    for (const o of list) {
      o.d = Math.hypot(o.x - me.pos.x, o.z - me.pos.z)
      if (o.by || o.d >= best || Math.abs(o.y - me.pos.y) > 1.6 || (o.flight && !low(o))) continue
      best = o.d
      near = o
    }
  }
  // Walking into a ball sends it off.
  function kick(o) {
    if (o.by || !o.k.rolls || mine === o || clock < (o.kicked ?? 0) || o.flight?.speed > 3) return
    const dx = o.x - me.pos.x,
      dz = o.z - me.pos.z,
      d = Math.hypot(dx, dz),
      pace = Math.hypot(me.vx, me.vz)
    if (d > 0.48 || pace < 1.5 || Math.abs(o.y - o.k.r - me.pos.y) > 0.3 || dx * me.vx + dz * me.vz <= 0) return
    o.kicked = clock + 0.45
    const v = Math.min(11.5, 1.5 + pace * 1.25),
      n = [
        o.i,
        o.x,
        o.z,
        ((me.vx / pace) * 0.75 + (dx / (d || 1)) * 0.25) * v,
        ((me.vz / pace) * 0.75 + (dz / (d || 1)) * 0.25) * v,
      ].map(round)
    kicked('me', n)
    game.tell('kick', n)
  }
  function kicked(by, [i, x, z, vx, vz]) {
    const o = list[i]
    if (!o || o.by) return
    fly(o, by, [x, land.at(x, z, o.y) + o.k.r, z, vx, Math.hypot(vx, vz) * 0.22, vz])
    if (Math.hypot(x - me.pos.x, z - me.pos.z) < 40) note(150, 70, 0.09, { loud: 0.09 })
  }
  function run(o, dt) {
    const f = o.flight
    gather(f)
    f.run(dt, world)
    Object.assign(o, { x: f.x, y: f.y, z: f.z })
    if (f.caught) {
      f.caught = false
      return caught(o, f)
    }
    if (f.knock > 0.9) {
      const loud = Math.min(0.12, f.knock * 0.014) * clamp(1 - Math.hypot(f.x - me.pos.x, f.z - me.pos.z) / 45)
      if (loud > 0.002) o.k.rolls ? note(170, 75, 0.1, { loud }) : whoosh(0.05, 1300, loud)
    }
    f.knock = 0
    if (!f.still) return
    o.flight = null
    o.until = clock + AWAY
    if (f.by === 'me') game.tell('rest', [o.i, o.x, o.y, o.z].map(round))
  }
  function carried(o, dt) {
    const b = (o.body = bodyOf(o.by))
    if (!b) return
    const [palm, along, up, tip = 0] = (o.by === 'me' && !me.third && SEEN[o.kind]) || HELD[o.kind],
      hand = b.userData.bones.handR
    b.userData.holding = o.k.big ? 2 : 1
    hand.updateWorldMatrix(true, false)
    hand.getWorldQuaternion(turn)
    hand.getWorldPosition(toHand)
    toHand.addScaledVector(out.set(-1, 0, 0).applyQuaternion(turn), palm)
    toHand.addScaledVector(out.set(0, -1, 0).applyQuaternion(turn), along)
    toHand.y += up
    // Out of the air or off the ground, it slides the last bit into the hand.
    if (o.ease < 1 && toHand.distanceTo(o.left) < 4) {
      o.ease = Math.min(1, o.ease + dt / SNAP)
      toHand.lerpVectors(o.left, toHand, 1 - (1 - o.ease) ** 2)
    } else o.ease = 1
    Object.assign(o, { x: toHand.x, y: toHand.y, z: toHand.z })
    if (!o.mesh) return
    turn.setFromEuler(tilt.set(tip, b.rotation.y, 0))
    o.mesh.quaternion.slerp(turn, o.ease)
  }
  function pose(o, dt) {
    const { mesh, flight: f } = o
    mesh.position.set(o.x, o.y, o.z)
    if (o.by) return
    if (f) {
      const v = Math.hypot(f.vx, f.vz)
      if (o.k.rolls) {
        // Turning about the way across its path, as something rolling does.
        out.set(f.vz, 0, -f.vx).normalize()
        turn.setFromAxisAngle(out, (v * dt) / o.k.r)
        mesh.quaternion.premultiply(turn)
      } else if (o.kind === 'disc') mesh.rotation.set(0, mesh.rotation.y + dt * 16 * clamp(v / 5), 0)
      else if (!f.down) {
        mesh.rotation.x -= dt * v * 0.9
        mesh.rotation.y += dt * 2
      } else mesh.rotation.x = mesh.rotation.z = 0
    } else if (!o.k.rolls) mesh.rotation.x = mesh.rotation.z = 0
  }

  game.hotkeys?.push(['Actions', 'Click', 'Throw or draw. Hold to throw harder'])
  return {
    key(code) {
      if (code === 'KeyE' && !mine && !state.offer && !state.near) explain(misses.late(clock))
      if (code !== 'KeyQ' || !mine) return false
      drop()
      return true
    },
    offer() {
      // It stays a moment after a press, so one press too many doesn't use whatever you stand beside.
      if (coming || palms.open(clock) || clock < settled)
        return { text: coming?.jump ? 'Jump and catch' : 'Catch', d: -1, act: reach }
      if (!near || mine || me.act === 'lift' || body.userData.limp || game.ride?.kind) return null
      return { text: `Pick up ${near.k.name}`, d: near.d, item: near, act: () => take(near) }
    },
    update(dt) {
      clock += dt
      if (swing > 0 && (swing -= dt) <= 0 && (me.act === 'throw' || me.act === 'catch')) me.act = ''
      if (mine && (body.userData.limp || game.ride?.kind || me.act === 'lift')) drop()
      if ((look -= dt) <= 0) {
        look = 0.12
        choose()
      }
      for (const o of list) {
        if (o.by) carried(o, dt)
        else if (o.flight) run(o, dt)
        else {
          if (o.until && clock > o.until) goHome(o)
          if (o.goal) {
            const k = 1 - Math.exp(-dt * 8)
            o.x += (o.goal[0] - o.x) * k
            o.y += (o.goal[1] - o.y) * k
            o.z += (o.goal[2] - o.z) * k
          }
        }
        if (state.started) kick(o)
        const seen = (o.by || o.flight ? Math.hypot(o.x - me.pos.x, o.z - me.pos.z) : (o.d ?? 999)) < SEE
        if (seen) o.mesh ??= shape(o)
        if (o.mesh) {
          o.mesh.visible = seen && !(o.by && !o.body?.visible)
          if (seen) pose(o, dt)
        }
      }
      watch()
      explain(misses.follow(coming, palms.open(clock), clock))
      rings()
      if (me.act === 'catch') aim(body, 'me')
      for (const [id, p] of others.people) if (p.act === 'catch') aim(p.body, id)
      const show = aiming()
      if (meter.hidden === show) meter.hidden = !show
      if (show) meter.classList.toggle('shot', mine?.kind === 'basketball' && !!game.hoops?.shot())
      if (show) fill.style.transform = `scaleX(${clamp((clock - since) / FULL).toFixed(3)})`
    },
    fresh() {
      for (const o of list) if (o.until) goHome(o)
    },
    hear(id, { k, n }) {
      const o = list[n[0]]
      if (k === 'grab' && o) hold(o, id)
      else if (k === 'catch' && o) {
        hold(o, id)
        slap(o)
      } else if (k === 'lost' && o === mine && o) slip(o)
      else if (k === 'home' && o) goHome(o)
      else if (k === 'kick') kicked(id, n)
      else if (k === 'throw') {
        const q = list.find(q => q.by === id)
        if (q) fly(q, id, n)
        // Someone you blocked can't hit you.
        if (q && !others.people.has(id)) q.flight.hit.add('me')
      } else if (k === 'rest' && o) {
        const [, x, y, z, age = 0] = n
        // They saw it stop before they heard you had it. Yours stands unless you are told it doesn't.
        if (o === mine && clock < o.asked) o.late = n
        else if (!o.by && y > 0 && Math.hypot(o.x - x, o.z - z) < 40 && o.until) {
          // Finish the last of the roll, then settle where they saw it stop.
          o.goal = [x, y, z]
          o.until = clock + AWAY
        } else lay(o, x, y, z, age)
      }
    },
  }
}
