// The things people meet up at: sculptures, poles, cairns, fountains, bells and gates, plus skybridges, shelters and masts.
// What stands where, who made it and where that comes from is in landmarks-data.js. The shapes are in landmarks-models.js,
// landmarks-art.js and landmarks-poles.js. Everything here is simplified: go and see the real ones.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { breathe, tired } from '../engine/breathe.js'
import { TAU, rand, C, box, tube } from './landmarks-kit.js'
import { MODELS } from './landmarks-models.js'
import { ART } from './landmarks-art.js'
import { POLES } from './landmarks-poles.js'
import { LANDMARKS } from './landmarks-data.js'
import { rimAt } from './plaza-logic.js'

const SHAPES = { ...MODELS, ...ART, ...POLES }
export const PLACES = LANDMARKS.filter(p => p.model).map(p => ({ ...p, model: SHAPES[p.model], kind: p.model }))

// Every shape on campus is merged into one mesh per look, so all of this costs a handful of draw calls.
const LOOK = {
  matte: { roughness: 0.85 },
  metal: { roughness: 0.42, metalness: 0.55 },
  glass: {
    roughness: 0.08,
    metalness: 0.3,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  },
}

export async function raiseLandmarks({ scene, land, walls, extras, uniforms, phone }) {
  const heaps = { matte: [], metal: [], glass: [] }
  // Shapes come in world metres.
  const add = (look, g, colour) => {
    const p = g.index ? g.toNonIndexed() : g
    p.deleteAttribute('uv')
    const c = new Float32Array(p.attributes.position.count * 3)
    for (let i = 0; i < c.length; i += 3) c.set(colour, i)
    p.setAttribute('color', new THREE.BufferAttribute(c, 3))
    heaps[look].push(p)
  }
  const lowest = (x, z, r) =>
    Math.min(land.at(x, z), land.at(x + r, z), land.at(x - r, z), land.at(x, z + r), land.at(x, z - r))
  const site = { scene, land, walls, extras, uniforms, phone, add, lowest }
  for (const p of PLACES) {
    if (tired()) await breathe()
    place(site, p)
  }
  for (const make of [bridges, roofs, masts, fountains]) {
    if (tired()) await breathe()
    make(site)
  }
  shadow(scene, land)
  const names = LANDMARKS.filter(p => p.name)
  return {
    solid: await merge(scene, heaps),
    // The one you are standing at. A work with a small circle inside a bigger one wins there.
    near(x, z) {
      let best = null,
        least = Infinity
      for (const p of names) {
        const reach = p.near ?? 9,
          d = Math.hypot(p.x - x, p.z - z)
        if (d < reach && d + reach < least) {
          least = d + reach
          best = p
        }
      }
      return best
    },
  }
}

// One mesh for each look. Returns the ones that are not glass.
async function merge(scene, heaps) {
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }),
    solid = []
  for (const [look, list] of Object.entries(heaps)) {
    if (tired()) await breathe()
    const glass = look === 'glass',
      paint = worn(new THREE.MeshStandardMaterial({ vertexColors: true, ...LOOK[look] }), glass),
      m = new THREE.Mesh(mergeGeometries(list), paint)
    m.name = `landmarks ${look}`
    m.receiveShadow = true
    m.castShadow = !glass
    scene.add(m)
    if (glass) continue
    m.customDepthMaterial = depth
    solid.push(m)
  }
  return solid
}

// Puts one landmark on the ground and keeps people from walking through it.
function place({ land, walls, add, lowest }, p) {
  const y = p.kind === 'carriage' ? land.at(p.x, p.z) : lowest(p.x, p.z, 0.6) - 0.03,
    m = new THREE.Matrix4().makeRotationY(p.turn).setPosition(p.x, y, p.z)
  for (const [colour, g, shiny] of p.model()) add(shiny ? 'metal' : 'matte', g.applyMatrix4(m), colour)
  if (p.solid) walls.block(p.x, p.z, p.solid)
  for (const [x, z, r] of p.feet ?? []) {
    const v = new THREE.Vector3(x, 0, z).applyMatrix4(m)
    walls.block(v.x, v.z, r)
  }
  if (p.kind === 'carriage') {
    // The glass room the carriage stands in.
    for (const [w, d, x, z] of [
      [11.4, 0.04, 0, 3.5],
      [11.4, 0.04, 0, -3.5],
      [0.04, 7, 5.7, 0],
      [0.04, 7, -5.7, 0],
    ])
      add('glass', box(w, 3.4, d, x, 0.16, z).applyMatrix4(m), [0.5, 0.6, 0.6])
    add('matte', box(12, 0.28, 7.6, 0, 3.56).applyMatrix4(m), C.concrete)
  }
}

// A flat shape, as [x, z, x, z, …], pulled up from one height to another.
function upright({ add }, flat, low, high, heap, colour) {
  const ring = []
  for (let i = 0; i < flat.length; i += 2) ring.push(new THREE.Vector2(flat[i], -flat[i + 1]))
  add(
    heap,
    new THREE.ExtrudeGeometry(new THREE.Shape(ring), { depth: high - low, bevelEnabled: false })
      .rotateX(-Math.PI / 2)
      .translate(0, low, 0),
    colour,
  )
}

