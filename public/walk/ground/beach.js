// Wreck Beach: the stairs down the cliff, driftwood and boulders. The two searchlight towers are in landmarks-data.js.
// The shapes come from ubcv.beach.json (scripts/build-beach.mjs). The sand itself is painted in land.js.
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { onMap } from './edge-logic.js'
import { NOISE } from '../buildings/facade.js'
import { MATTE } from './grass.js'
import { fixed, still } from '../engine/herd.js'
import { LANDMARKS } from '../art/landmarks-data.js'

// The same numbers every time, so everyone finds the same logs in the same places.
const dice = seed => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const plain = g => {
  const out = g.index ? g.toNonIndexed() : g
  out.deleteAttribute('uv')
  return out
}
const paint = (g, r, gr = r, b = r) => {
  const c = new Float32Array(g.attributes.position.count * 3)
  for (let i = 0; i < c.length; i += 3) c.set([r, gr, b], i)
  g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  return g
}
// A box as numbers: size, middle, turn, colour and tilt. There are thousands on the stairs, so they are written straight
// into one shape. Making each one on its own first held up the start of the game.
const box = (w, h, d, x, y, z, turn, r, g = r, b = r) => [w, h, d, x, y, z, turn, r, g, b, 0]
function boxes(list) {
  const one = new THREE.BoxGeometry().toNonIndexed(),
    [P, N] = [one.attributes.position.array, one.attributes.normal.array],
    n = P.length / 3,
    [position, normal, color] = [0, 1, 2].map(() => new Float32Array(list.length * n * 3))
  let at = 0
  for (const [w, h, d, x, y, z, turn, r, g, b, tilt] of list) {
    const [c, s, e, f] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)]
    const put = (out, X, Y, Z, x, y, z) => {
      const along = X * e - Y * f
      out[at] = along * c + Z * s + x
      out[at + 1] = X * f + Y * e + y
      out[at + 2] = Z * c - along * s + z
    }
    for (let i = 0; i < n * 3; i += 3, at += 3) {
      put(position, P[i] * w, P[i + 1] * h, P[i + 2] * d, x, y, z)
      put(normal, N[i], N[i + 1], N[i + 2], 0, 0, 0)
      color[at] = r
      color[at + 1] = g
      color[at + 2] = b
    }
  }
  const out = new THREE.BufferGeometry()
  for (const [name, a] of Object.entries({ position, normal, color }))
    out.setAttribute(name, new THREE.BufferAttribute(a, 3))
  return out
}

// Weathered wood and concrete: streaks and stains from where each point is, so no picture has to be downloaded.
function weathered(rough, body) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough })
  // Without this, three.js takes all of these for the same material.
  m.customProgramCacheKey = () => body
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vIn;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vIn = position; vec4 spot = vec4(position, 1.);
        #ifdef USE_INSTANCING
        spot = instanceMatrix * spot;
        #endif
        vAt = (modelMatrix * spot).xyz;`,
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vAt; varying vec3 vIn;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${body}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${MATTE}`)
  }
  return m
}
const WOOD = 'diffuseColor.rgb *= .78 + .3 * vnoise(vAt.xz * vec2(9., 9.) + vAt.y * 4.) + .14 * vnoise(vAt.xz * 1.3);'
// Grain runs along the log, which is its own x.
const LOG = `float grain = vnoise(vec2(vIn.x * 5., atan(vIn.z, vIn.y) * 9.)) * .6 + vnoise(vec2(vIn.x * 23., atan(vIn.z, vIn.y) * 26.)) * .4;
  float cap = smoothstep(.485, .495, abs(vIn.x)), across = length(vIn.yz); grain = mix(grain, .35 + .3 * sin(across * 42. + vnoise(vIn.yz * 3.) * 4.) + .3 * across, cap);
  diffuseColor.rgb *= .6 + .62 * grain; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.55, .58, .5), smoothstep(1.5, .9, vAt.y));`
const STONE = `float speck = vnoise(vAt.xy * 9.) * .5 + vnoise(vAt.zy * 9. + 5.) * .5, patch_ = vnoise(vAt.xy * 1.9) * .5 + vnoise(vAt.zy * 1.9 + 3.) * .5;
  diffuseColor.rgb *= .55 + .6 * patch_ + .35 * speck;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05, .055, .035), smoothstep(1.55, 1., vAt.y + .3 * vnoise(vAt.xz * 3.)) * .75);`
