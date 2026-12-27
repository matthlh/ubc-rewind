// The 99 B-Line. It drives its real route through campus. Ride it, or race it to the loop.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clock, drive, JOINT, LENGTH, newBus, raceOf, routeOf } from './bus-logic.js'
import { standAt } from './spots.js'

const WIDE = 2.55,
  FLOOR = 0.36,
  ROOF = 3.1,
  BEST = 'rewind-race99',
  SEE = 420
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
  const H = WIDE / 2,
    solid = [],
    glass = []
  solid.push(
    box(WIDE - 0.06, 0.08, long, 0, FLOOR, long / 2, 0x4a5257),
    box(WIDE, 0.3, long, 0, ROOF - 0.15, long / 2, BODY),
    box(WIDE - 0.5, 0.22, long * 0.6, 0, ROOF + 0.1, long / 2, 0xd4d9dc),
  )
  for (const side of [-1, 1]) {
    // Wall below the windows and pillars between them, left open at the doors.
    const gaps = side > 0 ? doors : []
    let from = 0
    for (const [a, b] of [...gaps, [long, long]]) {
      if (a - from > 0.05) {
        const mid = (from + a) / 2,
          len = a - from
        solid.push(
          box(0.07, 0.62, len, side * H, 1.06, mid, BODY),
          box(0.075, 0.52, len, side * H, 0.5, mid, BLUE),
          box(0.07, 0.42, len, side * H, 2.62, mid, BODY),
        )
        glass.push(box(0.03, 1.06, len, side * H, 1.89, mid, 0xffffff))
        for (let z = from; z <= a + 0.01; z += len / Math.max(1, Math.round(len / 1.55)))
          solid.push(box(0.085, 1.1, 0.09, side * H, 1.89, z, DARK))
      }
      if (b > a) {
        glass.push(box(0.03, 2, b - a, side * H, 1.4, (a + b) / 2, 0xffffff))
        solid.push(
          box(0.09, 2.1, 0.06, side * H, 1.4, (a + b) / 2, DARK),
          box(0.07, 0.42, b - a, side * H, 2.62, (a + b) / 2, BODY),
        )
      }
      from = b
    }
    for (const z of axles) solid.push(wheel(side * (H - 0.17), z))
  }
  const end = nose ? 0 : long
  solid.push(
    box(WIDE, 0.86, 0.09, 0, 0.72, end, nose ? BODY : BLUE),
    box(WIDE, 0.46, 0.09, 0, 2.62, end, DARK),
    box(0.1, 1.3, 0.1, -H + 0.04, 1.8, end, DARK),
    box(0.1, 1.3, 0.1, H - 0.04, 1.8, end, DARK),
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
const lights = (g, W, H, text) => {
  g.fillStyle = '#0b0d0e'
  g.fillRect(0, 0, W, H)
  g.fillStyle = '#ffb52e'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  let size = H * 0.74
  do g.font = `700 ${size}px Hanken`
  while (g.measureText(text).width > W * 0.94 && (size -= 2) > 10)
  g.fillText(text, W / 2, H * 0.54)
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
  const { scene, land, me, state, store, body, crowd, el, $, buildings, walls, cheat } = game
  const data = await fetch('/campuses/ubcv.bus.json')
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null)
  if (!data) return {}
  const route = routeOf(data),
    race = raceOf(route),
    { line } = route,
    turn = route.stops.find(t => t.loop).s
  const model = buildBus()
  scene.add(model.all)
  let bus = newBus(line.length * 0.3),
    aboard = null,
    run = null,
    far = 0,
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
  // Clear road in front of the bumper, up to 26 m. It waits for students and for you.
  const spot = {}
  function gapAhead() {
    let gap = Infinity
    const check = (x, z) => {
      if (Math.abs(x - p0.x) > 30 || Math.abs(z - p0.z) > 30) return
      for (let d = 1; d <= 26; d += 1.5) {
        line.at(bus.s + d, spot)
        if (Math.hypot(spot.x - x, spot.z - z) < 1.75) {
          gap = Math.min(gap, d - 2)
          return
        }
      }
    }
    if (!aboard) check(me.pos.x, me.pos.z)
    const you = gap
    for (const c of crowd) check(c.pos.x, c.pos.z)
    for (const c of game.traffic?.cars ?? []) for (const p of c.body) check(p.x, p.z)
    blocked = you < 6 && you <= gap
    return gap
  }
  let blocked = false
  // The bus is solid: anyone it touches is moved out from beside it.
  const inside = new THREE.Vector3()
  function keepOut(part, long) {
    inside.copy(me.pos).sub(part.position)
    const c = Math.cos(part.rotation.y),
      s = Math.sin(part.rotation.y),
      x = inside.x * c - inside.z * s,
      z = inside.x * s + inside.z * c,
      H = WIDE / 2 + 0.4
    if (Math.abs(x) >= H || z <= -0.4 || z >= long + 0.4) return
    const to = z < 0.8 && Math.abs(x) < 0.9 ? [x, -0.45] : [Math.sign(x || 1) * H, z]
    me.pos.x = part.position.x + to[0] * c + to[1] * s
    me.pos.z = part.position.z - to[0] * s + to[1] * c
  }
  const atPart = (part, x, y, z, out) => out.set(x, y, z).applyEuler(part.rotation).add(part.position)

  /* ---------- Riding it ---------- */
  const seat = new THREE.Vector3(),
    SEATED = [-0.98, FLOOR - 0.5, 3.4]
  function getOn() {
    game.ride?.leave?.()
    aboard = { yaw: model.front.rotation.y }
    me.yaw = aboard.yaw
    me.pitch = 0
    me.up = me.vy = 0
    atPart(model.front, ...SEATED, seat)
    me.pos.copy(seat)
    me.act = 'sit'
    body.userData.pose?.('sit')
    game.toast('E asks the driver to stop')
    game.award?.('ride-99')
  }
  function getOff() {
    atPart(model.front, WIDE / 2 + 1.1, 0, 1.1, seat)
    aboard = null
    me.act = ''
    body.userData.pose?.('')
    me.pos.set(seat.x, land.at(seat.x, seat.z), seat.z)
    me.vx = me.vz = me.speed = 0
  }

  /* ---------- Racing it ---------- */
  const chip = el('div', { className: 'bus-race', hidden: true }),
    big = el('strong'),
    small = el('span'),
    quit = el(
      'button',
      { type: 'button', className: 'quiet', onclick: quitRace },
      'Quit ',
      el('kbd', { textContent: 'G' }),
    )
  chip.append(big, small, quit)
  $('hud').append(chip)
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(5, 5, 60, 32, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xff8a2a,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    }),
  )
  line.at(race.end, spot)
  const goal = { x: spot.x, z: spot.z }
  beam.position.set(goal.x, land.at(goal.x, goal.z) + 28, goal.z)
  beam.visible = false
  scene.add(beam)
  function startRace() {
    if (aboard) getOff()
    $('card').close?.()
    bus = newBus(race.start)
    placeBus()
    // Beside the bus, on its left, facing the same way.
    const yaw = p0.yaw,
      x = p0.x - Math.cos(yaw) * 3.7,
      z = p0.z + Math.sin(yaw) * 3.7
    game.ride?.leave?.()
    me.pos.set(x, land.at(x, z), z)
    me.vx = me.vz = me.vy = me.up = me.speed = 0
    me.yaw = yaw
    me.pitch = 0
    const mounted = game.ride?.mount?.('scooter', yaw)
    run = { t: -3, bus: null, held: 0, fair: true, at: { x, z } }
    beam.visible = true
    chip.hidden = false
    if (!mounted) game.toast('No scooter this time. Run!')
  }
  function quitRace() {
    endRace('You left the race')
    if (!game.busy()) game.resume()
  }
  function endRace(note) {
    run = null
    beam.visible = false
    chip.hidden = true
    if (note) game.toast(note)
  }
  function finish() {
    const { t, bus: theirs, fair } = run,
      won = theirs === null,
      best = store.get(BEST, null),
      record = won && fair && (best === null || t < best)
    if (record) store.set(BEST, t)
    // If you won, let the bus finish in our heads to say by how much.
    let late = 0
    const ghost = { ...bus }
    while (won && ghost.s < race.end - 1 && late < 300) {
      drive(ghost, route, 0.1)
      late += 0.1
    }
    endRace()
    game.card(
      won ? 'You beat the 99!' : 'The 99 won',
      el('p', { className: 'bus-time', textContent: clock(t) }),
      el('p', {
        textContent: `${won ? 'The bus was' : 'You were'} ${(won ? late : t - theirs).toFixed(1)} seconds behind.`,
      }),
      (best !== null || record) &&
        el('p', { textContent: record ? 'That’s your best time.' : `Your best: ${clock(best)}` }),
      !fair && el('p', { className: 'hint', textContent: 'You cheated or used the map, so this one isn’t saved.' }),
      el('button', { className: 'primary', type: 'button', textContent: 'Race again', onclick: startRace }),
    )
  }
  function tickRace(dt) {
    run.t += dt
    if (run.t < 0) {
      big.textContent = String(Math.ceil(-run.t))
      small.textContent = 'Get to the orange light first'
      return
    }
    if (cheat.speed > 1 || cheat.jump || cheat.fly || (cheat.time ?? 1) !== 1) run.fair = false
    // Nobody covers 12 m between two frames without the map or a cheat.
    if (Math.hypot(me.pos.x - run.at.x, me.pos.z - run.at.z) > 12) run.fair = false
    run.at.x = me.pos.x
    run.at.z = me.pos.z
    if (run.bus === null && bus.s >= race.end - 1) run.bus = run.t
    run.held = blocked && bus.v < 0.5 ? run.held + dt : 0
    if (run.held > 4) return endRace('You can’t win by standing in front of the bus.')
    const left = Math.hypot(me.pos.x - goal.x, me.pos.z - goal.z)
    if (left < 6) return finish()
    if (run.t > 600) return endRace('Race over. The bus left ages ago.')
    if ((run.shown = (run.shown ?? 0) - dt) > 0) return
    run.shown = 0.15
    const mine = line.find(me.pos.x, me.pos.z, race.start - 20, race.end).s,
      lead = Math.round(mine - bus.s)
    big.textContent = clock(run.t)
    small.textContent =
      run.bus !== null
        ? 'The bus is there already'
        : lead >= 0
          ? `${lead} m ahead of the bus`
          : `${-lead} m behind the bus`
  }

  /* ---------- Signs that start a race: one by the loop, one at the start line ---------- */
  const signs = [
    [data.out.stops[0][0], data.out.stops[0][1]],
    // On the right-hand verge, out of the road.
    [line.at(race.start, spot).x + Math.cos(spot.yaw) * 7, spot.z - Math.sin(spot.yaw) * 7],
  ].map(at => {
    const s = standAt({ at, face: 0 }, null, (x, z) => [x, z], { buildings, walls }, 0.6),
      g = new THREE.Group(),
      near = line.find(s.x, s.z),
      face = line.at(near.s, {}),
      post = new THREE.Mesh(
        mergeGeometries([box(0.08, 2.5, 0.08, 0, 1.25, 0, DARK), box(1.24, 0.7, 0.05, 0, 2.2, 0, DARK)]),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
      )
    post.castShadow = true
    g.add(post)
    for (const side of [1, -1]) {
      const words = sign(1.16, 0.62, (c, W, H) => {
        c.fillStyle = '#ff7a1a'
        c.fillRect(0, 0, W, H)
        c.fillStyle = '#182329'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.font = '800 92px Hanken'
        c.fillText('RACE', W / 2, H * 0.3)
        c.fillText('THE 99', W / 2, H * 0.7)
      })
      words.write()
      words.position.set(0, 2.2, side * 0.03)
      if (side < 0) words.rotation.y = Math.PI
      g.add(words)
    }
    g.position.set(s.x, land.at(s.x, s.z), s.z)
    g.rotation.y = Math.atan2(face.x - s.x, face.z - s.z)
    walls.block(s.x, s.z, 0.12)
    scene.add(g)
    return s
  })

  const offered = { text: '', d: 0, act: null }
  const offer = (text, d, act) => Object.assign(offered, { text, d, act })
  placeBus()
  ;(game.modes ??= []).unshift({
    id: 'race99',
    name: 'Race the 99',
    about: 'You get a scooter. Reach the bus loop before the 99 does.',
    start: startRace,
    playing: () => Boolean(run),
    stop: quitRace,
  })
  game.hotkeys?.push(['Do things', 'G', 'Quit a game'])
  return {
    race: startRace,
    // Where it is, for the maps. Null while it is off campus.
    where: () => (bus.gone ? null : { x: p0.x, z: p0.z, yaw: p0.yaw }),
    get bus() {
      return bus
    },
    // For the cars, which keep out of its way.
    line,
    long: LENGTH,
    get racing() {
      return Boolean(run)
    },
    offer() {
      if (run) return null
      if (aboard)
        return bus.v < 0.4
          ? offer('Get off', 0, getOff)
          : bus.hail
            ? null
            : offer('Ask to get off', 0, () => (bus.hail = true))
      if (cheat.fly || body.userData.limp) return null
      if (far < 30 && bus.v < 0.4 && !bus.gone) {
        atPart(model.front, WIDE / 2 + 0.6, 0, 1.1, seat)
        const d = Math.hypot(seat.x - me.pos.x, seat.z - me.pos.z)
        if (d < 3.2) return offer('Get on the 99', d, getOn)
      }
      for (const s of signs) {
        const d = Math.hypot(s.x - me.pos.x, s.z - me.pos.z)
        if (d < 2.8) return offer('Race the 99 to the loop', d, startRace)
      }
      return null
    },
    // No shoving or flopping from your seat.
    key(code) {
      if (run && code === 'KeyG') {
        quitRace()
        return true
      }
      return Boolean(aboard) && (code === 'KeyF' || code === 'KeyX')
    },
    // Seated, or waiting for the race to start, your legs do nothing.
    move() {
      if (run && run.t < 0) {
        me.pos.x = run.at.x
        me.pos.z = run.at.z
        me.vx = me.vz = me.speed = 0
        return true
      }
      return Boolean(aboard)
    },
    update(dt) {
      if (!run || run.t >= 0) {
        // Out of sight and out of mind: far away it only needs to keep time.
        far = Math.hypot(p0.x - me.pos.x, p0.z - me.pos.z)
        drive(bus, route, dt, far < 90 ? gapAhead() : Infinity)
      }
      // The map or a cheat took you somewhere else, or someone knocked you over.
      if (aboard && (cheat.fly || body.userData.limp || seat.distanceTo(me.pos) > 1.5)) {
        aboard = null
        if (me.act === 'sit') me.act = ''
        if (!body.userData.limp) body.userData.pose?.('')
      }
      if (aboard && (bus.gone > 0 || bus.s > line.length - 70)) {
        getOff()
        game.toast('That’s as far as this campus goes')
      }
      model.all.visible = !bus.gone && (far < SEE || Boolean(run))
      if (model.all.visible) {
        placeBus()
        if (!aboard && far < 24 && !me.up) {
          keepOut(model.front, JOINT)
          keepOut(model.back, LENGTH - JOINT)
        }
      }
      if (aboard) {
        atPart(model.front, ...SEATED, seat)
        me.pos.copy(seat)
        me.speed = 0
        me.yaw += Math.atan2(
          Math.sin(model.front.rotation.y - aboard.yaw),
          Math.cos(model.front.rotation.y - aboard.yaw),
        )
        aboard.yaw = model.front.rotation.y
      }
      if (run && state.started) tickRace(dt)
    },
    camera() {
      if (!aboard) return
      const { camera } = game
      camera.position.set(me.pos.x, me.pos.y + 1.66, me.pos.z)
      camera.updateMatrixWorld()
    },
  }
}
