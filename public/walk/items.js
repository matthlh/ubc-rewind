// Things lying around campus to pick up, carry and throw. items-logic.js has the list and how they fly.
// E picks up, H puts down, and a click throws: hold it for a harder throw. Walking into a ball kicks it.
import * as THREE from 'three'
import { closest, inside } from './campus.js'
import { AWAY, Flight, hits, ITEMS, KINDS, throwSpeed } from './items-logic.js'
import { INKS } from './marker-logic.js'
import { clamp } from './maths.js'
import { ball, box, build, note, painted, tube, whoosh } from './toys.js'

const SEE = 55, // metres
  CLOSE = 1.9,
  FULL = 0.9, // seconds of holding the button for the hardest throw
  OUT = 0.45 // how far in front of you it leaves your hand

/* ---------- What they look like. Middle at the origin, lowest point at -r ---------- */
const ring = (r, rx, ry, colour) => painted(new THREE.TorusGeometry(r, 0.0035, 5, 32).rotateX(rx).rotateY(ry), colour)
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
  cone: () => [
    box(0.36, 0.03, 0.36, 0, -0.225, 0, 0xe2601b),
    tube(0.13, 0.095, 0.15, 0, -0.21, 0, 0xe2601b, 18),
    tube(0.095, 0.068, 0.12, 0, -0.06, 0, 0xf4f4f0, 18),
    tube(0.068, 0.028, 0.18, 0, 0.06, 0, 0xe2601b, 18),
  ],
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
}
// Your own, seen through your eyes: high enough to see, low enough to see past.
const LOW = { backpack: -0.12, cone: -0.2 }

