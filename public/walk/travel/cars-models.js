// Four plain cars, made here: no maker, no badge. Each faces -z with its wheels on y = 0 and its middle at the origin.
import * as THREE from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { KINDS } from './cars-logic.js'

// Real cars here are mostly white, grey and black. [r, g, b] in linear light.
export const PAINTS = [
  [0.62, 0.63, 0.62],
  [0.55, 0.56, 0.56],
  [0.27, 0.28, 0.29],
  [0.1, 0.105, 0.11],
  [0.02, 0.021, 0.023],
  [0.025, 0.026, 0.03],
  [0.03, 0.055, 0.13],
  [0.2, 0.018, 0.02],
  [0.05, 0.075, 0.07],
  [0.19, 0.17, 0.14],
]
// Along the car, as parts of its length from the front: end of the bonnet, front and back of the roof, foot of the back window.
const SHAPES = {
  hatchback: {
    nose: 0.7,
    cowl: 0.92,
    belt: 0.98,
    tail: 1.0,
    at: [0.25, 0.43, 0.84, 0.97],
    wheels: [0.19, 0.82],
    r: 0.31,
  },
  sedan: { nose: 0.66, cowl: 0.88, belt: 0.94, tail: 0.98, at: [0.28, 0.45, 0.7, 0.86], wheels: [0.2, 0.79], r: 0.33 },
  suv: { nose: 0.86, cowl: 1.06, belt: 1.1, tail: 1.1, at: [0.25, 0.41, 0.88, 0.98], wheels: [0.19, 0.8], r: 0.37 },
  van: { nose: 0.8, cowl: 1.02, belt: 1.08, tail: 1.1, at: [0.17, 0.35, 0.93, 0.985], wheels: [0.18, 0.8], r: 0.34 },
}
// How high a car is at a place on it, for standing on: up the bonnet and the windscreen, along the roof and down the back.
// x is across from its middle and z along it, with the front at -z. 0 is past its edge.
export function carTop(kind, x, z) {
  const { name, long, wide, high } = KINDS[kind],
    shape = SHAPES[name],
    f = z / long + 0.5,
    side = Math.abs(x) / (wide / 2)
  if (f < 0 || f > 1 || side > 1) return 0
  const [a, b, c, d] = shape.at,
    slope = (from, to, t) => from + (to - from) * Math.max(0, Math.min(1, t)),
    body = f < a ? slope(shape.nose, shape.cowl, f / a) : slope(shape.cowl, shape.tail, (f - a) / (d - a)),
    roof = f < b ? slope(body, high, (f - a) / (b - a)) : f > c ? slope(high, body, (f - c) / (d - c)) : high
  return slope(roof, body, (side - 0.72) / 0.16)
}
// The lowest place to get up on it.
export const carStep = kind => SHAPES[KINDS[kind].name].nose
const PAINT = [1, 1, 1],
  GLASS = [0.012, 0.015, 0.018],
  TRIM = [0.02, 0.021, 0.022],
  TYRE = [0.012, 0.012, 0.012],
  RIM = [0.24, 0.245, 0.25]

// A skin over rings of points, one ring after another along the car. shade(i, k) says what each strip is made of.
function skin(rings, shade) {
  const position = [],
    color = [],
    paint = []
  const tri = (a, b, c, [rgb, coat]) => {
    for (const p of [a, b, c]) {
      position.push(...p)
      color.push(...rgb)
      paint.push(coat)
    }
  }
  const n = rings[0].length
  for (let i = 1; i < rings.length; i++)
    for (let k = 0; k < n; k++) {
      const [a, b, c, d] = [rings[i - 1][k], rings[i - 1][(k + 1) % n], rings[i][(k + 1) % n], rings[i][k]],
        s = shade(i, k)
      tri(a, c, b, s)
      tri(a, d, c, s)
    }
  for (const [ring, turn] of [
    [rings[0], 1],
    [rings.at(-1), 0],
  ])
    for (let k = 1; k < n - 1; k++) {
      const s = shade(turn ? 0 : rings.length, k)
      if (turn) tri(ring[0], ring[k], ring[k + 1], s)
      else tri(ring[0], ring[k + 1], ring[k], s)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.setAttribute('coat', new THREE.Float32BufferAttribute(paint, 1))
  return g
}
// Coat is how shiny a part is: 0 rubber, 1 glass.
const own = (g, rgb, coat) => {
  const p = g.index ? g.toNonIndexed() : g,
    n = p.attributes.position.count
  p.deleteAttribute('uv')
  p.deleteAttribute('normal')
  p.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => rgb).flat(), 3))
  p.setAttribute('coat', new THREE.Float32BufferAttribute(new Array(n).fill(coat), 1))
  return p
}