export function dressBeach({ scene, herds, land, walls }) {
  const { trails, toilets, boards, logs, rocks } = land.beach
  const wood = weathered(0.9, WOOD)
  const add = (list, material) => {
    const g = boxes(list)
    g.computeBoundingSphere()
    const m = new THREE.Mesh(g, material)
    m.castShadow = m.receiveShadow = true
    scene.add(still(fixed(m)))
    return m
  }
  for (const t of trails) add(stairs(t, land, walls), wood)

  /* ---- toilets at both ends of the trails, and the board at the top of Trail 6 ---- */
  const small = []
  for (const [x, z] of toilets) {
    const y = land.at(x, z)
    if (land.deck(x, z)) continue
    small.push(
      box(1.7, 2.5, 1.7, x, y + 1.1, z, 0.4, 0.1, 0.085, 0.06),
      box(2.2, 0.12, 2.3, x, y + 2.42, z, 0.4, 0.05, 0.055, 0.05),
      box(0.8, 1.95, 0.05, x + Math.sin(0.4) * 0.86, y + 1.02, z + Math.cos(0.4) * 0.86, 0.4, 0.06, 0.05, 0.036),
    )
    walls.block(x, z, 1.05)
  }
  for (const [x, z] of boards) {
    const y = land.at(x, z)
    for (const d of [-0.8, 0.8]) small.push(box(0.12, 2.1, 0.12, x + d, y + 1, z, 0, 0.17, 0.14, 0.1))
    small.push(
      box(1.7, 1, 0.07, x, y + 1.5, z, 0, 0.22, 0.24, 0.2),
      box(1.9, 0.08, 0.5, x, y + 2.1, z, 0, 0.15, 0.13, 0.1),
    )
    for (const d of [-0.8, 0, 0.8]) walls.block(x + d, z, 0.12)
  }
  if (small.length) add(small, wood)

  /* ---- driftwood and boulders ---- */
  const { trunks, stones } = scatter({ land, logs, rocks, toilets })
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    q2 = new THREE.Quaternion(),
    at = new THREE.Vector3(),
    size = new THREE.Vector3(),
    colour = new THREE.Color()
  const herd = (list, near, far, material, place, until) => {
    if (!list.length) return
    const h = herds.add({
      room: list.length,
      extras: { instanceColor: 3 },
      levels: [
        { until: 55, parts: [{ geometry: near, material }] },
        { until, parts: [{ geometry: far, material }] },
      ],
    })
    list.forEach((o, i) => {
      const r = place(o)
      m.compose(at, q, size)
      h.set(i, m, at.x, at.y, at.z, r)
      colour.toArray(h.data.instanceColor.from, i * 3)
    })
    h.changed(list.length)
  }
  const lay = ({ x, z, turn, long, r, tone }) => {
    const dx = (Math.cos(turn) * long) / 2,
      dz = (Math.sin(turn) * long) / 2,
      a = land.at(x + dx, z + dz),
      b = land.at(x - dx, z - dz)
    at.set(x, (a + b) / 2 + r * 0.55, z)
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -turn)
    q.multiply(q2.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(a - b, long)))
    size.set(long, r, r)
    colour.setRGB(0.2 * tone, 0.176 * tone, 0.146 * tone)
    return long / 2 + r * 2
  }
  const shade = weathered(0.92, LOG)
  herd(
    trunks.filter(t => !t.root),
    log(9, 7),
    log(5, 1),
    shade,
    lay,
    420,
  )
  herd(
    trunks.filter(t => t.root),
    log(9, 7, true),
    log(5, 1, true),
    shade,
    lay,
    420,
  )
  herd(
    stones,
    stone(1),
    stone(0),
    weathered(0.88, STONE),
    ({ x, z, r, high, turn, tone }) => {
      at.set(x, land.at(x, z) + high * 0.22, z)
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn)
      size.set(r * 1.15, high * 0.75, r * 0.9)
      colour.setRGB(0.135 * tone, 0.132 * tone, 0.124 * tone)
      return r * 1.5
    },
    260,
  )
  for (const { x, z, turn, long, r } of trunks) {
    for (let d = -long / 2; d <= long / 2; d += 0.55) {
      const [px, pz] = [x + Math.cos(turn) * d, z + Math.sin(turn) * d]
      walls.block(px, pz, r * 0.75, land.at(px, pz) + r * 1.7)
    }
    walls.tops.add({ x, z, turn: -turn, wide: long / 2, long: r, high: r * 1.7 })
  }
  for (const { x, z, r } of stones) if (r > 0.35) walls.block(x, z, r * 0.8)
}

