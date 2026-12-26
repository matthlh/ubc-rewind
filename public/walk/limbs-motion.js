// How a person moves: walking, running, jumping, standing about, and every pose in mods.js.
// Feet follow paths over the ground and the legs are solved to reach them, so a planted foot stays planted.
import * as THREE from 'three'
import { BONES, phoneProp } from './limbs-shape.js'

// Where hands, feet and seats go on the rides, in metres from the ground under the rider, who faces -z. [x, y, z], and x is for each side.
// The body already lifts itself onto the saddle or deck: keep the person at ground height and draw the ride around them.
export const RIG = {
  bike: { saddle: [0, .95, 0], grips: [.28, 1.02, -.5], pedals: [.12, .3, -.2], crank: .17, turn: 2.1 }, // turn: how far the pedals go round, in radians, for each metre ridden
  scooter: { deck: .12, grips: [.22, 1.02, -.35], front: -.13, back: .2 },
  board: { deck: .11, front: -.27, back: .27 },
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion()
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const TAU = Math.PI * 2, REST = Object.fromEntries(BONES.map(([n, , x, y, z]) => [n, V(x, y, z)]))
const UPPER = .29, FORE = .26, THIGH = .425, SHIN = .42, ANKLE = .085, BALL = .115, HEEL = .062

// How the stride changes with speed, in m/s.
const PACE = [0, .6, 1.4, 2.6, 4.6, 7.2], GAIT = {
  stride: [.6, .95, 1.38, 1.9, 2.95, 3.9], stance: [.72, .66, .6, .44, .33, .26], lift: [.04, .06, .1, .24, .4, .5], heel: [.1, .2, .34, .16, .04, 0], push: [.1, .3, .62, .7, .75, .8],
  bob: [0, .004, .01, -.02, -.034, -.036], low: [0, .01, .014, .045, .055, .06], lean: [0, .01, .03, .09, .16, .22], yaw: [0, .06, .11, .13, .16, .18], roll: [0, .02, .04, .045, .05, .05],
  swing: [0, .18, .4, .52, .7, .9], elbow: [.16, .2, .3, 1.15, 1.45, 1.6], back: [.02, 0, -.02, -.12, -.12, -.08], tuck: [.05, .05, .08, .28, .36, .4], wide: [.1, .09, .08, .11, .12, .13],
}
const g = {}
function gait(speed) {
  let i = 0
  while (i < PACE.length - 2 && speed > PACE[i + 1]) i++
  const k = clamp((speed - PACE[i]) / (PACE[i + 1] - PACE[i]))
  for (const name in GAIT) g[name] = lerp(GAIT[name][i], GAIT[name][i + 1], k)
}
// One foot over one stride. s is how far ahead of the hip the ankle is, y its height, pitch is toes up, toe keeps the toes flat as the heel lifts.
const step = { s: 0, y: 0, pitch: 0, toe: 0, down: false }
function planted(u) {
  const mark = g.stride * g.stance * (.44 - u), up = g.heel * (1 - smooth(0, .2, u)), off = g.push * smooth(.5, 1, u) ** 1.3
  step.toe = off; step.pitch = up - off; step.down = true
  if (off) { step.s = mark + BALL - BALL * Math.cos(off) + ANKLE * Math.sin(off); step.y = ANKLE * Math.cos(off) + BALL * Math.sin(off) }
  else { step.s = mark - HEEL + HEEL * Math.cos(up) - ANKLE * Math.sin(up); step.y = ANKLE * Math.cos(up) + HEEL * Math.sin(up) }
}
function footAt(p) {
  p -= Math.floor(p)
  if (p < g.stance) return planted(p / g.stance)
  const u = (p - g.stance) / (1 - g.stance)
  planted(1); const s0 = step.s, y0 = step.y, a0 = step.pitch
  planted(0); const s1 = step.s, y1 = step.y, a1 = step.pitch, m = -g.stride * (1 - g.stance) * .3
  const u2 = u * u, u3 = u2 * u
  step.s = (2 * u3 - 3 * u2 + 1) * s0 + (u3 - 2 * u2 + u) * m + (3 * u2 - 2 * u3) * s1 + (u3 - u2) * m
  step.y = lerp(y0, y1, u) + g.lift * Math.sin(Math.PI * u ** .8)
  step.pitch = lerp(a0, a1, smooth(.15, .85, u)) - g.lift * 1.1 * Math.sin(Math.PI * u ** .7)
  step.toe = g.push * (1 - smooth(0, .3, u)); step.down = false
}

/* ---------- Reaching: two bones bent so their end lands on a point ---------- */
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), a1 = V(), a2 = V(), a3 = V(), b1 = V(), b2 = V(), b3 = V(), to = V(), joint = V(), pq = Q(), q1 = Q(), q2 = Q(), pole = V()
const HIP = { at: V(), q: Q() }, CHEST = { at: V(), q: Q() }
// from: the bone they hang off. bend is 1 for elbows and -1 for knees. Leaves the lower bone's direction in q2.
function reach(from, origin, upper, lower, a, b, bend) {
  joint.copy(upper.position).applyQuaternion(from.q).add(from.at)
  to.copy(origin).sub(joint)
  const d = clamp(to.length(), .06, a + b - .0004), e = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1))
  // The same bend in the bones' own space, then the turn that carries one onto the other.
  a1.set(0, -a - b * Math.cos(e), -b * Math.sin(e) * bend).normalize(); a2.set(0, 0, bend).addScaledVector(a1, -a1.z * bend).normalize(); a3.crossVectors(a1, a2)
  b1.copy(to).normalize(); b2.copy(pole).addScaledVector(b1, -pole.dot(b1)).normalize(); b3.crossVectors(b1, b2)
  m1.makeBasis(a1, a2, a3).transpose(); m2.makeBasis(b1, b2, b3).multiply(m1)
  q1.setFromRotationMatrix(m2) // in body space
  upper.quaternion.copy(pq.copy(from.q).invert()).multiply(q1)
  lower.rotation.set(e * bend, 0, 0)
  q2.copy(q1).multiply(lower.quaternion)
}
const fingers = V(), palm = V(), wrist = V(), ankle = V()

