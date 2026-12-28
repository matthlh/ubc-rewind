// Pushing people over, and falling over. Nobody gets hurt.
import * as THREE from 'three'
import { clamp, smooth, wrap } from '../engine/maths.js'

const STEP = 1 / 120,
  LOOPS = 8,
  GRAVITY = 9.8,
  LIE = 1.5,
  RISE = 1.15,
  DOWN = 0.6
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0),
  ease = t => smooth(0, 1, t)

// rides.js has its own rules for riding into people.
const RIDING = new Set(['bike', 'scooter', 'board'])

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
  N = 14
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
  const b = body.userData.bones
  if (!b?.all || LIMBS.some(([p, j]) => !b[p] || !b[j])) return null
  const joints = new Set(Object.values(b).filter(o => o?.isObject3D)),
    rest = []
  const place = bone => {
    const v = bone.position.clone()
    for (let n = bone.parent; n && n !== b.all; n = n.parent) {
      v.multiply(n.scale)
      if (!joints.has(n)) v.applyQuaternion(n.quaternion)
      v.add(n.position)
    }
    return v
  }
  for (const [p, j, a, m, e] of LIMBS) {
    rest[a] = place(b[p])
    rest[m] = place(b[j])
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
      p: new Float64Array(N * 3),
      prev: new Float64Array(N * 3),
      last: new Float64Array(N * 3),
      show: new Float64Array(N * 3),
      fall: new Float64Array(N),
      ground: new Float64Array(N),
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
    for (let i = 0; i < N; i++) this.ground[i] = place.at(this.p[i * 3], this.p[i * 3 + 2])
  }
  // Pushed at the chest, so the top goes first and the feet get left behind.
  throw(vx, vy, vz, wobble = 0) {
    const { p, prev } = this
    let low = Infinity,
      high = -Infinity
    for (let i = 0; i < N; i++) {
      low = Math.min(low, p[i * 3 + 1])
      high = Math.max(high, p[i * 3 + 1])
    }
    for (let i = 0; i < N; i++) {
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
    for (let i = 0; i < N * 3; i++) this.show[i] = this.last[i] + (this.p[i] - this.last[i]) * k
  }
  step() {
    const { p, prev, last, fall, ground, place, n } = this,
      age = this.steps * STEP
    if (this.steps % 12 === 0) this.look()
    this.steps++
    if (this.panic > 0) this.flail()
    last.set(p)
    fall.fill(0)
    for (let i = 0; i < N; i++) {
      const a = i * 3
      for (let k = 0; k < 3; k++) {
        const v = clamp((p[a + k] - prev[a + k]) * 0.9992, -0.2, 0.2) - (k === 1 ? GRAVITY * STEP * STEP : 0)
        prev[a + k] = p[a + k]
        p[a + k] += v
      }
      // The sea and steep cliffs are where campus ends, for falling as for walking.
      const h = place.at(p[a], p[a + 2]),
        went = Math.hypot(p[a] - prev[a], p[a + 2] - prev[a + 2])
      if ((h < 1 && ground[i] >= 1 && !place.flat) || (went > 0.002 && Math.abs(h - ground[i]) / went > 1.5)) {
        p[a] = prev[a]
        p[a + 2] = prev[a + 2]
      } else ground[i] = h
      this.indoors(i, true)
    }
    for (let i = 0; i < LOOPS; i++) this.solve(i < LOOPS - 2)
    let touching = 0,
      mx = 0,
      my = 0,
      mz = 0
    // Grip comes back the longer you slide, so nobody slides forever.
    const grip = 0.6 + Math.max(0, age - 2) * 0.5
    for (let i = 0; i < N; i++) {
      const a = i * 3,
        r = this.shape.radius[i] * this.scale,
        h = place.at(p[a], p[a + 2])
      if (p[a + 1] < h + r * 0.7) {
        fall[i] += h + r * 0.7 - p[a + 1]
        p[a + 1] = h + r * 0.7
      }
      ground[i] = h
      if (fall[i] > 0) {
        touching++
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
        // A small bounce, for comedy.
        if (hit > 1.6) {
          const b = Math.min(hit, 6) * 0.16 * STEP
          prev[a] -= n[0] * b
          prev[a + 1] -= n[1] * b
          prev[a + 2] -= n[2] * b
          if (i < 5 || i === BACK) this.thud = Math.max(this.thud, hit)
        }
      }
      mx += p[a] - prev[a]
      my += p[a + 1] - prev[a + 1]
      mz += p[a + 2] - prev[a + 2]
    }
    this.touching = touching
    if (touching > 3)
      for (const [i, j, want] of this.shape.open) {
        const a = i * 3,
          b = j * 3,
          d = Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]) || 1,
          k = Math.min(0.005, (want * this.scale - d) * 0.06) / d
        if (k > 0)
          for (let c = 0; c < 3; c++) {
            const v = (p[b + c] - p[a + c]) * k
            p[a + c] -= v
            p[b + c] += v
            prev[a + c] -= v * 0.8
            prev[b + c] += v * 0.8
          }
      }
    if (touching > 2) {
      const k = 0.012 + clamp((age - 1) / 2, 0, 1) * 0.16
      mx /= N
      my /= N
      mz /= N
      // Later on the whole body tires too, or a leg can twitch for ages.
      const tired = touching > 4 ? clamp((age - 1.6) / 2, 0, 1) * 0.12 : 0
      for (let i = 0; i < N * 3; i += 3) {
        prev[i] += (p[i] - prev[i] - mx) * k + mx * tired
        prev[i + 1] += (p[i + 1] - prev[i + 1] - my) * k + my * tired
        prev[i + 2] += (p[i + 2] - prev[i + 2] - mz) * k + mz * tired
      }
    }
    let fast = 0
    for (let i = 0; i < N * 3; i++) fast = Math.max(fast, Math.abs(p[i] - last[i]))
    this.fast = fast / STEP
    this.still = fast < (0.16 + Math.max(0, age - 2.2) * 0.2) * STEP && touching > 1 ? this.still + 1 : 0
    if (this.still > 24 || (age > 6 && touching > 2) || age > 12) {
      this.calm = true
      last.set(p)
      prev.set(p)
    }
  }
  // The walls inside a building are thin, so where a part came from matters too.
  indoors(i, flew) {
    const inn = this.around.indoors
    if (!inn) return
    const { p, last } = this,
      a = i * 3,
      r = this.shape.radius[i] * this.scale,
      spot = { x: p[a], y: p[a + 1], z: p[a + 2], ox: last[a], oz: last[a + 2] }
    if (flew) inn.stop(spot, r)
    inn.push(spot, r)
    p[a] = spot.x
    p[a + 1] = Math.min(spot.y, inn.lid(spot.x, spot.z) - r)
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
    for (let i = 0; i < N; i++) {
      const a = i * 3,
        r = shape.radius[i] * scale,
        deep = r - (p[a + 1] - place.at(p[a], p[a + 2])) * n[1]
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
      const L = LIMBS[i],
        a = L[2] * 3,
        m = L[3] * 3,
        e = L[4] * 3,
        arm = L[5] > 0,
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
      const hip = arm ? L[2] + 2 : L[2] - 2
      if (back > 0) this.bend(hip, L[2], L[3], f[6], f[7], f[8], back)
      if (over > 0) this.bend(hip, L[2], L[3], -f[0] * out, -f[1] * out, -f[2] * out, over)
      if (across > 0) this.bend(hip, L[2], L[3], f[0] * out, f[1] * out, f[2] * out, across)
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
        wrong = -(lx * fx + ly * fy + lz * fz) * L[5],
        side = lx * h[0] + ly * h[1] + lz * h[2],
        loose = long * (arm ? 0.6 : 0.25)
      if (wrong > 0) this.bend(L[2], L[3], L[4], fx * L[5], fy * L[5], fz * L[5], wrong)
      if (Math.abs(side) > loose) {
        const k = Math.sign(side) * (loose - Math.abs(side))
        this.bend(L[2], L[3], L[4], h[0], h[1], h[2], k)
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
  const b = body.userData.bones,
    out = new Float64Array(N * 3),
    put = (i, v) => {
      out[i * 3] = v.x
      out[i * 3 + 1] = v.y
      out[i * 3 + 2] = v.z
    }
  body.updateWorldMatrix(true, true)
  for (const [p, j, a, m, e] of LIMBS) {
    put(a, b[p].getWorldPosition(V))
    put(m, b[j].getWorldPosition(V))
    put(e, b[j].localToWorld(V.set(0, shape.rest[e].y - shape.rest[m].y, 0)))
  }
  for (const i of [HEAD, BACK]) put(i, b.all.localToWorld(V.copy(shape.rest[i])))
  return out
}
export function wear(body, rag, at) {
  const b = body.userData.bones,
    { show: p, shape, scale } = rag,
    f = rag.facing(p)
  const hx = (p[9] + p[12]) / 2,
    hz = (p[11] + p[14]) / 2,
    hy = (p[10] + p[13]) / 2
  // The body's own origin stays upright, so name labels do not go rolling with it.
  body.position.set(hx, Math.max(at(hx, hz), hy - shape.rest[HIPL].y * scale), hz)
  body.rotation.x = body.rotation.z = 0
  body.updateWorldMatrix(true, false)
  if (b.all.parent !== body) b.all.parent.updateWorldMatrix(true, false)
  QT.setFromRotationMatrix(M.makeBasis(X.set(f[0], f[1], f[2]), Y.set(f[3], f[4], f[5]), Z.set(-f[6], -f[7], -f[8])))
  C.copy(shape.centre).multiplyScalar(scale).applyQuaternion(QT)
  V.set((p[3] + p[6] + p[9] + p[12]) / 4, (p[4] + p[7] + p[10] + p[13]) / 4, (p[5] + p[8] + p[11] + p[14]) / 4).sub(C)
  b.all.position.copy(b.all.parent.worldToLocal(V))
  b.all.parent.getWorldQuaternion(QP).invert()
  b.all.quaternion.copy(QP).multiply(QT)
  QT.invert()
  for (let i = 0; i < 4; i++) {
    const L = LIMBS[i],
      a = L[2] * 3,
      m = L[3] * 3,
      e = L[4] * 3
    U.set(p[m] - p[a], p[m + 1] - p[a + 1], p[m + 2] - p[a + 2]).normalize()
    W.set(p[e] - p[m], p[e + 1] - p[m + 1], p[e + 2] - p[m + 2]).normalize()
    const h = hinge(f, U.x, U.y, U.z, L[5] > 0)
    HX.crossVectors(U, W).multiplyScalar(L[5])
    HX.x += h[0] * 0.25
    HX.y += h[1] * 0.25
    HX.z += h[2] * 0.25
    HX.normalize()
    axes(QU, HX, U)
    b[L[0]].quaternion.copy(QT).multiply(QU)
    axes(QL, HX, W)
    b[L[1]].quaternion.copy(QU.invert()).multiply(QL)
  }
  const head = b.head ?? b.neck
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
// list holds anything with x and z. The nearest one that is most in front wins.
export function pickTarget(from, list, reach = 1.6, cone = 70) {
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
  return 'stumble'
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
    at = (x, z) => land.at(x, z),
    most = phone ? 14 : 36
  const guard = new Guard(store.get('rewind-no-push', false) === true)
  let clock = 0,
    ready = 0,
    pushing = 0,
    seek = 0,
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
        for (const { w, b } of c.walls)
          if (b.year <= state.year && !b.indoors) {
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
      for (const r of active.values())
        if (r.stage !== 'rise' && r.body !== mine) {
          rise(r)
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
    r.rag.throw(vx * k, clamp(num(v.vy), -16, 6), vz * k, Math.random())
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
  function rise(r, quick = false) {
    const { body, rag } = r,
      b = body.userData.bones,
      f = rag.facing(rag.show)
    r.stage = 'rise'
    r.t = 0
    r.quick = quick
    // Sit up towards your feet if you are on your back, push up over your head if you are on your front.
    r.yaw = Math.atan2(-(f[6] - f[3] * f[7]), -(f[8] - f[5] * f[7]))
    wear(body, rag, at)
    body.updateWorldMatrix(true, true)
    const q = b.all.getWorldQuaternion(new THREE.Quaternion()),
      p = b.all.getWorldPosition(new THREE.Vector3()),
      spot = { x: body.position.x, z: body.position.z }
    if (!legal(spot)) {
      walls.eject(spot, buildings, state.year)
      if (!legal(spot)) {
        spot.x = r.x
        spot.z = r.z
      }
    }
    r.spot = r.mine ? { x: me.pos.x, z: me.pos.z } : spot
    r.keys = DRIVEN.map(n => b[n].quaternion.clone())
    r.keys[0] = q
    r.lie = p
    if (r.mine) me.act = ['down', 'push', 'sit'].includes(r.act) ? '' : r.act
  }
  function finish(r) {
    const { body } = r,
      b = body.userData.bones
    active.delete(body)
    body.userData.limp = false
    for (const n of DRIVEN) b[n].rotation.set(0, 0, 0)
    const head = b.head ?? b.neck
    head?.rotation.set(0, 0, 0)
    b.all.position.copy(r.home)
    body.rotation.x = body.rotation.z = 0
    const s = r.spot ?? { x: r.x, z: r.z }
    body.position.set(s.x, at(s.x, s.z), s.z)
    if (r.mine) {
      guard.up(clock)
      if (me.act === 'down') me.act = ''
      me.vx = me.vz = me.vy = me.up = 0
      peak = -Infinity
    }
    for (const up of r.ups)
      try {
        up(s.x, s.z)
      } catch (e) {
        console.error(e)
      }
  }
  const squat = new THREE.Quaternion()
  function stand(r, dt) {
    const { body, rag } = r,
      b = body.userData.bones,
      to = r.to?.(),
      long = r.quick ? 0.4 : RISE
    r.t += dt
    if (to) {
      r.spot.x = to.x
      r.spot.z = to.z
    }
    if (r.mine) {
      r.spot.x = me.pos.x
      r.spot.z = me.pos.z
    }
    const t = Math.min(1, r.t / long),
      a = r.quick ? 0 : ease(t / 0.55),
      c = r.quick ? ease(t) : ease((t - 0.36) / 0.64),
      face = r.mine ? me.yaw : (to?.r ?? r.yaw)
    const yaw = r.yaw + wrap(face - r.yaw) * c,
      sx = r.spot.x,
      sz = r.spot.z
    body.position.set(sx, at(sx, sz), sz)
    body.rotation.set(0, yaw, 0)
    body.updateWorldMatrix(true, false)
    if (b.all.parent !== body) b.all.parent.updateWorldMatrix(true, false)
    b.all.parent.getWorldQuaternion(QP)
    for (let i = 0; i < DRIVEN.length; i++) {
      const bone = b[DRIVEN[i]]
      // The torso turns in the world, so changing which way you face does not swing it about.
      if (!i) {
        squat.copy(QP).multiply(SQUAT[0])
        Q.copy(r.keys[0]).slerp(squat, a).slerp(QP, c)
        bone.quaternion.copy(QU.copy(QP).invert()).multiply(Q)
      } else bone.quaternion.copy(r.keys[i]).slerp(SQUAT[SQUATS[i]], a).slerp(UNIT, c)
    }
    const head = b.head ?? b.neck
    head?.quaternion.slerp(UNIT, 1 - Math.exp(-dt * 8))
    // Hips glide from where they lay to over the feet, and everything rests on whatever is lowest.
    const lay = C.copy(rag.shape.centre).multiplyScalar(rag.scale).applyQuaternion(r.keys[0]).add(r.lie),
      k = Math.max(a, c)
    b.all.updateWorldMatrix(true, false)
    b.all.getWorldQuaternion(Q)
    const goal = V.set(sx + Math.sin(yaw) * 0.12 * a * (1 - c), 0, sz + Math.cos(yaw) * 0.12 * a * (1 - c)).lerp(
      C.set(lay.x, 0, lay.z),
      1 - k,
    )
    const off = W.copy(rag.shape.centre).multiplyScalar(rag.scale).applyQuaternion(Q)
    U.set(goal.x - off.x, body.position.y, goal.z - off.z)
    b.all.position.copy(b.all.parent.worldToLocal(U))
    body.updateWorldMatrix(false, true)
    let low = Infinity
    for (const { i, limb: L } of TIPS) {
      if (!L) b.all.localToWorld(V.copy(rag.shape.rest[i]))
      else if (L[2] === i) b[L[0]].getWorldPosition(V)
      else if (L[3] === i) b[L[1]].getWorldPosition(V)
      else b[L[1]].localToWorld(V.set(0, rag.shape.rest[i].y - rag.shape.rest[L[3]].y, 0))
      low = Math.min(low, V.y - rag.shape.radius[i] * rag.scale - at(V.x, V.z))
    }
    b.all.position.y +=
      (-low / (b.all.parent.getWorldScale(V).y || 1)) * (1 - ease((t - 0.8) / 0.2)) +
      (r.home.y - b.all.position.y) * ease((t - 0.8) / 0.2)
    if (r.t >= long) finish(r)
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
  function mirror(o, r) {
    r.other = o
    r.to = () => o.to
    r.hold = () => (o.act === 'down' ? r.age < 14 : r.age < 0.9 && !r.heard)
  }
  function push() {
    if (!state.started || game.busy() || mine.userData.limp || clock < ready) return
    ready = clock + 0.7
    pushing = 0.42
    nudge = 1
    if (!me.act) {
      me.act = 'push'
      mine.userData.pose?.('push')
    }
    seek = 0.28
    reach()
  }
  // Your arms are out for a moment, so running at someone does not need perfect timing.
  function reach() {
    const t = pickTarget({ x: me.pos.x, z: me.pos.z, yaw: me.yaw }, around(1.7))
    if (!t) return
    seek = 0
    const d = Math.hypot(t.x - me.pos.x, t.z - me.pos.z)
    if (d > 0.4 && walls.look(me.pos.x, me.pos.z, (t.x - me.pos.x) / d, (t.z - me.pos.z) / d, d, state.year)) return
    shove(t, pushPower(me.speed))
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
      const r = active.get(mine)
      if (r) {
        // Something moved you, like opening a link to another spot. Nothing to fall from any more.
        if (Math.hypot(me.pos.x - r.last.x, me.pos.z - r.last.z) > 3) {
          r.spot = { x: me.pos.x, z: me.pos.z }
          finish(r)
          r.gone = true
          return false
        }
        me.vx = me.vz = me.vy = me.speed = 0
        if (r.stage !== 'rise') {
          const p = r.rag.show,
            spot = { x: (p[9] + p[12]) / 2, z: (p[11] + p[14]) / 2 }
          if (legal(spot)) {
            me.pos.x = spot.x
            me.pos.z = spot.z
          }
          me.up = Math.max(0, (p[10] + p[13]) / 2 - at(me.pos.x, me.pos.z) - 0.3)
        } else me.up = 0
        me.pos.y = at(me.pos.x, me.pos.z) + me.up
        r.last.copy(me.pos)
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
      const r = active.get(mine)
      if (nudge > 0) {
        nudge = Math.max(0, nudge - dt * 5)
        if (!calm && !r)
          camera.position.addScaledVector(
            aim.set(-Math.sin(me.yaw), -0.25, -Math.cos(me.yaw)),
            Math.sin(nudge * Math.PI) * 0.07,
          )
      }
      const s = stumbles.get(mine)
      if (s && !calm) camera.rotation.z += Math.sin(s.t * 13) * 0.035 * (1 - s.t / 0.55)
      if (!r) return
      // Watch yourself from behind, then slide back to the view you had.
      const p = r.rag.show,
        rising = r.stage === 'rise',
        hx = rising ? me.pos.x : (p[9] + p[12]) / 2,
        hz = rising ? me.pos.z : (p[11] + p[14]) / 2,
        hy = rising ? at(hx, hz) + 0.3 + 0.7 * ease(r.t / RISE) : Math.max(at(hx, hz) + 0.25, (p[10] + p[13]) / 2)
      if (!r.cam) r.cam = new THREE.Vector3(hx, hy, hz)
      else {
        const k = 1 - Math.exp(-dt * 7),
          high = 1 - Math.exp(-dt * (calm ? 2.5 : 5))
        r.cam.x += (hx - r.cam.x) * k
        r.cam.z += (hz - r.cam.z) * k
        r.cam.y += (hy - r.cam.y) * high
      }
      r.seen = (r.seen ?? 0) + dt
      const w = calm
        ? rising && r.t > RISE - 0.1
          ? 0
          : 1
        : Math.min(ease(r.seen / 0.4), rising ? 1 - ease((r.t - RISE * 0.55) / (RISE * 0.45)) : 1)
      turn.set(clamp(me.pitch - 0.32, -1.25, 0.05), me.yaw, 0)
      tilt.setFromEuler(turn)
      const d = from.set(0, 0, 1).applyQuaternion(tilt),
        flat = Math.hypot(d.x, d.z) || 1,
        hit = walls.look(r.cam.x, r.cam.z, d.x / flat, d.z / flat, 4.2, state.year),
        back = Math.min(3.9, hit ? Math.max(0.6, (hit.t - 0.3) / flat) : 9)
      eye.copy(r.cam).addScaledVector(d, back)
      eye.y += 0.35
      eye.y = Math.max(Math.min(eye.y, (game.lid?.(eye.x, eye.z) ?? Infinity) - 0.25), at(eye.x, eye.z) + 0.35)
      camera.position.lerp(eye, w)
      camera.quaternion.slerp(tilt, w)
      if (!me.third) mine.visible = w > 0.3
    },
    update(dt) {
      clock += dt
      if (seek > 0) {
        seek -= dt
        if (mine.userData.limp) seek = 0
        else reach()
      }
      if (pushing > 0 && (pushing -= dt) <= 0 && me.act === 'push') {
        me.act = ''
        mine.userData.pose?.('')
      }
      // Being put somewhere else, like getting off the 99, is not a fall.
      if (Math.hypot(me.pos.x - was.x, me.pos.z - was.z) > 3) peak = -Infinity
      was.copy(me.pos)
      if (!mine.userData.limp) {
        if (game.cheat?.fly || game.cheat?.god) peak = -Infinity
        else if (me.up > (me.on || 0) + 0.02) peak = Math.max(peak, me.pos.y)
        else {
          if (peak - me.pos.y > 4) {
            const h = peak - me.pos.y
            peak = -Infinity
            fall({ vx: me.vx, vy: -Math.min(9, Math.sqrt(24 * h) * 0.5), vz: me.vz })
          }
          // Up on something, a fall starts from here.
          peak = me.up > 0 ? me.pos.y : -Infinity
        }
        if (state.started) bump()
      }
      for (const [body, s] of stumbles) {
        s.t += dt
        const q = Math.min(1, s.t / 0.55),
          lean = Math.sin(q * Math.PI) * 0.3,
          sin = Math.sin(body.rotation.y),
          cos = Math.cos(body.rotation.y),
          l = Math.hypot(s.vx, s.vz) || 1
        if (!body.parent || q >= 1) {
          body.rotation.x = body.rotation.z = 0
          stumbles.delete(body)
          if (body.parent) s.up?.(body.position.x, body.position.z)
          continue
        }
        // Tip towards the push, arms out, and take a couple of quick steps to catch up.
        body.rotation.order = 'YXZ'
        s.dx ??= s.vx / l
        s.dz ??= s.vz / l
        body.rotation.x = -lean * (-s.dx * sin - s.dz * cos)
        body.rotation.z = -lean * (s.dx * cos - s.dz * sin)
        const b = body.userData.bones
        if (b?.armL) {
          const stride =
            Math.sin(q * 6.28) *
            0.75 *
            (Math.abs(s.dx * sin + s.dz * cos) > 0.3 ? Math.sign(-s.dx * sin - s.dz * cos) : 1)
          b.armL.rotation.z = -lean * 4
          b.armR.rotation.z = lean * 4
          b.thighL.rotation.x = stride
          b.thighR.rotation.x = -stride
          b.shinL.rotation.x = b.shinR.rotation.x = -Math.abs(stride) * 0.7
        }
        if (s.mine || isOther(body)) continue
        const spot = { x: body.position.x, z: body.position.z },
          k = Math.exp(-dt * 4)
        s.vx *= k
        s.vz *= k
        walls.step(spot, s.vx * dt, s.vz * dt, 0.3, buildings, state.year)
        if (land.flat || at(spot.x, spot.z) >= 1) {
          body.position.set(spot.x, at(spot.x, spot.z), spot.z)
          s.moved?.(spot.x, spot.z)
        }
      }
      // Someone can be down without us having seen why.
      for (const o of others.people.values()) {
        if (o.act === 'down') {
          if (!o.down && o.body.visible && !o.body.userData.limp && o.to) {
            const r = ragdoll(o.body, { vx: -Math.sin(o.to.r) * 1.5, vy: 0.5, vz: -Math.cos(o.to.r) * 1.5 }, null, {
              quiet: true,
            })
            if (r) mirror(o, r)
          }
          o.down = true
        } else o.down = false
        if (o.body.userData.limp) o.speed = 0
      }
      for (const r of active.values()) {
        if (!r.body.parent) {
          active.delete(r.body)
          continue
        }
        // Taking off gets you up at once. dev.js is moving you now, and would drag the fallen body along.
        if (r.mine && game.cheat?.fly) {
          r.spot = { x: me.pos.x, z: me.pos.z }
          finish(r)
          continue
        }
        r.age = (r.age ?? 0) + dt
        if (r.stage === 'rise') {
          stand(r, dt)
          continue
        }
        r.rag.run(dt)
        wear(r.body, r.rag, at)
        if (r.rag.thud) {
          if (r.thuds++ < 3) sound.thud(r.body.position, r.rag.thud)
          r.rag.thud = 0
        }
        if (r.heard && r.age < 0.6) {
          rise(r, true)
          continue
        }
        // Near enough lying still counts, so nobody waits for the last toe to settle.
        if (r.rag.calm || (r.age > 1 && r.rag.fast < 0.7)) r.t += dt
        if (r.other ? !r.hold() && (r.t >= LIE || r.other.act !== 'down') : r.t >= LIE && !r.hold?.()) rise(r)
      }
    },
  }
}
