// Bikes, shared scooters and longboards: where they stand, how you ride them, and the ones other people are on.
import { shapeFinder } from '../engine/lines.js'
import { clamp, smooth, wrap } from '../engine/maths.js'
import { angleFor } from '../people/view-logic.js'
import {
  bump,
  KINDS,
  layRides,
  LEFT_MOST,
  newRide,
  packLeft,
  PAINTS,
  pedalling,
  ride,
  scrape,
  unpackLeft,
} from './rides-logic.js'
import { makeVehicle, material, parked } from './rides-models.js'
import { makeSound } from './rides-sound.js'

const THROW = 7.5 // m/s straight into a wall, and you are off
// How far each lies over once it has fallen, resting on its bar end.
const FLAT = { bike: 1.27, scooter: 1.31, board: 0 },
  SHARED = 0x4b2a63
// Your eyes in first person: height, how far back, and how far tipped down. Real eyes would miss the bars, so these sit lower and further back.
const EYES = { bike: [1.56, 0.06, 0.22], scooter: [1.6, 0.24, 0.24], board: [1.7, -0.02, 0.08] }

export default function make(game) {
  const {
    THREE,
    scene,
    camera,
    land,
    walls,
    buildings,
    me,
    body,
    state,
    street,
    world,
    others,
    crowd,
    phone,
    calm,
    el,
    $,
  } = game
  const look = material(),
    sound = makeSound(),
    forward = yaw => [-Math.sin(yaw), -Math.cos(yaw)]

  /* ---------- Parked ---------- */
  // Far out, the drawn ground is only roughly the real height, and things would sink into it.
  const clear = (x, z) => {
    if (!land.flat && (x > 1490 || z > 1940 || z < -890)) return false
    for (const c of walls.near(x, z, 1))
      for (const [px, pz, r] of c.trunks) if (Math.hypot(px - x, pz - z) < r + 0.12) return false
    return !walls.within(x, z, buildings, 9999)
  }
  const park = layRides({
    racks: street?.racks,
    stops: street?.stops,
    doors: world.doors,
    buildings,
    open: clear,
    road: shapeFinder(world.hard.filter(h => h[0] === 'road')),
  })
  const REACH = phone ? 45 : 95,
    CLOSE = phone ? 5 : 9,
    FINE = phone ? 5 : 14
  // Both wheels on the ground, whatever the slope. (x, z) is where the rider's feet are.
  const place = (o, kind, x, z, yaw, roll = 0, lift = 0) => {
    const { front, back } = KINDS[kind],
      fx = -Math.sin(yaw),
      fz = -Math.cos(yaw),
      a = land.at(x + fx * front, z + fz * front),
      b = land.at(x - fx * back, z - fz * back)
    o.position.set(x, b + (a - b) * (back / (front + back)) + lift, z)
    o.rotation.set(Math.atan2(a - b, front + back), yaw, roll, 'YXZ')
  }
  // A bike leans whole. A board keeps its wheels down, and only the deck and the rider tip.
  const tilt = roll => clamp(roll, -0.36, 0.36)
  const dummy = new THREE.Object3D(),
    ax = new THREE.Vector3(),
    ay = new THREE.Vector3(),
    az = new THREE.Vector3()
  for (const p of park) {
    const k = KINDS[p.kind],
      mid = (k.front - k.back) / 2,
      [fx, fz] = forward(p.r)
    p.ox = p.x - fx * mid
    p.oz = p.z - fz * mid
    p.gone = false
    if (p.kind === 'scooter') p.paint = SHARED
    p.tint = new THREE.Color(p.kind === 'scooter' ? 0xffffff : p.paint)
    p.matrix = new THREE.Matrix4()
    if (p.wall) {
      // On its tail, wheels out, nose against the wall.
      const t = 0.25,
        nx = Math.sin(p.r),
        nz = Math.cos(p.r)
      az.set(nx * Math.sin(t), -Math.cos(t), nz * Math.sin(t))
      ay.set(-nx * Math.cos(t), -Math.sin(t), -nz * Math.cos(t))
      ax.crossVectors(ay, az)
      p.matrix
        .makeBasis(ax, ay, az)
        .setPosition(p.x - az.x * 0.53, land.at(p.x, p.z) + 0.01 - az.y * 0.53 - ay.y * 0.11, p.z - az.z * 0.53)
    } else {
      place(dummy, p.kind, p.ox, p.oz, p.r, p.lean)
      dummy.updateMatrix()
      p.matrix.copy(dummy.matrix)
    }
  }
  const rows = [
    ['bike', false],
    ['bike', true],
    ['scooter', false],
    ['board', false],
  ].map(([kind, basket]) => {
    const all = park.filter(p => p.kind === kind && p.basket === basket)
    const mesh = (fine, most) => {
      if (!all.length) return null
      const m = new THREE.InstancedMesh(parked(kind, { fine, basket }), look, Math.min(all.length, most))
      m.setColorAt(0, all[0].tint)
      Object.assign(m, { castShadow: true, receiveShadow: true, frustumCulled: false, count: 0, visible: false })
      scene.add(m)
      return m
    }
    return { all, close: [], fine: mesh(true, FINE), far: mesh(false, phone ? 90 : 360) }
  })
  let seenX = 1e9,
    seenZ = 1e9,
    stale = true,
    handy = []
  function refresh() {
    const { x, z } = me.pos
    if (!stale && Math.hypot(x - seenX, z - seenZ) < 1.5) return
    seenX = x
    seenZ = z
    stale = false
    handy = []
    for (const row of rows) {
      if (!row.fine) continue
      row.close.length = 0
      let far = 0
      for (const p of row.all) {
        if (p.gone) continue
        p.d = Math.hypot(p.x - x, p.z - z)
        if (p.d < 5) handy.push(p)
        if (p.d < CLOSE) row.close.push(p)
        else if (p.d < REACH && far < row.far.instanceMatrix.count) {
          row.far.setMatrixAt(far, p.matrix)
          row.far.setColorAt(far++, p.tint)
        }
      }
      row.close.sort((a, b) => a.d - b.d)
      row.close.forEach((p, i) => {
        const m = i < row.fine.instanceMatrix.count ? row.fine : row.far,
          at = m === row.fine ? i : far < m.instanceMatrix.count ? far++ : -1
        if (at >= 0) {
          m.setMatrixAt(at, p.matrix)
          m.setColorAt(at, p.tint)
        }
      })
      row.fine.count = Math.min(row.close.length, row.fine.instanceMatrix.count)
      row.far.count = far
      for (const m of [row.fine, row.far]) {
        m.visible = m.count > 0
        m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true
      }
    }
  }

  /* ---------- Left standing, or lying, where someone got off ---------- */
  // It stays there for everyone. Whoever left it says where, once it has stopped rolling. Someone else's has whose, until then.
  const loose = []
  function leave(v, from, x, z, yaw, { fall = 0, vx = 0, vz = 0, tip = 0 } = {}) {
    if (v.kind === 'board') tip = 0
    const flat = fall ? FLAT[v.kind] * fall : v.kind === 'board' ? 0 : 0.09
    const o = {
      v,
      from,
      kind: v.kind,
      x,
      z,
      yaw,
      a: tip,
      w: fall * 1.2,
      flat,
      falling: Boolean(fall),
      fell: Math.sign(fall),
      vx,
      vz,
      still: false,
      mine: false, // you left it, and nobody knows yet where it stopped
      whose: 0,
    }
    v.turn(0, fall ? -fall * 0.5 : 0.2, null, 0)
    scene.add(v.root)
    loose.push(o)
    // Too many lying about: the oldest goes back where it came from. The server says which, and with none it is up to you.
    if (loose.length > LEFT_MOST + 5) putBack(loose[0])
    return o
  }
  function putBack(o) {
    pick(o)
    if (o.from) o.from.gone = false
    stale = true
  }
  const leftAt = (x, z) => loose.find(o => Math.hypot(o.x - x, o.z - z) < 0.1)
  function sayLeft(o) {
    o.mine = false
    const { kind, x, z, yaw } = o,
      n = packLeft({ kind, x, z, yaw, from: o.from ? o.from.id + 1 : 0, fall: o.fell })
    others.send({ t: 'do', k: 'park', n, to: 0 })
  }
  // Somebody's, where they say it is.
  function put(id, n) {
    const said = unpackLeft(n)
    if (!said) return
    const { kind, x, z, yaw, fall } = said,
      slot = park[said.from - 1]?.kind === kind ? park[said.from - 1] : null,
      o =
        loose.find(l => l.kind === kind && ((slot && l.from === slot) || (id && l.whose === id))) ??
        leave(makeVehicle(kind, slot ?? fresh(kind, id || 1), look), slot, x, z, yaw)
    if (slot) slot.gone = stale = true
    if (slot && o.from !== slot && o.from) o.from.gone = false
    const flat = fall ? FLAT[kind] * fall : kind === 'board' ? 0 : 0.09
    Object.assign(o, { from: slot, x, z, yaw, flat, whose: 0, vx: 0, vz: 0, still: false })
    if (!o.falling) o.a = flat
  }
  const pick = o => {
    o.v.remove()
    o.v.root.visible = true
    loose.splice(loose.indexOf(o), 1)
  }
  const spot = { x: 0, z: 0 }
  // Falls onto its side, and bounces once or twice.
  function topple(o, dt) {
    const side = Math.sign(o.flat)
    if (!side) {
      o.falling = false
      return
    }
    o.w += side * 8.5 * Math.sin(Math.abs(o.a) + 0.12) * dt
    o.a += o.w * dt
    if (o.a * side < Math.abs(o.flat)) return
    o.a = o.flat
    if (Math.abs(o.w) > 1.6) {
      o.w *= -0.28
      sound.thud(0.35)
    } else o.falling = false
  }
  function settle(o, dt) {
    if (o.falling) topple(o, dt)
    else o.a += (o.flat - o.a) * (1 - Math.exp(-dt * 9))
    const v = Math.hypot(o.vx, o.vz)
    if (v > 0.05) {
      spot.x = o.x
      spot.z = o.z
      walls.step(spot, o.vx * dt, o.vz * dt, 0.3, buildings, state.year)
      if (land.at(spot.x, spot.z) < 1) o.vx = o.vz = 0
      else {
        o.v.turn(Math.hypot(spot.x - o.x, spot.z - o.z))
        o.x = spot.x
        o.z = spot.z
        const k = Math.max(0, 1 - ((o.kind === 'board' ? 1.6 : 6.5) * dt) / v)
        o.vx *= k
        o.vz *= k
      }
    }
    place(o.v.root, o.kind, o.x, o.z, o.yaw, o.a)
    o.still = !o.falling && v <= 0.05 && Math.abs(o.a - o.flat) < 0.002
  }

  /* ---------- You, riding ---------- */
  let cur = null,
    down = 0,
    rough = false,
    asked = 0,
    warm = 0,
    fov = 0,
    hinting = 0
  const soft = shapeFinder(world.soft),
    shift = new THREE.Vector3(),
    eye = new THREE.Vector3(),
    gaze = new THREE.Vector3(),
    nose = { x: 0, z: 0 },
    hits = new WeakMap()
  const names = { bike: 'bike', scooter: 'scooter', board: 'longboard' }
  const info = el('div', { className: 'ride-info', hidden: true }),
    number = el('b', { textContent: '0' }),
    hint = el('span', { className: 'ride-keys' })
  info.append(el('p', {}, number, ' km/h'), hint)
  $('hud').append(info)
  const bellButton = game.button('Ring bell', () => ring()),
    offButton = game.button('Get off', () => cur && getOff())
  bellButton.hidden = offButton.hidden = true
  bellButton.className = offButton.className = 'ride-act'

  // Not while you are falling, getting up or flying.
  const able = () => !down && !body.userData.limp && !game.cheat?.fly
  // One of the rides standing around, or one that somebody left.
  function getOn(o) {
    if (!able()) return
    const parkedOne = o.matrix ? o : null,
      x = parkedOne ? o.ox : o.x,
      z = parkedOne ? o.oz : o.z
    let yaw = parkedOne ? (o.wall ? o.r + Math.PI : o.r) : o.yaw
    // Point it at open ground, not at the wall behind the rack.
    const room = turn => {
      const [fx, fz] = forward(turn)
      return walls.look(x, z, fx, fz, 6, state.year)?.t ?? 6
    }
    const ahead = room(yaw),
      behind = room(yaw + Math.PI)
    if (parkedOne ? ahead < 5 && behind > ahead : ahead < 1.6 && behind > ahead) yaw += Math.PI
    const v = parkedOne ? makeVehicle(o.kind, o, look) : o.v
    if (parkedOne) {
      o.gone = stale = true
    } else {
      pick(o)
      // Everyone hears that it is gone from there, if they had heard it was there.
      if (!o.mine) others.send({ t: 'do', k: 'unpark', n: [o.x, o.z], to: 0 })
    }
    start(v, { from: parkedOne ?? o.from, x, z, yaw, roll: o.a })
  }
  // Puts you on it, standing still.
  function start(v, { from = null, x, z, yaw, roll = 0 }) {
    const { kind } = v
    scene.add(v.root)
    shift.copy(me.pos)
    me.pos.x = x
    me.pos.z = z
    walls.step(me.pos, 0, 0, 0.38, buildings, state.year)
    me.pos.y = land.at(me.pos.x, me.pos.z)
    me.up = me.vy = me.vx = me.vz = 0
    shift.sub(me.pos)
    warm = 1
    const s = newRide(wrap(yaw))
    cur = {
      k: KINDS[kind],
      kind,
      v,
      from,
      s,
      cam: me.yaw,
      off: 0,
      idle: 9,
      shown: me.yaw,
      crank: 0.3,
      bars: 0,
      view: 0,
      x: me.pos.x,
      z: me.pos.z,
      air: false,
      roll,
    }
    me.act = kind
    body.userData.pose(kind)
    sound.start()
    info.hidden = bellButton.hidden = offButton.hidden = false
    document.body.classList.toggle('riding', true)
    const k = game.keyName
    hint.textContent = phone
      ? ''
      : `${k('KeyW')} ${{ bike: 'pedal', scooter: 'go', board: 'push' }[kind]}, ${k('KeyS')} brake, ${k('KeyA')} and ${k('KeyD')} steer, ${k('ShiftLeft')} harder, ${k('KeyQ')} bell, ${k('KeyE')} get off`
    clearTimeout(hinting)
    hinting = setTimeout(() => {
      hint.textContent = ''
    }, 9000)
  }
  function letGo() {
    const mount = cur
    cur = null
    me.act = ''
    body.userData.pose('')
    body.userData.crank = body.userData.kick = undefined
    body.rotation.set(0, me.yaw, 0)
    info.hidden = bellButton.hidden = offButton.hidden = true
    document.body.classList.remove('rolling', 'riding')
    sound.hush()
    me.yaw = wrap(mount.cam + mount.off)
    return mount
  }
  // Step off to the left, or to the right if something is there.
  function stepAside(fx, fz) {
    const { x, z } = me.pos
    shift.copy(me.pos)
    for (const side of [1, -1]) {
      me.pos.x = x
      me.pos.z = z
      for (let i = 0; i < 3; i++) walls.step(me.pos, side * fz * 0.2, -side * fx * 0.2, 0.38, buildings, state.year)
      if (Math.hypot(me.pos.x - x, me.pos.z - z) > 0.45) break
    }
    me.pos.y = land.at(me.pos.x, me.pos.z)
    shift.sub(me.pos)
    warm = 1
  }
  function getOff() {
    const c = letGo(),
      motion = c.s,
      [fx, fz] = forward(motion.yaw),
      v = Math.max(0, motion.v)
    const { x, z } = me.pos
    stepAside(fx, fz)
    me.vx = fx * v * 0.6
    me.vz = fz * v * 0.6
    // Jump off at speed and it goes on without you, then falls over.
    leave(c.v, c.from, x, z, motion.yaw, {
      fall: v > 2.5 && c.kind !== 'board' ? -1 : 0,
      vx: v > 0.5 ? fx * v * 0.7 : 0,
      vz: v > 0.5 ? fz * v * 0.7 : 0,
      tip: motion.lean,
    }).mine = true
  }
  // For games built on top: get on a fresh one wherever you stand, and off again.
  // nearest(kind) is the closest one nobody is on, parked or left lying, as { x, z }, or null.
  game.ride = {
    get kind() {
      return cur?.kind ?? null
    },
    nearest(kind) {
      let best = null,
        least = Infinity
      const near = p => {
        if (p.gone || p.kind !== kind) return
        const d = Math.hypot(p.x - me.pos.x, p.z - me.pos.z)
        if (d >= least) return
        least = d
        best = p
      }
      park.forEach(near)
      loose.forEach(near)
      return best && { x: best.x, z: best.z }
    },
    mount(kind, yaw = me.yaw) {
      if (!Object.hasOwn(KINDS, kind) || !able()) return false
      if (cur) getOff()
      start(makeVehicle(kind, fresh(kind), look), { x: me.pos.x, z: me.pos.z, yaw })
      return true
    },
    // With away, it goes back where it came from and none is left lying here.
    leave(away = false) {
      if (!cur) return
      if (!away) return getOff()
      const { v, from } = letGo()
      v.remove()
      if (from) from.gone = false
      stale = true
    },
  }
  // What a ride looks like when it did not come from a rack.
  const fresh = (kind, id = 1) => ({
    paint: kind === 'scooter' ? SHARED : kind === 'board' ? 0xc98f4e : PAINTS[(id * 7) % PAINTS.length],
    basket: id % 3 === 0,
  })
  // Thrown off. Whoever is in charge of falling over takes your body from here.
  function crash(push = 1) {
    if (game.cheat?.god) {
      cur.s.v = 0
      return sound.thud(1)
    }
    const c = letGo(),
      motion = c.s,
      [fx, fz] = forward(motion.yaw),
      v = motion.v
    sound.crash()
    leave(c.v, c.from, me.pos.x, me.pos.z, motion.yaw, {
      fall: motion.lean < 0 ? -1 : 1,
      vx: -fx * 0.8,
      vz: -fz * 0.8,
      tip: motion.lean,
    }).mine = true
    me.vx = me.vz = 0
    if (!game.ragdoll) return stepAside(fx, fz)
    me.act = 'down'
    down = 7
    game.award?.('knocked-down')
    const far = Math.min(6, v * 0.75) * push,
      vx = fx * far,
      vz = fz * far
    others.send({ t: 'do', k: 'flop', n: [vx, 2.4, vz] })
    game.ragdoll(body, { vx, vy: 2.4, vz }, (x, z) => {
      if (!down) return
      down = 0
      me.act = ''
      if (Number.isFinite(x) && Number.isFinite(z)) {
        me.pos.x = x
        me.pos.z = z
        me.pos.y = land.at(x, z)
      }
    })
  }
  function ring() {
    if (!cur) return
    sound.bell()
    others.send({ t: 'do', k: 'bell' })
    const [fx, fz] = forward(cur.s.yaw)
    for (const c of crowd) {
      if (c.body === body || !c.dodge) continue
      const p = c.pos,
        dx = p.x - me.pos.x,
        dz = p.z - me.pos.z,
        on = dx * fx + dz * fz
      if (on > 0 && on < 14 && Math.abs(dx * fz - dz * fx) < 1.4) c.dodge()
    }
  }
  // Anyone standing in your way? Returns true if hitting them threw you off.
  function meet(now) {
    if (cur.s.v < 1.2) return false
    for (const c of crowd)
      if (c.body !== body && c.pos && strike(c, c.pos, now, (vx, vz, power) => c.shove?.(vx, vz, power))) return true
    for (const [id, o] of others.people)
      if (
        o.body.visible &&
        strike(o, o.body.position, now, (vx, vz, power) =>
          others.send({ t: 'do', k: 'push', n: [vx, vz, power], to: id }),
        )
      )
        return true
    return false
  }
  function strike(who, p, now, push) {
    const s = cur.s,
      [fx, fz] = forward(s.yaw),
      dx = p.x - me.pos.x,
      dz = p.z - me.pos.z,
      on = dx * fx + dz * fz
    if (
      who.body?.userData.limp ||
      on < 0 ||
      on > cur.k.front + 0.55 ||
      Math.abs(dx * fz - dz * fx) > 0.5 ||
      Math.abs((p.y ?? me.pos.y) - me.pos.y) > 1.6 ||
      now - (hits.get(who) ?? -9e9) < 1200
    )
      return false
    hits.set(who, now)
    const shove = Math.min(6, s.v * 0.8)
    push(fx * shove, fz * shove, clamp(s.v / 13, 0.15, 1))
    if (s.v > cur.k.throws) {
      crash(0.7)
      return true
    }
    s.v *= 0.35
    sound.thud(0.6)
    return false
  }

  const ask = { gas: 0, brake: 0, turn: 0, sprint: false, rough: false, slope: 0, air: false }
  function move(dt, input) {
    if (body.userData.limp) return false // shove.js slides you along with your body
    if (down) {
      me.vx = me.vz = 0
      me.speed = 0
      return true
    }
    if (!cur) return false
    const mount = cur,
      motion = mount.s,
      kind = mount.k
    // The map or an invite moved you somewhere else.
    if (Math.hypot(me.pos.x - mount.x, me.pos.z - mount.z) > 3) {
      Object.assign(motion, newRide(me.yaw))
      mount.cam = mount.shown = me.yaw
      mount.off = 0
    }
    const looked = wrap(me.yaw - mount.shown)
    mount.off = clamp(mount.off + looked, -2.7, 2.7)
    mount.idle = Math.abs(looked) > 1e-4 ? 0 : mount.idle + dt
    if (mount.idle > 0.9 && motion.v > 0.8) mount.off *= Math.exp(-dt * 1.9)
    const [fx, fz] = forward(motion.yaw),
      { x, z } = me.pos
    if ((asked -= dt) < 0) {
      asked = 0.15
      rough = soft(x + fx * 0.3, z + fz * 0.3)
    }
    // Pedalling and steering together, each counts in full. On foot they share, so that walking diagonally is no faster.
    const both = Math.hypot(input.f, input.s) / (Math.max(Math.abs(input.f), Math.abs(input.s)) || 1),
      f = clamp(input.f * both, -1, 1)
    Object.assign(ask, {
      gas: f > 0.12 ? f : 0,
      brake: game.busy() ? 0.6 : f < -0.3 ? -f : 0,
      turn: clamp(-input.s * both, -1, 1),
      sprint: input.run || (phone && f > 0.9),
      rough,
      slope: (land.at(x + fx * 0.7, z + fz * 0.7) - land.at(x - fx * 0.7, z - fz * 0.7)) / 1.4,
      air: me.up > 0.01,
    })
    if (me.vy > kind.hop) me.vy = kind.hop
    ride(motion, ask, kind, dt)
    const vx = (me.vx = motion.dx / dt),
      vz = (me.vz = motion.dz / dt)
    game.glide(dt)
    const edge = me.vx !== vx || me.vz !== vz
    // Your body fits, but the front wheel sticks out ahead of it.
    if (motion.v > 0) {
      const [nx, nz] = forward(motion.yaw),
        ox = (nose.x = me.pos.x + nx * kind.front),
        oz = (nose.z = me.pos.z + nz * kind.front)
      walls.push(nose, kind.wheel, state.year)
      if (Math.hypot(nose.x - ox, nose.z - oz) > 0.002) {
        walls.step(me.pos, nose.x - ox, nose.z - oz, 0.38, buildings, state.year)
        me.pos.y = land.at(me.pos.x, me.pos.z) + me.up
      }
    }
    const gx = me.pos.x - x,
      gz = me.pos.z - z,
      hit = edge ? 0 : bump(motion, motion.dx, motion.dz, gx, gz)
    if (edge) motion.v = Math.min(motion.v, 0.3)
    else if (hit > THROW) {
      crash(-0.25)
      return true
    } else if (hit > 0.05) {
      if (hit > 1.5) sound.thud(hit / 5)
      scrape(motion, motion.dx, motion.dz, gx, gz)
    }
    if (meet(performance.now())) return true
    if (mount.air && !ask.air) sound.thud(0.4)
    mount.air = ask.air
    mount.x = me.pos.x
    mount.z = me.pos.z
    const speed = Math.abs(motion.v)
    if (motion.drive > 0 && motion.v > 0.05) mount.crank = (mount.crank - motion.went * pedalling(motion.v)) % 6.283185
    mount.bars +=
      (clamp(speed > 1 ? Math.atan((motion.rate * (kind.front + kind.back)) / speed) : ask.turn * 0.4, -0.45, 0.45) -
        mount.bars) *
      (1 - Math.exp(-dt * 12))
    mount.roll += (motion.lean + (speed < 0.3 ? 0.05 : 0) - mount.roll) * (1 - Math.exp(-dt * 12))
    mount.v.turn(motion.went, mount.bars, null, tilt(mount.roll))
    body.userData.crank = mount.crank
    body.userData.kick = motion.stroke
    sound.ride(mount.kind, speed, Math.abs(motion.went), {
      coast: !motion.drive,
      slide: motion.skid,
      drive: motion.drive,
      air: ask.air,
    })
    // Main places the camera by me.yaw. After that it goes back to the way you are heading, which is what others see.
    mount.cam += wrap(motion.yaw - mount.cam) * (1 - Math.exp(-dt * (warm > 0.2 ? 3 : 6)))
    me.yaw = mount.cam + mount.off
    return true
  }

  function seat(dt) {
    const base = angleFor(innerWidth, innerHeight)
    let want = base,
      near = 0.2
    if (cur) {
      const mount = cur,
        root = mount.v.root,
        view = mount.cam + mount.off,
        pace = calm ? 0 : clamp(mount.s.v / 12, 0, 1.3)
      place(root, mount.kind, me.pos.x, me.pos.z, mount.s.yaw, mount.kind === 'board' ? 0 : mount.roll, me.up)
      // Pedals go where the feet are, if the body is moving its own.
      mount.v.spin(body.userData.pedal ?? mount.crank)
      body.position.copy(root.position)
      body.rotation.copy(root.rotation)
      body.rotation.z = mount.kind === 'board' ? tilt(mount.roll) : mount.roll
      // The camera in front of you is already where it should be.
      if (me.front) want += pace * 8
      else if (me.third) {
        gaze.set(0, 0, 1).applyEuler(camera.rotation)
        const flat = Math.hypot(gaze.x, gaze.z) || 1,
          hit = walls.look(me.pos.x, me.pos.z, gaze.x / flat, gaze.z / flat, 7, state.year),
          far = Math.min(3.5 + pace * 0.9, hit ? Math.max(0.6, (hit.t - 0.3) / flat) : 99)
        const px = me.pos.x + gaze.x * far,
          pz = me.pos.z + gaze.z * far
        camera.position.set(px, Math.max(land.at(px, pz) + 0.35, root.position.y + 1.75 + gaze.y * far), pz)
        camera.rotation.set(me.pitch - 0.06, view, calm ? 0 : mount.roll * 0.12, 'YXZ')
        want += pace * 8
      } else {
        const [y, z, tip] = EYES[mount.kind]
        eye.set(0, y, z)
        if (calm) eye.applyAxisAngle(THREE.Object3D.DEFAULT_UP, mount.s.yaw)
        else eye.applyEuler(root.rotation)
        camera.position.copy(root.position).add(eye)
        // That spot is inside your own chest, so anything closer than arm's length is not drawn.
        // Look down or behind you and your eyes slide to where your head really is, to see your own front properly.
        const head = body.userData.bones.head,
          down = head
            ? mount.kind === 'board'
              ? 1
              : Math.max(smooth(0.3, 0.62, -me.pitch), smooth(0.6, 1.1, Math.abs(mount.off)))
            : 0
        if (down) {
          body.updateMatrixWorld(true)
          head.getWorldPosition(eye)
          eye.y += 0.19
          eye.x -= Math.sin(view) * 0.13
          eye.z -= Math.cos(view) * 0.13
          camera.position.lerp(eye, down)
        }
        near = head ? 0.5 - 0.3 * down : 0.2
        camera.rotation.set(
          clamp(me.pitch - tip, -1.45, 1.35),
          view,
          calm ? 0 : mount.roll * 0.45 * Math.cos(mount.off),
          'YXZ',
        )
        want += 8 + pace * 5
      }
    }
    if (warm > 0) {
      warm = Math.max(0, warm - dt * 3.2)
      camera.position.addScaledVector(shift, warm * warm * (3 - 2 * warm))
    }
    if (!cur && !fov) return
    if (Math.abs(camera.near - near) > 0.001) {
      camera.near = near
      camera.updateProjectionMatrix()
    }
    fov = cur ? fov || camera.fov : fov
    fov += (want - fov) * (1 - Math.exp(-dt * 5))
    if (!cur && Math.abs(fov - want) < 0.05) fov = 0
    const now = fov || base
    if (Math.abs(camera.fov - now) > 0.01) {
      camera.fov = now
      camera.updateProjectionMatrix()
    }
  }

  /* ---------- Other people's rides ---------- */
  const theirs = new Map()
  function follow(dt) {
    for (const [id, r] of theirs) {
      const p = others.people.get(id)
      if (p && p.act === r.kind) continue
      if (p) {
        p.body.userData.crank = p.body.userData.kick = undefined
        p.body.rotation.x = p.body.rotation.z = 0
        p.body.rotation.order = 'XYZ'
      }
      theirs.delete(id)
      // As theirs does on their own screen, until they say where it stopped.
      const v = r.speed ?? 0,
        roll = v > 0.5 && p?.act !== 'down' ? v * 0.7 : 0,
        [fx, fz] = forward(r.yaw)
      leave(r.v, r.from, r.x, r.z, r.yaw, {
        fall: p?.act === 'down' ? 1 : v > 2.5 && r.kind !== 'board' ? -1 : 0,
        vx: fx * roll,
        vz: fz * roll,
      }).whose = id
      if (r.left) put(id, r.left)
    }
    for (const [id, p] of others.people) {
      if (!Object.hasOwn(KINDS, p.act ?? '') || !p.body.visible || p.body.userData.limp) continue
      const b = p.body,
        k = KINDS[p.act]
      let r = theirs.get(id)
      if (!r) {
        // They took one that was standing here, so it should not still be standing here.
        const near = o =>
            o.kind === p.act && Math.hypot((o.ox ?? o.x) - b.position.x, (o.oz ?? o.z) - b.position.z) < 3,
          off = o => Math.hypot(o.x - b.position.x, o.z - b.position.z),
          left =
            loose.find(o => o.taken === id && o.kind === p.act) ??
            loose.filter(near).sort((q, w) => off(q) - off(w))[0],
          stood = left
            ? null
            : park
                .filter(o => !o.gone && near(o))
                .sort(
                  (q, w) =>
                    Math.hypot(q.ox - b.position.x, q.oz - b.position.z) -
                    Math.hypot(w.ox - b.position.x, w.oz - b.position.z),
                )[0]
        if (left) pick(left)
        if (stood) stood.gone = stale = true
        const v = left?.v ?? makeVehicle(p.act, stood ?? fresh(p.act, id), look)
        scene.add(v.root)
        theirs.set(
          id,
          (r = {
            kind: p.act,
            v,
            from: left?.from ?? stood ?? null,
            x: b.position.x,
            z: b.position.z,
            yaw: b.rotation.y,
            rate: 0,
            lean: 0,
            crank: 0,
            kick: 0,
            last: 0,
          }),
        )
      }
      const dx = b.position.x - r.x,
        dz = b.position.z - r.z,
        yaw = b.rotation.y,
        on = -Math.sin(yaw) * dx - Math.cos(yaw) * dz,
        dist = Math.abs(on) < 5 ? on : 0,
        v = dist / Math.max(dt, 0.001),
        ease = 1 - Math.exp(-dt * 7)
      r.rate += (wrap(yaw - r.yaw) / Math.max(dt, 0.001) - r.rate) * ease
      r.speed = (r.speed ?? 0) + (v - (r.speed ?? 0)) * ease
      r.lean += (clamp(Math.atan((r.speed * r.rate) / 9.81), -0.7, 0.7) - r.lean) * ease
      const working = r.speed > 0.4 && r.speed > r.last - 0.012
      if (working) r.crank = (r.crank - dist * pedalling(r.speed)) % 6.283185
      // Nobody tells us when they push, so this is a guess from how they are going. A push that has begun is finished.
      if (k.kicks && (r.kick || (working && r.speed < k.top))) r.kick = r.kick + dt * 0.7 < 1 ? r.kick + dt * 0.7 : 0
      r.last = r.speed
      r.x = b.position.x
      r.z = b.position.z
      r.yaw = yaw
      const up = Math.max(0, b.position.y - land.at(r.x, r.z)),
        bars = clamp(r.speed > 1 ? Math.atan((r.rate * (k.front + k.back)) / r.speed) : 0, -0.6, 0.6)
      r.v.turn(dist, bars, b.userData.pedal ?? r.crank, tilt(r.lean))
      place(r.v.root, r.kind, r.x, r.z, yaw, r.kind === 'board' ? 0 : r.lean, up > 0.08 ? up : 0)
      b.position.y = r.v.root.position.y
      b.rotation.set(r.v.root.rotation.x, yaw, r.kind === 'board' ? tilt(r.lean) : r.lean, 'YXZ')
      b.userData.crank = r.crank
      b.userData.kick = r.kick
    }
  }

  const reach = { text: '', d: 0, act: null }
  let shown = ''
  game.hotkeys?.push(
    ['On a ride', 'KeyW', 'Go'],
    ['On a ride', 'KeyS', 'Brake'],
    ['On a ride', 'KeyA KeyD', 'Steer'],
    ['On a ride', 'KeyE', 'Get off'],
  )
  const api = {
    key(code) {
      if (!cur) return false
      if (code === 'KeyQ') {
        ring()
        return true
      }
      if (code === 'KeyE') {
        getOff()
        return true
      }
      return false
    },
    move,
    camera: seat,
    update(dt) {
      // A long tumble can outlast the timer, which is only there in case nobody says you are up again.
      if (down && !body.userData.limp && (down -= dt) <= 0) {
        down = 0
        if (me.act === 'down') me.act = ''
      }
      if (cur && game.cheat?.fly) getOff()
      if (cur) {
        me.yaw = cur.shown = cur.s.yaw
        // Something else knocked you over.
        if (me.act === 'down') {
          const c = letGo()
          me.act = 'down'
          leave(c.v, c.from, me.pos.x, me.pos.z, c.s.yaw, { fall: c.s.lean < 0 ? -1 : 1, tip: c.s.lean }).mine = true
        } else {
          if (me.act !== cur.kind) {
            me.act = cur.kind
            body.userData.pose(cur.kind)
          }
          const text = String(Math.round(Math.abs(cur.s.v) * 3.6))
          if (text !== shown) number.textContent = shown = text
          document.body.classList.toggle('rolling', Math.abs(cur.s.v) > 0.8)
        }
      }
      // Getting up again hands back the pose you fell in, but the bike is over there now.
      else if (Object.hasOwn(KINDS, me.act)) {
        me.act = ''
        body.userData.pose('')
      }
      for (let i = loose.length - 1; i >= 0; i--) {
        const o = loose[i]
        if (!o.still) settle(o, dt)
        if (o.mine && Math.hypot(o.vx, o.vz) <= 0.05) sayLeft(o)
        // Someone took it, and was not seen on it since.
        if (o.taken && (o.wait -= dt) < 0) pick(o)
        o.v.root.visible = Math.hypot(o.x - me.pos.x, o.z - me.pos.z) < REACH
      }
      refresh()
      follow(dt)
    },
    offer() {
      if (!cur && !able()) return null
      if (cur) {
        reach.text = `Get off the ${names[cur.kind]}`
        reach.d = -1
        reach.act = getOff
        return reach
      }
      let best = null,
        far = 1.7
      const [fx, fz] = forward(me.yaw)
      const near = (o, x, z) => {
        const dx = x - me.pos.x,
          dz = z - me.pos.z,
          d = Math.hypot(dx, dz),
          side = d > 0.4 ? (dx * fx + dz * fz) / d : 1,
          feels = d + (1 - side) * 0.5
        if (d < 1.9 && feels < far) {
          far = feels
          best = o
          reach.d = d
        }
      }
      for (const o of handy) if (!o.gone) near(o, o.x, o.z)
      for (const o of loose) near(o, o.x, o.z)
      if (!best) return null
      reach.text =
        best.falling || Math.abs(best.a ?? 0) > 1 ? `Pick up this ${names[best.kind]}` : `Ride this ${names[best.kind]}`
      reach.act = () => getOn(best)
      return reach
    },
    hear(id, m) {
      if (m.k === 'rides') for (let i = 0; i + 5 <= m.n.length; i += 5) put(0, m.n.slice(i, i + 5))
      else if (m.k === 'park') {
        // They can still seem to be on it here.
        const r = theirs.get(id)
        if (r) r.left = m.n
        else put(id, m.n)
      } else if (m.k === 'unpark') {
        const o = leftAt(m.n[0], m.n[1]),
          r = theirs.get(id)
        if (r) r.left = null
        if (o && !id) putBack(o)
        else if (o) Object.assign(o, { taken: id, wait: 3 })
      }
      if (m.k !== 'bell') return
      const p = others.people.get(id)
      if (p) sound.bell(clamp(1 - p.body.position.distanceTo(me.pos) / 45, 0, 1) ** 2)
    },
    // Another lobby has its own. What you are on comes with you.
    fresh() {
      while (loose.length) putBack(loose[0])
      for (const r of theirs.values()) {
        r.v.remove()
        if (r.from) r.from.gone = false
      }
      theirs.clear()
    },
    // For tests and for looking at things.
    peek: {
      EYES,
      park,
      loose,
      theirs,
      getOn,
      getOff,
      crash,
      get riding() {
        return cur
      },
    },
  }
  return api
}
