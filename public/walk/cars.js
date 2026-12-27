// Cars on the roads and in the car parks. cars-logic.js drives them, cars-models.js builds them, and this puts them in the
// world: only the ones near you exist, and everyone sees their own traffic.
import * as THREE from 'three'
import { bustle, vancouver } from './crowd-plan.js'
import { darkness, howMany, KINDS, Roads, Traffic } from './cars-logic.js'
import { carStep, carTop, lampwork, models, paintwork, PAINTS } from './cars-models.js'
import { wrap } from './maths.js'
import { onto } from './tops.js'

const CLOSE = 42,
  PARKED = 190,
  BUMP = 2.6

// Nobody needs a car to start walking, so they arrive just after the page is ready.
export default function make(game) {
  const mod = {}
  if (game.id === 'ubcv')
    setTimeout(async () => {
      try {
        Object.assign(mod, await start(game))
      } catch (e) {
        console.error('The cars did not start', e)
      }
    }, 400)
  return mod
}

async function start(game) {
  const { scene, camera, land, me, state, body, crowd, walls, cheat, phone } = game
  const data = await fetch('/campuses/ubcv.cars.json')
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null)
  if (!data) return {}
  const roads = new Roads(data),
    traffic = new Traffic(roads),
    most = phone ? 8 : 18
  game.traffic = traffic

  /* ---------- Drawing ---------- */
  const paint = paintwork(),
    lamps = lampwork(),
    room = phone ? 60 : 130,
    M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    turn = new THREE.Euler(0, 0, 0, 'YXZ'),
    at = new THREE.Vector3(),
    one = new THREE.Vector3(1, 1, 1)
  // One list of copies for each kind of car, close up and far away.
  const lists = models().map(kind =>
    Object.fromEntries(
      Object.entries(kind).map(([k, { body, lights }]) => {
        const mesh = new THREE.InstancedMesh(body, paint, room),
          glow = new THREE.InstancedMesh(lights, lamps, room),
          lit = new THREE.InstancedBufferAttribute(new Float32Array(room * 2), 2).setUsage(THREE.DynamicDrawUsage)
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3)
        glow.instanceMatrix = mesh.instanceMatrix
        for (const a of [mesh.instanceMatrix, mesh.instanceColor]) a.setUsage(THREE.DynamicDrawUsage)
        lights.setAttribute('lit', lit)
        mesh.castShadow = mesh.receiveShadow = true
        for (const m of [mesh, glow]) {
          m.frustumCulled = false
          m.count = 0
          m.visible = false
          scene.add(m)
        }
        return [k, { mesh, glow, lit, n: 0 }]
      }),
    ),
  )
  function draw(kind, near, matrix, colour, head, tail) {
    const l = lists[kind][near ? 'near' : 'far']
    if (l.n >= room) return
    matrix.toArray(l.mesh.instanceMatrix.array, l.n * 16)
    l.mesh.instanceColor.array.set(PAINTS[colour], l.n * 3)
    l.lit.array[l.n * 2] = head
    l.lit.array[l.n * 2 + 1] = tail
    l.n++
  }
  // On the ground at (x, z), tipped with the slope.
  const FORE = 1.4,
    SIDE = 0.75
  function stand(x, z, yaw, out) {
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)],
      f = land.at(x - s * FORE, z - c * FORE),
      b = land.at(x + s * FORE, z + c * FORE),
      r = land.at(x + c * SIDE, z - s * SIDE),
      l = land.at(x - c * SIDE, z + s * SIDE)
    turn.set(Math.atan2(f - b, 2 * FORE), yaw, Math.atan2(r - l, 2 * SIDE))
    return out.compose(at.set(x, (f + b + r + l) / 4, z), Q.setFromEuler(turn), one)
  }

  /* ---------- Parked cars ---------- */
  const parked = data.parked.map(([x, z, yaw, kind, colour]) => {
    const long = KINDS[kind].long / 2 - 0.85
    for (const d of [-long, 0, long])
      walls.block(x + Math.sin(yaw) * d, z + Math.cos(yaw) * d, 0.92, land.at(x, z) + carStep(kind))
    walls.tops.add({
      x,
      z,
      turn: yaw,
      wide: KINDS[kind].wide / 2,
      long: KINDS[kind].long / 2,
      high: (a, b) => carTop(kind, a, b),
    })
    return { x, z, yaw, kind, colour, matrix: null }
  })
  let around = [],
    sorted = null

  /* ---------- What drivers see ---------- */
  const was = new WeakMap(),
    look = new THREE.Vector3(),
    people = []
  function see(who, x, z, dt) {
    let p = was.get(who)
    if (!p) was.set(who, (p = { x, z, vx: 0, vz: 0 }))
    const k = Math.min(1, dt * 6),
      jump = Math.hypot(x - p.x, z - p.z) > 3
    p.vx = jump ? 0 : p.vx + ((x - p.x) / dt - p.vx) * k
    p.vz = jump ? 0 : p.vz + ((z - p.z) / dt - p.vz) * k
    p.x = x
    p.z = z
    people.push(p)
  }
  const bus = game.mods.find(m => m.race && m.line),
    ninety = { body: [], ahead: [] }
  // The road the 99 uses stays clear of cars while you race it, so every race is the same.
  let shared = null
  const onRoute = l => {
    shared ??= new Set(
      roads.lanes.filter(({ line }) => {
        for (let s = 0; s < line.length; s += 6) {
          const p = line.at(s)
          if (bus.line.find(p.x, p.z).d < 2.2) return true
        }
        return false
      }),
    )
    return shared.has(l)
  }
  function seeBus() {
    if (
      !bus ||
      bus.bus.gone ||
      Math.hypot(bus.line.at(bus.bus.s).x - me.pos.x, bus.line.at(bus.bus.s).z - me.pos.z) > 420
    )
      return null
    const { s, v } = bus.bus
    ninety.body = []
    ninety.ahead = []
    for (let d = 0; d <= bus.long; d += 1.6) ninety.body.push(bus.line.at(s - d))
    // Where it will be in the next few seconds, or is about to pull out to.
    for (let d = 1.6; d < 5 + v * 3.2; d += 1.6) ninety.ahead.push(bus.line.at(s + d))
    return ninety
  }
  // Would you notice a car appearing here?
  function hidden(x, z) {
    const dx = x - me.pos.x,
      dz = z - me.pos.z,
      d = Math.hypot(dx, dz)
    if (d > 270) return true
    camera.getWorldDirection(look)
    if (d > 70 && (dx * look.x + dz * look.z) / d < 0.25) return true
    return !cheat.fly && Boolean(walls.look(me.pos.x, me.pos.z, dx / d, dz / d, d, state.year))
  }

  /* ---------- On top of one ---------- */
  const topAt = (c, x, z) => {
    if (Math.abs(x - c.x) > 4 || Math.abs(z - c.z) > 4) return 0
    const [a, b] = onto({ x: c.x, z: c.z, turn: c.yaw }, x, z)
    return carTop(c.kind, a, b)
  }
  ;(game.perches ??= []).push((x, z) => {
    let best = 0
    for (const c of traffic.cars) best = Math.max(best, topAt(c, x, z))
    return best ? land.at(x, z) + best : -Infinity
  })
  // The moving car you are standing on, and where you are on it. It takes you along.
  function under() {
    if (!me.on || me.up - me.on > 0.05 || body.userData.limp) return null
    const car = traffic.cars.find(c => {
      const high = topAt(c, me.pos.x, me.pos.z)
      return high && Math.abs(high - me.on) < 0.1
    })
    return car && { car, yaw: car.yaw, at: onto({ x: car.x, z: car.z, turn: car.yaw }, me.pos.x, me.pos.z) }
  }
  function carry({ car, yaw, at: [a, b] }) {
    const [s, k] = [Math.sin(car.yaw), Math.cos(car.yaw)]
    me.pos.x = car.x + a * k + b * s
    me.pos.z = car.z - a * s + b * k
    me.pos.y = land.at(me.pos.x, me.pos.z) + me.up
    me.yaw += wrap(car.yaw - yaw)
  }

  /* ---------- Getting in the way ---------- */
  let safe = 0
  function meet(dt) {
    safe -= dt
    if (cheat.fly) return
    for (const c of traffic.cars) {
      const dx = me.pos.x - c.x,
        dz = me.pos.z - c.z
      if (Math.abs(dx) > 4 || Math.abs(dz) > 4 || me.up > carStep(c.kind) - 0.15) continue
      const [s, k] = [Math.sin(c.yaw), Math.cos(c.yaw)],
        x = dx * k - dz * s,
        z = dx * s + dz * k,
        W = KINDS[c.kind].wide / 2 + 0.3,
        L = c.long / 2 + 0.3
      if (Math.abs(x) >= W || Math.abs(z) >= L) continue
      // It hits you only with its front, and only at some speed. Otherwise it is a thing you cannot walk through.
      const front = z < -L * 0.45
      if (front && c.v > BUMP && safe <= 0 && !cheat.god && !body.userData.limp && state.started) {
        safe = 4
        const push = Math.min(7, c.v * 0.75),
          v = {
            vx: -s * push + k * Math.sign(x || 1) * 0.8,
            vy: 1.5 + push * 0.22,
            vz: -k * push - s * Math.sign(x || 1) * 0.8,
          }
        body.position.copy(me.pos)
        body.rotation.y = me.yaw
        if (game.ragdoll?.(body, v)) game.others.send({ t: 'do', k: 'flop', n: [v.vx, v.vy, v.vz], to: 0 })
        c.v = 0
        return
      }
      if (body.userData.limp) continue
      const [tx, tz] = W - Math.abs(x) < L - Math.abs(z) ? [Math.sign(x || 1) * W, z] : [x, Math.sign(z || 1) * L]
      me.pos.x = c.x + tx * k + tz * s
      me.pos.z = c.z - tx * s + tz * k
    }
  }

  /* ---------- Every frame ---------- */
  let racing = false,
    want = 0,
    dark = 0,
    recount = 0
  return {
    traffic,
    update(dt) {
      if (dt <= 0) return
      dt = Math.min(dt, 0.1)
      const you = me.pos
      if ((recount -= dt) <= 0) {
        recount = 1.5
        const t = game.clock?.t ?? vancouver(Date.now()),
          near = roads.spots.filter(p => Math.abs(p.x - you.x) < 280 && Math.abs(p.z - you.z) < 280).length
        want = howMany((near * 15) / 1000, bustle(t), game.clock?.wave ?? 0, most)
        // The class clock can be moved ahead, and the sun goes with it.
        dark = darkness(Date.now() + (t - vancouver(Date.now())) * 6e4)
        if (!sorted || Math.hypot(sorted.x - you.x, sorted.z - you.z) > 12) {
          sorted = { x: you.x, z: you.z }
          around = parked.filter(p => Math.hypot(p.x - you.x, p.z - you.z) < PARKED)
          for (const p of around) p.matrix ??= stand(p.x, p.z, p.yaw, new THREE.Matrix4())
          around.sort((a, b) => Math.hypot(a.x - you.x, a.z - you.z) - Math.hypot(b.x - you.x, b.z - you.z))
        }
      }
      // A race starts with a clear road, not just one that empties.
      if (bus && bus.racing !== racing) {
        racing = bus.racing
        if (racing) traffic.last = null
      }
      people.length = 0
      // A driver does not stop for whoever is on the roof.
      const on = cheat.fly ? null : under()
      if (!cheat.fly && !on) see(me, you.x, you.z, dt)
      for (const c of crowd) see(c, c.pos.x, c.pos.z, dt)
      traffic.update(dt, { you, people, bus: seeBus(), want, hidden, off: racing ? onRoute : null })
      if (on && traffic.cars.includes(on.car)) carry(on)
      meet(dt)

      for (const kind of lists) for (const k in kind) kind[k].n = 0
      const head = 0.3 + 0.7 * dark
      for (const c of traffic.cars) {
        const d = Math.hypot(c.x - you.x, c.z - you.z)
        draw(c.kind, d < CLOSE, stand(c.x, c.z, c.yaw, M), c.colour, head, c.brake ? 1 : 0.35 * dark)
      }
      for (const p of around) draw(p.kind, Math.hypot(p.x - you.x, p.z - you.z) < CLOSE, p.matrix, p.colour, 0, 0)
      for (const kind of lists)
        for (const k in kind) {
          const { mesh, glow, lit, n } = kind[k]
          mesh.count = glow.count = n
          mesh.visible = glow.visible = n > 0
          if (!n) continue
          for (const a of [mesh.instanceMatrix, mesh.instanceColor, lit]) {
            a.clearUpdateRanges()
            a.addUpdateRange(0, n * a.itemSize)
            a.needsUpdate = true
          }
        }
    },
  }
}