export default function make(game) {
  if (game.id !== 'ubcv') return {}
  const { scene, me, body, land, walls, buildings, state, others, phone, canvas, el, $, store } = game,
    shapes = new Map(),
    toHand = new THREE.Vector3(),
    out = new THREE.Vector3(),
    turn = new THREE.Quaternion()
  let clock = 0,
    mine = null, // what you hold
    near = null,
    look = 0,
    since = 0, // when the button went down, 0 for up
    swing = 0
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
    mesh.rotation.y = o.i * 1.7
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
    Object.assign(o, { by, flight: null, goal: null, until: Infinity })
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
    Object.assign(o, { goal: null, until: clock + AWAY, x: n[0], y: n[1], z: n[2] })
  }
  const round = v => Math.round(v * 1000) / 1000

  function take(o) {
    if (mine || o.by) return
    hold(o, 'me')
    game.tell('grab', [o.i])
    note(300, 520, 0.09, { loud: 0.03 })
    const seen = store.get('rewind-hands', 0)
    if (!phone && seen < 4) {
      store.set('rewind-hands', seen + 1)
      game.toast(
        o.kind === 'marker'
          ? `Hold the mouse button to draw on walls and the ground. ${game.keyName('KeyQ')} puts it down.`
          : `Click to throw, and hold for a harder throw. ${game.keyName('KeyQ')} puts it down.`,
      )
    }
  }
  function release(v) {
    const o = mine,
      sin = Math.sin(me.yaw),
      cos = Math.cos(me.yaw),
      from = { x: me.pos.x - sin * OUT + cos * 0.18, y: me.pos.y + 1.5, z: me.pos.z - cos * OUT - sin * 0.18 }
    // Your arm may be through a wall, but what you throw is not.
    world.block(from, o.k.r)
    const n = [from.x, from.y, from.z, ...v].map(round)
    fly(o, 'me', n)
    game.tell('throw', n)
  }
  function toss(power) {
    if (!mine || body.userData.limp) return
    release(throwSpeed(me.yaw, me.pitch, power, [me.vx, me.vz]))
    if (!me.act) {
      me.act = 'throw'
      swing = 0.45
    }
    whoosh(0.18, 700 + power * 900, 0.03 + power * 0.05)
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
    drop,
    home,
    hold: o => take(o),
    list,
  }

  /* ---------- The world, for a ball ---------- */
  const world = {
    ground: (x, z) => land.at(x, z),
    block(p, r) {
      let n = null
      for (const l of game.lumps ?? []) {
        const d = Math.hypot(p.x - l.x, p.z - l.z),
          up = (p.y - l.base) / l.top,
          wide = l.low + (l.high - l.low) * clamp(up)
        if (d > wide + r || p.y > l.base + l.top + r || up < 0) continue
        if ((p.oy ?? p.y) >= l.base + l.top - 0.02 && d < l.high + r) {
          p.y = l.base + l.top + r
          n = [0, 1, 0]
        } else {
          const nx = (p.x - l.x) / (d || 1),
            nz = (p.z - l.z) / (d || 1)
          p.x = l.x + nx * (wide + r)
          p.z = l.z + nz * (wide + r)
          n = [nx * 0.98, 0.2, nz * 0.98]
        }
      }
      const low = land.at(p.x, p.z)
      for (const c of walls.near(p.x, p.z, 0.8)) {
        for (const { w, b } of c.walls) {
          if (b.year > state.year || p.y > b.floor + b.height) continue
          const at = closest(w, p.x, p.z),
            side = (p.x - at.x) * w.nx + (p.z - at.z) * w.nz
          if (at.d >= r || side < -0.6) continue
          const k = r - (side >= 0 ? at.d : -at.d)
          p.x += w.nx * k
          p.z += w.nz * k
          n = [w.nx, 0, w.nz]
        }
        if (p.y < low + 3)
          for (const [x, z, t] of c.trunks) {
            const dx = p.x - x,
              dz = p.z - z,
              d = Math.hypot(dx, dz) || 0.001
            if (t < 0 || d >= t + r) continue
            p.x = x + (dx / d) * (t + r)
            p.z = z + (dz / d) * (t + r)
            n = [dx / d, 0, dz / d]
          }
      }
      if (n || p.y < low + 2.5 || p.vy > 0) return n
      // Coming down on a roof.
      for (const b of buildings) {
        const top = b.floor + b.height + r
        if (b.year > state.year || p.y > top || p.x < b.box[0] || p.x > b.box[1] || p.z < b.box[2] || p.z > b.box[3])
          continue
        if (!inside(b, p.x, p.z)) continue
        p.y = top
        return [0, 1, 0]
      }
      return n
    },
    // Who it hits, after every step. Each person once a throw.
    each(f) {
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
      if (close(p)) beside.push({ key: c, x: p.x, y: p.y ?? land.at(p.x, p.z), z: p.z, hit: c.shove })
    }
  }
  const xyz = p => ({ x: p.x, y: p.y, z: p.z })

  /* ---------- Buttons ---------- */
  const meter = el('div', { className: 'power', hidden: true }, el('i')),
    fill = meter.firstChild
  $('hud').append(meter)
  const press = () => {
    if (mine && mine.kind !== 'marker') since = clock || 0.001
  }
  const letGo = () => {
    if (since && mine) toss(clamp((clock - since) / FULL))
    since = 0
  }
  game.hands.press = press
  game.hands.letGo = letGo
  document.addEventListener('pointerdown', e => {
    if (e.button === 0 && e.pointerType === 'mouse' && document.pointerLockElement === canvas) press()
  })
  document.addEventListener('pointerup', e => e.pointerType === 'mouse' && letGo())
  addEventListener('blur', () => {
    since = 0
  })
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

  /* ---------- Every frame ---------- */
  function choose() {
    near = null
    let best = CLOSE
    for (const o of list) {
      o.d = Math.hypot(o.x - me.pos.x, o.z - me.pos.z)
      if (o.by || o.d >= best || Math.abs(o.y - me.pos.y) > 1.6 || (o.flight && o.flight.speed > 5)) continue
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
    fly(o, by, [x, land.at(x, z) + o.k.r, z, vx, Math.hypot(vx, vz) * 0.22, vz])
    if (Math.hypot(x - me.pos.x, z - me.pos.z) < 40) note(150, 70, 0.09, { loud: 0.09 })
  }
  function run(o, dt) {
    const f = o.flight
    gather(f)
    f.run(dt, world)
    Object.assign(o, { x: f.x, y: f.y, z: f.z })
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
  function carried(o) {
    const b = (o.body = bodyOf(o.by))
    if (!b) return
    const [palm, along, up, tip = 0] = HELD[o.kind],
      hand = b.userData.bones.handR
    b.userData.holding = o.k.big ? 2 : 1
    hand.updateWorldMatrix(true, false)
    hand.getWorldQuaternion(turn)
    hand.getWorldPosition(toHand)
    toHand.addScaledVector(out.set(-1, 0, 0).applyQuaternion(turn), palm)
    toHand.addScaledVector(out.set(0, -1, 0).applyQuaternion(turn), along)
    toHand.y += o.by === 'me' && !me.third ? (LOW[o.kind] ?? up) : up
    Object.assign(o, { x: toHand.x, y: toHand.y, z: toHand.z })
    o.mesh?.rotation.set(tip, b.rotation.y, 0, 'YXZ')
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

  game.hotkeys?.push(['Do things', 'Click', 'Throw or draw. Hold to throw harder'])
  return {
    key(code) {
      if (code !== 'KeyQ' || !mine) return false
      drop()
      return true
    },
    offer() {
      if (!near || mine || me.act === 'lift' || body.userData.limp || game.ride?.kind) return null
      return { text: `Pick up ${near.k.name}`, d: near.d, act: () => take(near) }
    },
    update(dt) {
      clock += dt
      if (swing > 0 && (swing -= dt) <= 0 && me.act === 'throw') me.act = ''
      if (mine && (body.userData.limp || game.ride?.kind || me.act === 'lift')) drop()
      if ((look -= dt) <= 0) {
        look = 0.12
        choose()
      }
      for (const o of list) {
        if (o.by) carried(o)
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
      const show = Boolean(since && mine)
      if (meter.hidden === show) meter.hidden = !show
      if (show) fill.style.transform = `scaleX(${clamp((clock - since) / FULL).toFixed(3)})`
    },
    fresh() {
      for (const o of list) if (o.until) goHome(o)
    },
    hear(id, { k, n }) {
      const o = list[n[0]]
      if (k === 'grab' && o) hold(o, id)
      else if (k === 'lost' && o === mine && o) goHome(o)
      else if (k === 'home' && o) goHome(o)
      else if (k === 'kick') kicked(id, n)
      else if (k === 'throw') {
        const q = list.find(q => q.by === id)
        if (q) fly(q, id, n)
        // Someone you blocked can't hit you.
        if (q && !others.people.has(id)) q.flight.hit.add('me')
      } else if (k === 'rest' && o) {
        const [, x, y, z, age = 0] = n
        if (!o.by && y > 0 && Math.hypot(o.x - x, o.z - z) < 40 && o.until) {
          // Finish the last of the roll, then settle where they saw it stop.
          o.goal = [x, y, z]
          o.until = clock + AWAY
        } else lay(o, x, y, z, age)
      }
    },
  }
}
