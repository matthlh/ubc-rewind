// Pushing people over, and falling over. Nobody gets hurt.
import * as THREE from 'three'
import { clamp, smooth, wrap } from '../engine/maths.js'
import { gazeOf } from './view-logic.js'

const STEP = 1 / 120,
  LOOPS = 8,
  GRAVITY = 9.8,
  LIE = 1.5,
  RISE = 1.15
// How hard a push has to be to knock someone over, 0 to 1. Less only makes them stumble. The same for players, students, the
// guards and the guide, so a walk is never enough and a jog is.
export const DOWN = 0.6
// From 2026-12-29. Walking got 1.5 times quicker on the 27th, and you covered more ground with your arms out, so pushing was too easy.
export const REACH = 1.25, // metres from the middle of you to the middle of them
  CONTACT = 0.15, // seconds from the key to your hands landing, as in the push pose in limbs-motion.js
  BRACE = 0.35, // how long landing one holds you back
  SEEK = 0.21 // and until they give up on finding anyone
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0),
  ease = t => smooth(0, 1, t)

// rides.js has its own rules for riding into people.
const RIDING = new Set(['bike', 'scooter', 'board']),
  // Your hands or feet are taken, so there is no pushing. Any other pose gives way to it.
  BUSY = new Set([...RIDING, 'sit', 'lift', 'lie', 'pushups', 'pet', 'pair', 'down'])

/* ---------- What a body is made of, read from its own joints ---------- */
const HEAD = 0,
  SHL = 1,
  SHR = 2,
  HIPL = 3,
  HIPR = 4,
  ELL = 5,
  ELR = 6,
  HAL = 7,
  HAR = 8,
  KNL = 9,
  KNR = 10,
  FTL = 11,
  FTR = 12,
  BACK = 13,
  PARTS = 14
const LIMBS = [
  ['armL', 'foreL', SHL, ELL, HAL, 1],
  ['armR', 'foreR', SHR, ELR, HAR, 1],
  ['thighL', 'shinL', HIPL, KNL, FTL, -1],
  ['thighR', 'shinR', HIPR, KNR, FTR, -1],
]
// How hard each point is to move. Hands are easy, hips are not.
const LIGHT = [0.8, 0.6, 0.6, 0.5, 0.5, 1.3, 1.3, 1.8, 1.8, 1, 1, 1.4, 1.4, 1.2]
const SHAPES = new WeakMap(),
  UNIT = new THREE.Quaternion()

export function measure(body) {
  if (SHAPES.has(body)) return SHAPES.get(body)
  const bones = body.userData.bones
  if (!bones?.all || LIMBS.some(([p, j]) => !bones[p] || !bones[j])) return null
  const joints = new Set(Object.values(bones).filter(o => o?.isObject3D)),
    rest = []
  const place = bone => {
    const v = bone.position.clone()
    for (let n = bone.parent; n && n !== bones.all; n = n.parent) {
      v.multiply(n.scale)
      if (!joints.has(n)) v.applyQuaternion(n.quaternion)
      v.add(n.position)
    }
    return v
  }
  for (const [p, j, a, m, e] of LIMBS) {
    rest[a] = place(bones[p])
    rest[m] = place(bones[j])
    rest[e] = rest[m].clone()
    rest[e].y -= rest[a].distanceTo(rest[m])
  }
  const neck = (rest[SHL].y + rest[SHR].y) / 2,
    waist = (rest[HIPL].y + rest[HIPR].y) / 2
  rest[HEAD] = new THREE.Vector3(0, neck + 0.25, 0)
  rest[BACK] = new THREE.Vector3(0, waist + (neck - waist) * 0.62, 0.14 - 0.09)
  const radius = [0.125, 0.11, 0.11, 0.115, 0.115, 0.055, 0.055, 0.045, 0.045, 0.07, 0.07, 0.05, 0.05, 0.09]
  const len = (i, j) => rest[i].distanceTo(rest[j]),
    arm = len(SHL, ELL) + len(ELL, HAL),
    leg = len(HIPL, KNL) + len(KNL, FTL)
  // kind 0 holds a length, 1 keeps two points at least that far apart.
  const sticks = [],
    hold = (i, j) => sticks.push([i, j, len(i, j), 0]),
    apart = (i, j, d) => sticks.push([i, j, d, 1])
  const trunk = [SHL, SHR, HIPL, HIPR, BACK]
  trunk.forEach((i, k) => trunk.slice(k + 1).forEach(j => hold(i, j)))
  hold(HEAD, SHL)
  hold(HEAD, SHR)
  apart(HEAD, HIPL, len(HEAD, HIPL) * 0.94)
  apart(HEAD, HIPR, len(HEAD, HIPR) * 0.94)
  apart(HEAD, BACK, len(HEAD, BACK) * 0.75)
  for (const [, , a, m, e, up] of LIMBS) {
    hold(a, m)
    hold(m, e)
    apart(a, e, up > 0 ? arm * 0.4 : leg * 0.5)
  }
  for (const h of [HAL, HAR, ELL, ELR]) {
    apart(h, HIPL, 0.17)
    apart(h, HIPR, 0.17)
    apart(h, BACK, 0.19)
  }
  for (const h of [HAL, HAR]) apart(h, HEAD, 0.17)
  apart(HAL, SHR, 0.16)
  apart(HAR, SHL, 0.16)
  apart(HAL, HAR, 0.1)
  apart(KNL, KNR, 0.15)
  apart(FTL, FTR, 0.13)
  apart(KNL, FTR, 0.12)
  apart(KNR, FTL, 0.12)
  apart(KNL, SHL, 0.5)
  apart(KNR, SHR, 0.5)
  apart(KNL, HEAD, 0.27)
  apart(KNR, HEAD, 0.27)
  // Once down, people sprawl. Nobody stays curled up in a ball.
  const open = [
    [SHL, KNL, len(SHL, KNL) * 0.86],
    [SHR, KNR, len(SHR, KNR) * 0.8],
    [HIPL, FTL, leg * 0.9],
    [HIPR, FTR, leg * 0.8],
    [SHL, HAL, arm * 0.85],
    [SHR, HAR, arm * 0.7],
    [HEAD, HIPL, len(HEAD, HIPL)],
    [HEAD, HIPR, len(HEAD, HIPR)],
  ]
  // The same sticks laid out flat, because the solver goes through them two thousand times a second.
  const ends = new Int8Array(sticks.length * 2),
    want = new Float64Array(sticks.length)
  sticks.forEach(([i, j, d], k) => {
    ends[k * 2] = i
    ends[k * 2 + 1] = j
    want[k] = d
  })
  const shape = {
    rest,
    radius,
    sticks,
    ends,
    want,
    loose: Uint8Array.from(sticks, s => s[3]),
    open,
    thigh: len(HIPL, KNL),
    upper: len(SHL, ELL),
    centre: rest[SHL].clone().add(rest[SHR]).add(rest[HIPL]).add(rest[HIPR]).multiplyScalar(0.25),
  }
  SHAPES.set(body, shape)
  return shape
}