function build({ name, long: L, wide: W, high: H }, full) {
  const shape = SHAPES[name],
    halfWide = W / 2,
    z = f => (f - 0.5) * L,
    floor = 0.24,
    parts = []
  // The lower half: [along, height, half width, floor].
  const line = [
    [0.0, shape.nose - 0.08, halfWide * 0.82, 0.34],
    [0.014, shape.nose - 0.01, halfWide * 0.92, 0.26],
    [0.055, shape.nose + 0.05, halfWide * 0.985, floor],
    [shape.at[0] * 0.6, (shape.nose + shape.cowl) / 2 + 0.05, halfWide, floor],
    [shape.at[0], shape.cowl, halfWide, floor],
    [0.55, shape.belt, halfWide, floor],
    [shape.at[3], shape.tail, halfWide * 0.985, floor],
    [0.985, shape.tail - 0.05, halfWide * 0.95, 0.28],
    [1, shape.tail - 0.17, halfWide * 0.87, 0.34],
  ]
  const rings = line.map(([f, top, half, low]) => {
    const mid = low + (top - low) * 0.55
    return [
      [-half * 0.9, low, z(f)],
      [-half, low + 0.12, z(f)],
      [-half, mid, z(f)],
      [-half * 0.94, top - 0.05, z(f)],
      [-half * 0.84, top, z(f)],
      [half * 0.84, top, z(f)],
      [half * 0.94, top - 0.05, z(f)],
      [half, mid, z(f)],
      [half, low + 0.12, z(f)],
      [half * 0.9, low, z(f)],
    ]
  })
  parts.push(skin(rings, (_, k) => (k === 0 || k === 8 || k === 9 ? [TRIM, 0.3] : [PAINT, 0.8])))
  // Glass all round, and a painted roof on top.
  const [a, b, c, d] = shape.at,
    inset = halfWide * 0.88,
    up = halfWide * 0.7,
    eave = H - 0.09
  const ring = (f, y, half, top = y, narrow = half) => [
    [-half, y - 0.02, z(f)],
    [-narrow, top, z(f)],
    [narrow, top, z(f)],
    [half, y - 0.02, z(f)],
  ]
  const belt = f => shape.cowl + (shape.belt - shape.cowl) * Math.min(1, Math.max(0, (f - a) / (0.55 - a)))
  parts.push(
    skin(
      [
        ring(a, belt(a) - 0.01, inset, belt(a), inset * 0.98),
        ring(b, belt(b), inset, eave, up),
        ring(c, belt(c), inset, eave, up),
        ring(d, shape.tail - 0.02, inset, shape.tail, inset * 0.98),
      ],
      () => [GLASS, 1],
    ),
    skin(
      [
        [b - 0.025, eave - 0.05, up * 0.98],
        [b + 0.02, H - 0.015, up * 0.96],
        [(b + c) / 2, H, up * 0.95],
        [c - 0.02, H - 0.02, up * 0.96],
        [c + 0.02, eave - 0.04, up * 0.98],
      ].map(([f, y, half]) => [
        [-half - 0.025, y - 0.05, z(f)],
        [-half * 0.86, y, z(f)],
        [half * 0.86, y, z(f)],
        [half + 0.025, y - 0.05, z(f)],
      ]),
      () => [PAINT, 0.8],
    ),
  )
  const box = (wide, high, deep, x, y, at, rgb, coat, tilt = 0) =>
    parts.push(own(new THREE.BoxGeometry(wide, high, deep).rotateX(tilt).translate(x, y, at), rgb, coat))
  // Wheels, each in a dark arch.
  for (const f of shape.wheels)
    for (const side of [-1, 1]) {
      const drum = (r, deep, x, y, sides, rgb, coat) =>
        parts.push(
          own(
            new THREE.CylinderGeometry(r, r, deep, sides).rotateZ(Math.PI / 2).translate(side * x, y, z(f)),
            rgb,
            coat,
          ),
        )
      if (full) drum(shape.r + 0.055, 0.1, halfWide - 0.046, shape.r + 0.02, 20, TRIM, 0)
      drum(shape.r, 0.22, halfWide - 0.115, shape.r, full ? 20 : 8, TYRE, 0)
      if (full) {
        drum(shape.r * 0.66, 0.02, halfWide - 0.002, shape.r, 14, RIM, 0.7)
        drum(shape.r * 0.2, 0.03, halfWide + 0.004, shape.r, 8, TRIM, 0.3)
      }
    }
  if (full) {
    // Pillars between the windows, mirrors, door lines and handles, a grille, and a plain plate front and back.
    const lean = Math.atan2(inset - up, eave - shape.belt)
    for (const side of [-1, 1]) {
      for (const f of name === 'van' || name === 'suv'
        ? [0.42 + (c - b) * 0.12, 0.66, 0.84]
        : [0.44 + (c - b) * 0.3, c - 0.02])
        parts.push(
          own(
            new THREE.BoxGeometry(0.03, (eave - shape.belt) / Math.cos(lean) + 0.02, 0.09)
              .rotateZ(side * lean)
              .translate((side * (inset + up)) / 2 + side * 0.004, (eave + shape.belt) / 2, z(f)),
            TRIM,
            0.5,
          ),
        )
      box(0.2, 0.13, 0.09, side * (halfWide - 0.04), shape.belt + 0.01, z(a + 0.075), PAINT, 0.8)
      for (const f of [a + 0.09, 0.53, name === 'sedan' ? 0.72 : 0.74])
        box(0.008, 0.5, 0.012, side * halfWide, 0.6, z(f), TRIM, 0.1)
      for (const f of [0.49, 0.69])
        box(0.03, 0.025, 0.15, side * (halfWide * 0.985), shape.belt - 0.15, z(f), TRIM, 0.5)
    }
    box(W * 0.5, 0.13, 0.05, 0, shape.nose - 0.24, z(0.002), TRIM, 0.2)
    box(W * 0.62, 0.1, 0.05, 0, 0.42, z(0.008), TRIM, 0.2)
    box(0.31, 0.15, 0.02, 0, 0.44, z(-0.001), [0.5, 0.5, 0.5], 0.3)
    box(0.31, 0.15, 0.02, 0, shape.tail - 0.36, z(1.001), [0.5, 0.5, 0.5], 0.3)
    box(W * 0.7, 0.12, 0.05, 0, 0.42, z(0.996), TRIM, 0.2)
  }
  const g = toCreasedNormals(mergeGeometries(parts), 0.6)
  g.computeBoundingSphere()

  // Lamps are their own shape, because they are lit one car at a time. lamp: 0 is a headlight, 1 a tail light.
  const lamps = []
  for (const side of [-1, 1]) {
    lamps.push([
      new THREE.BoxGeometry(halfWide * 0.4, 0.12, 0.14)
        .rotateY(side * -0.32)
        .translate(side * halfWide * 0.68, shape.nose - 0.13, z(0.019)),
      0,
    ])
    const tall = name === 'suv' || name === 'van'
    lamps.push([
      new THREE.BoxGeometry(tall ? 0.17 : halfWide * 0.4, tall ? 0.34 : 0.14, 0.12)
        .rotateY(side * 0.25)
        .translate(side * halfWide * (tall ? 0.8 : 0.68), shape.tail - (tall ? 0.26 : 0.2), z(0.984)),
      1,
    ])
  }
  const lights = mergeGeometries(
    lamps.map(([g, lamp]) => {
      const p = g.toNonIndexed()
      p.deleteAttribute('uv')
      p.setAttribute('lamp', new THREE.Float32BufferAttribute(new Array(p.attributes.position.count).fill(lamp), 1))
      return p
    }),
  )
  return { body: g, lights }
}
export const models = () => KINDS.map(k => ({ near: build(k, true), far: build(k, false) }))

export function paintwork() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 })
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float coat;\nvarying float vCoat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoat = coat;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCoat;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.95, .12, vCoat);')
  }
  m.customProgramCacheKey = () => 'car paint'
  return m
}
// lit is [headlights, tail lights] for each car, 0 to 1.
export function lampwork() {
  const m = new THREE.MeshBasicMaterial()
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float lamp;\nattribute vec2 lit;\nvarying vec3 vLamp;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vLamp = lamp < .5 ? mix(vec3(.42, .44, .46), vec3(2.6, 2.5, 2.2), lit.x) : mix(vec3(.16, .008, .008), vec3(2.2, .05, .03), lit.y);`,
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLamp;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vLamp;')
  }
  m.customProgramCacheKey = () => 'car lamps'
  return m
}
