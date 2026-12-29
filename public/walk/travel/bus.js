// The 99 B-Line. It drives its real route through campus, and you can ride it. bus-logic.js says where it is from the time
// alone, so everyone sees it in the same place. Riders say which seat they took, and are drawn in it.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { vancouver } from '../crowd/crowd-plan.js'
import { busAt, JOINT, keepUp, LENGTH, routeOf, SEATS, seatFor, timetable } from './bus-logic.js'

const WIDE = 2.55,
  FLOOR = 0.36,
  ROOF = 3.1,
  SEE = 420,
  BUMP = 2.6 // m/s: any faster and it knocks you over
const BODY = 0xe9ecee,
  BLUE = 0x0f3d6e,
  DARK = 0x1c2226,
  SEAT = 0x2c5a86,
  POLE = 0xe0b325

/* ---------- The bus itself ---------- */
function paint(g, colour) {
  const c = new THREE.Color(colour),
    a = new Float32Array(g.attributes.position.count * 3)
  for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  g.deleteAttribute('uv')
  return g.index ? g.toNonIndexed() : g
}
const box = (w, h, d, x, y, z, c) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c)
const wheel = (x, z) =>
  paint(new THREE.CylinderGeometry(0.48, 0.48, 0.3, 18).rotateZ(Math.PI / 2).translate(x, 0.48, z), DARK)

// One half of the bus. It faces -z, from z = 0 at its front to z = long at its back. Doors are on its right, as in Canada.
function half(long, { nose, doors, axles }) {
  const halfWide = WIDE / 2,
    solid = [],
    glass = []
  solid.push(
    box(WIDE - 0.06, 0.08, long, 0, FLOOR, long / 2, 0x4a5257),
    box(WIDE, 0.3, long, 0, ROOF - 0.15, long / 2, BODY),
    box(WIDE - 0.5, 0.22, long * 0.6, 0, ROOF + 0.1, long / 2, 0xd4d9dc),
  )
  // Wall below the windows, and pillars between them.
  const wall = (side, from, to) => {
    const mid = (from + to) / 2,
      len = to - from
    solid.push(
      box(0.07, 0.62, len, side * halfWide, 1.06, mid, BODY),
      box(0.075, 0.52, len, side * halfWide, 0.5, mid, BLUE),
      box(0.07, 0.42, len, side * halfWide, 2.62, mid, BODY),
    )
    glass.push(box(0.03, 1.06, len, side * halfWide, 1.89, mid, 0xffffff))
    for (let z = from; z <= to + 0.01; z += len / Math.max(1, Math.round(len / 1.55)))
      solid.push(box(0.085, 1.1, 0.09, side * halfWide, 1.89, z, DARK))
  }
  const door = (side, from, to) => {
    glass.push(box(0.03, 2, to - from, side * halfWide, 1.4, (from + to) / 2, 0xffffff))
    solid.push(
      box(0.09, 2.1, 0.06, side * halfWide, 1.4, (from + to) / 2, DARK),
      box(0.07, 0.42, to - from, side * halfWide, 2.62, (from + to) / 2, BODY),
    )
  }
  for (const side of [-1, 1]) {
    let from = 0
    for (const [a, b] of side > 0 ? doors : []) {
      if (a - from > 0.05) wall(side, from, a)
      door(side, a, b)
      from = b
    }
    if (long - from > 0.05) wall(side, from, long)
    for (const z of axles) solid.push(wheel(side * (halfWide - 0.17), z))
  }
  const end = nose ? 0 : long
  solid.push(
    box(WIDE, 0.86, 0.09, 0, 0.72, end, nose ? BODY : BLUE),
    box(WIDE, 0.46, 0.09, 0, 2.62, end, DARK),
    box(0.1, 1.3, 0.1, -halfWide + 0.04, 1.8, end, DARK),
    box(0.1, 1.3, 0.1, halfWide - 0.04, 1.8, end, DARK),
  )
  glass.push(box(WIDE - 0.1, 1.26, 0.03, 0, 1.78, end, 0xffffff))
  for (const x of [-0.95, 0.95])
    solid.push(box(0.3, 0.15, 0.05, x, 0.62, end + (nose ? -0.06 : 0.06), nose ? 0xfff3cf : 0xb3201a))
  // Seats in pairs with an aisle, and yellow poles to hold.
  for (let z = nose ? 2.6 : 1.1; z < long - 0.7; z += 0.86)
    for (const side of [-1, 1]) {
      if (side > 0 && doors.some(([a, b]) => z > a - 0.6 && z < b + 0.4)) continue
      solid.push(
        box(0.86, 0.09, 0.44, side * 0.76, FLOOR + 0.46, z, SEAT),
        box(0.86, 0.62, 0.07, side * 0.76, FLOOR + 0.76, z + 0.24, SEAT),
      )
      if (Math.round(z / 0.86) % 2) solid.push(box(0.035, 2.3, 0.035, side * 0.32, 1.6, z + 0.24, POLE))
    }
  return { solid: mergeGeometries(solid), glass: mergeGeometries(glass) }
}
function sign(w, h, draw) {
  const c = Object.assign(document.createElement('canvas'), { width: 512, height: Math.round((512 * h) / w) }),
    map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, toneMapped: false }))
  mesh.write = (...a) => {
    draw(c.getContext('2d'), c.width, c.height, ...a)
    map.needsUpdate = true
  }
  return mesh
}
const lights = (ctx, W, H, text) => {
  ctx.fillStyle = '#0b0d0e'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#ffb52e'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let size = H * 0.74
  do ctx.font = `700 ${size}px Hanken`
  while (ctx.measureText(text).width > W * 0.94 && (size -= 2) > 10)
  ctx.fillText(text, W / 2, H * 0.54)
}
function buildBus() {
  const look = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1 }),
    pane = new THREE.MeshStandardMaterial({
      color: 0x9db4bd,
      transparent: true,
      opacity: 0.26,
      roughness: 0.06,
      metalness: 0.4,
      depthWrite: false,
    })
  const section = (long, opts) => {
    const g = new THREE.Group(),
      { solid, glass } = half(long, opts)
    g.add(
      Object.assign(new THREE.Mesh(solid, look), { castShadow: true, receiveShadow: true }),
      new THREE.Mesh(glass, pane),
    )
    g.rotation.order = 'YXZ'
    return g
  }
  const front = section(JOINT - 0.5, {
      nose: true,
      doors: [
        [0.5, 1.7],
        [5.4, 6.7],
      ],
      axles: [2.4, 8.2],
    }),
    back = section(LENGTH - JOINT - 0.5, { nose: false, doors: [[3.2, 4.5]], axles: [4.9 - 2.9] }),
    bellows = Object.assign(new THREE.Mesh(paint(new THREE.CylinderGeometry(1.05, 1.05, 2.5, 20), 0x2a2f33), look), {
      castShadow: true,
    }),
    ahead = sign(1.9, 0.36, lights),
    side = sign(1.5, 0.3, lights)
  ahead.position.set(0, 2.63, -0.06)
  ahead.rotation.y = Math.PI
  side.position.set(WIDE / 2 + 0.05, 2.63, 3.4)
  side.rotation.y = Math.PI / 2
  front.add(ahead, side)
  const all = new THREE.Group()
  all.add(front, back, bellows)
  return { all, front, back, bellows, say: text => [ahead, side].forEach(s => s.write(text)) }
}