export function makeMotion(root, { joints: J, style: { seed, tall, bag } }) {
  const ud = root.userData, list = BONES.map(([name]) => J[name]), from = list.map(() => Q()), fromHips = V(), fromAll = V(), last = V(NaN), way = V(0, 0, -1)
  const arms = [[J.armL, J.foreL, J.handL, J.gripL, -1], [J.armR, J.foreR, J.handR, J.gripR, 1]], legs = [[J.thighL, J.shinL, J.footL, J.toeL, -1], [J.thighR, J.shinR, J.footR, J.toeR, 1]]
  const swing = [0, 1].map(() => [Q(), Q(), Q(), Q()])
  let shown = '', since = 0, mix = 1, mixFor = .25, t = seed, phase = seed % 1, pace = 0, crank = seed, air = 0, wasUp = 0, fall = 0, dip = 0, dipV = 0, limp = false, prop = null
  Object.assign(ud, { act: '', up: 0, first: 0, hands: 1, tilt: 0, seat: 0, pedal: 0 })
  ud.bones = J
  ud.pose = name => { ud.act = name }

  // Start easing from wherever the body is right now.
  function ease(seconds) { list.forEach((b, i) => from[i].copy(b.quaternion)); fromHips.copy(J.hips.position); fromAll.copy(J.all.position); mix = 0; mixFor = seconds }
  // While limp, someone else owns the joints. The ones they may not know about are put straight first.
  Object.defineProperty(ud, 'limp', { enumerable: true, get: () => limp, set(on) {
    if (Boolean(on) === limp) return
    limp = Boolean(on)
    if (limp) { J.all.position.y += (J.hips.position.y - REST.hips.y) * tall; J.hips.position.copy(REST.hips); for (const b of [J.hips, J.chest, J.head, J.handL, J.handR, J.toeL, J.toeR]) b.rotation.set(0, 0, 0) } else ease(.55)
  } })

  // Works out where the hips and chest have ended up, for anything that has to reach from them.
  function settle() { HIP.at.copy(J.hips.position); HIP.q.copy(J.hips.quaternion); CHEST.q.copy(HIP.q).multiply(J.chest.quaternion); CHEST.at.copy(J.chest.position).applyQuaternion(HIP.q).add(HIP.at) }
  // Puts an ankle somewhere. pitch is toes up, turn is toes out.
  function plant(i, x, y, z, pitch = 0, turn = 0, toe = 0, out = .12) {
    const [thigh, shin, foot, toes, side] = legs[i]
    pole.set(side * out - Math.sin(turn), .1, -Math.cos(turn))
    reach(HIP, ankle.set(x, y, z), thigh, shin, THIGH, SHIN, -1)
    foot.rotation.set(pitch, turn, 0, 'YXZ'); foot.quaternion.premultiply(q2.invert()); foot.rotation.order = 'XYZ'; foot.rotation.setFromQuaternion(foot.quaternion)
    toes.rotation.set(toe, 0, 0)
  }
  // Puts a wrist somewhere, with the fingers and palm facing the given ways.
  function hand(i, x, y, z, fx, fy, fz, nx, ny, nz, curl = .25, px = arms[i][4] * .5, py = -.8, pz = .45) {
    const [upper, fore, palmBone, grip, side] = arms[i]
    pole.set(px, py, pz)
    reach(CHEST, wrist.set(x, y, z), upper, fore, UPPER, FORE, 1)
    fingers.set(fx, fy, fz).normalize(); palm.set(nx, ny, nz).addScaledVector(fingers, -palm.dot(fingers)).normalize()
    b1.copy(palm).multiplyScalar(-side); b2.copy(fingers).negate(); b3.crossVectors(b1, b2)
    palmBone.quaternion.setFromRotationMatrix(m1.makeBasis(b1, b2, b3)).premultiply(q2.invert())
    grip.rotation.set(0, 0, side * -curl)
  }
  // Wraps a hand round a bar. The bar runs through the palm, and the wrist sits up and back from it.
  function hold(i, [x, y, z]) {
    const side = arms[i][4]
    hand(i, side * x / tall, (y + .042) / tall, (z + .078) / tall, 0, -.32, -.95, 0, -.95, .32, 1.45, side * .8, -.55, .3)
  }
  const curl = (i, v) => arms[i][3].rotation.set(0, 0, arms[i][4] * -v)
  const bend = (i, x, y, z, elbow, roll = 0) => { const [upper, fore, palmBone, , side] = arms[i]; upper.rotation.set(x, side * y, side * z); fore.rotation.set(elbow, 0, 0); palmBone.rotation.set(0, side * roll, 0) }

  // Walking, running, standing and jumping. Poses are laid over this.
  function stride(speed, dt) {
    gait(pace)
    const w = smooth(.08, .55, pace), run = smooth(1.9, 3.2, pace), fast = pace / 7.2, look = ud.first, reachy = ud.first * ud.hands * w, breath = Math.sin(t * 1.55), sway = Math.sin(t * .47) * (1 - w), c = Math.cos(phase * TAU), s = Math.sin(phase * TAU), ahead = -way.z
    phase += speed * dt / tall / g.stride
    // Which way they are going, seen from their own shoulders: side steps turn the hips a little.
    const turn = clamp(Math.atan2(-way.x, Math.abs(way.z)), -.75, .75) * w * (ahead < -.2 ? -1 : 1)
    J.hips.rotation.set(-g.lean * w * .35 * Math.max(.2, ahead), -g.yaw * c * w * ahead + turn, g.roll * s * w - sway * .02)
    J.hips.position.set(-.018 * s * w * (1 - run * .6) + sway * .016, 0, .004)
    J.chest.rotation.set(-g.lean * w * (1 - look) * Math.max(0, ahead) + breath * .008 * (1 - w) - air * .1 + look * .07, g.yaw * c * w * 1.9 * ahead - turn * .8, -g.roll * s * w * 1.2 + sway * .025)
    // Feet, then the highest the hips can be with both of them where they are.
    let high = REST.thighL.y - .0005 - g.low * w - dip + g.bob * w * Math.cos(2 * TAU * (phase - g.stance / 2))
    const spot = stride.spot, soft = lerp(500, 90, w)
    for (let i = 0; i < 2; i++) {
      const side = legs[i][4], f = spot[i]
      footAt(phase + i * .5)
      const narrow = lerp(.105, .075 - run * .02, w)
      f.x = side * narrow + way.x * step.s * w; f.z = lerp(i ? .015 : -.02, way.z * step.s, w) - look * .1; f.y = lerp(ANKLE, step.y, w)
      f.pitch = step.pitch * w * ahead; f.toe = Math.max(0, step.toe * w * ahead); f.turn = side * -lerp(.16, .06, w) + turn * .8
      if (air) { f.y += air * (i ? .24 : .12); f.z += air * (i ? .06 : -.1); f.pitch -= air * (i ? .5 : .25); f.toe *= 1 - air }
      const flatX = f.x - side * .092, room = Math.sqrt(Math.max(.05, .8435 ** 2 - flatX * flatX - f.z * f.z)) + f.y
      high = -Math.log(Math.exp(-high * soft) + Math.exp(-room * soft)) / soft
    }
    high += air * .02
    J.hips.position.y = high - REST.thighL.y + REST.hips.y
    settle()
    for (let i = 0; i < 2; i++) { const f = spot[i]; plant(i, f.x, f.y, f.z, f.pitch, f.turn, f.toe) }
    // Arms swing against the legs. In first person they ride higher and further forward, so they swing up into view, unless you are looking down at them.
    for (let i = 0; i < 2; i++) {
      const beat = (i ? c : -c) * ahead, idle = Math.sin(t * .8 + i * 2) * .015 * (1 - w)
      bend(i, lerp(.03, g.back, w) + beat * g.swing * w + idle + reachy * lerp(.74, .64, run) - air * .25, -lerp(.1, g.tuck, w), lerp(.1, g.wide, w) + breath * .006 + air * .45, lerp(.17, g.elbow, w) + beat * lerp(.12, .3, run) * w + reachy * lerp(.74, -.42, run) + air * .5, .35 + .25 * run + reachy * .45)
      curl(i, lerp(.2, 1.05, smooth(1.6, 3.5, pace) * (1 - look * .25)))
    }
    const glance = Math.sin(t * .23 + seed) ** 3 * .35 * (1 - w)
    J.head.rotation.set(-J.hips.rotation.x - J.chest.rotation.x * .9 + ud.tilt * .6, -J.hips.rotation.y - J.chest.rotation.y + glance, -J.hips.rotation.z - J.chest.rotation.z)
    return w
  }
  stride.spot = [{}, {}]
  const crouch = (y, lean, chest = 0) => { J.hips.position.set(0, y - REST.thighL.y + REST.hips.y, 0); J.hips.rotation.set(-lean, 0, 0); J.chest.rotation.set(-chest, 0, 0) }
  const level = () => J.head.rotation.set(-J.hips.rotation.x - J.chest.rotation.x + ud.tilt * .6, 0, 0)

  const POSE = {
    bike(w, dt, speed) {
      const { saddle, grips, pedals, crank: r } = RIG.bike, bob = Math.sin(crank * 2) * .004
      crouch((saddle[1] + .075) / tall, .18, .2); J.hips.rotation.z = Math.sin(crank) * .025 * w; level(); settle()
      for (let i = 0; i < 2; i++) {
        const a = crank + i * Math.PI, side = legs[i][4], tip = -.14 + .14 * Math.cos(a - .5)
        // Toes point down most as the foot comes up the back. The ball of the foot sits on the pedal, so the ankle is up and behind it.
        plant(i, side * pedals[0] / tall, (pedals[1] + Math.sin(a) * r + .012 + ANKLE * Math.cos(tip) - BALL * Math.sin(tip)) / tall, (pedals[2] - Math.cos(a) * r) / tall + BALL * Math.cos(tip) + ANKLE * Math.sin(tip), tip, 0, 0, .06)
        hold(i, grips)
      }
      J.chest.position.y += bob
    },
    scooter() {
      const { deck, grips, front, back } = RIG.scooter
      crouch((deck + .9 - .02 - Math.sin(t * 9) * .003 * smooth(.5, 4, pace)) / tall, .05, .07); J.hips.position.z = .03; J.hips.rotation.y = -.2; J.chest.rotation.y = .2; level(); J.head.rotation.y = 0; settle()
      plant(0, -.03, deck / tall + ANKLE, front + .02, 0, -.08); plant(1, .045, deck / tall + ANKLE, back + .02, 0, -.5)
      for (let i = 0; i < 2; i++) hold(i, grips)
    },
    board() {
      const { deck, front, back } = RIG.board, wob = Math.sin(t * 1.7) * .03
      crouch(deck / tall + .76 + wob * .3, .16, .12); J.hips.rotation.order = 'YXZ'; J.hips.rotation.y = -1.3; J.hips.quaternion.setFromEuler(J.hips.rotation); J.hips.rotation.order = 'XYZ'; J.hips.rotation.setFromQuaternion(J.hips.quaternion)
      J.hips.position.x = -.06; J.chest.rotation.y = .35; J.head.rotation.set(.12, .85, .05); settle()
      plant(0, 0, deck / tall + ANKLE, front, 0, -1.2, 0, 0); plant(1, 0, deck / tall + ANKLE, back, 0, -1.6, 0, 0)
      bend(0, .25 + wob, -.2, .95 + wob, .45, .3); bend(1, .1 - wob, -.2, .85 - wob, .6, .3); curl(0, .3); curl(1, .3)
    },
    sit() {
      // On the ground unless something says how high the seat is.
      const k = smooth(.05, .42, ud.seat), breath = Math.sin(t * 1.4) * .01
      crouch(ud.seat + lerp(.115, .1, k), lerp(-.2, .04, k), lerp(.34, .02, k) + breath); level(); settle()
      for (let i = 0; i < 2; i++) {
        const side = legs[i][4]
        plant(i, side * .13, ANKLE, lerp(i ? -.5 : -.56, i ? -.42 : -.47, k), 0, side * -.15, 0, .3)
        hand(i, side * lerp(.17, .13, k), lerp(.47, ud.seat + .19, k), lerp(-.34, -.33, k), side * -.3, -.45, -.85, side * -.2, -.9, .4, .35, side * .9, -.4, .2)
      }
    },
    wave() {
      const on = Math.sin(t * 9.5), up = 1.7 + Math.sin(t * 2) * .01
      settle(); hand(1, .36 + on * .07, up, -.16, .1 + on * .42, 1, -.05, 0, .05, -1, .08, 1, -.6, .1)
      J.chest.rotation.z += .05; J.head.rotation.z -= .05
    },
    push() {
      // Wind up, shove, come back.
      const e = since, out = smooth(.1, .2, e) * (1 - smooth(.32, .5, e)), draw = smooth(0, .09, e) * (1 - smooth(.1, .2, e)), k = Math.max(out, draw)
      J.chest.rotation.x -= out * .28 - draw * .08; J.head.rotation.x += out * .2; J.hips.position.z -= out * .05; settle()
      for (let i = 0; i < 2; i++) for (let b = 0; b < 4; b++) swing[i][b].copy(arms[i][b].quaternion)
      for (let i = 0; i < 2; i++) {
        const side = arms[i][4]
        hand(i, side * .15, lerp(1.22, 1.33, out), lerp(-.2, -.62, out), side * -.12, .97, -.1, 0, .1, -1, .1, side, -.7, .2)
        for (let b = 0; b < 4; b++) arms[i][b].quaternion.slerp(swing[i][b], 1 - smooth(0, .8, k))
      }
    },
    talk() {
      // Each hand comes up now and then, never quite in time with the other.
      settle()
      for (let i = 0; i < 2; i++) {
        const side = arms[i][4], a = t * 1.9 + i * 2.4 + seed, lift = smooth(-.35, .5, Math.sin(t * .62 + i * 2.2 + seed)), beat = Math.sin(a * 1.7) * .5 + Math.sin(a * 2.9 + 1) * .5
        hand(i, side * (.2 + .05 * beat + .03 * lift), lerp(.98, 1.16, lift) + beat * .035, lerp(-.2, -.33, lift) - beat * .02, side * (.1 + beat * .35), .15 + beat * .2, -1, side * -.75, lerp(.2, .8, lift), .1, .35 - beat * .15, side * .6, -1, .4)
      }
      J.chest.rotation.y += Math.sin(t * .9 + seed) * .06; J.head.rotation.x += Math.sin(t * 2.7) * .05 * smooth(-.2, .6, Math.sin(t * .7)); J.head.rotation.z += Math.sin(t * 1.1) * .05
    },
    phone() {
      J.chest.rotation.x -= .07; settle()
      hand(1, .1, 1.17, -.27, -.35, .72, -.6, 0, .62, .75, .75, .9, -1, .3)
      J.head.rotation.x -= .5 + Math.sin(t * .6) * .03; J.head.rotation.y -= .1
    },
    dance(w) {
      const beat = t * TAU * .98, hop = Math.abs(Math.sin(beat)), side = Math.sin(beat), part = Math.floor(t / 4.08 + seed) % 3, still = 1 - w
      if (still > .01) {
        J.hips.position.set(side * .055 * still, lerp(J.hips.position.y, .925 - .055 * hop + REST.hips.y - REST.thighL.y, still), 0); J.hips.rotation.set(-.06, Math.sin(beat * .5) * .22 * still, side * .1 * still)
        J.chest.rotation.set(-.05 - .05 * hop, -Math.sin(beat * .5) * .3, -side * .15); settle()
        for (let i = 0; i < 2; i++) { const s = legs[i][4], up = Math.max(0, side * -s); plant(i, s * (.14 + .02 * up), ANKLE + up * .035 * still, -.02, -up * .35 * still, s * -.25, up * .35 * still, .25) }
      } else settle()
      for (let i = 0; i < 2; i++) {
        const s = arms[i][4], k = Math.sin(beat + i * Math.PI)
        if (part === 0) hand(i, s * (.26 + .03 * k), 1.25 + .12 * k, -.3 - .05 * k, s * -.35, .7, -.6, s * -.9, 0, -.1, 1.2, s, -.7, .2)
        else if (part === 1) hand(i, s * .3 + side * .1, 1.78 + .06 * hop, -.12, side * .3, 1, 0, 0, 0, -1, .2, s, -.2, 0)
        else if (i === (Math.sin(beat / 8) > 0 ? 1 : 0)) hand(i, s * (.32 + .06 * k), 1.62 + .16 * k, -.22, s * .5, .9, -.2, 0, 0, -1, 1.3, s, -.6, .1)
        else hand(i, s * .25, 1.02 + .03 * k, -.05, s * -.8, -.5, -.4, s * -.6, .3, .6, .4, s, 0, .5)
      }
      J.head.rotation.set(.04 - .1 * hop, Math.sin(beat * .5) * .15, side * .07)
    },
    cheer(w) {
      const hop = Math.max(0, Math.sin(t * 7.4)) * (1 - w), low = Math.max(0, -Math.sin(t * 7.4)) * (1 - w), pump = Math.sin(t * 14.8)
      if (w < .5) {
        J.hips.position.y += hop * .12 - low * .07; J.chest.rotation.x += .08; settle()
        for (let i = 0; i < 2; i++) { const s = legs[i][4]; plant(i, s * .12, ANKLE + hop * .13, .02 * hop, -hop * .55, s * -.15, 0) }
      } else settle()
      for (let i = 0; i < 2; i++) { const s = arms[i][4]; hand(i, s * (.27 + .02 * pump), 1.86 + J.hips.position.y - REST.hips.y + pump * .035, -.07, s * .2, 1, -.05, 0, 0, -1, i ? 1.35 : .15, s, 0, .15) }
      J.head.rotation.x += .16
    },
    down() {
      // Flat on their back, or on their front if there is a bag in the way.
      const over = bag ? -1 : 1
      J.all.position.set(0, bag ? .135 : .125, 0); J.all.rotation.set(Math.PI / 2 * over, 0, 0)
      J.hips.position.copy(REST.hips); J.hips.rotation.set(0, 0, 0); J.chest.rotation.set(Math.sin(t * 1.6) * .012, .05, 0); J.head.rotation.set(-.05, bag ? 1.1 : .35, 0); settle()
      plant(0, -.17, .13, .04, -.5 - (bag ? .7 : 0), .35)
      if (bag) plant(1, .15, .14, .05, -1.2, -.4); else plant(1, .14, .36, -.02, -.3, -.1, 0, .5)
      if (bag) for (let i = 0; i < 2; i++) { const side = arms[i][4]; hand(i, side * (i ? .42 : .3), i ? 1.5 : 1.66, -.055, side * (i ? .4 : -.3), 1, 0, 0, 0, -1, .25, side, -.6, .15) }
      else { bend(0, .05, 0, .85, .5, -.9); bend(1, -.02, 0, .6, .9, -.9); curl(0, .4); curl(1, .4) }
    },
  }
  const HOLD = { push: .52 }, EASE = { push: .07, down: .4, sit: .45, bike: .3, scooter: .3, board: .3 }

  ud.walk = (speed, dt) => {
    // Which way they moved since last time, whoever moved them. Stand-ins that walk on the spot face forward.
    const dx = root.position.x - last.x, dz = root.position.z - last.z, d = Math.hypot(dx, dz)
    last.copy(root.position)
    t += dt; since += dt
    if (limp) return
    const k = 1 - Math.exp(-dt * 9)
    let wx = 0, wz = -1
    if (d > .002 && d < 1.2) { const c = Math.cos(root.rotation.y), s = Math.sin(root.rotation.y); wx = (dx * c - dz * s) / d; wz = (dx * s + dz * c) / d }
    way.x += (wx - way.x) * k; way.z += (wz - way.z) * k
    const len = Math.hypot(way.x, way.z); if (len > .3) { way.x /= len; way.z /= len }
    speed = Number.isFinite(speed) ? clamp(speed, 0, 14) : 0; pace += (Math.min(speed, 8) - pace) * k
    // Off the ground, and the give in the knees on landing.
    const up = ud.up || 0
    if (up > .02) { fall = dt ? (wasUp - up) / dt : 0; air += (1 - air) * (1 - Math.exp(-dt * 14)) } else { if (wasUp > .02) dipV = clamp(fall, 0, 5) * .5; air *= Math.exp(-dt * 18); if (air < .004) air = 0 }
    wasUp = up
    dipV += (-dip * 260 - dipV * 24) * dt; dip = clamp(dip + dipV * dt, -.02, .2)
    // A new pose, or one that has run its course.
    const want = POSE[ud.act] ? ud.act : ''
    if (want !== shown && !(want in HOLD && shown === `${want} done`)) { ease(Math.max(EASE[want] ?? .25, EASE[shown] ?? 0)); shown = want; since = 0 }
    if (shown in HOLD && since > HOLD[shown]) shown = `${shown} done`
    J.all.position.set(0, 0, 0); J.all.rotation.set(0, 0, 0); J.chest.position.set(0, REST.chest.y - REST.hips.y, REST.chest.z)
    const w = stride(speed, dt)
    if (shown === 'bike') { crank = typeof ud.crank === 'number' ? ud.crank : (crank - speed * dt * RIG.bike.turn) % TAU; ud.pedal = crank }
    POSE[shown]?.(w, dt, speed)
    if (mix < 1) {
      mix = Math.min(1, mix + dt / mixFor)
      const e = smooth(0, 1, mix)
      for (let i = 0; i < list.length; i++) list[i].quaternion.slerp(from[i], 1 - e)
      J.hips.position.lerpVectors(fromHips, J.hips.position, e); J.all.position.lerpVectors(fromAll, J.all.position, e)
    }
    if (shown === 'phone' && !prop) prop = phoneProp(J.handR)
    if (prop) prop.visible = shown === 'phone'
  }
}