// Where everything lies. What the scan saw comes first. The rest is a guess from descriptions: logs along the high tide line
// everywhere, and boulders in the north where the cliff has come down. Nothing blocks a trail or the way along the beach.
const towers = LANDMARKS.filter(p => p.model === 'searchlight')
export function scatter({ land, logs, rocks, toilets }) {
  const roll = dice(20260311),
    trunks = [],
    stones = [],
    ends = land.beach.trails.map(t => t.line.at(-1))
  const free = (x, z, r) =>
    onMap(x, z) &&
    !ends.some(p => Math.hypot(p.x - x, p.z - z) < 7 + r) &&
    !land.deck(x, z) &&
    !towers.some(t => Math.hypot(t.x - x, t.z - z) < 5.5 + r) &&
    !toilets.some(([a, b]) => Math.hypot(a - x, b - z) < 3 + r)
  const trunk = (x, z, turn, long, r) => {
    if (free(x, z, long / 2))
      trunks.push({ x, z, turn, long, r, tone: 0.75 + roll() * 0.5, root: long > 4 && roll() < 0.2 })
  }
  for (const [x, z, turn, long, high] of logs) trunk(x, z, turn, long, Math.max(0.2, Math.min(0.55, high * 0.55)))
  for (const [x, z, r, high] of rocks)
    if (free(x, z, r)) stones.push({ x, z, r, high, turn: roll() * 6.3, tone: 0.8 + roll() * 0.4 })
  // Walk down the coast. On each line across it, find the sand between the water and the foot of the cliff.
  for (let z = -1000; z < 1615; z += 3.1) {
    let foot = null
    const wet = shore(land, z)
    if (wet === null) continue
    for (let x = wet; x < wet + 90; x += 1)
      if (land.bare(x, z) > 3.4) {
        foot = x
        break
      }
    if (foot === null) continue
    const width = foot - wet,
      // The coast's own direction here.
      along = Math.atan2(8, (shore(land, z + 4) ?? wet) - (shore(land, z - 4) ?? wet)),
      north = z < -330
    if (roll() < (north ? 0.4 : 0.62)) {
      const back = width < 9 ? 0.6 + roll() * 0.9 : 1 + roll() * Math.min(9, width * 0.3),
        long = 3 + roll() ** 2 * 11
      trunk(
        foot - back,
        z + roll() * 2,
        along + (roll() - 0.5) * (width < 9 ? 0.25 : 0.9),
        long,
        0.17 + roll() * 0.1 + long * 0.018,
      )
    }
    for (let i = 0; i < (north ? 3 : roll() < 0.25 ? 1 : 0); i++) {
      const r = 0.14 + roll() ** 3 * 0.85,
        // Big ones stay by the cliff or the water, so there is always a way through between them.
        x = r > 0.35 ? (roll() < 0.5 ? foot - roll() * 0.8 : wet + roll() * width * 0.25 - 1.5) : wet + roll() * width
      if (free(x, z, r))
        stones.push({
          x,
          z: z + roll() * 3,
          r,
          high: r * (0.8 + roll() * 0.7),
          turn: roll() * 6.3,
          tone: 0.7 + roll() * 0.6,
        })
    }
  }
  return { trunks, stones }
}
// Where the water meets the sand, looking west to east along one line.
function shore(land, z) {
  for (let x = z < -650 ? -760 : -960; x < 170; x += 2)
    if (land.bare(x, z) > 0.75 && land.bare(x + 14, z) > 0.75 && !(z > 560 && x < -520)) return x
  return null
}