export default async function make(game) {
  if (game.id !== 'ubcv') return {}
  const { scene, land, me, body, state, others, walls, buildings, cheat } = game
  const data = await fetch('/campuses/ubcv.bus.json')
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null)
  if (!data) return {}
  const route = routeOf(data),
    { line } = route,
    table = timetable(route),
    turn = route.stops.find(t => t.loop).s
  const model = buildBus()
  scene.add(model.all)
  const bus = {}
  let aboard = null, // { yaw, seat }
    far = 0,
    at = 0, // the moment it is drawn at, in seconds
    safe = 0,
    saying = ''
  const p0 = {},
    p1 = {},
    p2 = {},
    p3 = {}

  /* ---------- Where it is ---------- */
  function settle(part, a, b) {
    const ya = land.at(a.x, a.z),
      yb = land.at(b.x, b.z),
      dx = a.x - b.x,
      dz = a.z - b.z
    part.position.set(a.x, ya, a.z)
    part.rotation.set(Math.atan2(ya - yb, Math.hypot(dx, dz)), Math.atan2(-dx, -dz), 0)
  }
  function placeBus() {
    settle(model.front, line.at(bus.s, p0), line.at(bus.s - JOINT + 0.5, p1))
    settle(model.back, line.at(bus.s - JOINT, p2), line.at(bus.s - LENGTH, p3))
    model.bellows.position.set((p1.x + p2.x) / 2, land.at(p1.x, p1.z) + 1.72, (p1.z + p2.z) / 2)
    const text = bus.s < turn - 60 ? '99 UBC B-LINE' : '99 COMMERCIAL–BROADWAY'
    if (text !== saying) model.say((saying = text))
  }
  const now = () => (game.clock?.real ?? vancouver(Date.now())) * 60
  // It waits for nobody. Students in its way step to the side they are on, a moment before it gets there.
  function warn() {
    if (bus.v < 1 || !game.people?.people) return
    const long = 2 + bus.v * 1.1,
      fx = -Math.sin(p0.yaw),
      fz = -Math.cos(p0.yaw)
    for (const p of game.people.people) {
      const dx = p.x - p0.x,
        dz = p.z - p0.z,
        on = dx * fx + dz * fz,
        side = dx * -fz + dz * fx
      if (on < -1 || on > long || Math.abs(side) > WIDE / 2 + 0.4) continue
      const k = side < 0 ? -2.6 : 2.6
      if (!(p.stagger > 0.6)) game.people.nudge?.(p, -fz * k, fx * k)
    }
  }
  // It hit you: off to the side, as a car would.
  function knock(side, c, s) {
    if (bus.v < BUMP || safe > 0 || cheat.god || !state.started) return
    safe = 4
    const push = Math.min(6, bus.v * 0.6),
      out = side < 0 ? -3.2 : 3.2,
      v = { vx: -s * push + c * out, vy: 2.6, vz: -c * push - s * out }
    body.position.copy(me.pos)
    body.rotation.y = me.yaw
    if (game.ragdoll?.(body, v)) game.tell('flop', [v.vx, v.vy, v.vz])
  }
  // The bus is solid: anyone it touches is moved out from beside it.
  const inside = new THREE.Vector3()
  function keepOut(part, long) {
    inside.copy(me.pos).sub(part.position)
    const c = Math.cos(part.rotation.y),
      s = Math.sin(part.rotation.y),
      x = inside.x * c - inside.z * s,
      z = inside.x * s + inside.z * c,
      halfWide = WIDE / 2 + 0.4
    if (Math.abs(x) >= halfWide || z <= -0.4 || z >= long + 0.4) return
    const front = part === model.front && z < 1.2
    if (front) knock(x, c, s)
    if (body.userData.limp) return
    const to = front && bus.v < 1 && Math.abs(x) < 0.9 ? [x, -0.45] : [Math.sign(x || 1) * halfWide, z]
    me.pos.x = part.position.x + to[0] * c + to[1] * s
    me.pos.z = part.position.z - to[0] * s + to[1] * c
  }
  const atPart = (part, x, y, z, out) => out.set(x, y, z).applyEuler(part.rotation).add(part.position)

  /* ---------- Riding it ---------- */
  const seat = new THREE.Vector3(),
    riders = new Map(), // who is in which of SEATS
    sitAt = (n, out) => atPart(model.front, SEATS[n][0], FLOOR - 0.5, SEATS[n][1], out)
  // On the bus you look out of its windows, with your own eyes.
  ;(game.fromBehind ??= []).push(() => Boolean(aboard))
  function getOn() {
    game.ride?.leave?.()
    aboard = { yaw: model.front.rotation.y, seat: seatFor(myId(), riders) }
    tellSeat()
    me.yaw = aboard.yaw
    me.pitch = 0
    me.up = me.vy = 0
    sitAt(aboard.seat, seat)
    me.pos.copy(seat)
    me.act = 'sit'
    body.userData.pose?.('sit')
    game.toast(`${game.phone ? 'The button' : game.keyName('KeyE')} gets you off, wherever the bus is`)
    game.award?.('ride-99')
  }
  function getOff() {
    atPart(model.front, WIDE / 2 + 1.1, 0, 1.1, seat)
    aboard = null
    tellSeat()
    me.act = ''
    body.userData.pose?.('')
    me.pos.set(seat.x, land.at(seat.x, seat.z), seat.z)
    walls.step(me.pos, 0, 0, 0.38, buildings, state.year)
    me.vx = me.vz = me.speed = 0
  }
  const myId = () => game.lobby?.id ?? 0,
    tellSeat = () => game.tell('seat', [aboard ? aboard.seat : -1])
  // Whoever comes in later hears it too, once their game is ready to listen.
  let later = 0
  others.ears.push(m => m.t === 'who' && aboard && (later = 1.2))
  // Everyone else aboard, in their seats. Where they say they are is always a moment old, which on the move is metres behind.
  const theirs = new THREE.Vector3()
  function seatThem() {
    for (const [id, n] of riders) {
      const p = others.people.get(id)
      if (!p) riders.delete(id)
      else if (p.act === 'sit' && p.body.visible && !p.body.userData.limp && !bus.gone) {
        atPart(model.front, SEATS[n][0], FLOOR, SEATS[n][1], theirs)
        if (Math.hypot(p.to.x - theirs.x, p.to.z - theirs.z) > 40) continue
        p.body.position.copy(theirs)
        p.high = theirs.y
        p.body.rotation.y = model.front.rotation.y
      }
    }
  }

  const offered = { text: '', d: 0, act: null }
  const offer = (text, d, act) => Object.assign(offered, { text, d, act })
  busAt(table, (at = now()), bus)
  placeBus()
  return {
    // Where it is, for the maps. Null while it is off campus.
    where: () => (bus.gone ? null : { x: p0.x, z: p0.z, yaw: p0.yaw }),
    get bus() {
      return bus
    },
    // For the cars, which keep out of its way.
    line,
    long: LENGTH,
    offer() {
      if (aboard) return offer('Get off', 0, getOff)
      if (cheat.fly || body.userData.limp) return null
      if (far < 30 && bus.v < 0.4 && !bus.gone) {
        atPart(model.front, WIDE / 2 + 0.6, 0, 1.1, seat)
        const d = Math.hypot(seat.x - me.pos.x, seat.z - me.pos.z)
        if (d < 3.2) return offer('Get on the 99', d, getOn)
      }
      return null
    },
    // No shoving or flopping from your seat.
    key(code) {
      return Boolean(aboard) && (code === 'KeyF' || code === 'KeyX')
    },
    // Seated, your legs do nothing.
    move() {
      return Boolean(aboard)
    },
    update(dt) {
      // Far away it isn't drawn, but it still moves on the maps and comes back round to you.
      line.at(bus.s, p0)
      far = Math.hypot(p0.x - me.pos.x, p0.z - me.pos.z)
      busAt(table, (at = keepUp(at, now(), dt)), bus)
      safe -= dt
      if (far < 220 && !bus.gone) warn()
      // The map or a cheat took you somewhere else, or someone knocked you over.
      if (aboard && (cheat.fly || body.userData.limp || seat.distanceTo(me.pos) > 1.5)) {
        aboard = null
        tellSeat()
        if (me.act === 'sit') me.act = ''
        if (!body.userData.limp) body.userData.pose?.('')
      }
      if (aboard && (bus.gone > 0 || bus.s > line.length - 70)) {
        getOff()
        game.toast('That’s as far as this campus goes')
      }
      model.all.visible = !bus.gone && far < SEE
      if (model.all.visible) {
        placeBus()
        if (riders.size) seatThem()
        if (!aboard && !cheat.fly && far < 24 && !me.up && !body.userData.limp) {
          keepOut(model.front, JOINT)
          keepOut(model.back, LENGTH - JOINT)
        }
      }
      if (aboard) {
        if (later > 0 && (later -= dt) <= 0) tellSeat()
        sitAt(aboard.seat, seat)
        me.pos.copy(seat)
        me.speed = 0
        me.yaw += Math.atan2(
          Math.sin(model.front.rotation.y - aboard.yaw),
          Math.cos(model.front.rotation.y - aboard.yaw),
        )
        aboard.yaw = model.front.rotation.y
      }
    },
    hear(id, { k, n: [seat] }) {
      if (k !== 'seat') return
      if (!SEATS[seat]) return void riders.delete(id)
      riders.set(id, seat)
      if (seat !== aboard?.seat) return
      // You both took it in the same moment. One of you moves, and both hear where to.
      aboard.seat = seatFor(myId(), new Map([...riders, [myId(), seat]]))
      tellSeat()
    },
    // A new server, and other people in it.
    fresh: () => riders.clear(),
    // For tests and for looking at things.
    riders,
    get seat() {
      return aboard?.seat ?? null
    },
    camera() {
      // Before anyone is posed: how high the bench is over the floor. inside.js says 0 for everyone outdoors.
      for (const id of riders.keys()) {
        const p = others.people.get(id)
        if (p?.act === 'sit') p.body.userData.seat = 0.5
      }
      if (!aboard) return
      const { camera } = game
      camera.position.set(me.pos.x, me.pos.y + 1.66, me.pos.z)
      camera.updateMatrixWorld()
    },
  }
}