/* ---------- The solver: points joined by sticks ---------- */
// place has at(x, z) for the ground and, if there are any, near(x, z, r) giving { walls, trunks } to bump into.
export class Rag {
  constructor(shape, start, place, scale = 1) {
    Object.assign(this, {
      shape,
      place,
      scale,
      p: new Float64Array(PARTS * 3),
      prev: new Float64Array(PARTS * 3),
      last: new Float64Array(PARTS * 3),
      show: new Float64Array(PARTS * 3),
      fall: new Float64Array(PARTS),
      ground: new Float64Array(PARTS),
      n: [0, 1, 0],
      time: 0,
      steps: 0,
      still: 0,
      calm: false,
      panic: 0,
      beat: 0,
      fast: 9,
      thud: 0,
      touching: 0,
      around: { walls: [], trunks: [] },
      frame: new Float64Array(9),
    })
    this.p.set(start)
    this.prev.set(start)
    this.look()
    for (let i = 0; i < 6; i++) this.solve()
    this.prev.set(this.p)
    this.last.set(this.p)
    this.show.set(this.p)
    this.fall.fill(0)
    for (let i = 0; i < PARTS; i++) this.ground[i] = place.at(this.p[i * 3], this.p[i * 3 + 2], this.p[i * 3 + 1])
  }
  // Pushed at the chest, so the top goes first and the feet get left behind.
  throw(vx, vy, vz, wobble = 0) {
    const { p, prev } = this
    let low = Infinity,
      high = -Infinity
    for (let i = 0; i < PARTS; i++) {
      low = Math.min(low, p[i * 3 + 1])
      high = Math.max(high, p[i * 3 + 1])
    }
    for (let i = 0; i < PARTS; i++) {
      const k = 0.3 + (1.05 * (p[i * 3 + 1] - low)) / (high - low || 1),
        hand = i === HAL || i === HAR ? 1 : 0,
        side = i % 2 ? -1 : 1,
        w = Math.sin(wobble * 6.28 + i * 2.4)
      prev[i * 3] = p[i * 3] - (vx * k + w * 0.5) * STEP
      prev[i * 3 + 1] = p[i * 3 + 1] - (vy + hand * (2 + w)) * STEP
      prev[i * 3 + 2] = p[i * 3 + 2] - (vz * k + Math.cos(wobble * 6.28 + i) * 0.5 + hand * side * w) * STEP
    }
    // Knees give way, and the arms go round until something is touched.
    for (const i of [KNL, KNR]) {
      const f = this.facing()
      for (let k = 0; k < 3; k++) prev[i * 3 + k] -= f[6 + k] * 1.6 * STEP
    }
    this.calm = false
    this.still = 0
    this.panic = 1
    this.beat = wobble * 6.28
  }
  // Windmilling arms and running legs. Only for show, and it fades as soon as the body is properly down.
  flail() {
    const { p, prev } = this,
      f = this.facing(),
      t = this.steps * STEP
    this.panic -= STEP * (this.touching > 3 ? 7 : 0.9)
    for (let i = 0; i < 4; i++) {
      const [, , a, m, e, arm] = LIMBS[i],
        k = 0.09 * this.panic
      let x, y, z
      if (arm > 0) {
        const rx = p[e * 3] - p[a * 3],
          ry = p[e * 3 + 1] - p[a * 3 + 1],
          rz = p[e * 3 + 2] - p[a * 3 + 2],
          l = Math.hypot(rx, ry, rz) || 1,
          v = (i ? 8.5 : 7) / l
        x = (f[1] * rz - f[2] * ry) * v
        y = (f[2] * rx - f[0] * rz) * v
        z = (f[0] * ry - f[1] * rx) * v
      } else {
        const v = Math.sin(t * 17 + this.beat + (i - 2) * 3.14) * 4.5
        x = f[6] * v
        y = f[7] * v
        z = f[8] * v
      }
      const w = [x, y, z],
        b = arm > 0 ? e : m
      for (let c = 0; c < 3; c++) {
        const mine = p[b * 3 + c] - prev[b * 3 + c],
          root = p[a * 3 + c] - prev[a * 3 + c],
          add = (root + w[c] * STEP - mine) * k
        prev[b * 3 + c] -= add
        prev[a * 3 + c] += add * 0.3
      }
    }
  }
  look() {
    const x = (this.p[HIPL * 3] + this.p[SHR * 3]) / 2,
      z = (this.p[HIPL * 3 + 2] + this.p[SHR * 3 + 2]) / 2
    if (this.place.near) this.around = this.place.near(x, z, 3.4)
    const { at } = this.place,
      sx = at(x - 0.5, z) - at(x + 0.5, z),
      sz = at(x, z - 0.5) - at(x, z + 0.5),
      l = Math.hypot(sx, 1, sz)
    this.n[0] = sx / l
    this.n[1] = 1 / l
    this.n[2] = sz / l
  }
  // Moves on by whole steps only, so the frame rate does not change how you land.
  run(dt) {
    this.time += clamp(num(dt), 0, 0.25)
    while ((this.steps + 1) * STEP <= this.time + 1e-7 && !this.calm) this.step()
    const k = this.calm ? 1 : clamp(this.time / STEP - this.steps, 0, 1)
    for (let i = 0; i < PARTS * 3; i++) this.show[i] = this.last[i] + (this.p[i] - this.last[i]) * k
  }
  step() {
    const { p, prev, last } = this,
      age = this.steps * STEP
    if (this.steps % 12 === 0) this.look()
    this.steps++
    if (this.panic > 0) this.flail()
    last.set(p)
    this.fly()
    for (let i = 0; i < LOOPS; i++) this.solve(i < LOOPS - 2)
    const moved = this.land(age)
    if (this.touching > 3) this.unfold()
    if (this.touching > 2) this.tire(age, moved)
    let fast = 0
    for (let i = 0; i < PARTS * 3; i++) fast = Math.max(fast, Math.abs(p[i] - last[i]))
    this.fast = fast / STEP
    const isStill = fast < (0.16 + Math.max(0, age - 2.2) * 0.2) * STEP && this.touching > 1
    this.still = isStill ? this.still + 1 : 0
    if (this.still > 24 || (age > 6 && this.touching > 2) || age > 12) {
      this.calm = true
      last.set(p)
      prev.set(p)
    }
  }
  // Every part carries on the way it was going, and falls.
  fly() {
    const { p, prev, fall, ground, place } = this
    fall.fill(0)
    for (let i = 0; i < PARTS; i++) {
      const a = i * 3
      for (let k = 0; k < 3; k++) {
        const v = clamp((p[a + k] - prev[a + k]) * 0.9992, -0.2, 0.2) - (k === 1 ? GRAVITY * STEP * STEP : 0)
        prev[a + k] = p[a + k]
        p[a + k] += v
      }
      // The sea and steep cliffs are where campus ends, for falling as for walking.
      const h = place.at(p[a], p[a + 2], p[a + 1]),
        went = Math.hypot(p[a] - prev[a], p[a + 2] - prev[a + 2])
      if ((h < 1 && ground[i] >= 1 && !place.flat) || (went > 0.002 && Math.abs(h - ground[i]) / went > 1.5)) {
        p[a] = prev[a]
        p[a + 2] = prev[a + 2]
      } else ground[i] = h
      this.indoors(i, true)
    }
  }
  // Keeps every part above the ground, and slows the ones that touch it. Gives how far they all moved, added up.
  land(age) {
    const { p, prev, fall, ground, place } = this,
      moved = [0, 0, 0],
      // Grip comes back the longer you slide, so nobody slides forever.
      grip = 0.6 + Math.max(0, age - 2) * 0.5
    this.touching = 0
    for (let i = 0; i < PARTS; i++) {
      const a = i * 3,
        r = this.shape.radius[i] * this.scale,
        h = place.at(p[a], p[a + 2], p[a + 1])
      if (p[a + 1] < h + r * 0.7) {
        fall[i] += h + r * 0.7 - p[a + 1]
        p[a + 1] = h + r * 0.7
      }
      ground[i] = h
      if (fall[i] > 0) {
        this.touching++
        this.rub(i, grip)
      }
      for (let k = 0; k < 3; k++) moved[k] += p[a + k] - prev[a + k]
    }
    return moved
  }
  // One part scrapes along the ground, and bounces if it hit hard.
  rub(i, grip) {
    const { p, prev, fall, n } = this,
      a = i * 3
    let vx = p[a] - prev[a],
      vy = p[a + 1] - prev[a + 1],
      vz = p[a + 2] - prev[a + 2]
    const vn = vx * n[0] + vy * n[1] + vz * n[2]
    vx -= vn * n[0]
    vy -= vn * n[1]
    vz -= vn * n[2]
    const hit = fall[i] / STEP,
      cut = Math.min(1, (grip * fall[i]) / (Math.hypot(vx, vy, vz) || 1))
    prev[a] += vx * cut
    prev[a + 1] += vy * cut
    prev[a + 2] += vz * cut
    if (hit <= 1.6) return
    // A small bounce, for comedy.
    const b = Math.min(hit, 6) * 0.16 * STEP
    for (let k = 0; k < 3; k++) prev[a + k] -= n[k] * b
    if (i < 5 || i === BACK) this.thud = Math.max(this.thud, hit)
  }
  // Lying down, a body opens out instead of staying in a ball.
  unfold() {
    const { p, prev } = this
    for (const [i, j, want] of this.shape.open) {
      const a = i * 3,
        b = j * 3,
        d = Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]) || 1,
        k = Math.min(0.005, (want * this.scale - d) * 0.06) / d
      if (k <= 0) continue
      for (let c = 0; c < 3; c++) {
        const v = (p[b + c] - p[a + c]) * k
        p[a + c] -= v
        p[b + c] += v
        prev[a + c] -= v * 0.8
        prev[b + c] += v * 0.8
      }
    }
  }
  // Limbs stop moving on their own. Later on the whole body tires too, or a leg can twitch for ages.
  tire(age, moved) {
    const { p, prev } = this,
      k = 0.012 + clamp((age - 1) / 2, 0, 1) * 0.16,
      tired = this.touching > 4 ? clamp((age - 1.6) / 2, 0, 1) * 0.12 : 0
    for (let i = 0; i < PARTS * 3; i++) {
      const mean = moved[i % 3] / PARTS
      prev[i] += (p[i] - prev[i] - mean) * k + mean * tired
    }
  }
  // The walls inside a building are thin, so where a part came from matters too.
  indoors(i, flew) {
    const inn = this.around.indoors
    if (!inn) return
    const { p, last } = this,
      a = i * 3,
      r = this.shape.radius[i] * this.scale,
      spot = { x: p[a], y: p[a + 1], z: p[a + 2], ox: last[a], oz: last[a + 2], body: true }
    if (flew) inn.stop(spot, r)
    inn.push(spot, r)
    p[a] = spot.x
    p[a + 1] = Math.min(spot.y, inn.lid(spot.x, spot.z, spot.y) - r)
    p[a + 2] = spot.z
  }
  solve(joints = true) {
    const { p, scale, shape, fall, n, place, around } = this,
      { ends, loose } = shape
    for (let s = 0; s < loose.length; s++) {
      const i = ends[s * 2],
        j = ends[s * 2 + 1],
        a = i * 3,
        b = j * 3,
        want = shape.want[s] * scale,
        x = p[b] - p[a],
        y = p[b + 1] - p[a + 1],
        z = p[b + 2] - p[a + 2],
        d = Math.sqrt(x * x + y * y + z * z) || 1e-6
      if (loose[s] && d >= want) continue
      const wa = LIGHT[i],
        wb = LIGHT[j],
        k = (d - want) / d / (wa + wb)
      p[a] += x * k * wa
      p[a + 1] += y * k * wa
      p[a + 2] += z * k * wa
      p[b] -= x * k * wb
      p[b + 1] -= y * k * wb
      p[b + 2] -= z * k * wb
    }
    if (joints) this.joints()
    for (let i = 0; i < PARTS; i++) {
      const a = i * 3,
        r = shape.radius[i] * scale,
        deep = r - (p[a + 1] - place.at(p[a], p[a + 2], p[a + 1])) * n[1]
      if (deep > 0) {
        p[a] += n[0] * deep
        p[a + 1] += n[1] * deep
        p[a + 2] += n[2] * deep
        fall[i] += deep
      }
      this.indoors(i)
      for (let w = 0; w < around.walls.length; w++) {
        const q = around.walls[w],
          dx = q.b.x - q.a.x,
          dz = q.b.y - q.a.y,
          t = clamp(((p[a] - q.a.x) * dx + (p[a + 2] - q.a.y) * dz) / (q.len * q.len), 0, 1),
          ex = p[a] - q.a.x - dx * t,
          ez = p[a + 2] - q.a.y - dz * t,
          d = Math.hypot(ex, ez)
        if (d >= r) continue
        const side = ex * q.nx + ez * q.nz
        if (side > -0.6) {
          const k = r - (side >= 0 ? d : -d)
          p[a] += q.nx * k
          p[a + 2] += q.nz * k
        }
      }
      for (let w = 0; w < around.trunks.length; w++) {
        const q = around.trunks[w],
          dx = p[a] - q[0],
          dz = p[a + 2] - q[1],
          d = Math.hypot(dx, dz) || 0.001,
          k = q[2] + r * 0.7 - d
        // Over a bench, not in it.
        if (k > 0 && !(p[a + 1] > q[3])) {
          p[a] += (dx / d) * k
          p[a + 2] += (dz / d) * k
        }
      }
    }
    // A trunk must not pass between your shoulders and your hips.
    for (let w = 0; w < around.trunks.length; w++) {
      const q = around.trunks[w],
        dx = (p[3] + p[6] + p[9] + p[12]) / 4 - q[0],
        dz = (p[5] + p[8] + p[11] + p[14]) / 4 - q[1],
        d = Math.hypot(dx, dz) || 0.001,
        k = q[2] + 0.14 * scale - d
      if (k > 0 && !((p[4] + p[7] + p[10] + p[13]) / 4 > q[3]))
        for (let i = 1; i < 5; i++) {
          p[i * 3] += (dx / d) * k
          p[i * 3 + 2] += (dz / d) * k
        }
    }
  }
  // Which way the chest faces: right, up, forward.
  facing(p = this.p) {
    const f = this.frame
    let x = p[6] - p[3] + p[12] - p[9],
      y = p[7] - p[4] + p[13] - p[10],
      z = p[8] - p[5] + p[14] - p[11],
      l = Math.hypot(x, y, z) || 1
    x /= l
    y /= l
    z /= l
    let a = p[3] + p[6] - p[9] - p[12],
      b = p[4] + p[7] - p[10] - p[13],
      c = p[5] + p[8] - p[11] - p[14]
    const s = a * x + b * y + c * z
    a -= s * x
    b -= s * y
    c -= s * z
    l = Math.hypot(a, b, c) || 1
    a /= l
    b /= l
    c /= l
    f[0] = x
    f[1] = y
    f[2] = z
    f[3] = a
    f[4] = b
    f[5] = c
    f[6] = b * z - c * y
    f[7] = c * x - a * z
    f[8] = a * y - b * x
    return f
  }
  // Where the point was moves too, or a joint pushed against its stop would fling the whole body.
  nudge(i, x, y, z, k) {
    const { p, prev } = this
    i *= 3
    p[i] += x * k
    p[i + 1] += y * k
    p[i + 2] += z * k
    k *= 0.9
    prev[i] += x * k
    prev[i + 1] += y * k
    prev[i + 2] += z * k
  }
  // Three points bend about the middle one: ends go one way, the middle goes the other.
  bend(a, b, c, x, y, z, k) {
    k = clamp(k * 0.25, -0.0015, 0.0015)
    this.nudge(a, x, y, z, k)
    this.nudge(b, x, y, z, k * -2)
    this.nudge(c, x, y, z, k)
  }
  // Knees fold back and elbows fold forward, never the other way, and hips and shoulders only reach so far.
  joints() {
    const { p, scale, shape } = this,
      f = this.facing()
    for (let i = 0; i < 4; i++) {
      const limb = LIMBS[i],
        a = limb[2] * 3,
        m = limb[3] * 3,
        e = limb[4] * 3,
        arm = limb[5] > 0,
        long = (arm ? shape.upper : shape.thigh) * scale,
        out = i % 2 ? 1 : -1
      let ux = p[m] - p[a],
        uy = p[m + 1] - p[a + 1],
        uz = p[m + 2] - p[a + 2]
      const ahead = ux * f[6] + uy * f[7] + uz * f[8],
        wide = (ux * f[0] + uy * f[1] + uz * f[2]) * out,
        back = -(arm ? 0.8 : 0.3) * long - ahead,
        over = wide - (arm ? 1 : 0.72) * long,
        across = -(arm ? 0.45 : 0.3) * long - wide
      const hip = arm ? limb[2] + 2 : limb[2] - 2
      if (back > 0) this.bend(hip, limb[2], limb[3], f[6], f[7], f[8], back)
      if (over > 0) this.bend(hip, limb[2], limb[3], -f[0] * out, -f[1] * out, -f[2] * out, over)
      if (across > 0) this.bend(hip, limb[2], limb[3], f[0] * out, f[1] * out, f[2] * out, across)
      ux = p[m] - p[a]
      uy = p[m + 1] - p[a + 1]
      uz = p[m + 2] - p[a + 2]
      const l = Math.hypot(ux, uy, uz) || 1,
        h = hinge(f, ux / l, uy / l, uz / l, arm)
      // Too close to that impossible direction to tell which way is forward.
      if (sure < 0.25) continue
      const fx = (h[1] * uz) / l - (h[2] * uy) / l,
        fy = (h[2] * ux) / l - (h[0] * uz) / l,
        fz = (h[0] * uy) / l - (h[1] * ux) / l
      const lx = p[e] - p[m],
        ly = p[e + 1] - p[m + 1],
        lz = p[e + 2] - p[m + 2],
        wrong = -(lx * fx + ly * fy + lz * fz) * limb[5],
        side = lx * h[0] + ly * h[1] + lz * h[2],
        loose = long * (arm ? 0.6 : 0.25)
      if (wrong > 0) this.bend(limb[2], limb[3], limb[4], fx * limb[5], fy * limb[5], fz * limb[5], wrong)
      if (Math.abs(side) > loose) {
        const k = Math.sign(side) * (loose - Math.abs(side))
        this.bend(limb[2], limb[3], limb[4], h[0], h[1], h[2], k)
      }
    }
  }
}
// The knee or elbow's own left-to-right line, once the limb above it has swung to point along u.
const H = [0, 0, 0]
let sure = 1
function hinge(f, ux, uy, uz, arm) {
  // Measured from a limb held a little forward, because that is as far as it can be from impossible.
  const d = arm ? 0.7 : 0.87,
    g = arm ? 0.714 : 0.5,
    ax = -f[3] * d + f[6] * g,
    ay = -f[4] * d + f[7] * g,
    az = -f[5] * d + f[8] * g
  sure = 1 + ax * ux + ay * uy + az * uz
  const k = (ux * f[0] + uy * f[1] + uz * f[2]) / Math.max(0.08, sure)
  let x = f[0] - (ax + ux) * k,
    y = f[1] - (ay + uy) * k,
    z = f[2] - (az + uz) * k
  const s = x * ux + y * uy + z * uz
  x -= s * ux
  y -= s * uy
  z -= s * uz
  const l = Math.hypot(x, y, z) || 1
  H[0] = x / l
  H[1] = y / l
  H[2] = z / l
  return H
}

