// How a person moves: walking, running, jumping, standing about, and every pose in mods.js.
// Feet follow paths over the ground and the legs are solved to reach them, so a planted foot stays planted.
import * as THREE from 'three'
import { armSwing, elbowBend, lift as steady } from './down-logic.js'
import { faceNow } from './faces-logic.js'
import { BONES, phoneProp, twoFingers } from './limbs-shape.js'
import { clamp, lerp, smooth, TAU } from '../engine/maths.js'

// Where hands, feet and seats go on the rides, in metres from the ground under the rider, who faces -z. [x, y, z], and x is for each side.
// The body already lifts itself onto the saddle or deck: keep the person at ground height and draw the ride around them.
export const RIG = {
  bike: { saddle: [0, 0.95, 0], grips: [0.28, 1.02, -0.5], pedals: [0.12, 0.3, -0.2], crank: 0.17, turn: 2.1 }, // turn: how far the pedals go round, in radians, for each metre ridden
  scooter: { deck: 0.12, grips: [0.22, 1.02, -0.35], front: -0.13, back: 0.2 },
  board: { deck: 0.11, front: -0.27, back: 0.27 },
}

const vector = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  turned = () => new THREE.Quaternion()
const REST = Object.fromEntries(BONES.map(([n, , x, y, z]) => [n, vector(x, y, z)]))
const UPPER = 0.29,
  FORE = 0.26,
  THIGH = 0.425,
  SHIN = 0.42,
  ANKLE = 0.085,
  BALL = 0.115,
  HEEL = 0.062,
  EYE = 1.66 // how high your eyes are in first person, whatever your body. See you.js

// How the stride changes with speed, in m/s. 3.9 is the pace you walk at (WALK in pace.js): an easy jog, with long, slow steps.
const PACE = [0, 0.6, 1.4, 2.6, 3.9, 4.6, 7.2, 10.8],
  GAIT = {
    stride: [0.6, 0.95, 1.38, 2, 3, 3.3, 3.9, 5],
    stance: [0.72, 0.66, 0.6, 0.44, 0.31, 0.3, 0.26, 0.24],
    lift: [0.04, 0.06, 0.1, 0.24, 0.3, 0.4, 0.5, 0.56],
    heel: [0.1, 0.2, 0.34, 0.16, 0.08, 0.04, 0, 0],
    push: [0.1, 0.3, 0.62, 0.7, 0.7, 0.75, 0.8, 0.8],
    bob: [0, 0.004, 0.01, -0.02, -0.036, -0.034, -0.036, -0.034],
    low: [0, 0.01, 0.014, 0.045, 0.05, 0.055, 0.06, 0.06],
    lean: [0, 0.01, 0.03, 0.09, 0.09, 0.16, 0.22, 0.25],
    yaw: [0, 0.06, 0.11, 0.13, 0.13, 0.16, 0.18, 0.18],
    roll: [0, 0.02, 0.04, 0.045, 0.045, 0.05, 0.05, 0.05],
    swing: [0, 0.18, 0.4, 0.52, 0.5, 0.7, 0.9, 0.92],
    elbow: [0.16, 0.2, 0.3, 1.15, 1.35, 1.45, 1.6, 1.6],
    back: [0.02, 0, -0.02, -0.12, -0.1, -0.12, -0.08, -0.08],
    tuck: [0.05, 0.05, 0.08, 0.28, 0.3, 0.36, 0.4, 0.4],
    wide: [0.1, 0.09, 0.08, 0.11, 0.12, 0.12, 0.13, 0.13],
  }
const gaitNow = {}
function gait(speed) {
  let i = 0
  while (i < PACE.length - 2 && speed > PACE[i + 1]) i++
  const k = clamp((speed - PACE[i]) / (PACE[i + 1] - PACE[i]))
  for (const name in GAIT) gaitNow[name] = lerp(GAIT[name][i], GAIT[name][i + 1], k)
}
// One foot over one stride. s is how far ahead of the hip the ankle is, y its height, pitch is toes up, toe keeps the toes flat as the heel lifts.
const step = { s: 0, y: 0, pitch: 0, toe: 0, down: false }
function planted(u) {
  const mark = gaitNow.stride * gaitNow.stance * (0.44 - u),
    up = gaitNow.heel * (1 - smooth(0, 0.2, u)),
    off = gaitNow.push * smooth(0.5, 1, u) ** 1.3
  step.toe = off
  step.pitch = up - off
  step.down = true
  if (off) {
    step.s = mark + BALL - BALL * Math.cos(off) + ANKLE * Math.sin(off)
    step.y = ANKLE * Math.cos(off) + BALL * Math.sin(off)
  } else {
    step.s = mark - HEEL + HEEL * Math.cos(up) - ANKLE * Math.sin(up)
    step.y = ANKLE * Math.cos(up) + HEEL * Math.sin(up)
  }
}
function footAt(p) {
  p -= Math.floor(p)
  if (p < gaitNow.stance) return planted(p / gaitNow.stance)
  const u = (p - gaitNow.stance) / (1 - gaitNow.stance)
  planted(1)
  const s0 = step.s,
    y0 = step.y,
    a0 = step.pitch
  planted(0)
  const s1 = step.s,
    y1 = step.y,
    a1 = step.pitch,
    m = -gaitNow.stride * (1 - gaitNow.stance) * 0.3
  const u2 = u * u,
    u3 = u2 * u
  step.s = (2 * u3 - 3 * u2 + 1) * s0 + (u3 - 2 * u2 + u) * m + (3 * u2 - 2 * u3) * s1 + (u3 - u2) * m
  step.y = lerp(y0, y1, u) + gaitNow.lift * Math.sin(Math.PI * u ** 0.8)
  step.pitch = lerp(a0, a1, smooth(0.15, 0.85, u)) - gaitNow.lift * 1.1 * Math.sin(Math.PI * u ** 0.7)
  step.toe = gaitNow.push * (1 - smooth(0, 0.3, u))
  step.down = false
}

/* ---------- Reaching: two bones bent so their end lands on a point ---------- */
const m1 = new THREE.Matrix4(),
  m2 = new THREE.Matrix4(),
  a1 = vector(),
  a2 = vector(),
  a3 = vector(),
  b1 = vector(),
  b2 = vector(),
  b3 = vector(),
  to = vector(),
  joint = vector(),
  pq = turned(),
  q1 = turned(),
  q2 = turned(),
  pole = vector()
// Poses that need the right hand themselves, so whatever it holds hangs loose.
const NO_HANDS = new Set([
  ...['bike', 'scooter', 'down', 'pushups', 'lie', 'lift', 'throw', 'catch', 'phone', 'push', 'pair'],
  ...['bump', 'set', 'spike', 'block', 'serve', 'pet'],
])
const HIP = { at: vector(), q: turned() },
  CHEST = { at: vector(), q: turned() }