/* ---------- Shapes ---------- */
// Wooden treads between timber sides, or packed earth held by timbers, with a rail on both sides.
function stairs({ line, wide }, land, walls) {
  const out = [],
    half = wide / 2
  let from = 0
  while (from < line.length - 1) {
    const kind = line[from + 1].kind
    let to = from + 1
    while (to < line.length - 1 && line[to + 1].kind === kind) to++
    if (kind !== 'path') flight(line.slice(from, to + 1), kind)
    from = to
  }
  function flight(l, kind) {
    const far = [0]
    for (let i = 1; i < l.length; i++) far.push(far[i - 1] + Math.hypot(l[i].x - l[i - 1].x, l[i].z - l[i - 1].z))
    const total = far.at(-1)
    let i = 0
    const spot = d => {
      while (i > 0 && far[i] > d) i--
      while (i < l.length - 2 && far[i + 1] < d) i++
      const a = l[i],
        b = l[i + 1],
        t = (d - far[i]) / (far[i + 1] - far[i] || 1)
      // The direction of the line through its neighbours, so corners fan out instead of gaping.
      const p = l[Math.max(0, i - 1)],
        n = l[Math.min(l.length - 1, i + 2)]
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
        turn: Math.atan2(-(n.z - p.z), n.x - p.x),
      }
    }
    // One step every 16 cm of climb, but never more than half a metre deep without an edge to see.
    for (let d = 0; d < total - 0.05;) {
      const p = spot(d),
        drop = Math.abs(spot(Math.min(total, d + 0.5)).y - p.y) / 0.5,
        deep = Math.max(0.26, Math.min(1.4, 0.16 / Math.max(0.05, drop))),
        c = spot(Math.min(total, d + deep / 2)),
        shade = 0.86 + ((Math.floor(d * 7) * 37) % 20) / 70
      if (kind === 'wood')
        out.push(
          box(deep + 0.03, 0.07, wide - 0.12, c.x, c.y - 0.02, c.z, c.turn, 0.125 * shade, 0.1 * shade, 0.073 * shade),
        )
      else {
        out.push(
          box(deep + 0.02, 0.3, wide - 0.1, c.x, c.y - 0.16, c.z, c.turn, 0.095 * shade, 0.075 * shade, 0.052 * shade),
        )
        const e = spot(Math.min(total, d + deep))
        out.push(box(0.14, 0.2, wide, e.x, c.y - 0.1, e.z, e.turn, 0.075 * shade, 0.057 * shade, 0.04 * shade))
      }
      d += deep
    }
    // Rails and, for the wooden stairs, the boards that carry the treads.
    const sides = [-1, 1]
    let last = null
    for (let k = 0, n = Math.max(1, Math.round(total / 1.7)); k <= n; k++) {
      const p = spot((total * k) / n),
        here = sides.map(s => ({ x: p.x + Math.sin(p.turn) * s * half, y: p.y, z: p.z + Math.cos(p.turn) * s * half }))
      // In a tight bend the inside rail would cut across the path, so it stops short there.
      for (const h of here) h.cut = land.deck(h.x, h.z)?.d < -0.3
      for (const h of here) if (!h.cut) out.push(box(0.1, 1.5, 0.1, h.x, h.y + 0.26, h.z, p.turn, 0.105, 0.083, 0.06))
      if (last)
        here.forEach((h, s) => {
          if (h.cut || last[s].cut) return
          for (const [up, thick, tall] of [[0.98, 0.09, 0.09], [0.52, 0.05, 0.1], ...(kind === 'wood' ? [[-0.12, 0.07, 0.26]] : [])]) out.push(beam(last[s], h, up, thick, tall)) // prettier-ignore
        })
      last = here
    }
    // What you feel of the rails. The ends stay open.
    for (let d = 0.6; d < total - 0.6; d += 0.33) {
      const p = spot(d)
      for (const s of sides) {
        const x = p.x + Math.sin(p.turn) * s * half,
          z = p.z + Math.cos(p.turn) * s * half
        if (!(land.deck(x, z)?.d < -0.12)) walls.block(x, z, 0.05)
      }
    }
  }
  return out.length ? out : [box(0.01, 0.01, 0.01, line[0].x, line[0].y - 1, line[0].z, 0, 0.2)]
}
function beam(a, b, up, thick, tall) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z,
    flat = Math.hypot(dx, dz),
    middle = [(a.x + b.x) / 2, (a.y + b.y) / 2 + up, (a.z + b.z) / 2]
  return [
    Math.hypot(flat, dy) + 0.04,
    tall,
    thick,
    ...middle,
    Math.atan2(-dz, dx),
    0.115,
    0.092,
    0.067,
    Math.atan2(dy, flat),
  ]
}
// One unit long and one unit in radius, along x, thinner at one end. A root end flares out into stubs.
function log(round, cuts, root) {
  const g = new THREE.CylinderGeometry(0.72, 1, 1, round, cuts).rotateZ(Math.PI / 2),
    p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      a = Math.atan2(p.getZ(i), p.getY(i)),
      wave = cuts > 1 ? 1 + 0.09 * Math.sin(a * 3 + x * 9) + 0.05 * Math.sin(a * 5 - x * 17) : 1
    p.setY(i, p.getY(i) * wave + (cuts > 1 ? Math.sin(x * 5) * 0.16 : 0))
    p.setZ(i, p.getZ(i) * wave)
  }
  g.computeVertexNormals()
  const parts = [paint(plain(g), 1)]
  if (root)
    for (let k = 0; k < (cuts > 1 ? 9 : 5); k++) {
      const a = k * 2.4,
        long = 1.5 + ((k * 7) % 5) * 0.28
      parts.push(
        paint(
          plain(
            new THREE.CylinderGeometry(0.12, 0.42, long, cuts > 1 ? 5 : 3, 1)
              .translate(0, long / 2 + 0.3, 0)
              .rotateX(a)
              // Logs are stretched along x to their length, so the lean toward the end stays small.
              .applyMatrix4(new THREE.Matrix4().makeScale(0.12, 1, 1))
              .translate(-0.49, 0, 0),
          ),
          0.8,
        ),
      )
    }
  return mergeGeometries(parts)
}
function stone(detail) {
  const ball = new THREE.IcosahedronGeometry(1, detail)
  ball.deleteAttribute('uv')
  ball.deleteAttribute('normal')
  const g = mergeVertices(ball),
    p = g.attributes.position,
    v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const k = 0.86 + 0.16 * Math.sin(v.x * 3.1 + v.y * 1.7) + 0.12 * Math.sin(v.z * 4.3 - v.y * 2.9)
    p.setXYZ(i, v.x * k, v.y * k, v.z * k)
  }
  g.computeVertexNormals()
  return paint(plain(g), 1)
}