/* ---------- From points back to a body ---------- */
const M = new THREE.Matrix4(),
  X = new THREE.Vector3(),
  Y = new THREE.Vector3(),
  Z = new THREE.Vector3(),
  V = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  QT = new THREE.Quaternion(),
  QP = new THREE.Quaternion(),
  QU = new THREE.Quaternion(),
  QL = new THREE.Quaternion(),
  UP = new THREE.Vector3(0, 1, 0)
const axes = (q, x, down) => {
  Y.copy(down).negate()
  Z.crossVectors(x, Y).normalize()
  X.crossVectors(Y, Z)
  return q.setFromRotationMatrix(M.makeBasis(X, Y, Z))
}
const HX = new THREE.Vector3(),
  U = new THREE.Vector3(),
  W = new THREE.Vector3(),
  C = new THREE.Vector3()

export function startPoints(body, shape) {
  const bones = body.userData.bones,
    out = new Float64Array(PARTS * 3),
    put = (i, v) => {
      out[i * 3] = v.x
      out[i * 3 + 1] = v.y
      out[i * 3 + 2] = v.z
    }
  body.updateWorldMatrix(true, true)
  for (const [p, j, a, m, e] of LIMBS) {
    put(a, bones[p].getWorldPosition(V))
    put(m, bones[j].getWorldPosition(V))
    put(e, bones[j].localToWorld(V.set(0, shape.rest[e].y - shape.rest[m].y, 0)))
  }
  for (const i of [HEAD, BACK]) put(i, bones.all.localToWorld(V.copy(shape.rest[i])))
  return out
}
export function wear(body, rag, at) {
  const bones = body.userData.bones,
    { show: p, shape, scale } = rag,
    f = rag.facing(p)
  const hx = (p[9] + p[12]) / 2,
    hz = (p[11] + p[14]) / 2,
    hy = (p[10] + p[13]) / 2
  // The body's own origin stays upright, so name labels do not go rolling with it.
  body.position.set(hx, Math.max(at(hx, hz, hy), hy - shape.rest[HIPL].y * scale), hz)
  body.rotation.x = body.rotation.z = 0
  body.updateWorldMatrix(true, false)
  if (bones.all.parent !== body) bones.all.parent.updateWorldMatrix(true, false)
  QT.setFromRotationMatrix(M.makeBasis(X.set(f[0], f[1], f[2]), Y.set(f[3], f[4], f[5]), Z.set(-f[6], -f[7], -f[8])))
  C.copy(shape.centre).multiplyScalar(scale).applyQuaternion(QT)
  V.set((p[3] + p[6] + p[9] + p[12]) / 4, (p[4] + p[7] + p[10] + p[13]) / 4, (p[5] + p[8] + p[11] + p[14]) / 4).sub(C)
  bones.all.position.copy(bones.all.parent.worldToLocal(V))
  bones.all.parent.getWorldQuaternion(QP).invert()
  bones.all.quaternion.copy(QP).multiply(QT)
  QT.invert()
  for (let i = 0; i < 4; i++) {
    const limb = LIMBS[i],
      a = limb[2] * 3,
      m = limb[3] * 3,
      e = limb[4] * 3
    U.set(p[m] - p[a], p[m + 1] - p[a + 1], p[m + 2] - p[a + 2]).normalize()
    W.set(p[e] - p[m], p[e + 1] - p[m + 1], p[e + 2] - p[m + 2]).normalize()
    const h = hinge(f, U.x, U.y, U.z, limb[5] > 0)
    HX.crossVectors(U, W).multiplyScalar(limb[5])
    HX.x += h[0] * 0.25
    HX.y += h[1] * 0.25
    HX.z += h[2] * 0.25
    HX.normalize()
    axes(QU, HX, U)
    bones[limb[0]].quaternion.copy(QT).multiply(QU)
    axes(QL, HX, W)
    bones[limb[1]].quaternion.copy(QU.invert()).multiply(QL)
  }
  const head = bones.head ?? bones.neck
  if (head) {
    V.set(p[0] - (p[3] + p[6]) / 2, p[1] - (p[4] + p[7]) / 2, p[2] - (p[5] + p[8]) / 2)
      .normalize()
      .applyQuaternion(QT)
    head.quaternion.copy(Q.setFromUnitVectors(UP, V))
  }
}