// Bridges between buildings: a floor, a roof and glass between them.
function bridges(site) {
  const bigger = (flat, k) => {
    let x = 0,
      z = 0
    const n = flat.length / 2
    for (let i = 0; i < n; i++) {
      x += flat[i * 2] / n
      z += flat[i * 2 + 1] / n
    }
    return flat.map((v, i) => (i % 2 ? z + (v - z) * k : x + (v - x) * k))
  }
  for (const [low, high, flat] of site.extras?.bridges ?? []) {
    upright(site, flat, low, low + 0.45, 'matte', C.paint)
    upright(site, flat, high - 0.4, high, 'matte', C.paint)
    upright(site, bigger(flat, 0.985), low + 0.45, high - 0.4, 'glass', [0.16, 0.2, 0.22])
  }
}

// Bus shelters, canopies and solar roofs, on posts.
function roofs(site) {
  const { land, walls, extras, add } = site
  for (const [top, post, solar, flat] of extras?.roofs ?? []) {
    upright(site, flat, top - 0.22, top, 'matte', solar ? [0.02, 0.03, 0.07] : C.paint)
    const pts = []
    for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]])
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length,
      cz = pts.reduce((s, p) => s + p[1], 0) / pts.length,
      put = new Set()
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length],
        n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7))
      for (let k = 0; k < n; k++) {
        let x = a[0] + ((b[0] - a[0]) * k) / n,
          z = a[1] + ((b[1] - a[1]) * k) / n
        const d = Math.hypot(cx - x, cz - z) || 1
        x += ((cx - x) / d) * 0.5
        z += ((cz - z) / d) * 0.5
        const key = `${Math.round(x / 3)},${Math.round(z / 3)}`
        if (put.has(key)) continue
        put.add(key)
        const foot = solar ? top - post : land.at(x, z)
        if (top - foot < 0.5) continue
        add('metal', tube(0.09, 0.09, top - 0.2 - foot, x, foot, z, 8), C.steel)
        if (!solar) walls.block(x, z, 0.15)
      }
    })
  }
}

// Floodlights and radio masts.
function masts({ scene, land, walls, extras, add }) {
  const lamps = []
  for (const [x, z, h, kind, lift, facing] of extras?.masts ?? []) {
    const y = land.at(x, z) + lift,
      m = new THREE.Matrix4().makeRotationY(facing).setPosition(x, y, z),
      put = (g, c, heap = 'metal') => add(heap, g.applyMatrix4(m), c)
    if (kind) {
      put(tube(0.09, 0.26, h, 0, 0, 0, 8), C.steel)
      for (const k of [0.72, 0.86])
        if (h > 10)
          for (let i = 0; i < 3; i++)
            put(box(0.28, 1.6, 0.16, Math.sin(i * 2.09) * 0.75, h * k, Math.cos(i * 2.09) * 0.75), C.paint)
    } else {
      put(tube(0.1, 0.19, h, 0, 0, 0, 8), C.steel)
      put(box(2.6, 0.1, 0.1, 0, h - 0.3, 0), C.steel)
      for (const u of [-1.05, -0.35, 0.35, 1.05]) {
        put(box(0.5, 0.42, 0.3, u, h - 0.25, 0.12), C.dark)
        lamps.push(
          new THREE.PlaneGeometry(0.42, 0.34)
            .rotateX(0.35)
            .translate(u, h - 0.06, 0.29)
            .applyMatrix4(m),
        )
      }
    }
    if (!lift) walls.block(x, z, 0.3)
  }
  if (lamps.length)
    scene.add(
      new THREE.Mesh(
        mergeGeometries(lamps),
        new THREE.MeshStandardMaterial({ color: 0xe8eef0, roughness: 0.2, metalness: 0.4 }),
      ),
    )
}