// from: the bone they hang off. bend is 1 for elbows and -1 for knees. Leaves the lower bone's direction in q2.
function reach(from, origin, upper, lower, a, b, bend) {
  joint.copy(upper.position).applyQuaternion(from.q).add(from.at)
  to.copy(origin).sub(joint)
  const d = clamp(to.length(), 0.06, a + b - 0.0004),
    e = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1))
  // The same bend in the bones' own space, then the turn that carries one onto the other.
  a1.set(0, -a - b * Math.cos(e), -b * Math.sin(e) * bend).normalize()
  a2.set(0, 0, bend)
    .addScaledVector(a1, -a1.z * bend)
    .normalize()
  a3.crossVectors(a1, a2)
  b1.copy(to).normalize()
  b2.copy(pole).addScaledVector(b1, -pole.dot(b1)).normalize()
  b3.crossVectors(b1, b2)
  m1.makeBasis(a1, a2, a3).transpose()
  m2.makeBasis(b1, b2, b3).multiply(m1)
  q1.setFromRotationMatrix(m2) // in body space
  upper.quaternion.copy(pq.copy(from.q).invert()).multiply(q1)
  lower.rotation.set(e * bend, 0, 0)
  q2.copy(q1).multiply(lower.quaternion)
}
const fingers = vector(),
  palm = vector(),
  wrist = vector(),
  ankle = vector()