// Squat with a hand down first, then stand. Angles are for all, then arm, forearm, thigh, shin.
const turnX = a => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a)
const SQUAT = [turnX(-0.72), turnX(1.15), turnX(0.25), turnX(2.3), turnX(-2.25)]
const DRIVEN = ['all', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'thighR', 'shinR'],
  SQUATS = [0, 1, 2, 1, 2, 3, 4, 3, 4]
// Every point that can touch the ground while getting up, with the limb it is on, if any.
const TIPS = [HEAD, SHL, SHR, ELL, ELR, HAL, HAR, KNL, KNR, FTL, FTR].map(i => ({
  i,
  limb: LIMBS.find(l => l.slice(2, 5).includes(i)),
}))

/* ---------- Who gets pushed ---------- */
// How fast you still go just after a push. at is whoever you pushed.
export function held({ pos, vx, vz }, at) {
  const k = Math.min(1, 0.6 / (Math.hypot(vx, vz) || 1)),
    dx = at.x - pos.x,
    dz = at.z - pos.z,
    d = Math.hypot(dx, dz) || 1,
    // No closer to them than your arms are long.
    into = d < 0.9 ? Math.max(0, (vx * k * dx + vz * k * dz) / d) : 0
  return [vx * k - (into * dx) / d, vz * k - (into * dz) / d]
}
// list holds anything with x and z. The nearest one that is most in front wins.
export function pickTarget(from, list, reach = REACH, cone = 70) {
  const fx = -Math.sin(from.yaw),
    fz = -Math.cos(from.yaw),
    half = (cone * Math.PI) / 360
  let best = null,
    least = Infinity
  for (const t of list) {
    const dx = t.x - from.x,
      dz = t.z - from.z,
      d = Math.hypot(dx, dz)
    if (!(d <= reach)) continue
    // Someone right on top of you is in front of you even if they are a bit to one side.
    const off = Math.acos(clamp((dx * fx + dz * fz) / (d || 1), -1, 1)),
      score = d + off * 0.7
    if ((d < 0.05 || off <= half * (d < 0.6 ? 1.6 : 1)) && score < least) {
      least = score
      best = t
    }
  }
  return best
}
// How hard you push, from how fast you are going. Standing still is only ever a stumble.
export const pushPower = speed => clamp(0.32 + num(speed) * 0.06, 0.32, 1)
// Numbers from other people's browsers. Whatever they say, a push is only ever this big.
export function cleanPush(n) {
  let [x, z, power] = Array.isArray(n) ? n.map(num) : [0, 0, 0]
  x ||= 0
  z ||= 0
  power = clamp(power || 0, 0, 1)
  const l = Math.hypot(x, z),
    top = 1.2 + power * 4.3
  if (l > top) {
    x *= top / l
    z *= top / l
  }
  return { vx: x, vz: z, power }
}
// Whether you can be pushed right now. A fall buys you 4 seconds, a stumble buys you one.
export class Guard {
  constructor(off = false) {
    Object.assign(this, { off, until: 0 })
  }
  open(now) {
    return !this.off && now >= this.until
  }
  stumbled(now) {
    this.until = Math.max(this.until, now + 1.2)
  }
  up(now) {
    this.until = Math.max(this.until, now + 4)
  }
}

