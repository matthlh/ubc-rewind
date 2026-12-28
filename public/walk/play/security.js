// Security guards on their rounds. Everyone sees them in the same places, because the time decides where they are.
// Draw in front of one and they run after you, take the marker, and walk you away from it.
import * as THREE from 'three'
import { label, makePerson, stroll } from '../people/people.js'
import { lerp, wrap } from '../engine/maths.js'
import { note } from '../engine/sounds.js'

// Rounds walked there and back, along real paths: past the E, along Main Mall and the Nest, and by Orchard Commons.
export const ROUNDS = [
  [
    [118.5, 342.4],
    [114.3, 350.1],
    [97.4, 317.7],
    [84.6, 370.9],
    [101.5, 381.4],
    [107.9, 382.2],
    [112.3, 382.7],
    [152.1, 379],
    [166, 404.7],
  ],
  [
    [163.7, -85],
    [126.7, -63.7],
    [78.8, -152.4],
    [23.8, -151.9],
    [-68.8, -102.3],
    [-106.4, -116.2],
    [-113.5, -119.8],
    [-125, -113.2],
    [-161.8, -182.5],
    [-155.7, -197.9],
    [-153.3, -209.6],
    [-142.1, -194],
    [-120.7, -205.5],
  ],
  [
    [67.6, 579.4],
    [45.2, 591.3],
    [66.3, 627.5],
    [68.2, 628.4],
    [180.7, 569.5],
    [175.2, 557.3],
    [102.3, 539],
    [82.7, 501.3],
    [92.5, 496.2],
  ],
]
const STROLL = 1.15, // m/s
  RUN = 7.8, // slower than you can run
  SIGHT = 18,
  GIVE_UP = 16, // seconds
  WALK_OFF = 8, // seconds, at 3 m/s
  SHOW = 90

// People in dark jackets, with no backpack for the vest to go through.
const LOOKS = [4025, 4063, 4290]
// A yellow vest with a pale band, just outside the jacket: height, half width, then how deep it is in front and behind.
function VEST() {
  const YELLOW = new THREE.Color(0xd8ee2f),
    PALE = new THREE.Color(0xe9ecec),
    rings = [
      [0.99, 0.176, 0.133, 0.133, YELLOW],
      [1.09, 0.176, 0.136, 0.13, YELLOW],
      [1.09, 0.177, 0.137, 0.131, PALE],
      [1.14, 0.18, 0.14, 0.13, PALE],
      [1.14, 0.18, 0.14, 0.13, YELLOW],
      [1.24, 0.196, 0.152, 0.138, YELLOW],
      [1.31, 0.2, 0.158, 0.146, YELLOW],
      [1.36, 0.19, 0.152, 0.148, YELLOW],
    ],
    N = 28,
    at = [],
    ink = [],
    tris = []
  rings.forEach(([y, wide, front, back, c], r) => {
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2,
        // Squarer than an ellipse, like a chest.
        q = 1 / (Math.abs(Math.cos(a)) ** 2.4 + Math.abs(Math.sin(a)) ** 2.4) ** (1 / 2.4)
      at.push(Math.cos(a) * q * wide, y - 1.1, -Math.sin(a) * q * (Math.sin(a) > 0 ? front : back) - 0.006)
      ink.push(c.r, c.g, c.b)
      if (r) {
        const j = (i + 1) % N,
          [p, k] = [(r - 1) * N, r * N]
        tris.push(p + i, p + j, k + j, p + i, k + j, k + i)
      }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(ink, 3))
  g.setIndex(tris)
  g.computeVertexNormals()
  return g
}

// Where a guard is on their rounds at a time in seconds: { x, z, yaw }.
export function onRounds(points, seconds) {
  const legs = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1])),
    whole = legs.reduce((a, b) => a + b, 0),
    s = (seconds * STROLL) % (whole * 2),
    back = s > whole
  let d = back ? whole * 2 - s : s,
    i = 0
  while (i < legs.length - 1 && d > legs[i]) d -= legs[i++]
  const [a, b] = [points[i], points[i + 1]],
    k = Math.min(1, d / legs[i]),
    dx = (b[0] - a[0]) * (back ? -1 : 1),
    dz = (b[1] - a[1]) * (back ? -1 : 1)
  return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), yaw: Math.atan2(-dx, -dz) }
}

