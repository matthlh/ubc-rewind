// Basketball hoops: one by the E, and those on the courts, which fields.js places. A ball meets them in hoop-logic.js. Here
// they are drawn, the net moves, and a basket gets a few sparkles and a soft sound.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { aim, ARM, BOARD, bounce, BY_E, follow, hoopAt, NET, POLE, RIM, RING, shot, THICK, WIRE } from './hoop-logic.js'
import { clamp, lerp, TAU } from '../engine/maths.js'
import { box, build, painted, tube } from '../engine/shapes.js'
import { note, whoosh } from '../engine/sounds.js'

const SEE = 220, // metres
  STEEL = 0x8d9499,
  WHITE = 0xf1f1ec,
  ORANGE = 0xe2561b,
  SPARKS = 34,
  LASTS = 1.05 // seconds of sparkles

// Its middle is under the ring, on the ground, and it faces +z.
function frame() {
  const mid = (BOARD.near + BOARD.far) / 2,
    tall = BOARD.high - BOARD.low,
    y = (BOARD.high + BOARD.low) / 2,
    front = BOARD.near + 0.002,
    line = (w, h, x, at) => box(w, h, 0.004, x, at, front, ORANGE)
  const rim = painted(new THREE.TorusGeometry(RING, WIRE, 8, 40).rotateX(Math.PI / 2).translate(0, RIM, 0), ORANGE)
  return build(
    tube(THICK, THICK * 0.86, ARM + 0.08, 0, 0, -POLE, STEEL, 16),
    tube(0.17, 0.15, 0.05, 0, 0, -POLE, STEEL, 16),
    box(0.09, 0.1, POLE + BOARD.far, 0, ARM, (BOARD.far - POLE) / 2, STEEL),
    // Two more behind the board, where they don't show from the front.
    ...[-1, 1].map(s =>
      painted(
        new THREE.CylinderGeometry(0.02, 0.02, Math.hypot(POLE + BOARD.far, 0.5), 6)
          .rotateX(Math.PI / 2)
          .rotateY(s * Math.atan2(0.5, POLE + BOARD.far))
          .translate(s * 0.25, BOARD.low + 0.18, (BOARD.far - POLE) / 2),
        STEEL,
      ),
    ),
    box(BOARD.half * 2, tall, BOARD.near - BOARD.far, 0, y, mid, WHITE),
    // The edge, and the square to aim at.
    ...[-1, 1].map(s => box(0.05, tall + 0.03, 0.062, s * BOARD.half, y, mid, 0x2b3034)),
    ...[BOARD.low, BOARD.high].map(v => box(BOARD.half * 2, 0.04, 0.062, 0, v, mid, 0x2b3034)),
    ...[-1, 1].map(s => line(0.05, 0.45, s * 0.28, RIM + 0.27)),
    ...[0.045, 0.495].map(v => line(0.61, 0.05, 0, RIM + v)),
    // What holds the ring on.
    box(0.16, 0.03, BOARD.near * -1 - RING, 0, RIM - 0.02, (BOARD.near - RING) / 2, ORANGE),
    box(0.18, 0.14, 0.03, 0, RIM - 0.06, BOARD.near + 0.012, ORANGE),
    rim,
  ).geometry
}
// Twelve loops on the ring, and rows of diamonds below, each row a little narrower. The top is at the origin.
function strings() {
  const across = 12,
    rows = 5,
    parts = [],
    up = new THREE.Vector3(0, 1, 0),
    wide = [RING - 0.005, 0.195, 0.168, 0.15, 0.14, 0.142],
    at = (i, k) => {
      const a = ((i + (k % 2) / 2) / across) * TAU
      return new THREE.Vector3(Math.sin(a) * wide[k], (-k / rows) * NET - (k ? 0 : WIRE), Math.cos(a) * wide[k])
    }
  for (let k = 0; k < rows; k++)
    for (let i = 0; i < across; i++)
      for (const side of [0, 1]) {
        const a = at(i, k),
          b = at(i + (k % 2 ? side : side - 1), k + 1),
          g = new THREE.CylinderGeometry(0.0042, 0.0042, a.distanceTo(b), 4, 1, true)
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize()))
        parts.push(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2))
      }
  return mergeGeometries(parts)
}
// White string that sways, and swells where a ball is. uSway: how far the bottom is off to the side, and up in y.
// uBall: how far down the ball is, and how much the net is pushed out there.
function string() {
  const own = { uSway: { value: new THREE.Vector3() }, uBall: { value: new THREE.Vector2(9, 0) } },
    m = new THREE.MeshStandardMaterial({ color: 0xf6f4ec, roughness: 0.9 })
  m.userData = own
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, own)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSway; uniform vec2 uBall;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float down = clamp(-position.y / ${NET.toFixed(3)}, 0., 1.), off = (-position.y - uBall.x) / .1;
        transformed.xz *= 1. + uBall.y * exp(-off * off) * down;
        transformed.xz += uSway.xz * down * down;
        transformed.y += uSway.y * down * down;`,
      )
  }
  m.customProgramCacheKey = () => 'hoop-net'
  return m
}
function star() {
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }),
    ctx = c.getContext('2d'),
    glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 30)
  glow.addColorStop(0, '#fff')
  glow.addColorStop(0.25, '#fffc')
  glow.addColorStop(1, '#fff0')
  ctx.fillStyle = glow
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 8 : 31,
      a = (i * Math.PI) / 4
    ctx.lineTo(32 + Math.sin(a) * r, 32 + Math.cos(a) * r)
  }
  ctx.fill()
  return new THREE.CanvasTexture(c)
}

export default function make(game) {
  if (game.id !== 'ubcv') return {}
  const { scene, land, walls, me, calm } = game,
    sites = [[BY_E.x, BY_E.z, BY_E.turn], ...game.courts],
    hoops = sites.map(([x, z, turn]) => {
      const foot = [x - Math.sin(turn) * POLE, z - Math.cos(turn) * POLE]
      walls.block(...foot, THICK)
      return { ...hoopAt(x, z, turn, land.at(...foot)), group: null, sway: [0, 0, 0], pace: [0, 0, 0], wild: 0 }
    })
  let made = null
  function raise(h) {
    made ??= { frame: frame(), strings: strings(), look: build(box(1, 1, 1, 0, 0, 0, WHITE)).material }
    h.group = new THREE.Group()
    h.group.position.set(h.x, h.y, h.z)
    h.group.rotation.y = h.turn
    const stand = new THREE.Mesh(made.frame, made.look)
    stand.castShadow = stand.receiveShadow = true
    h.net = new THREE.Mesh(made.strings, string())
    h.net.position.y = RIM
    h.group.add(stand, h.net)
    scene.add(h.group)
  }

  /* ---------- Sparkles ---------- */
  const spot = new Float32Array(SPARKS * 3),
    tint = new Float32Array(SPARKS * 3),
    from = Array.from({ length: SPARKS }, () => ({ v: [0, 0, 0], at: [0, 0, 0] })),
    cloud = new THREE.BufferGeometry()
  cloud.setAttribute('position', new THREE.BufferAttribute(spot, 3))
  cloud.setAttribute('color', new THREE.BufferAttribute(tint, 3))
  const sparks = new THREE.Points(
    cloud,
    new THREE.PointsMaterial({
      ...{ size: 0.26, map: star(), vertexColors: true, transparent: true, depthWrite: false, fog: false },
      ...{ blending: THREE.AdditiveBlending, toneMapped: false },
    }),
  )
  sparks.frustumCulled = false
  sparks.visible = false
  scene.add(sparks)
  let shine = LASTS
  const colours = [0xffd76a, 0xfff3c4, 0xffffff, 0xffa94d].map(c => new THREE.Color(c))
  function sparkle(h) {
    for (const [i, s] of from.entries()) {
      const a = (i / SPARKS) * TAU + Math.random() * 0.2,
        out = calm ? 0.1 + 0.22 * Math.random() : 0,
        fast = 0.55 + Math.random() * 1.1
      s.at = [Math.sin(a) * (RING + out), RIM + (calm ? (Math.random() - 0.4) * 0.35 : 0), Math.cos(a) * (RING + out)]
      s.v = calm ? [0, 0, 0] : [Math.sin(a) * fast, 0.9 + Math.random() * 1.9, Math.cos(a) * fast]
      const c = colours[i % colours.length]
      tint.set([c.r, c.g, c.b], i * 3)
    }
    cloud.attributes.color.needsUpdate = true
    sparks.position.set(h.x, h.y, h.z)
    shine = 0
  }
  function glitter(dt) {
    if ((sparks.visible = shine < (calm ? 0.6 : LASTS))) {
      shine += dt
      for (const [i, s] of from.entries())
        for (let k = 0; k < 3; k++)
          spot[i * 3 + k] = s.at[k] + s.v[k] * shine - (k === 1 && !calm ? 2.3 * shine ** 2 : 0)
      cloud.attributes.position.needsUpdate = true
      sparks.material.opacity = calm ? 1 - shine / 0.6 : 1 - (shine / LASTS) ** 2
    }
  }

  /* ---------- What a ball does ---------- */
  const near = h => clamp(1 - Math.hypot(h.x - me.pos.x, h.z - me.pos.z) / 45)
  function basket(h, by) {
    if (by === 'me') game.award?.('basket')
    const loud = near(h)
    sparkle(h)
    if (loud <= 0) return
    whoosh(0.28, 3200, 0.07 * loud)
    note(660, 662, 0.32, { type: 'triangle', loud: 0.045 * loud, wait: 0.06 })
    note(990, 992, 0.5, { type: 'triangle', loud: 0.04 * loud, wait: 0.17 })
  }
  let rang = 0
  game.hoops = {
    list: hoops,
    aim: (from, v, power) => aim(hoops, from, v, power, me.pitch),
    // Whether you are lined up, so the meter can show where to let go.
    shot: () => shot(hoops, me.pos, me.yaw, me.pitch),
    block(p, r) {
      for (const h of hoops) {
        const fast = Math.hypot(p.vx ?? 0, p.vy ?? 0, p.vz ?? 0),
          out = bounce(h, p, r)
        if (!out) continue
        const loud = Math.min(0.09, fast * 0.012) * near(h),
          now = performance.now()
        if (p.hoop === 'ring' && loud > 0.004 && now - rang > 70) {
          rang = now
          note(410, 396, 0.22, { type: 'triangle', loud })
          note(1130, 1100, 0.12, { loud: loud * 0.4 })
        }
        return out
      }
      return null
    },
    follow(f) {
      for (const h of hoops) {
        const got = follow(h, f),
          held = f.inNet === h
        if (held) {
          h.ball = h.y + RIM - f.y
          h.pace[0] += f.vx * 0.05
          h.pace[2] += f.vz * 0.05
          h.wild = 1
        }
        if (got === 'basket') basket(h, f.by)
        else if (got === 'net') {
          h.pace[0] += f.vx * 0.12
          h.pace[2] += f.vz * 0.12
          h.pace[1] += Math.max(0, f.vy) * 0.1
        }
        if (h.held && !held) h.pace[1] += 2.6 // the bottom flicks up as the ball leaves
        h.held = held
      }
    },
  }

  /* ---------- Every frame ---------- */
  function swing(h, dt) {
    const { sway, pace } = h,
      moving = h.held || Math.abs(sway[1]) + Math.hypot(sway[0], sway[2]) + Math.hypot(...pace) > 0.002
    if (!moving && !h.wild) return
    for (let left = Math.min(dt, 0.05); left > 0; left -= 0.01)
      for (let k = 0; k < 3; k++) {
        const s = Math.min(left, 0.01)
        pace[k] += (-sway[k] * 190 - pace[k] * (k === 1 ? 13 : 7)) * s
        sway[k] = clamp(sway[k] + pace[k] * s, -0.2, 0.2)
      }
    h.wild = h.held ? 1 : Math.max(0, h.wild - dt * 9)
    const { uSway, uBall } = h.net.material.userData,
      k = calm ? 0.35 : 1,
      cos = Math.cos(h.turn),
      sin = Math.sin(h.turn)
    uSway.value.set((sway[0] * cos - sway[2] * sin) * k, sway[1] * k, (sway[0] * sin + sway[2] * cos) * k)
    uBall.value.set(h.ball ?? 9, lerp(0, 0.28, h.wild))
  }
  return {
    update(dt) {
      for (const h of hoops) {
        const seen = Math.hypot(h.x - me.pos.x, h.z - me.pos.z) < SEE
        if (seen && !h.group) raise(h)
        if (!h.group) continue
        h.group.visible = seen
        if (seen) swing(h, dt)
      }
      glitter(dt)
    },
    fresh() {
      shine = LASTS
    },
  }
}