export function makeMotion(root, { joints, express, style: { seed, tall, bag, colors } }) {
  const userData = root.userData,
    list = BONES.map(([name]) => joints[name]),
    from = list.map(() => turned()),
    fromHips = vector(),
    fromAll = vector(),
    last = vector(NaN),
    way = vector(0, 0, -1)
  const arms = [
      [joints.armL, joints.foreL, joints.handL, joints.gripL, -1],
      [joints.armR, joints.foreR, joints.handR, joints.gripR, 1],
    ],
    legs = [
      [joints.thighL, joints.shinL, joints.footL, joints.toeL, -1],
      [joints.thighR, joints.shinR, joints.footR, joints.toeR, 1],
    ]
  const swing = [0, 1].map(() => [turned(), turned(), turned(), turned()])
  let shown = '',
    since = 0,
    mix = 1,
    mixFor = 0.25,
    time = seed,
    phase = seed % 1,
    pace = 0,
    crank = seed,
    air = 0,
    wasUp = 0,
    fall = 0,
    dip = 0,
    dipV = 0,
    low = 0, // how far into a crouch, 0 to 1. Yours comes from crouch.js, other people's from their pose
    limp = false,
    prop = null,
    two = null,
    folded = false, // thumbs and fists, which only an emote for two uses
    held = 0,
    drawn = 0,
    lift = 0, // how much higher your hands go in your own view, so a short body sees them where a tall one does
    sunk = 0, // and how much lower your eyes are, crouching. Part of lift too
    led = -1, // when an emote for two last said where the hands go, and where that was
    ledTo = null
  const goal = vector(0, 1.5, -0.4)
  Object.assign(userData, {
    act: '',
    up: 0,
    first: 0,
    hands: 1,
    tilt: 0,
    calm: 0, // how far down you are looking at your own body, 0 to 1. limbs.js says, and for everyone else it stays 0
    seat: 0,
    pedal: 0,
    owed: 0,
    holding: 0,
    reaching: false,
    goal: null, // where both hands go in the catch pose, from the feet. items.js says
    pair: null, // where their hands go in an emote for two, out in the world. pairs.js says
    startled: 0, // seconds they still look surprised for
    talking: false, // you can hear their voice. faces.js says
    won: 0, // 1 if they just won rock paper scissors, -1 if they lost. faces.js says
    face: null, // how their eyes, brows and mouth are now
  })
  userData.bones = joints
  userData.pose = name => {
    userData.act = name
  }
  // owed is time that has passed but not reached walk() yet, so it must not count against a surprise that starts now.
  userData.startle = () => {
    userData.startled = 1 + userData.owed
  }
  // The same body with someone else's looks. How tall they are and whether they have a bag change how they move.
  userData.restyle = s => {
    ;({ seed, tall, bag, colors } = s)
    two?.material.color.set(colors.skin)
  }

  const showFace = dt => express((userData.face = faceNow(userData, time, seed)), dt)
  showFace()

  // Start easing from wherever the body is right now.
  function ease(seconds) {
    list.forEach((b, i) => from[i].copy(b.quaternion))
    fromHips.copy(joints.hips.position)
    fromAll.copy(joints.all.position)
    mix = 0
    mixFor = seconds
  }
  // While limp, someone else owns the joints. The ones they may not know about are put straight first.
  Object.defineProperty(userData, 'limp', {
    enumerable: true,
    get: () => limp,
    set(on) {
      if (Boolean(on) === limp) return
      limp = Boolean(on)
      userData.startled = 0
      if (limp) {
        joints.all.position.y += (joints.hips.position.y - REST.hips.y) * tall
        joints.hips.position.copy(REST.hips)
        for (const b of [joints.hips, joints.chest, joints.head, joints.handL, joints.handR, joints.toeL, joints.toeR])
          b.rotation.set(0, 0, 0)
      } else ease(0.55)
      showFace()
    },
  })

  // Works out where the hips and chest have ended up, for anything that has to reach from them.
  function settle() {
    HIP.at.copy(joints.hips.position)
    HIP.q.copy(joints.hips.quaternion)
    CHEST.q.copy(HIP.q).multiply(joints.chest.quaternion)
    CHEST.at.copy(joints.chest.position).applyQuaternion(HIP.q).add(HIP.at)
  }
  // Puts an ankle somewhere. pitch is toes up, turn is toes out.
  function plant(i, x, y, z, pitch = 0, turn = 0, toe = 0, out = 0.12) {
    const [thigh, shin, foot, toes, side] = legs[i]
    pole.set(side * out - Math.sin(turn), 0.1, -Math.cos(turn))
    reach(HIP, ankle.set(x, y, z), thigh, shin, THIGH, SHIN, -1)
    foot.rotation.set(pitch, turn, 0, 'YXZ')
    foot.quaternion.premultiply(q2.invert())
    foot.rotation.order = 'XYZ'
    foot.rotation.setFromQuaternion(foot.quaternion)
    toes.rotation.set(toe, 0, 0)
  }
  // Puts a wrist somewhere, with the fingers and palm facing the given ways.
  function hand(i, x, y, z, fx, fy, fz, nx, ny, nz, curl = 0.25, px = arms[i][4] * 0.5, py = -0.8, pz = 0.45) {
    const [upper, fore, palmBone, grip, side] = arms[i]
    pole.set(px, py, pz)
    reach(CHEST, wrist.set(x, y, z), upper, fore, UPPER, FORE, 1)
    fingers.set(fx, fy, fz).normalize()
    palm.set(nx, ny, nz).addScaledVector(fingers, -palm.dot(fingers)).normalize()
    b1.copy(palm).multiplyScalar(-side)
    b2.copy(fingers).negate()
    b3.crossVectors(b1, b2)
    palmBone.quaternion.setFromRotationMatrix(m1.makeBasis(b1, b2, b3)).premultiply(q2.invert())
    grip.rotation.set(0, 0, side * -curl)
  }
  // Wraps a hand round a bar. The bar runs through the palm, and the wrist sits up and back from it.
  function hold(i, [x, y, z]) {
    const side = arms[i][4]
    hand(
      i,
      (side * x) / tall,
      (y + 0.042) / tall,
      (z + 0.078) / tall,
      0,
      -0.32,
      -0.95,
      0,
      -0.95,
      0.32,
      1.45,
      side * 0.8,
      -0.55,
      0.3,
    )
  }
  // Folds a thumb in: 0 is out by the hand, 1 is across the front of a fist.
  function thumb(i, k) {
    const side = arms[i][4]
    b1.set(-side * 0.016, -0.076, -0.03).normalize()
    b2.set(-side * 0.062, -0.05, 0.03).normalize()
    joints[i ? 'thumbR' : 'thumbL'].quaternion.identity().slerp(q2.setFromUnitVectors(b1, b2), k)
  }
  // Moves the arms only part of the way from how they were swinging. set(i) puts arm i where it should end up.
  function over(k, set) {
    for (let i = 0; i < 2; i++) for (let b = 0; b < 4; b++) swing[i][b].copy(arms[i][b].quaternion)
    for (let i = 0; i < 2; i++) {
      set(i)
      for (let b = 0; b < 4; b++) arms[i][b].quaternion.slerp(swing[i][b], 1 - k)
    }
  }
  // How high a hand goes: for everyone else, in your own view, and in your own view as you look down at it. Any higher then
  // and your sleeve would be in your eyes.
  const mineAt = (theirs, level, down) => lerp(theirs, lerp(down - sunk, level + lift, userData.hands), userData.first)
  // Something in the right hand, over whatever the rest of the body is doing. `held` eases in, `drawn` reaches out with it.
  function grip(dt) {
    const free = !NO_HANDS.has(shown)
    held += ((userData.holding && free ? 1 : 0) - held) * (1 - Math.exp(-dt * 9))
    drawn += ((userData.reaching ? 1 : 0) - drawn) * (1 - Math.exp(-dt * 11))
    if (held < 0.01) return
    const big = userData.holding === 2 ? 1 : 0,
      up = userData.first,
      mine = big && up > 0.5, // in your own view your hand is on the side of a ball, not hidden under it
      bob = 0.008 * Math.sin(phase * TAU * 2) * smooth(0.5, 3, pace)
    settle()
    over(
      held,
      i =>
        i &&
        hand(
          1,
          lerp(lerp(0.27, (big ? 0.36 : 0.22) - (userData.slim ?? 0), up), 0.16, drawn),
          lerp(mineAt(1.05, (big ? 1.45 : 1.5) + bob, 1.22), mineAt(1.4, 1.48, 1.3), drawn),
          lerp(lerp(-0.3, -0.48, up), lerp(-0.52, -0.48, up), drawn),
          mine ? -0.45 : -0.1,
          lerp(mine ? 0.35 : big ? 0.1 : 0.25, 0.2, drawn),
          -1,
          mine ? -0.85 : big ? -0.25 : -1,
          mine ? -0.55 : big ? 1 : 0.2,
          0,
          big ? 0.35 : 1.1,
          0.8,
          -0.9,
          0.3,
        ),
    )
  }
  const curl = (i, v) => arms[i][3].rotation.set(0, 0, arms[i][4] * -v)
  const bend = (i, x, y, z, elbow, roll = 0) => {
    const [upper, fore, palmBone, , side] = arms[i]
    upper.rotation.set(x, side * y, side * z)
    fore.rotation.set(elbow, 0, 0)
    palmBone.rotation.set(0, side * roll, 0)
  }

  // Walking, running, standing and jumping. Poses are laid over this.
  function stride(speed, dt) {
    gait(pace)
    const w = smooth(0.08, 0.55, pace),
      run = smooth(1.9, 3.2, pace),
      look = userData.first,
      reachy = userData.first * userData.hands * w,
      calm = userData.calm,
      breath = Math.sin(time * 1.55),
      sway = Math.sin(time * 0.47) * (1 - w),
      c = Math.cos(phase * TAU),
      s = Math.sin(phase * TAU),
      ahead = -way.z
    phase += (speed * dt) / tall / gaitNow.stride
    // Which way they are going, seen from their own shoulders: side steps turn the hips a little.
    const turn = clamp(Math.atan2(-way.x, Math.abs(way.z)), -0.75, 0.75) * w * (ahead < -0.2 ? -1 : 1)
    joints.hips.rotation.set(
      -gaitNow.lean * w * 0.35 * Math.max(0.2, ahead) - low * 0.3,
      -gaitNow.yaw * c * w * ahead + turn,
      gaitNow.roll * s * w - sway * 0.02,
    )
    joints.hips.position.set(-0.018 * s * w * (1 - run * 0.6) + sway * 0.016, 0, 0.004 + low * 0.1)
    joints.chest.rotation.set(
      -gaitNow.lean * w * (1 - look) * Math.max(0, ahead) +
        breath * 0.008 * (1 - w) -
        air * 0.1 +
        look * 0.07 -
        low * 0.28,
      // Hardly in your own view, or the shoulder would pull the hand you see about.
      gaitNow.yaw * c * w * (1.9 - look * 1.3) * ahead - turn * 0.8,
      -gaitNow.roll * s * w * 1.2 + sway * 0.025,
    )
    // Feet, then the highest the hips can be with both of them where they are.
    let high =
      REST.thighL.y -
      0.0005 -
      gaitNow.low * w -
      dip +
      gaitNow.bob * w * Math.cos(2 * TAU * (phase - gaitNow.stance / 2))
    const spot = stride.spot,
      soft = lerp(500, 90, w)
    for (let i = 0; i < 2; i++) {
      const side = legs[i][4],
        f = spot[i]
      footAt(phase + i * 0.5)
      const narrow = lerp(0.105, 0.075 - run * 0.02, w) + low * 0.05
      f.x = side * narrow + way.x * step.s * w
      f.z = lerp(i ? 0.015 : -0.02, way.z * step.s, w) - look * 0.1
      f.y = lerp(ANKLE, step.y, w)
      f.pitch = step.pitch * w * ahead
      f.toe = Math.max(0, step.toe * w * ahead)
      f.turn = side * -lerp(0.16, 0.06, w) + turn * 0.8
      if (air) {
        f.y += air * (i ? 0.24 : 0.12)
        f.z += air * (i ? 0.06 : -0.1)
        f.pitch -= air * (i ? 0.5 : 0.25)
        f.toe *= 1 - air
      }
      const flatX = f.x - side * 0.092,
        room = Math.sqrt(Math.max(0.05, 0.8435 ** 2 - flatX * flatX - f.z * f.z)) + f.y
      high = -Math.log(Math.exp(-high * soft) + Math.exp(-room * soft)) / soft
    }
    high += air * 0.02 - low * 0.38
    joints.hips.position.y = high - REST.thighL.y + REST.hips.y
    // Looking down at yourself, the whole body comes back up by what the step dropped it. Your feet leave the ground by as
    // much, which you cannot tell from above.
    if (calm)
      joints.all.position.y =
        steady({ still: REST.thighL.y - dip + air * 0.02 - low * 0.38, now: high, moving: w, calm }) * tall
    // Every stride drops the shoulders. In your own view they stay up, or the hands you see would go down with them.
    joints.chest.position.y += look * userData.hands * clamp(REST.hips.y - low * 0.38 - joints.hips.position.y, 0, 0.16)
    settle()
    for (let i = 0; i < 2; i++) {
      const f = spot[i]
      plant(i, f.x, f.y, f.z, f.pitch, f.turn, f.toe, lerp(0.12, 0.4, low))
    }
    // Arms swing against the legs. In first person they ride higher and further forward, so they swing up into view, unless you are looking down at them.
    for (let i = 0; i < 2; i++) {
      const beat = (i ? c : -c) * ahead,
        idle = Math.sin(time * 0.8 + i * 2) * 0.015 * (1 - w)
      bend(
        i,
        lerp(0.03, gaitNow.back, w) + beat * gaitNow.swing * w * armSwing(calm) + idle - air * 0.25,
        -lerp(0.1, gaitNow.tuck, w),
        lerp(0.1, gaitNow.wide, w) + breath * 0.006 + air * 0.45,
        elbowBend(lerp(0.17, gaitNow.elbow, w), calm) + beat * lerp(0.12, 0.3, run) * w * armSwing(calm) + air * 0.5,
        0.35 + 0.25 * run,
      )
      curl(i, lerp(0.2, 1.05, smooth(1.6, 3.5, pace) * (1 - reachy * 0.85)))
    }
    if (reachy) over(reachy, i => swingInView(i, (i ? c : -c) * ahead, run))
    const glance = Math.sin(time * 0.23 + seed) ** 3 * 0.35 * (1 - w)
    joints.head.rotation.set(
      -joints.hips.rotation.x - joints.chest.rotation.x * 0.9 + userData.tilt * 0.6,
      -joints.hips.rotation.y - joints.chest.rotation.y + glance,
      -joints.hips.rotation.z - joints.chest.rotation.z,
    )
    return w
  }
  stride.spot = [{}, {}]
  // An empty hand in your own view: it comes up in front of you and goes back down, always further from your eyes than the
  // camera's near side, which would cut it open. The wrist stays straight.
  function swingInView(i, beat, run) {
    const [upper, fore, palmBone, , side] = arms[i],
      up = smooth(-0.9, 1, beat)
    pole.set(side * 0.55, -0.9, 0.35)
    reach(
      CHEST,
      wrist.set(
        side * lerp(0.27, 0.21, up),
        lerp(1.16, 1.45 + 0.02 * run, up) + lift - air * 0.05,
        lerp(-0.24, -0.48, up),
      ),
      upper,
      fore,
      UPPER,
      FORE,
      1,
    )
    palmBone.rotation.set(0, side * 0.6, 0)
  }
  const crouch = (y, lean, chest = 0) => {
    joints.hips.position.set(0, y - REST.thighL.y + REST.hips.y, 0)
    joints.hips.rotation.set(-lean, 0, 0)
    joints.chest.rotation.set(-chest, 0, 0)
  }
  const level = () =>
    joints.head.rotation.set(-joints.hips.rotation.x - joints.chest.rotation.x + userData.tilt * 0.6, 0, 0)

  // One arm hitting a ball overhead. It meets the ball about 0.16 s in, and is down by the hip at 0.45.
  function whip(e) {
    const back = 1 - smooth(0.05, 0.16, e),
      down = smooth(0.17, 0.42, e),
      gone = smooth(0.38, 0.55, e)
    joints.chest.rotation.y += -0.5 * back + 0.35 * (1 - back) * (1 - gone)
    joints.chest.rotation.x += 0.16 * back - 0.3 * down * (1 - gone)
    joints.head.rotation.y -= -0.4 * back + 0.25 * (1 - back) * (1 - gone)
    settle()
    over(1 - gone, i => {
      if (!i) return hand(0, lerp(-0.14, -0.2, down), lerp(1.86, 1.05, 1 - back), -0.34, 0, 1, -0.5, 0, 0, -1, 0.2)
      const y = lerp(lerp(2.04, 1.76, back), 1.02, down)
      hand(
        1,
        lerp(lerp(0.14, 0.34, back), -0.04, down),
        y,
        lerp(lerp(-0.26, 0.16, back), -0.42, down),
        ...swat(back, down),
      )
    })
  }
  const swat = (back, down) => [
    0,
    lerp(1, -0.8, down),
    lerp(-0.1, -0.7, down),
    0,
    -0.4,
    lerp(-1, -0.2, back),
    0.1,
    1,
    0.1,
    0.35,
  ]

  const POSE = {
    bike(w, dt, speed) {
      const { saddle, grips, pedals, crank: r } = RIG.bike,
        bob = Math.sin(crank * 2) * 0.004
      crouch((saddle[1] + 0.075) / tall, 0.18, 0.2)
      joints.hips.rotation.z = Math.sin(crank) * 0.025 * w
      level()
      settle()
      for (let i = 0; i < 2; i++) {
        const a = crank + i * Math.PI,
          side = legs[i][4],
          tip = -0.14 + 0.14 * Math.cos(a - 0.5)
        // Toes point down most as the foot comes up the back. The ball of the foot sits on the pedal, so the ankle is up and behind it.
        plant(
          i,
          (side * pedals[0]) / tall,
          (pedals[1] + Math.sin(a) * r + 0.012 + ANKLE * Math.cos(tip) - BALL * Math.sin(tip)) / tall,
          (pedals[2] - Math.cos(a) * r) / tall + BALL * Math.cos(tip) + ANKLE * Math.sin(tip),
          tip,
          0,
          0,
          0.06,
        )
        hold(i, grips)
      }
      joints.chest.position.y += bob
    },
    scooter() {
      const { deck, grips, front, back } = RIG.scooter
      crouch((deck + 0.9 - 0.02 - Math.sin(time * 9) * 0.003 * smooth(0.5, 4, pace)) / tall, 0.05, 0.07)
      joints.hips.position.z = 0.03
      joints.hips.rotation.y = -0.2
      joints.chest.rotation.y = 0.2
      level()
      joints.head.rotation.y = 0
      settle()
      plant(0, -0.03, deck / tall + ANKLE, front + 0.02, 0, -0.08)
      plant(1, 0.045, deck / tall + ANKLE, back + 0.02, 0, -0.5)
      for (let i = 0; i < 2; i++) hold(i, grips)
    },
    board() {
      // kick is how far through a push they are: the back foot steps off beside the board, sweeps back, and gets on again.
      const { deck, front, back } = RIG.board,
        wob = Math.sin(time * 1.7) * 0.03,
        k = userData.kick || 0,
        off = smooth(0, 0.18, k) * (1 - smooth(0.62, 0.95, k)),
        sweep = smooth(0.18, 0.55, k),
        lift = 1 - smooth(0.06, 0.2, k) + smooth(0.5, 0.66, k)
      crouch(deck / tall + 0.76 + wob * 0.3 - off * 0.06, 0.16 + off * 0.18, 0.12)
      joints.hips.rotation.order = 'YXZ'
      joints.hips.rotation.y = -1.3 + off * 0.95
      joints.hips.quaternion.setFromEuler(joints.hips.rotation)
      joints.hips.rotation.order = 'XYZ'
      joints.hips.rotation.setFromQuaternion(joints.hips.quaternion)
      joints.hips.position.x = -0.06 + off * 0.05
      joints.chest.rotation.y = 0.35 - off * 0.2
      joints.head.rotation.set(0.12, 0.85 - off * 0.7, 0.05)
      settle()
      plant(0, 0, deck / tall + ANKLE, front, 0, -1.2 + off * 0.9, 0, 0)
      plant(
        1,
        off * 0.21,
        lerp(deck / tall + ANKLE, ANKLE + lift * 0.13, off),
        lerp(back, lerp(-0.22, 0.5, sweep), off),
        -0.5 * off * smooth(0.3, 0.6, k),
        -1.6 + off * 1.5,
        0,
        0,
      )
      bend(0, 0.25 + wob + off * 0.3, -0.2, 0.95 + wob - off * 0.45, 0.45, 0.3)
      bend(1, 0.1 - wob - off * 0.35, -0.2, 0.85 - wob - off * 0.4, 0.6, 0.3)
      curl(0, 0.3)
      curl(1, 0.3)
    },
    sit() {
      // On the ground unless something says how high the seat is.
      const k = smooth(0.05, 0.42, userData.seat),
        breath = Math.sin(time * 1.4) * 0.01
      crouch(userData.seat + lerp(0.115, 0.1, k), lerp(-0.2, 0.04, k), lerp(0.34, 0.02, k) + breath)
      level()
      settle()
      for (let i = 0; i < 2; i++) {
        const side = legs[i][4]
        plant(i, side * 0.13, ANKLE, lerp(i ? -0.5 : -0.56, i ? -0.42 : -0.47, k), 0, side * -0.15, 0, 0.3)
        hand(
          i,
          side * lerp(0.17, 0.13, k),
          lerp(0.47, userData.seat + 0.19, k),
          lerp(-0.34, -0.33, k),
          side * -0.3,
          -0.45,
          -0.85,
          side * -0.2,
          -0.9,
          0.4,
          0.35,
          side * 0.9,
          -0.4,
          0.2,
        )
      }
    },
    wave() {
      const on = Math.sin(time * 9.5),
        up = 1.7 + Math.sin(time * 2) * 0.01
      settle()
      hand(1, 0.36 + on * 0.07, up, -0.16, 0.1 + on * 0.42, 1, -0.05, 0, 0.05, -1, 0.08, 1, -0.6, 0.1)
      joints.chest.rotation.z += 0.05
      joints.head.rotation.z -= 0.05
    },
    push(w) {
      // Wind up, shove, come back. The arms are out by CONTACT in shove.js.
      const e = since,
        out = smooth(0.06, 0.15, e) * (1 - smooth(0.3, 0.5, e)),
        draw = 1 - smooth(0.06, 0.15, e),
        k = smooth(0, 0.05, e) * (1 - smooth(0.3, 0.5, e)),
        look = userData.first,
        still = 1 - w
      // Leaning in with a step. Less of it in your own view, or your shoulders would get in the way of it.
      joints.chest.rotation.x -= out * lerp(0.36, 0.24, look) - k * draw * 0.08
      joints.head.rotation.x += out * 0.28
      joints.hips.position.z -= out * lerp(0.17, 0.14, look)
      joints.hips.position.y -= out * 0.035
      settle()
      for (let i = 0; i < 2; i++) {
        const f = stride.spot[i]
        plant(i, f.x, f.y, f.z - (i ? 0.3 : 0) * out * still, f.pitch, f.turn, f.toe)
      }
      for (let i = 0; i < 2; i++) for (let b = 0; b < 4; b++) swing[i][b].copy(arms[i][b].quaternion)
      for (let i = 0; i < 2; i++) {
        const side = arms[i][4]
        hand(
          i,
          // In your own view they come up in front of you first, and land close together.
          side * lerp(0.15, lerp(0.12, 0.09, out), look),
          lerp(lerp(1.22, 1.44, look), lerp(1.36, 1.41, look), out) + lift,
          lerp(lerp(-0.2, -0.42, look), lerp(-0.86, -0.74, look), out),
          side * -0.12,
          0.97,
          -0.1,
          0,
          0.1,
          -1,
          0.1,
          side,
          -0.7,
          0.2,
        )
        for (let b = 0; b < 4; b++) arms[i][b].quaternion.slerp(swing[i][b], 1 - k)
      }
    },
    talk() {
      // Each hand comes up now and then, never quite in time with the other.
      settle()
      for (let i = 0; i < 2; i++) {
        const side = arms[i][4],
          a = time * 1.9 + i * 2.4 + seed,
          lift = smooth(-0.35, 0.5, Math.sin(time * 0.62 + i * 2.2 + seed)),
          beat = Math.sin(a * 1.7) * 0.5 + Math.sin(a * 2.9 + 1) * 0.5
        hand(
          i,
          side * (0.2 + 0.05 * beat + 0.03 * lift),
          lerp(0.98, 1.16, lift) + beat * 0.035,
          lerp(-0.2, -0.33, lift) - beat * 0.02,
          side * (0.1 + beat * 0.35),
          0.15 + beat * 0.2,
          -1,
          side * -0.75,
          lerp(0.2, 0.8, lift),
          0.1,
          0.35 - beat * 0.15,
          side * 0.6,
          -1,
          0.4,
        )
      }
      joints.chest.rotation.y += Math.sin(time * 0.9 + seed) * 0.06
      joints.head.rotation.x += Math.sin(time * 2.7) * 0.05 * smooth(-0.2, 0.6, Math.sin(time * 0.7))
      joints.head.rotation.z += Math.sin(time * 1.1) * 0.05
    },
    phone() {
      joints.chest.rotation.x -= 0.07
      settle()
      hand(1, 0.1, 1.17, -0.27, -0.35, 0.72, -0.6, 0, 0.62, 0.75, 0.75, 0.9, -1, 0.3)
      joints.head.rotation.x -= 0.5 + Math.sin(time * 0.6) * 0.03
      joints.head.rotation.y -= 0.1
    },
    dance(w) {
      const beat = time * TAU * 0.98,
        hop = Math.abs(Math.sin(beat)),
        side = Math.sin(beat),
        part = Math.floor(time / 4.08 + seed) % 3,
        still = 1 - w
      if (still > 0.01) {
        joints.hips.position.set(
          side * 0.055 * still,
          lerp(joints.hips.position.y, 0.925 - 0.055 * hop + REST.hips.y - REST.thighL.y, still),
          0,
        )
        joints.hips.rotation.set(-0.06, Math.sin(beat * 0.5) * 0.22 * still, side * 0.1 * still)
        joints.chest.rotation.set(-0.05 - 0.05 * hop, -Math.sin(beat * 0.5) * 0.3, -side * 0.15)
        settle()
        for (let i = 0; i < 2; i++) {
          const s = legs[i][4],
            up = Math.max(0, side * -s)
          plant(
            i,
            s * (0.14 + 0.02 * up),
            ANKLE + up * 0.035 * still,
            -0.02,
            -up * 0.35 * still,
            s * -0.25,
            up * 0.35 * still,
            0.25,
          )
        }
      } else settle()
      for (let i = 0; i < 2; i++) {
        const s = arms[i][4],
          k = Math.sin(beat + i * Math.PI)
        if (part === 0)
          hand(
            i,
            s * (0.26 + 0.03 * k),
            1.25 + 0.12 * k,
            -0.3 - 0.05 * k,
            s * -0.35,
            0.7,
            -0.6,
            s * -0.9,
            0,
            -0.1,
            1.2,
            s,
            -0.7,
            0.2,
          )
        else if (part === 1)
          hand(i, s * 0.3 + side * 0.1, 1.78 + 0.06 * hop, -0.12, side * 0.3, 1, 0, 0, 0, -1, 0.2, s, -0.2, 0)
        else if (i === (Math.sin(beat / 8) > 0 ? 1 : 0))
          hand(i, s * (0.32 + 0.06 * k), 1.62 + 0.16 * k, -0.22, s * 0.5, 0.9, -0.2, 0, 0, -1, 1.3, s, -0.6, 0.1)
        else hand(i, s * 0.25, 1.02 + 0.03 * k, -0.05, s * -0.8, -0.5, -0.4, s * -0.6, 0.3, 0.6, 0.4, s, 0, 0.5)
      }
      joints.head.rotation.set(0.04 - 0.1 * hop, Math.sin(beat * 0.5) * 0.15, side * 0.07)
    },
    cheer(w) {
      const hop = Math.max(0, Math.sin(time * 7.4)) * (1 - w),
        low = Math.max(0, -Math.sin(time * 7.4)) * (1 - w),
        pump = Math.sin(time * 14.8)
      if (w < 0.5) {
        joints.hips.position.y += hop * 0.12 - low * 0.07
        joints.chest.rotation.x += 0.08
        settle()
        for (let i = 0; i < 2; i++) {
          const s = legs[i][4]
          plant(i, s * 0.12, ANKLE + hop * 0.13, 0.02 * hop, -hop * 0.55, s * -0.15, 0)
        }
      } else settle()
      for (let i = 0; i < 2; i++) {
        const s = arms[i][4]
        hand(
          i,
          s * (0.27 + 0.02 * pump),
          1.86 + joints.hips.position.y - REST.hips.y + pump * 0.035,
          -0.07,
          s * 0.2,
          1,
          -0.05,
          0,
          0,
          -1,
          i ? 1.35 : 0.15,
          s,
          0,
          0.15,
        )
      }
      joints.head.rotation.x += 0.16
    },
    clap(w) {
      const k = Math.abs(Math.sin(time * 8.5))
      settle()
      for (let i = 0; i < 2; i++) {
        const s = arms[i][4]
        hand(i, s * (0.035 + 0.13 * k), 1.2 + 0.02 * k, -0.33, s * -0.12, 0.72, -0.7, -s, 0, 0, 0.08, s, -0.8, 0.1)
      }
      joints.head.rotation.x += 0.05 * k * (1 - w)
    },
    point() {
      // Held out in front, with a small jab now and then.
      const jab = Math.max(0, Math.sin(time * 5.2)) ** 3 * 0.05
      joints.chest.rotation.y += 0.22
      settle()
      hand(1, 0.13, mineAt(1.42, 1.49, 1.1), -0.5 - jab, 0, 0.05, -1, -1, -0.2, 0, 0.75, 0.9, -0.7, 0.1)
      joints.head.rotation.y -= 0.2
    },
    shrug() {
      const k = smooth(0.05, 0.3, since) * (1 - smooth(1.5, 1.9, since)) * (0.92 + 0.08 * Math.sin(time * 7))
      settle()
      over(k, i => {
        const s = arms[i][4]
        hand(i, s * 0.4, 1.17, -0.24, s * 0.85, 0.1, -0.5, 0, 1, 0, 0.12, s * 0.7, -1, 0.35)
      })
      joints.head.rotation.z += 0.2 * k
      joints.head.rotation.x += 0.05 * k
    },
    bow() {
      const k = smooth(0.05, 0.55, since) * (1 - smooth(1.25, 1.85, since))
      joints.hips.rotation.x -= 0.72 * k
      joints.chest.rotation.x -= 0.32 * k
      joints.hips.position.z += 0.13 * k
      joints.hips.position.y -= 0.02 * k
      settle()
      for (let i = 0; i < 2; i++) plant(i, legs[i][4] * 0.1, ANKLE, 0, 0, legs[i][4] * -0.12)
      over(k, i =>
        i
          ? hand(1, -0.03, 0.93 + 0.03 * k, -0.42, -1, -0.1, -0.1, 0, 0.3, 1, 0.2, 1, -0.4, 0)
          : hand(0, -0.13, 0.98, 0.1, 0.8, -0.2, 0.3, 0, 0, 1, 0.4, -1, 0, 0.6),
      )
      joints.head.rotation.x += 0.12 * k
    },
    flex() {
      const k = 0.5 + 0.5 * Math.sin(time * 4.4)
      joints.chest.rotation.y += Math.sin(time * 1.1) * 0.16
      settle()
      for (let i = 0; i < 2; i++) {
        const s = arms[i][4]
        hand(
          i,
          s * (0.36 - 0.05 * k),
          1.66 + 0.02 * k,
          -0.08,
          s * -0.55,
          0.75,
          0,
          s * -0.7,
          -0.6,
          0,
          1.45,
          s,
          0.15,
          0.1,
        )
      }
      joints.head.rotation.y += Math.sin(time * 1.1) * 0.5
    },
    jacks(w) {
      const k = 0.5 - 0.5 * Math.cos(time * TAU * 0.95),
        hop = Math.abs(Math.sin(time * TAU * 0.95)) * (1 - w)
      if (w < 0.5) {
        joints.hips.position.y += hop * 0.1 - 0.05 * k
        settle()
        for (let i = 0; i < 2; i++) {
          const s = legs[i][4]
          plant(i, s * (0.09 + 0.27 * k), ANKLE + hop * 0.12, 0, -hop * 0.5, s * -0.2)
        }
      } else settle()
      for (let i = 0; i < 2; i++) bend(i, 0.05, 0, lerp(0.12, 2.75, k), lerp(0.15, 0.3, k), 0.2)
    },
    pushups() {
      const k = 0.5 - 0.5 * Math.cos(time * 3.4),
        a = -Math.PI / 2 + lerp(0.3, 0.12, k),
        at = joints.all.position.set(0, 0.13, 0.75),
        c = Math.cos(a),
        s = Math.sin(a),
        ground = (y, z) => [c * (y - at.y) + s * (z - at.z), c * (z - at.z) - s * (y - at.y)]
      joints.all.rotation.set(a, 0, 0)
      joints.hips.position.copy(REST.hips)
      joints.hips.rotation.set(0.03, 0, 0)
      joints.chest.rotation.set(0, 0, 0)
      joints.head.rotation.set(0.3, 0, 0)
      settle()
      for (let i = 0; i < 2; i++) {
        const side = arms[i][4],
          [y, z] = ground(0.05, -0.68)
        plant(i, side * 0.09, ANKLE, 0, -0.05, 0, 0.9)
        hand(i, side * 0.27, y, z, 0, 1, 0, 0, 0, -1, 0.05, side, -0.25, 0.7)
      }
    },
    lie() {
      // On their back with their hands behind their head, or on their front if there is a bag in the way.
      const breath = Math.sin(time * 1.3) * 0.012
      joints.all.position.set(0, bag ? 0.14 : 0.125, bag ? 0.8 : -0.8)
      joints.all.rotation.set((bag ? -1 : 1) * (Math.PI / 2), 0, 0)
      joints.hips.position.copy(REST.hips)
      joints.hips.rotation.set(0, 0, 0)
      joints.chest.rotation.set((bag ? 0.3 : -0.06) + breath, 0, 0)
      joints.head.rotation.set(bag ? 0.55 : -0.25, bag ? 0 : Math.sin(time * 0.4) * 0.2, 0)
      settle()
      if (bag) {
        for (let i = 0; i < 2; i++) {
          const s = legs[i][4],
            kick = 0.5 + 0.5 * Math.sin(time * 1.9 + i * Math.PI)
          plant(i, s * 0.1, 0.5 + 0.1 * kick, 0.34 + 0.06 * kick, -0.5, 0, 0, 0.05)
          hand(i, s * 0.09, 1.53, -0.12, s * -0.3, 0.9, 0.35, 0, 0.35, 1, 0.5, s, 0.3, -0.7)
        }
        return
      }
      plant(0, -0.1, 0.42, -0.03, 0, 0.1, 0, 0.1)
      plant(1, 0.02 + 0.02 * Math.sin(time * 2), 0.62, -0.46, -0.5, 0.3, 0, 0.5)
      for (let i = 0; i < 2; i++) {
        const s = arms[i][4]
        hand(i, s * 0.1, 1.62, 0.075, s * -0.8, 0.3, 0.05, 0, 0, -1, 0.3, s, 0.5, 0.25)
      }
    },
    throw() {
      // Back past the ear, then through.
      const back = smooth(0, 0.1, since) * (1 - smooth(0.1, 0.2, since)),
        out = smooth(0.1, 0.22, since) * (1 - smooth(0.3, 0.5, since)),
        k = Math.max(back, out)
      joints.chest.rotation.y += -0.35 * back + 0.4 * out
      joints.chest.rotation.x -= 0.18 * out
      settle()
      over(
        k,
        i =>
          i && hand(1, 0.24, lerp(1.66, 1.42, out), lerp(0.1, -0.62, out), 0, lerp(1, 0.1, out), -1, 0, -0.5, -1, 0.2),
      )
    },
    catch(w, dt) {
      // Both hands up to whatever is coming, palms to it.
      if (userData.goal) goal.lerp(userData.goal, since < 0.02 ? 1 : 1 - Math.exp(-dt * 16))
      const high = smooth(1.2, 1.9, goal.y)
      joints.chest.rotation.x += lerp(-0.1, 0.1, high)
      joints.head.rotation.x += lerp(-0.15, 0.3, high)
      settle()
      for (let i = 0; i < 2; i++) {
        const s = arms[i][4]
        hand(i, goal.x + s * 0.13, goal.y - 0.08, goal.z + 0.04, 0, 0.9, -0.45, -s, 0.1, -0.7, 0.3, s, -0.6, 0.2)
      }
    },
    pair() {
      // Hands go to a spot out in the world, so two people of any height meet at the same one. Each spot is the middle of a
      // palm, and the wrist is worked out from it.
      if (userData.pair) {
        led = since
        ledTo = userData.pair
      }
      // It is over a moment before the pose is, so they stay where they were.
      const to = led >= 0 && since - led < 0.3 ? ledTo : null
      if (!to) {
        // Nobody has said where yet, so just a hand up.
        settle()
        return over(
          smooth(0.3, 0.6, since - Math.max(led, 0)),
          i => i && hand(1, 0.26, 1.66, -0.2, 0, 1, 0, 0, 0, -1, 0.1),
        )
      }
      joints.chest.rotation.y += to.twist
      joints.chest.rotation.x -= to.lean
      joints.hips.rotation.x -= to.lean * 0.5
      joints.head.rotation.y -= to.twist
      joints.head.rotation.x += to.lean * 1.4 + to.nod
      settle()
      const c = Math.cos(root.rotation.y),
        s = Math.sin(root.rotation.y),
        size = root.scale.x * tall
      for (const [i, h] of [
        [0, to.left],
        [1, to.right],
      ]) {
        if (!h || h.k < 0.001) continue
        const turn = ([x, y, z]) => [x * c - z * s, y, x * s + z * c],
          [ax, ay, az] = turn([h.at[0] - root.position.x, h.at[1] - root.position.y, h.at[2] - root.position.z]),
          f = fingers
            .set(...turn(h.fingers))
            .normalize()
            .toArray(),
          n = palm
            .set(...turn(h.palm))
            .addScaledVector(fingers, -palm.dot(fingers))
            .normalize()
            .toArray(),
          from = (v, k) => v / size - f[k] * 0.07 - n[k] * 0.019
        over(h.k, j => {
          if (j !== i) return
          hand(i, from(ax, 0), from(ay, 1), from(az, 2), ...f, ...n, h.curl, ...turn(h.pole))
          // A fist is shorter than four curled fingers.
          const fist = smooth(1.2, 2.2, h.curl) * h.k
          arms[i][3].scale.set(1 + 0.25 * fist, 1 - 0.36 * fist, 1)
          thumb(i, Math.max(fist, (h.thumb ?? 0) * h.k))
        })
      }
    },
    // Down on one knee, stroking something small on the ground in front.
    pet() {
      const away = Math.sin(time * 3.6) * 0.5 + 0.5,
        lifted = Math.max(0, -Math.cos(time * 3.6)) * 0.06
      crouch(0.45, 0.66, 0.42)
      level()
      joints.head.rotation.x -= 0.45
      settle()
      plant(0, legs[0][4] * 0.14, ANKLE, -0.3, 0, legs[0][4] * -0.1, 0, 0.3)
      plant(1, legs[1][4] * 0.1, ANKLE + 0.09, 0.34, -1.1, 0, 0.9, 0.15)
      hand(0, -0.15, 0.51, -0.38, 0.1, -0.35, -1, 0.1, -1, 0.2, 0.3, -0.8, -0.3, 0.3)
      hand(1, 0.03, 0.2 + lifted, lerp(-0.56, -0.74, away), -0.1, -0.2, -1, 0, -1, 0.2, 0.25, 0.9, -0.1, 0.4)
    },
    // Volleyball, from here to serve. Low, arms straight and together, and a small lift from the legs as the ball comes.
    bump(w) {
      const up = smooth(0, 0.14, since) * (1 - smooth(0.16, 0.4, since))
      if (w < 0.5 && !air) {
        crouch(0.79 + up * 0.06, 0.3, 0.12)
        settle()
        for (let i = 0; i < 2; i++) plant(i, legs[i][4] * 0.19, ANKLE, i ? 0.1 : -0.12, 0, legs[i][4] * -0.2, 0, 0.25)
      } else {
        joints.chest.rotation.x -= 0.2
        settle()
      }
      level()
      for (let i = 0; i < 2; i++) {
        const s = arms[i][4]
        hand(i, s * 0.045, 0.86 + up * 0.16, -0.62, s * -0.1, -0.45, -1, -s, 0.35, 0, 0.7, s * 0.5, -0.9, 0)
      }
    },
    set(w) {
      // Hands in a window over the forehead, then up through the ball.
      const out = smooth(0.02, 0.16, since) * (1 - smooth(0.3, 0.55, since))
      if (w < 0.5 && !air) {
        crouch(0.87 + out * 0.05, 0.02, -0.06)
        settle()
        for (let i = 0; i < 2; i++) plant(i, legs[i][4] * 0.13, ANKLE, i ? -0.12 : 0.1, 0, legs[i][4] * -0.15)
      } else settle()
      level()
      joints.head.rotation.x += 0.35
      for (let i = 0; i < 2; i++) {
        const s = arms[i][4]
        hand(i, s * 0.12, lerp(1.74, 1.93, out), -0.2, s * -0.35, 1, -0.05, s * -0.2, 0.5, -0.8, 0.4, s, -0.25, -0.2)
      }
    },
    spike() {
      // Drawn back like a bow, then over the top and down across.
      whip(since)
    },
    block() {
      joints.head.rotation.x += 0.15
      settle()
      for (let i = 0; i < 2; i++) {
        const s = arms[i][4]
        hand(i, s * 0.17, 2, -0.2, s * 0.12, 1, -0.12, 0, -0.1, -1, 0.05, s, -0.2, -0.2)
      }
    },
    serve() {
      // The left hand tosses it, and the right one hits it.
      const give = smooth(0.02, 0.24, since),
        gone = smooth(0.3, 0.5, since)
      whip(since - 0.22)
      settle()
      over(
        1 - gone,
        i => i || hand(0, -0.1, lerp(1.08, 1.92, give), lerp(-0.42, -0.34, give), 0, 0.3, -1, 0, 1, 0.3, 0.2),
      )
    },
    lift() {
      // Both arms out in front, palms on something big, leaning into it.
      const heave = Math.sin(time * 3.1) * 0.012
      joints.chest.rotation.x -= 0.2
      settle()
      for (let i = 0; i < 2; i++) {
        const s = arms[i][4]
        hand(i, s * 0.24, 1.02 + heave, -0.47, s * 0.2, 0.75, -0.55, 0, 0.35, -1, 0.15, s, -0.6, 0.3)
      }
    },
    down() {
      // Flat on their back, or on their front if there is a bag in the way.
      const over = bag ? -1 : 1
      joints.all.position.set(0, bag ? 0.135 : 0.125, 0)
      joints.all.rotation.set((Math.PI / 2) * over, 0, 0)
      joints.hips.position.copy(REST.hips)
      joints.hips.rotation.set(0, 0, 0)
      joints.chest.rotation.set(Math.sin(time * 1.6) * 0.012, 0.05, 0)
      joints.head.rotation.set(-0.05, bag ? 1.1 : 0.35, 0)
      settle()
      plant(0, -0.17, 0.13, 0.04, -0.5 - (bag ? 0.7 : 0), 0.35)
      if (bag) plant(1, 0.15, 0.14, 0.05, -1.2, -0.4)
      else plant(1, 0.14, 0.36, -0.02, -0.3, -0.1, 0, 0.5)
      if (bag)
        for (let i = 0; i < 2; i++) {
          const side = arms[i][4]
          hand(
            i,
            side * (i ? 0.42 : 0.3),
            i ? 1.5 : 1.66,
            -0.055,
            side * (i ? 0.4 : -0.3),
            1,
            0,
            0,
            0,
            -1,
            0.25,
            side,
            -0.6,
            0.15,
          )
        }
      else {
        bend(0, 0.05, 0, 0.85, 0.5, -0.9)
        bend(1, -0.02, 0, 0.6, 0.9, -0.9)
        curl(0, 0.4)
        curl(1, 0.4)
      }
    },
  }
  const HOLD = { push: 0.52, throw: 0.5, shrug: 1.9, bow: 1.9, spike: 0.56, serve: 0.8 },
    EASE = {
      push: 0.07,
      throw: 0.06,
      catch: 0.12,
      bump: 0.1,
      set: 0.1,
      spike: 0.05,
      block: 0.1,
      serve: 0.1,
      lie: 0.5,
      pushups: 0.45,
      down: 0.4,
      sit: 0.45,
      bike: 0.3,
      scooter: 0.3,
      board: 0.3,
    }

  userData.walk = (speed, dt) => {
    // Which way they moved since last time, whoever moved them. Stand-ins that walk on the spot face forward.
    const dx = root.position.x - last.x,
      dz = root.position.z - last.z,
      d = Math.hypot(dx, dz)
    last.copy(root.position)
    time += dt
    since += dt
    // Someone out of view is not walked, and then only by a moment, but they get over it all the same.
    userData.startled = Math.max(0, userData.startled - Math.max(dt, userData.owed))
    showFace(dt)
    if (limp) {
      if (prop) prop.visible = false
      if (two) two.visible = false
      return
    }
    const k = 1 - Math.exp(-dt * 9)
    let wx = 0,
      wz = -1
    if (d > 0.002 && d < 1.2) {
      const c = Math.cos(root.rotation.y),
        s = Math.sin(root.rotation.y)
      wx = (dx * c - dz * s) / d
      wz = (dx * s + dz * c) / d
    }
    way.x += (wx - way.x) * k
    way.z += (wz - way.z) * k
    const len = Math.hypot(way.x, way.z)
    if (len > 0.3) {
      way.x /= len
      way.z /= len
    }
    speed = Number.isFinite(speed) ? clamp(speed, 0, 14) : 0
    pace += (Math.min(speed, 12) - pace) * k
    // Off the ground, and the give in the knees on landing.
    const up = userData.up || 0
    if (up > 0.02) {
      fall = dt ? (wasUp - up) / dt : 0
      air += (1 - air) * (1 - Math.exp(-dt * 14))
    } else {
      if (wasUp > 0.02) dipV = clamp(fall, 0, 5) * 0.5
      air *= Math.exp(-dt * 18)
      if (air < 0.004) air = 0
    }
    wasUp = up
    dipV += (-dip * 260 - dipV * 24) * dt
    dip = clamp(dip + dipV * dt, -0.02, 0.2)
    low =
      typeof userData.low === 'number'
        ? userData.low
        : low + ((userData.act === 'crouch' ? 1 : 0) - low) * (1 - Math.exp(-dt * 12))
    // A new pose, or one that has run its course.
    const want = POSE[userData.act] ? userData.act : ''
    if (want !== shown && !(want in HOLD && shown === `${want} done`)) {
      ease(Math.max(EASE[want] ?? 0.25, EASE[shown] ?? 0))
      shown = want
      since = 0
      led = -1
    }
    if (shown in HOLD && since > HOLD[shown]) shown = `${shown} done`
    sunk = (userData.first * 0.56 * low) / tall
    lift = userData.first * EYE * (1 / tall - 1) - sunk
    joints.all.position.set(0, 0, 0)
    joints.all.rotation.set(0, 0, 0)
    joints.chest.position.set(0, REST.chest.y - REST.hips.y, REST.chest.z)
    const w = stride(speed, dt)
    if (shown === 'bike') {
      crank = typeof userData.crank === 'number' ? userData.crank : (crank - speed * dt * RIG.bike.turn) % TAU
      userData.pedal = crank
    }
    POSE[shown]?.(w, dt, speed)
    grip(dt)
    if (mix < 1) {
      mix = Math.min(1, mix + dt / mixFor)
      const e = smooth(0, 1, mix)
      for (let i = 0; i < list.length; i++) list[i].quaternion.slerp(from[i], 1 - e)
      joints.hips.position.lerpVectors(fromHips, joints.hips.position, e)
      joints.all.position.lerpVectors(fromAll, joints.all.position, e)
    }
    if (shown === 'phone' && !prop) prop = phoneProp(joints.handR)
    if (prop) prop.visible = shown === 'phone'
    const sign = shown === 'pair' ? userData.pair?.sign : null
    if (sign === 2 && !two) two = twoFingers(joints.handR, colors.skin)
    if (two) two.visible = sign === 2
    if (shown === 'pair') folded = true
    else if (folded) {
      folded = false
      for (const i of [0, 1]) {
        arms[i][3].scale.set(1, 1, 1)
        thumb(i, 0)
      }
    }
  }
}