export const STUMBLE = 0.55 // seconds
const stumbles = new Map()
// What a push does to anyone: a light one is a stumble, a strong one or a second one while stumbling sends them over.
// moved(x, z) hears where a stumble carried them, up(x, z) when they are standing again. Says 'down', 'stumble' or ''.
export function takeShove(game, body, vx, vz, power, { moved, up } = {}) {
  if (body.userData.limp) return ''
  const c = cleanPush([vx, vz, power])
  if (stumbles.has(body)) c.power += 0.3
  if (c.power >= DOWN && game.ragdoll) {
    stumbles.delete(body)
    body.rotation.x = body.rotation.z = 0
    game.ragdoll(body, { vx: c.vx, vy: 0.5 + c.power * 1.3, vz: c.vz }, up)
    return 'down'
  }
  const l = Math.hypot(c.vx, c.vz) || 1,
    v = 1.5 + c.power * 2.6
  stumbles.set(body, { vx: (c.vx / l) * v, vz: (c.vz / l) * v, t: 0, moved, up })
  body.userData.startle()
  return 'stumble'
}

// Tip towards the push, arms out, and take a couple of quick steps to catch up. q: how far through, 0 to 1.
export function lean(body, s, q) {
  const tip = Math.sin(q * Math.PI) * 0.3,
    sin = Math.sin(body.rotation.y),
    cos = Math.cos(body.rotation.y),
    l = Math.hypot(s.vx, s.vz) || 1
  body.rotation.order = 'YXZ'
  s.dx ??= s.vx / l
  s.dz ??= s.vz / l
  const forward = -s.dx * sin - s.dz * cos
  body.rotation.x = -tip * forward
  body.rotation.z = -tip * (s.dx * cos - s.dz * sin)
  const bones = body.userData.bones
  if (!bones?.armL) return
  const stride = Math.sin(q * 6.28) * 0.75 * (Math.abs(forward) > 0.3 ? Math.sign(forward) : 1)
  bones.armL.rotation.z = -tip * 4
  bones.armR.rotation.z = tip * 4
  bones.thighL.rotation.x = stride
  bones.thighR.rotation.x = -stride
  bones.shinL.rotation.x = bones.shinR.rotation.x = -Math.abs(stride) * 0.7
}

/* ---------- Sounds ---------- */
function noises(game) {
  let ctx = null,
    hiss,
    last = 0
  const ready = () => {
    if (!game.state.started || navigator.userActivation?.hasBeenActive === false) return null
    if (!ctx)
      try {
        ctx = new AudioContext()
        hiss = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate)
        const d = hiss.getChannelData(0)
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      } catch {
        return null
      }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  }
  const loud = pos => {
    const d = Math.hypot(pos.x - game.me.pos.x, pos.z - game.me.pos.z)
    return d > 30 ? 0 : 1 / (1 + d * d * 0.03)
  }
  const swell = (from, to, t, long, top) => {
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(top, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + long)
    from.connect(g).connect(to)
    return g
  }
  const filter = (type, f, q) => {
    const b = ctx.createBiquadFilter()
    b.type = type
    b.frequency.value = f
    b.Q.value = q
    return b
  }
  const breath = (t, long, type, f, top) => {
    const s = ctx.createBufferSource(),
      b = filter(type, f, 1)
    s.buffer = hiss
    s.connect(b)
    swell(b, ctx.destination, t, long, top)
    s.start(t)
    s.stop(t + long)
  }
  return {
    oof(pos, look = 0) {
      const k = loud(pos)
      if (!k || !ready()) return
      const t = ctx.currentTime + 0.03,
        high = 1 + (Math.abs(look) % 7) * 0.09,
        o = ctx.createOscillator(),
        mix = ctx.createGain()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(190 * high, t)
      o.frequency.exponentialRampToValueAtTime(105 * high, t + 0.2)
      for (const [f, g] of [
        [380, 1],
        [850, 0.45],
      ]) {
        const b = filter('bandpass', f * (1 + high * 0.1), 6),
          v = ctx.createGain()
        v.gain.value = g
        o.connect(b).connect(v).connect(mix)
      }
      swell(mix, ctx.destination, t, 0.22, 0.3 * k)
      o.start(t)
      o.stop(t + 0.25)
      breath(t + 0.15, 0.12, 'highpass', 2600, 0.035 * k)
    },
    thud(pos, hit) {
      const k = loud(pos) * clamp(hit / 6, 0.35, 1)
      if (!k || performance.now() - last < 90 || !ready()) return
      last = performance.now()
      const t = ctx.currentTime,
        o = ctx.createOscillator()
      o.frequency.setValueAtTime(105, t)
      o.frequency.exponentialRampToValueAtTime(42, t + 0.13)
      swell(o, ctx.destination, t, 0.16, 0.22 * k)
      o.start(t)
      o.stop(t + 0.18)
      breath(t, 0.08, 'lowpass', 500, 0.16 * k)
    },
  }
}