// Basins, and jets of drops that the graphics card moves by itself.
function fountains({ scene, walls, extras, uniforms, phone, add, lowest }) {
  const drops = []
  for (const [x, z, r, pool] of extras?.fountains ?? []) {
    if (rimAt(x, z)) continue // the Martha Piper Fountain is in plaza.js
    const y = lowest(x, z, Math.min(r, 3)),
      jets = pool || r > 4 ? 5 : 1,
      high = Math.min(4, 1.1 + r * 0.33)
    if (r < 4 && !pool) {
      add('matte', new THREE.RingGeometry(r * 0.86, r, 32).rotateX(-Math.PI / 2).translate(x, y + 0.45, z), C.concrete)
      add('matte', tube(r, r, 0.5, x, y - 0.05, z, 32), C.concrete)
      add('metal', tube(r * 0.87, r * 0.87, 0.02, x, y + 0.4, z, 32), [0.05, 0.09, 0.1])
      add('matte', new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.1, 32, 1, true).translate(x, y + 0.42, z), C.old)
      walls.block(x, z, r)
    }
    for (let j = 0; j < jets; j++) {
      const a = (j / 4) * TAU,
        d = j ? r * 0.45 : 0
      for (let i = 0; i < (phone ? 60 : 170); i++)
        drops.push(
          x + Math.sin(a) * d,
          y + 0.35,
          z + Math.cos(a) * d,
          high * (j ? 0.55 : 1) * (0.8 + rand(i + j * 7) * 0.25),
          rand(i * 3 + j),
          rand(i * 5 + 11 + j) * TAU,
        )
    }
  }
  if (drops.length) {
    const n = drops.length / 6,
      at = new Float32Array(n * 3),
      more = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      at.set(drops.slice(i * 6, i * 6 + 3), i * 3)
      more.set(drops.slice(i * 6 + 3, i * 6 + 6), i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(at, 3))
    g.setAttribute('more', new THREE.BufferAttribute(more, 3))
    const spray = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: uniforms.uTime },
        vertexShader:
          'attribute vec3 more; uniform float uTime; varying float a; void main(){ float up = sqrt(19.6 * more.x), life = up / 4.9, t = fract(uTime / life + more.y) * life; vec3 p = position; p.y += up * t - 4.9 * t * t; p.xz += vec2(sin(more.z), cos(more.z)) * t * (.1 + .2 * fract(more.y * 7.3)); vec4 v = modelViewMatrix * vec4(p, 1.); a = .55 * smoothstep(0., .1, t) * (1. - smoothstep(140., 220., -v.z)); gl_PointSize = clamp(34. / -v.z, 1., 7.) * (.7 + t); gl_Position = projectionMatrix * v; }',
        fragmentShader:
          'varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; gl_FragColor = vec4(.86, .92, .95, a * (1. - d * d)); }',
      }),
    )
    spray.frustumCulled = false
    spray.name = 'spray'
    scene.add(spray)
  }
}

// Stains, streaks and grain, so stone and steel do not look like plastic.
export function worn(m, clean) {
  if (clean) return m
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vG;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position;')
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      varying vec3 vG; float h3(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + 1.), f.x), f.y), f.z); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      { vec3 q = mod(vG, 512.); float fade = clamp(1.3 - length(vViewPosition) * .03, 0., 1.);
        float k = .7 + .3 * n3(q * 1.3) + .22 * n3(q * vec3(5., .7, 5.)) - .12 + fade * (.34 * (n3(q * 26.) - .5) + .2 * (n3(q * 80.) - .5)); diffuseColor.rgb *= diffuseColor.rgb * .18 + k * .74; }`,
      )
  }
  return m
}

// The Shadow: a fir's silhouette in darker paving, 100 m long and 25 wide (real), lying across the plaza by the Nest.
function shadow(scene, land) {
  const base = [149.2, -52.6],
    tip = [104.6, -142.1],
    L = Math.hypot(tip[0] - base[0], tip[1] - base[1]),
    ux = (tip[0] - base[0]) / L,
    uz = (tip[1] - base[1]) / L,
    position = [],
    color = [],
    cell = 0.5
  const limbs = Array.from({ length: 46 }, (_, i) => ({
    t: 0.27 + (i / 46) * 0.73 + rand(i) * 0.012,
    side: i % 2 ? 1 : -1,
    long: (0.35 + rand(i + 9) * 0.65) * 12.5 * Math.pow(1 - i / 47, 0.6),
    rise: 0.12 + rand(i + 30) * 0.3,
    wide: 0.5 + rand(i + 50) * 1.1,
  }))
  for (let a = 0; a < L; a += cell)
    for (let b = -12.8; b < 12.8; b += cell) {
      const t = a / L,
        side = Math.abs(b)
      let dark = side < 1.55 * (1 - t) + 0.25 ? 1 : 0
      if (!dark)
        for (const q of limbs) {
          const u = b * q.side
          if (u < 0 || u > q.long) continue
          const d = Math.abs(a - (q.t * L + u * q.rise * (u / q.long - 0.4)))
          if (d < q.wide * (1.1 - u / q.long) + rand(Math.floor(a / cell) * 71 + Math.floor(b / cell)) * 0.9) {
            dark = 0.85
            break
          }
        }
      if (!dark) continue
      const v = 0.045 + rand(Math.round(a * 7 + b * 131)) * 0.05,
        w = (p, q) => {
          const x = base[0] + ux * p - uz * q,
            z = base[1] + uz * p + ux * q
          return [x, land.at(x, z) + 0.035, z]
        }
      for (const c of [
        w(a, b),
        w(a, b + cell),
        w(a + cell, b + cell),
        w(a, b),
        w(a + cell, b + cell),
        w(a + cell, b),
      ]) {
        position.push(...c)
        color.push(v, v * 1.02, v * 1.1)
      }
    }
  const g = new THREE.BufferGeometry(),
    up = new Float32Array(position.length)
  for (let i = 1; i < up.length; i += 3) up[i] = 1
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(up, 3))
  const m = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -10,
    }),
  )
  Object.assign(m, { receiveShadow: true, renderOrder: -3.5 })
  scene.add(m)
}