export default function make(game) {
  if (game.id !== 'ubcv') return {}
  const { scene, me, body, land, walls, buildings, state, others } = game
  // mode: rounds, notice, chase, escort, back. by: 'me' if they are after you here, or the player they are after.
  const guards = ROUNDS.map((points, i) => ({
    i,
    points,
    mode: 'rounds',
    by: 0,
    t: 0,
    x: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    body: null,
    goal: null,
    heard: 0,
    limp: false,
  }))
  let clock = 0,
    told = 0,
    taken = null, // the guard walking you away
    heading = 0,
    stuck = 0,
    from = null

  function dress(g) {
    const b = (g.body = makePerson(LOOKS[g.i])),
      sign = label('!', { size: 34 })
    const vest = new THREE.Mesh(VEST(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }))
    ;(b.userData.bones.chest ?? b).add(vest)
    b.add(label('Security', { size: 20 }))
    sign.position.y += 0.4
    sign.visible = false
    g.sign = sign
    b.add(sign)
    scene.add(b)
    g.entry = {
      body: b,
      name: 'Security',
      get pos() {
        return b.position
      },
      shove(vx, vz, power) {
        if (g.limp || !game.ragdoll) return
        if (power < 0.45) return walk(g, vx * 0.4, vz * 0.4)
        g.limp = true
        if (g === taken) letGo()
        game.ragdoll(b, { vx, vy: 0.5 + power * 1.3, vz }, (x, z) => {
          g.limp = false
          g.x = x
          g.z = z
          if (g.by === 'me') g.t = 0
        })
      },
    }
    game.crowd.add(g.entry)
  }
  const step = { x: 0, z: 0 }
  function walk(g, dx, dz) {
    step.x = g.x
    step.z = g.z
    walls.step(step, dx, dz, 0.35, buildings, state.year)
    g.x = step.x
    g.z = step.z
  }
  // Towards somewhere, at up to v m/s. Returns how far is left.
  function towards(g, x, z, v, dt) {
    const dx = x - g.x,
      dz = z - g.z,
      d = Math.hypot(dx, dz)
    if (d > 0.05) {
      const go = Math.min(d, v * dt)
      walk(g, (dx / d) * go, (dz / d) * go)
      g.yaw += wrap(Math.atan2(-dx, -dz) - g.yaw) * (1 - Math.exp(-dt * 9))
    }
    return d
  }
  const mode = (g, m) => {
    g.mode = m
    g.t = 0
    if (g.sign) g.sign.visible = m === 'notice' || m === 'chase'
  }
  const say = g => {
    told = clock
    game.tell('chase', [
      g.i,
      g.by === 'me' ? (g.mode === 'escort' ? 2 : 1) : 0,
      ...[g.x, g.z].map(v => Math.round(v * 100) / 100),
    ])
  }
  function done(g) {
    if (g.by === 'me') {
      g.by = 0
      say(g)
    }
    g.by = 0
    mode(g, 'back')
  }

  // Somebody drew something, here. marker.js calls this for what you draw.
  game.drew = (x, z) => {
    if (taken || guards.some(g => g.by === 'me')) return
    for (const g of guards) {
      if (g.by || g.limp || !g.body?.visible || (g.mode !== 'rounds' && g.mode !== 'back')) continue
      const dx = me.pos.x - g.x,
        dz = me.pos.z - g.z,
        d = Math.hypot(dx, dz) || 0.01
      if (d > SIGHT || (d > 6 && (-Math.sin(g.yaw) * dx - Math.cos(g.yaw) * dz) / d < 0)) continue
      if (walls.look(g.x, g.z, dx / d, dz / d, d, state.year)) continue
      from = { x, z }
      g.by = 'me'
      mode(g, 'notice')
      say(g)
      note(1900, 2300, 0.16, { type: 'square', loud: 0.03 })
      note(2100, 2350, 0.3, { type: 'square', loud: 0.03, wait: 0.2 })
      game.toast('Security saw that. Run!')
      return
    }
  }
  function grab(g) {
    taken = g
    stuck = 0
    mode(g, 'escort')
    say(g)
    game.hands?.home()
    game.toast('Caught. Security takes the marker and walks you away.')
    // Whichever way is open for longest, and leads away from the drawing.
    let best = -Infinity
    const away = Math.atan2(-(me.pos.x - from.x), -(me.pos.z - from.z))
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8,
        hit = walls.look(me.pos.x, me.pos.z, -Math.sin(a), -Math.cos(a), 27, state.year),
        score = Math.min(27, hit?.t ?? 27) + Math.cos(a - away) * 6
      if (score > best) {
        best = score
        heading = a
      }
    }
  }
  function letGo() {
    const g = taken
    taken = null
    if (g) done(g)
  }

  function act(g, dt) {
    g.t += dt
    const on = onRounds(g.points, Date.now() / 1000 + g.i * 97),
      was = [g.x, g.z]
    if (g.limp) return
    if (g.by && g.by !== 'me') {
      // Somebody else is being chased, and tells us where.
      if (clock - g.heard > 2.5) return done(g)
      if (g.goal) towards(g, ...g.goal, 12, dt)
    } else if (g.mode === 'rounds') Object.assign(g, on)
    else if (g.mode === 'notice') {
      g.yaw += wrap(Math.atan2(g.x - me.pos.x, g.z - me.pos.z) - g.yaw) * (1 - Math.exp(-dt * 8))
      if (g.t > 0.9) mode(g, 'chase')
    } else if (g.mode === 'chase') {
      const d = towards(g, me.pos.x, me.pos.z, RUN, dt)
      if (
        d < 1.2 &&
        Math.abs(land.at(g.x, g.z) - me.pos.y) < 1.2 &&
        !body.userData.limp &&
        !game.ride?.kind &&
        me.act !== 'lift'
      )
        grab(g)
      else if (g.t > GIVE_UP || d > 45) {
        game.toast('Security gave up.')
        done(g)
      }
    } else if (g.mode === 'escort') {
      // At your shoulder, turned the way you are going.
      const x = me.pos.x + Math.cos(heading) * 0.62,
        z = me.pos.z - Math.sin(heading) * 0.62
      towards(g, x, z, 6, dt)
      g.yaw = heading
    } else if (towards(g, on.x, on.z, Math.hypot(g.x - me.pos.x, g.z - me.pos.z) > 45 ? 12 : 2.8, dt) < 0.6 || g.t > 60)
      mode(g, 'rounds')
    g.speed = lerp(g.speed, Math.min(12, Math.hypot(g.x - was[0], g.z - was[1]) / Math.max(dt, 0.001)), 0.2)
    if (g.by === 'me' && clock - told > 0.25) say(g)
  }

  return {
    move(dt) {
      if (!taken) return
      const g = taken
      if (body.userData.limp || g.t > WALK_OFF || stuck > 1.2) {
        letGo()
        return
      }
      const k = 1 - Math.exp(-dt * 6)
      me.vx += (-Math.sin(heading) * 3 - me.vx) * k
      me.vz += (-Math.cos(heading) * 3 - me.vz) * k
      me.yaw += wrap(heading - me.yaw) * (1 - Math.exp(-dt * 3))
      game.glide(dt)
      stuck = me.speed < 1 && g.t > 0.6 ? stuck + dt : 0
      return true
    },
    update(dt) {
      clock += dt
      for (const g of guards) {
        act(g, dt)
        const d2 = (g.x - me.pos.x) ** 2 + (g.z - me.pos.z) ** 2,
          seen = d2 < SHOW * SHOW
        if (seen && !g.body) dress(g)
        if (!g.body) continue
        g.body.visible = seen
        if (!seen || g.limp) continue
        g.body.position.set(g.x, land.at(g.x, g.z), g.z)
        g.body.rotation.set(0, g.yaw, 0)
        stroll(g.body, g.speed, dt, d2)
      }
    },
    hear(id, { k, n: [i, m, x, z] }) {
      const g = k === 'chase' && guards[i]
      if (!g || g.by === 'me') return
      if (!m) {
        if (g.by === id) done(g)
        return
      }
      g.by = id
      g.heard = clock
      g.goal = [x, z]
      if (g.mode !== (m === 2 ? 'escort' : 'chase')) mode(g, m === 2 ? 'escort' : 'chase')
    },
    guards,
  }
}