/* ---------- In the walk ---------- */
export default function make(game) {
  const { me, land, walls, buildings, state, others, phone, calm, store, camera } = game,
    mine = game.body,
    active = new Map(),
    sound = noises(game),
    at = (x, z, y) => land.at(x, z, y),
    most = phone ? 14 : 36
  const guard = new Guard(store.get('rewind-no-push', false) === true)
  let clock = 0,
    ready = 0,
    pushing = 0,
    out = SEEK, // seconds since you began a push
    braced = 0, // seconds left of being held up by whoever you pushed, and where they are
    against = null,
    bumped = 0,
    nudge = 0,
    peak = -Infinity,
    seat = 0,
    told = 0
  const eye = new THREE.Vector3(),
    aim = new THREE.Vector3(),
    was = me.pos.clone(),
    from = new THREE.Vector3(),
    tilt = new THREE.Quaternion(),
    turn = new THREE.Euler(0, 0, 0, 'YXZ')

  const place = {
    at,
    flat: land.flat,
    near(x, z, r) {
      const out = { walls: [], trunks: [], indoors: null }
      for (const c of walls.near(x, z, r)) {
        if (c.indoors?.year <= state.year) out.indoors = c.indoors.indoors
        for (const { w, b } of c.walls) {
          if (b.year > state.year || b.indoors) continue
          const dx = w.b.x - w.a.x,
            dz = w.b.y - w.a.y,
            t = clamp(((x - w.a.x) * dx + (z - w.a.y) * dz) / (w.len * w.len), 0, 1)
          if (Math.hypot(x - w.a.x - dx * t, z - w.a.y - dz * t) < r)
            out.walls.push({ a: w.a, b: w.b, nx: w.nx, nz: w.nz, len: w.len })
        }
        for (const t of c.trunks) if (Math.hypot(t[0] - x, t[1] - z) < r + t[2]) out.trunks.push(t)
      }
      return out
    },
  }
  // Somewhere a person could stand, or false. Moves pos out of walls first.
  const legal = pos => {
    walls.step(pos, 0, 0, 0.38, buildings, state.year)
    return !walls.within(pos.x, pos.z, buildings, state.year) && (land.flat || at(pos.x, pos.z) >= 1)
  }

  function ragdoll(body, v = {}, up, more = {}) {
    const old = active.get(body)
    if (old) {
      if (up) old.ups.push(up)
      return old
    }
    const shape = measure(body)
    if (!shape) {
      up?.(body.position.x, body.position.z)
      return null
    }
    stumbles.delete(body)
    body.rotation.x = body.rotation.z = 0
    // Too many at once: whoever has been down longest gets up now.
    if (active.size >= most)
      for (const fallen of active.values())
        if (fallen.stage !== 'rise' && fallen.body !== mine) {
          rise(fallen)
          break
        }
    if (active.size >= most + 8) {
      const r = [...active.values()].find(r => r.body !== mine)
      if (r) finish(r)
    }
    const all = body.userData.bones.all,
      vx = num(v.vx),
      vz = num(v.vz),
      fast = Math.hypot(vx, vz),
      k = fast > 11 ? 11 / fast : 1
    const r = {
      body,
      mine: body === mine,
      ups: up ? [up] : [],
      stage: 'fall',
      t: 0,
      x: body.position.x,
      z: body.position.z,
      home: all.position.clone(),
      rag: null,
      hold: more.hold,
      to: more.to,
      thuds: 0,
      keys: null,
    }
    body.updateWorldMatrix(true, true)
    r.rag = new Rag(shape, startPoints(body, shape), place, all.getWorldScale(V).y)
    r.rag.throw(vx * k, clamp(num(v.vy), -16, 6), vz * k, v.wobble ?? Math.random())
    body.userData.limp = true
    active.set(body, r)
    if (r.mine) {
      r.act = me.act
      me.act = 'down'
      me.vy = 0
      r.wait = clock
      r.last = me.pos.clone()
    }
    if (!more.quiet) sound.oof(body.position, body.id)
    return r
  }
  function rise(fallen, quick = false) {
    const { body, rag } = fallen,
      bones = body.userData.bones,
      f = rag.facing(rag.show)
    fallen.stage = 'rise'
    fallen.t = 0
    fallen.quick = quick
    // Sit up towards your feet if you are on your back, push up over your head if you are on your front.
    fallen.yaw = Math.atan2(-(f[6] - f[3] * f[7]), -(f[8] - f[5] * f[7]))
    wear(body, rag, at)
    body.updateWorldMatrix(true, true)
    const q = bones.all.getWorldQuaternion(new THREE.Quaternion()),
      p = bones.all.getWorldPosition(new THREE.Vector3()),
      spot = { x: body.position.x, z: body.position.z }
    if (!legal(spot)) {
      walls.eject(spot, buildings, state.year)
      if (!legal(spot)) {
        spot.x = fallen.x
        spot.z = fallen.z
      }
    }
    fallen.spot = fallen.mine ? { x: me.pos.x, z: me.pos.z } : spot
    fallen.keys = DRIVEN.map(n => bones[n].quaternion.clone())
    fallen.keys[0] = q
    fallen.lie = p
    if (fallen.mine) me.act = ['down', 'push', 'sit'].includes(fallen.act) ? '' : fallen.act
  }
  function finish(fallen) {
    const { body } = fallen,
      bones = body.userData.bones
    active.delete(body)
    body.userData.limp = false
    for (const n of DRIVEN) bones[n].rotation.set(0, 0, 0)
    const head = bones.head ?? bones.neck
    head?.rotation.set(0, 0, 0)
    bones.all.position.copy(fallen.home)
    body.rotation.x = body.rotation.z = 0
    const s = fallen.spot ?? { x: fallen.x, z: fallen.z }
    body.position.set(s.x, at(s.x, s.z, body.position.y), s.z)
    if (fallen.mine) {
      guard.up(clock)
      if (me.act === 'down') me.act = ''
      me.vx = me.vz = me.vy = 0
      me.up = me.on = body.position.y - at(s.x, s.z)
      peak = -Infinity
    }
    for (const up of fallen.ups)
      try {
        up(s.x, s.z)
      } catch (e) {
        console.error(e)
      }
  }
  const squat = new THREE.Quaternion()
  function stand(fallen, dt) {
    const { body, rag } = fallen,
      bones = body.userData.bones,
      to = fallen.to?.(),
      long = fallen.quick ? 0.4 : RISE
    fallen.t += dt
    if (to) {
      fallen.spot.x = to.x
      fallen.spot.z = to.z
    }
    if (fallen.mine) {
      fallen.spot.x = me.pos.x
      fallen.spot.z = me.pos.z
    }
    const t = Math.min(1, fallen.t / long),
      a = fallen.quick ? 0 : ease(t / 0.55),
      c = fallen.quick ? ease(t) : ease((t - 0.36) / 0.64),
      face = fallen.mine ? me.yaw : (to?.r ?? fallen.yaw)
    const yaw = fallen.yaw + wrap(face - fallen.yaw) * c,
      sx = fallen.spot.x,
      sz = fallen.spot.z
    body.position.set(sx, at(sx, sz, rag.show[10]), sz)
    body.rotation.set(0, yaw, 0)
    body.updateWorldMatrix(true, false)
    if (bones.all.parent !== body) bones.all.parent.updateWorldMatrix(true, false)
    bones.all.parent.getWorldQuaternion(QP)
    for (let i = 0; i < DRIVEN.length; i++) {
      const bone = bones[DRIVEN[i]]
      // The torso turns in the world, so changing which way you face does not swing it about.
      if (!i) {
        squat.copy(QP).multiply(SQUAT[0])
        Q.copy(fallen.keys[0]).slerp(squat, a).slerp(QP, c)
        bone.quaternion.copy(QU.copy(QP).invert()).multiply(Q)
      } else bone.quaternion.copy(fallen.keys[i]).slerp(SQUAT[SQUATS[i]], a).slerp(UNIT, c)
    }
    const head = bones.head ?? bones.neck
    head?.quaternion.slerp(UNIT, 1 - Math.exp(-dt * 8))
    // Hips glide from where they lay to over the feet, and everything rests on whatever is lowest.
    const lay = C.copy(rag.shape.centre).multiplyScalar(rag.scale).applyQuaternion(fallen.keys[0]).add(fallen.lie),
      k = Math.max(a, c)
    bones.all.updateWorldMatrix(true, false)
    bones.all.getWorldQuaternion(Q)
    const goal = V.set(sx + Math.sin(yaw) * 0.12 * a * (1 - c), 0, sz + Math.cos(yaw) * 0.12 * a * (1 - c)).lerp(
      C.set(lay.x, 0, lay.z),
      1 - k,
    )
    const off = W.copy(rag.shape.centre).multiplyScalar(rag.scale).applyQuaternion(Q)
    U.set(goal.x - off.x, body.position.y, goal.z - off.z)
    bones.all.position.copy(bones.all.parent.worldToLocal(U))
    body.updateWorldMatrix(false, true)
    let low = Infinity
    for (const { i, limb: L } of TIPS) {
      if (!L) bones.all.localToWorld(V.copy(rag.shape.rest[i]))
      else if (L[2] === i) bones[L[0]].getWorldPosition(V)
      else if (L[3] === i) bones[L[1]].getWorldPosition(V)
      else bones[L[1]].localToWorld(V.set(0, rag.shape.rest[i].y - rag.shape.rest[L[3]].y, 0))
      low = Math.min(low, V.y - rag.shape.radius[i] * rag.scale - at(V.x, V.z, body.position.y))
    }
    bones.all.position.y +=
      (-low / (bones.all.parent.getWorldScale(V).y || 1)) * (1 - ease((t - 0.8) / 0.2)) +
      (fallen.home.y - bones.all.position.y) * ease((t - 0.8) / 0.2)
    if (fallen.t >= long) finish(fallen)
  }
  game.ragdoll = ragdoll
  game.takeShove = (body, ...rest) => takeShove(game, body, ...rest)

  /* Pushing */
  const people = []
  // Within arm's reach, and not on a roof above you or on the ground below.
  const beside = (p, reach) =>
    Math.abs(p.x - me.pos.x) < reach && Math.abs(p.z - me.pos.z) < reach && !(Math.abs(p.y - me.pos.y) > 2)
  function around(reach) {
    people.length = 0
    for (const e of game.crowd) {
      const p = e.pos ?? e.body?.position
      if (p && !e.body?.userData.limp && beside(p, reach)) people.push({ x: p.x, z: p.z, entry: e })
    }
    for (const [id, o] of others.people) {
      const p = o.body.position
      if (o.body.visible && !o.body.userData.limp && beside(p, reach)) people.push({ x: p.x, z: p.z, id, other: o })
    }
    return people
  }
  function shove(t, power) {
    let dx = t.x - me.pos.x,
      dz = t.z - me.pos.z
    const l = Math.hypot(dx, dz)
    // Mostly the way you are facing, partly the way they were standing from you.
    dx = (l > 0.1 ? dx / l : 0) - Math.sin(me.yaw) * 1.5
    dz = (l > 0.1 ? dz / l : 0) - Math.cos(me.yaw) * 1.5
    const k = (1.2 + power * 4.3) / (Math.hypot(dx, dz) || 1),
      vx = dx * k,
      vz = dz * k
    if (t.entry) return t.entry.shove?.(vx, vz, power)
    others.send({ t: 'do', k: 'push', n: [vx, vz, power], to: t.id })
    knock(t.other, vx, vz, power)
  }
  function isOther(body) {
    for (const o of others.people.values()) if (o.body === body) return true
    return false
  }
  // Someone else's body here is only a picture of them. It falls straight away, and gets up again if they say they did not.
  function knock(o, vx, vz, power) {
    if (o.body.userData.limp) return
    if ((o.steady ?? 0) > clock) return
    if (o.act === 'sit') power = Math.max(power, DOWN)
    takeShove(game, o.body, vx, vz, power)
    const r = active.get(o.body)
    if (r) mirror(o, r)
  }
  function mirror(o, fallen) {
    fallen.other = o
    fallen.to = () => o.to
    fallen.hold = () => (o.act === 'down' ? fallen.age < 14 : fallen.age < 0.9 && !fallen.heard)
  }
  function push() {
    if (!state.started || game.busy() || mine.userData.limp || clock < ready || BUSY.has(me.act)) return
    ready = clock + 0.7
    pushing = 0.42
    nudge = 1
    me.act = 'push'
    mine.userData.pose?.('push')
    out = 0
  }
  // Your arms are out for a moment, so running at someone does not need perfect timing. True once they have found someone.
  function reach() {
    const t = pickTarget({ x: me.pos.x, z: me.pos.z, yaw: me.yaw }, around(REACH + 0.1))
    if (!t) return false
    const d = Math.hypot(t.x - me.pos.x, t.z - me.pos.z)
    // Not through a wall.
    if (d <= 0.4 || !walls.look(me.pos.x, me.pos.z, (t.x - me.pos.x) / d, (t.z - me.pos.z) / d, d, state.year)) {
      shove(t, pushPower(me.speed))
      braced = BRACE
      against = t.entry ? () => t.entry.pos ?? t.entry.body?.position : () => t.other.body.position
    }
    return true
  }
  // Pushing takes the speed out of you, so you do not run through them. You get going again as they get clear.
  function brace(dt) {
    braced -= dt
    const at = against()
    if (!at || mine.userData.limp || me.act === 'pair' || game.ride?.kind) return void (braced = 0)
    const [vx, vz] = held(me, at)
    me.vx = vx
    me.vz = vz
  }
  function flop() {
    if (!state.started || game.busy() || mine.userData.limp || game.cheat?.fly) return
    const s = Math.sin(me.yaw),
      c = Math.cos(me.yaw),
      k = Math.hypot(me.vx, me.vz) < 1 && Math.random() < 0.35 ? -1.9 : 1.9
    fall({ vx: me.vx * 0.6 - s * k, vy: Math.max(1.4, me.vy * 0.6), vz: me.vz * 0.6 - c * k })
  }
  function fall(v) {
    mine.position.copy(me.pos)
    mine.rotation.y = me.yaw
    if (ragdoll(mine, v)) others.send({ t: 'do', k: 'flop', n: [v.vx, v.vy, v.vz], to: 0 })
  }
  // Two people meeting at a run both lose their footing.
  function bump() {
    if (me.speed < 7.5 || RIDING.has(me.act) || game.cheat?.god || clock < bumped || pushing > 0 || mine.userData.limp)
      return
    const t = pickTarget({ x: me.pos.x, z: me.pos.z, yaw: Math.atan2(-me.vx, -me.vz) }, around(0.7), 0.62, 130)
    if (!t) return
    bumped = clock + 1.4
    if (t.entry) t.entry.shove?.(me.vx * 0.24, me.vz * 0.24, 0.3)
    else {
      others.send({ t: 'do', k: 'push', n: [me.vx * 0.24, me.vz * 0.24, 0.3], to: t.id })
      knock(t.other, me.vx * 0.24, me.vz * 0.24, 0.3)
    }
    trip(-me.vx * 0.08 + me.vz * 0.13, -me.vz * 0.08 - me.vx * 0.13)
  }
  // Something hit you: a shove, or a ball. False if you are down already or nothing can push you just now.
  function struck(vx, vz, power) {
    if (mine.userData.limp || !guard.open(clock) || game.cheat?.god || game.cheat?.fly || game.busy()) return false
    // Nobody sitting down can catch themselves.
    if (me.act === 'sit' || power + (stumbles.has(mine) ? 0.3 : 0) >= DOWN) {
      mine.position.copy(me.pos)
      mine.rotation.y = me.yaw
      stumbles.delete(mine)
      ragdoll(mine, { vx, vy: 0.5 + power * 1.3, vz })
      game.award?.('knocked-down')
    } else {
      trip(vx, vz)
      guard.stumbled(clock)
    }
    return true
  }
  game.struck = struck
  function trip(vx, vz) {
    const l = Math.hypot(vx, vz) || 1,
      v = clamp(l, 0.8, 2.4)
    seat = 0.5
    nudge = Math.max(nudge, 0.8)
    stumbles.set(mine, { vx: (vx / l) * v, vz: (vz / l) * v, t: 0, mine: true })
    mine.userData.startle()
  }

  game.settings?.push({
    name: 'Nobody can push me',
    on: () => guard.off,
    set(on) {
      guard.off = on
      store.set('rewind-no-push', on)
    },
  })
  game.button('Push', push)
  game.button('Flop', flop)

  /* ---------- Every frame ---------- */
  // Remembers how high up you were, and drops you if you came down too far.
  function watchHeight() {
    if (game.cheat?.fly || game.cheat?.god) {
      peak = -Infinity
      return
    }
    if (me.up > (me.on || 0) + 0.02) {
      peak = Math.max(peak, me.pos.y)
      return
    }
    const h = peak - me.pos.y
    if (h > 4) {
      peak = -Infinity
      fall({ vx: me.vx, vy: -Math.min(9, Math.sqrt(24 * h) * 0.5), vz: me.vz })
    }
    // Up on something, a fall starts from here.
    peak = me.up > 0 ? me.pos.y : -Infinity
  }
  // Someone was nudged but stays on their feet.
  function stumble(body, s, dt) {
    s.t += dt
    const q = Math.min(1, s.t / STUMBLE)
    if (!body.parent || q >= 1) {
      body.rotation.x = body.rotation.z = 0
      stumbles.delete(body)
      if (body.parent) s.up?.(body.position.x, body.position.z)
      return
    }
    lean(body, s, q)
    if (s.mine || isOther(body)) return
    const spot = body.position.clone(),
      k = Math.exp(-dt * 4)
    s.vx *= k
    s.vz *= k
    walls.step(spot, s.vx * dt, s.vz * dt, 0.3, buildings, state.year)
    if (!land.flat && at(spot.x, spot.z) < 1) return
    body.position.set(spot.x, at(spot.x, spot.z, spot.y), spot.z)
    s.moved?.(spot.x, spot.z)
  }
  // Someone can be down without us having seen why.
  function noticeDown(o) {
    const isNew = o.act === 'down' && !o.down
    if (isNew && o.body.visible && !o.body.userData.limp && o.to) {
      const v = { vx: -Math.sin(o.to.r) * 1.5, vy: 0.5, vz: -Math.cos(o.to.r) * 1.5 },
        r = ragdoll(o.body, v, null, { quiet: true })
      if (r) mirror(o, r)
    }
    o.down = o.act === 'down'
    if (o.body.userData.limp) o.speed = 0
  }
  // One fallen body: falling, lying there, then getting up.
  function carryOn(fallen, dt) {
    if (!fallen.body.parent) return active.delete(fallen.body)
    // Taking off gets you up at once. dev.js is moving you now, and would drag the fallen body along.
    if (fallen.mine && game.cheat?.fly) {
      fallen.spot = { x: me.pos.x, z: me.pos.z }
      return finish(fallen)
    }
    fallen.age = (fallen.age ?? 0) + dt
    if (fallen.stage === 'rise') return stand(fallen, dt)
    fallen.rag.run(dt)
    wear(fallen.body, fallen.rag, at)
    if (fallen.rag.thud) {
      if (fallen.thuds++ < 3) sound.thud(fallen.body.position, fallen.rag.thud)
      fallen.rag.thud = 0
    }
    if (fallen.heard && fallen.age < 0.6) return rise(fallen, true)
    // Near enough lying still counts, so nobody waits for the last toe to settle.
    if (fallen.rag.calm || (fallen.age > 1 && fallen.rag.fast < 0.7)) fallen.t += dt
    if (fallen.hold?.()) return
    if (fallen.t >= LIE || (fallen.other && fallen.other.act !== 'down')) rise(fallen)
  }

  return {
    key(code) {
      if (code === 'KeyF') {
        push()
        return true
      }
      if (code === 'KeyX') {
        flop()
        return true
      }
    },
    hear(id, m) {
      const who = others.people.get(id)
      if (!who) return
      if (m.k === 'steady') {
        const s = clamp(num(m.n?.[0]), 0, 20)
        who.steady = clock + s
        const r = active.get(who.body)
        if (r && who.act !== 'down') r.heard = true
        return
      }
      if (m.k === 'flop') {
        if (!who.body.visible || who.body.userData.limp || (who.nextFlop ?? 0) > clock) return
        who.nextFlop = clock + 2
        const [x, y, z] = [0, 1, 2].map(i => clamp(num(m.n?.[i]), -9, 9)),
          r = ragdoll(who.body, { vx: x, vy: Math.min(y, 3), vz: z })
        if (r) mirror(who, r)
        return
      }
      if (m.k !== 'push' || !who.to) return
      const { vx, vz, power } = cleanPush(m.n),
        target = others.people.get(m.to)
      if (target) {
        if (target.body.visible && target.to && Math.hypot(who.to.x - target.to.x, who.to.z - target.to.z) < 5)
          knock(target, vx, vz, power)
        return
      }
      // Nobody here has that number, so it is you, as long as whoever sent it is really beside you.
      if (!m.to || !state.started || Math.hypot(who.to.x - me.pos.x, who.to.z - me.pos.z) > 5) return
      if (struck(vx, vz, power) || mine.userData.limp || clock <= told) return
      told = clock + 1
      others.send({ t: 'do', k: 'steady', n: [guard.off ? 15 : Math.max(1, guard.until - clock)], to: id })
    },
    move(dt, input) {
      const fallen = active.get(mine)
      if (fallen) {
        // Something moved you, like opening a link to another spot. Nothing to fall from any more.
        if (Math.hypot(me.pos.x - fallen.last.x, me.pos.z - fallen.last.z) > 3) {
          fallen.spot = { x: me.pos.x, z: me.pos.z }
          finish(fallen)
          fallen.gone = true
          return false
        }
        me.vx = me.vz = me.vy = me.speed = 0
        if (fallen.stage !== 'rise') {
          const p = fallen.rag.show,
            spot = { x: (p[9] + p[12]) / 2, z: (p[11] + p[14]) / 2 }
          if (legal(spot)) {
            me.pos.x = spot.x
            me.pos.z = spot.z
          }
          me.up = Math.max(0, (p[10] + p[13]) / 2 - at(me.pos.x, me.pos.z) - 0.3)
        } else me.up = at(me.pos.x, me.pos.z, fallen.rag.show[10]) - at(me.pos.x, me.pos.z)
        me.pos.y = at(me.pos.x, me.pos.z) + me.up
        fallen.last.copy(me.pos)
        return true
      }
      if (braced > 0 && !stumbles.has(mine)) {
        brace(dt)
        game.glide(dt)
        return true
      }
      const s = stumbles.get(mine)
      if (!s) return false
      const k = Math.exp(-dt * 4)
      s.vx *= k
      s.vz *= k
      const sin = Math.sin(me.yaw),
        cos = Math.cos(me.yaw)
      me.vx = s.vx + (-sin * input.f + cos * input.s) * 1.2
      me.vz = s.vz + (-cos * input.f - sin * input.s) * 1.2
      game.glide(dt)
      return true
    },
    camera(dt) {
      const fallen = active.get(mine)
      if (nudge > 0) {
        nudge = Math.max(0, nudge - dt * 5)
        if (!calm && !fallen)
          camera.position.addScaledVector(
            aim.set(-Math.sin(me.yaw), -0.25, -Math.cos(me.yaw)),
            Math.sin(nudge * Math.PI) * 0.07,
          )
      }
      const s = stumbles.get(mine)
      if (s && !calm) camera.rotation.z += Math.sin(s.t * 13) * 0.035 * (1 - s.t / STUMBLE)
      if (!fallen) return
      // Watch yourself from the side you were seen from when you fell, or from behind, then slide back to the view you have.
      fallen.round ??= gazeOf(me) - me.yaw
      const p = fallen.rag.show,
        rising = fallen.stage === 'rise',
        hx = rising ? me.pos.x : (p[9] + p[12]) / 2,
        hz = rising ? me.pos.z : (p[11] + p[14]) / 2,
        hy = rising
          ? at(hx, hz, p[10]) + 0.3 + 0.7 * ease(fallen.t / RISE)
          : Math.max(at(hx, hz, p[10]) + 0.25, (p[10] + p[13]) / 2)
      if (!fallen.cam) fallen.cam = new THREE.Vector3(hx, hy, hz)
      else {
        const k = 1 - Math.exp(-dt * 7),
          high = 1 - Math.exp(-dt * (calm ? 2.5 : 5))
        fallen.cam.x += (hx - fallen.cam.x) * k
        fallen.cam.z += (hz - fallen.cam.z) * k
        fallen.cam.y += (hy - fallen.cam.y) * high
      }
      fallen.seen = (fallen.seen ?? 0) + dt
      const w = calm
        ? rising && fallen.t > RISE - 0.1
          ? 0
          : 1
        : Math.min(ease(fallen.seen / 0.4), rising ? 1 - ease((fallen.t - RISE * 0.55) / (RISE * 0.45)) : 1)
      turn.set(clamp(me.pitch - 0.32, -1.25, 0.05), me.yaw + fallen.round, 0)
      tilt.setFromEuler(turn)
      const d = from.set(0, 0, 1).applyQuaternion(tilt),
        flat = Math.hypot(d.x, d.z) || 1,
        hit = walls.look(fallen.cam.x, fallen.cam.z, d.x / flat, d.z / flat, 4.2, state.year),
        back = Math.min(3.9, hit ? Math.max(0.6, (hit.t - 0.3) / flat) : 9)
      eye.copy(fallen.cam).addScaledVector(d, back)
      eye.y += 0.35
      eye.y = Math.max(
        Math.min(eye.y, (game.lid?.(eye.x, eye.z, me.pos.y) ?? Infinity) - 0.25),
        at(eye.x, eye.z, me.pos.y + 0.1) + 0.35,
      )
      camera.position.lerp(eye, w)
      camera.quaternion.slerp(tilt, w)
      if (!me.third) mine.visible = w > 0.3
    },
    update(dt) {
      clock += dt
      if (out < SEEK) {
        out += dt
        if (mine.userData.limp || (out >= CONTACT - 1e-6 && reach())) out = SEEK
      }
      if (pushing > 0 && (pushing -= dt) <= 0 && me.act === 'push') {
        me.act = ''
        mine.userData.pose?.('')
      }
      // Being put somewhere else, like getting off the 99, is not a fall.
      if (Math.hypot(me.pos.x - was.x, me.pos.z - was.z) > 3) peak = -Infinity
      was.copy(me.pos)
      if (!mine.userData.limp) {
        watchHeight()
        if (state.started) bump()
      }
      for (const [body, s] of stumbles) stumble(body, s, dt)
      for (const o of others.people.values()) noticeDown(o)
      for (const fallen of active.values()) carryOn(fallen, dt)
    },
  }
}
