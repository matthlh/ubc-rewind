// The look of a person: bones, clothes, hair and colours. How they move is in limbs-motion.js.
// Each body is one skinned mesh and each head another. Shapes and materials are shared by everyone who wears the same thing,
// and each person's colours ride along in the spare room of their bone texture, so sixty people cost about 120 draws.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { dressed } from './costumes.js'
import { HAT_SHAPES, HOOD_SHAPES, OUTFIT_SHAPES } from './costumes-shape.js'
import { chance, lerp, smooth } from '../engine/maths.js'
import { AT_REST, dropped, MOVED, posePicture, sculpt, writeFace } from './faces-shape.js'
import { choicesOf, CLOTH, COATS, HAIR, LEGS, LONG, SKIN, split, TEES } from './look-logic.js'
import { atlas, PRINT, PRINT_SLOTS, writePrints } from './prints.js'

// name, parent, then where the joint sits on someone standing straight with their arms down.
export const BONES = [
  ['all', null, 0, 0, 0],
  ['hips', 'all', 0, 0.96, 0],
  ['chest', 'hips', 0, 1.1, 0.01],
  ['head', 'chest', 0, 1.5, 0.012],
  ['armL', 'chest', -0.17, 1.42, 0],
  ['foreL', 'armL', -0.17, 1.13, 0],
  ['handL', 'foreL', -0.17, 0.87, 0],
  ['gripL', 'handL', -0.17, 0.782, 0],
  ['armR', 'chest', 0.17, 1.42, 0],
  ['foreR', 'armR', 0.17, 1.13, 0],
  ['handR', 'foreR', 0.17, 0.87, 0],
  ['gripR', 'handR', 0.17, 0.782, 0],
  ['thighL', 'hips', -0.092, 0.93, 0],
  ['shinL', 'thighL', -0.092, 0.505, 0],
  ['footL', 'shinL', -0.092, 0.085, 0],
  ['toeL', 'footL', -0.092, 0.02, -0.115],
  ['thighR', 'hips', 0.092, 0.93, 0],
  ['shinR', 'thighR', 0.092, 0.505, 0],
  ['footR', 'shinR', 0.092, 0.085, 0],
  ['toeR', 'footR', 0.092, 0.02, -0.115],
  ['thumbL', 'handL', -0.162, 0.838, -0.036],
  ['thumbR', 'handR', 0.162, 0.838, -0.036],
]
const BONE = Object.fromEntries(BONES.map(([name], i) => [name, i]))
const INVERSES = BONES.map(([, , x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z))
const SLOTS = [
    'top',
    'trim',
    'legs',
    'skin',
    'hair',
    'shoe',
    'sole',
    'bag',
    'hat',
    'dark',
    'white',
    'shin',
    'under',
    // For costumes. New ones go last, because the paint below knows the others by number.
    'cap',
    'cap2',
    'cap3',
    'gear',
    'gear2',
    'gear3',
    // Inside a mouth
    'gob',
    'tongue',
  ],
  SLOT = Object.fromEntries(SLOTS.map((name, i) => [name, i]))
// How many corners a round thing gets, against a full shape: for people close by, and for the rough shape further off.
const COARSE = Boolean(globalThis.matchMedia?.('(pointer: coarse)').matches),
  FINE = COARSE ? 0.7 : 1,
  ROUGH = COARSE ? 0.36 : 0.42

/* ---------- Building shapes ---------- */
class Shape {
  constructor(detail = 1) {
    this.detail = detail
    this.at = []
    this.tint = []
    this.bone = []
    this.pull = []
    this.moves = []
    this.index = []
    // For the parts of a face that move: which one is being built, from 1, or 0 for none, and the next corner's column in the
    // picture of poses. See faces-shape.js.
    this.part = this.column = 0
  }
  corners(n, least) {
    return this.detail === 1 ? n : Math.max(Math.min(n, least), Math.round(n * this.detail))
  }
  // on(x, y, z) says which bones pull a point: [bone, weight, bone, weight, ...].
  point(x, y, z, slot, shade, on) {
    const w = typeof on === 'function' ? on(x, y, z) : [on, 1]
    this.at.push(x, y, z)
    this.tint.push(slot, shade)
    this.moves.push(this.part, this.part && this.column++)
    for (let i = 0; i < 4; i++) {
      this.bone.push(w[i * 2] ?? 0)
      this.pull.push(w[i * 2 + 1] ?? 0)
    }
    return this.at.length / 3 - 1
  }
  // Joins rows of points into a skin and turns it the right way out. loop: the last row joins the first, like a ring.
  skin(rows, loop = false) {
    if (loop) rows = [...rows, rows[0]]
    const from = this.index.length,
      n = rows[0].length,
      p = this.at
    for (let r = 0; r + 1 < rows.length; r++)
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n,
          a = rows[r][i],
          b = rows[r][j],
          c = rows[r + 1][i],
          d = rows[r + 1][j]
        this.index.push(a, c, b, b, c, d)
      }
    if (!loop)
      for (const [row, flip] of [
        [rows[0], 1],
        [rows.at(-1), 0],
      ])
        for (let i = 1; i + 1 < n; i++) this.index.push(row[0], row[flip ? i : i + 1], row[flip ? i + 1 : i])
    let volume = 0
    for (let i = from; i < this.index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => this.index[i + k] * 3)
      volume +=
        p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) +
        p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) +
        p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])
    }
    if (volume < 0)
      for (let i = from; i < this.index.length; i += 3)
        [this.index[i], this.index[i + 1]] = [this.index[i + 1], this.index[i]]
  }
  // Rings stacked up or down. ring = [x, y, z, half width, front depth, back depth]
  tube(rings, on, { slot = 0, shade = 1, seg = 14, box = 2 } = {}) {
    seg = this.corners(seg, 6)
    this.skin(
      rings.map(([x, y, z, w, front, back = front]) =>
        Array.from({ length: seg }, (_, i) => {
          const a = (i / seg) * Math.PI * 2,
            c = Math.cos(a),
            s = Math.sin(a),
            px = Math.sign(c) * Math.abs(c) ** (2 / box),
            pz = Math.sign(s) * Math.abs(s) ** (2 / box)
          return this.point(
            x + px * w,
            y,
            z + pz * (s < 0 ? front : back),
            slot,
            typeof shade === 'function' ? shade(x + px * w, y, z + pz) : shade,
            on,
          )
        }),
      ),
    )
  }
  // A strip or tube that follows a path. knot = [x, y, z, half width, half thickness], out(x, y, z) is which way its thickness points.
  sweep(knots, on, { slot = 0, shade = 1, seg = 8, box = 2, out = () => [0, 1, 0], flat = false, loop = false } = {}) {
    const t = new THREE.Vector3(),
      o = new THREE.Vector3(),
      side = new THREE.Vector3()
    if (this.detail < 0.5) {
      seg = this.corners(seg, 4)
      if (knots.length > 5) knots = knots.filter((_, i) => i % 2 === 0 || (!loop && i === knots.length - 1))
    }
    this.skin(
      knots.map(([x, y, z, w, h], k) => {
        const a = knots.at(k || loop ? k - 1 : 0),
          b = knots[k + 1] ?? knots[loop ? 0 : k]
        t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
        side.crossVectors(t, o.set(...out(x, y, z))).normalize()
        o.crossVectors(side, t)
        return Array.from({ length: seg }, (_, i) => {
          const g = ((i + 0.5) / seg) * Math.PI * 2,
            c = Math.cos(g),
            s = Math.sin(g),
            u = Math.sign(c) * Math.abs(c) ** (2 / box) * w,
            v = Math.sign(s) * Math.abs(s) ** (2 / box) * h
          return this.point(
            x + side.x * u + o.x * v,
            flat ? Math.max(0, y + side.y * u + o.y * v) : y + side.y * u + o.y * v,
            z + side.z * u + o.z * v,
            slot,
            shade,
            on,
          )
        })
      }),
      loop,
    )
  }
  // A ball, or anything ball-like: form(direction) returns the point for that direction.
  ball(form, on, { slot = 0, shade = 1, seg = 14, rows = 10 } = {}) {
    seg = this.corners(seg, this.detail < 0.5 ? 5 : 6)
    rows = this.corners(rows, this.detail < 0.5 ? 3 : 5)
    this.skin(
      Array.from({ length: rows + 1 }, (_, r) =>
        Array.from({ length: seg }, (_, i) => {
          const e = (Math.min(0.997, Math.max(0.003, r / rows)) - 0.5) * Math.PI,
            a = (i / seg) * Math.PI * 2,
            d = [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)],
            p = form(...d)
          return this.point(...p, slot, typeof shade === 'function' ? shade(...d) : shade, on)
        }),
      ),
    )
  }
  // Rows of points from the top down, each from their left to their right, or both the other way round. Only seen from the front.
  sheet(rows, on, { slot = 0, shade = 1 } = {}) {
    if (this.detail < 0.5) rows = [rows[0], rows.at(-1)].map(row => row.filter((_, i) => i % 2 === 0))
    const at = rows.map(row => row.map(p => this.point(...p, slot, shade, on)))
    for (let r = 0; r + 1 < at.length; r++)
      for (let i = 0; i + 1 < at[r].length; i++) {
        const [a, b, c, d] = [at[r][i], at[r][i + 1], at[r + 1][i], at[r + 1][i + 1]]
        this.index.push(a, b, c, b, d, c)
      }
  }
  egg(x, y, z, a, b, c, on, look) {
    this.ball((dx, dy, dz) => [x + dx * a, y + dy * b, z + dz * c], on, look)
  }
  add(other) {
    const from = this.at.length / 3
    for (const k of ['at', 'tint', 'bone', 'pull', 'moves']) for (const v of other[k]) this[k].push(v)
    for (const i of other.index) this.index.push(i + from)
    return this
  }
  // Which way every corner faces, with these triangles.
  normals(index) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    return g.attributes.normal.array
  }
  done() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3))
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.tint, 2))
    g.setAttribute('moves', new THREE.Uint16BufferAttribute(this.moves, 2))
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.bone, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.pull, 4))
    g.setIndex(this.index)
    g.computeVertexNormals()
    g.boundingSphere = REACH
    return shared(g)
  }
}
// Shared pieces outlive any one person, so clearing a person away must not free them.
const shared = thing => {
  thing.dispose = () => {}
  return thing
}
const REACH = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.7)
const cache = new Map(),
  once = (key, build) => {
    if (!cache.has(key)) cache.set(key, build())
    return cache.get(key)
  }

/* ---------- Clothes ---------- */
const spine = (x, y) => {
  const k = smooth(0.98, 1.2, y)
  return [BONE.hips, 1 - k, BONE.chest, k]
}
// Skirts and coats hang from the hips and get pushed along by whichever leg is under them.
const drape = (x, y) => {
  if (y > 0.98) return spine(x, y)
  const k = smooth(0.95, 0.6, y) * 0.86,
    right = smooth(-0.09, 0.09, x)
  return [BONE.hips, 1 - k, BONE.thighL, k * (1 - right), BONE.thighR, k * right]
}
const arm = s => {
  const u = s < 0 ? BONE.armL : BONE.armR,
    f = u + 1
  return (x, y) => {
    const c = smooth(1.41, 1.47, y) * 0.55,
      k = smooth(1.175, 1.085, y)
    return c > 0 ? [u, 1 - c, BONE.chest, c] : [u, 1 - k, f, k]
  }
}
const leg = s => {
  const u = s < 0 ? BONE.thighL : BONE.thighR
  return (x, y) => {
    const c = smooth(0.86, 0.95, y) * 0.7,
      k = smooth(0.56, 0.45, y)
    return c > 0 ? [u, 1 - c, BONE.hips, c] : [u, 1 - k, u + 1, k]
  }
}

// Round the neck, with one end down the front. It is knitted in two colours, a band of each in turn.
function wrapScarf(m, on, deep) {
  const loop = Array.from({ length: 17 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2,
        front = Math.max(0, -Math.cos(a))
      return [Math.sin(a) * 0.088, 1.505 - 0.028 * front, 0.012 + Math.cos(a) * 0.085, 0.036, 0.019]
    }),
    // Short, so it stops above whatever the top says.
    end = [1.47, 1.44, 1.41, 1.38, 1.35].map((y, i) => [
      -0.062 - i * 0.004,
      y,
      Math.min(-0.09, -deep(0.075, y) - 0.012),
      0.03,
      0.009,
    ]),
    knit = (path, out, bands) => {
      const step = (path.length - 1) / bands
      for (let i = 0; i < bands; i++)
        m.sweep(path.slice(i * step, (i + 1) * step + 1), on, {
          slot: i % 2 ? SLOT.gear2 : SLOT.gear,
          seg: 8,
          box: 3,
          out,
        })
    }
  knit(loop, (x, y, z) => [x, 0, z], 8)
  knit(end, () => [0, 0, -1], 2)
}
// A flat cloth bag behind one hip, on a long strap over the same shoulder.
function hangTote(m, on) {
  m.tube(
    [
      [-0.08, 0.76, 0.2, 0.15, 0.012],
      [-0.08, 0.768, 0.2, 0.164, 0.026],
      [-0.08, 0.9, 0.2, 0.166, 0.034],
      [-0.08, 1.05, 0.2, 0.164, 0.026],
      [-0.08, 1.085, 0.2, 0.162, 0.012],
    ],
    on,
    { slot: SLOT.bag, seg: 18, box: 7 },
  )
  m.sweep(
    [
      [-0.05, 1.05, 0.19, 0.014, 0.004],
      [-0.07, 1.2, 0.165, 0.014, 0.004],
      [-0.095, 1.36, 0.155, 0.014, 0.004],
      [-0.11, 1.44, 0.115, 0.015, 0.004],
      [-0.118, 1.482, 0.05, 0.016, 0.005],
      [-0.12, 1.485, 0, 0.016, 0.005],
      [-0.125, 1.45, -0.075, 0.015, 0.004],
      [-0.135, 1.36, -0.12, 0.014, 0.004],
      [-0.16, 1.24, -0.11, 0.014, 0.004],
      [-0.2, 1.14, -0.02, 0.014, 0.004],
      [-0.2, 1.08, 0.1, 0.014, 0.004],
      [-0.19, 1.05, 0.18, 0.014, 0.004],
    ],
    on,
    { slot: SLOT.bag, seg: 5, shade: 0.85, out: (x, y, z) => [x * 0.6, y - 1.3, z] },
  )
}

function buildBody({ top, bottom, bag, slight, outfit, hood, hands = 'skin', arms = 'top', scarf }, detail) {
  const shape = new Shape(detail),
    w = slight ? 0.92 : 1,
    loose = { hoodie: 0.014, crew: 0.012, jacket: 0.011, tee: 0.004, coat: 0.013 }[top],
    long = top === 'coat'
  // Trunk
  const trunk = [
    [1.0, 0.154, 0.106, 0.106],
    [1.08, 0.15, 0.108, 0.1],
    [1.16, 0.156, 0.113, 0.102],
    [1.24, 0.169, 0.121, 0.11],
    [1.31, 0.175, 0.126, 0.117],
    [1.37, 0.178, 0.118, 0.12],
    [1.41, 0.172, 0.106, 0.116],
    [1.44, 0.156, 0.09, 0.105],
    [1.462, 0.137, 0.076, 0.093],
    [1.48, 0.105, 0.065, 0.082],
    [1.494, 0.076, 0.057, 0.073],
    [1.5, 0.06, 0.05, 0.064],
  ]
  if (slight) {
    trunk[1][1] = 0.138
    trunk[2][1] = 0.144
    trunk[3][2] += 0.008
    trunk[4][2] += 0.004
  }
  const ease = y => loose * smooth(1.5, 1.4, y),
    wear = trunk.map(([y, a, f, b]) => [0, y, 0.004, a * w + ease(y), f + ease(y), b + ease(y)])
  if (long)
    wear.unshift(
      [0, 0.56, 0.01, 0.215, 0.165, 0.17],
      [0, 0.565, 0.01, 0.22, 0.17, 0.175],
      [0, 0.68, 0.008, 0.208, 0.158, 0.162],
      [0, 0.8, 0.006, 0.196, 0.146, 0.15],
      [0, 0.92, 0.004, 0.183, 0.134, 0.136],
    )
  // How far forward the clothes come at a point on the front, for straps and pockets that lie on them.
  const deep = (x, y) => {
    let i = 0
    while (i < wear.length - 2 && wear[i + 1][1] < y) i++
    const [, y0, , a0, f0] = wear[i],
      [, y1, , a1, f1] = wear[i + 1],
      q = Math.min(1, Math.max(0, (y - y0) / (y1 - y0)))
    return lerp(f0, f1, q) * Math.sqrt(Math.max(0.02, 1 - (x / lerp(a0, a1, q)) ** 2))
  }
  if (long) {
    shape.tube(wear, drape, { seg: 26 })
    shape.sweep(
      [
        [0.012, 0.57, -0.17, 0.006, 0.004],
        [0.012, 0.8, -0.149, 0.006, 0.004],
        [0.012, 0.98, -0.133, 0.006, 0.004],
        [0.012, 1.1, -0.125, 0.006, 0.004],
        [0.012, 1.25, -0.135, 0.006, 0.004],
        [0.012, 1.36, -0.131, 0.006, 0.004],
      ],
      drape,
      { slot: SLOT.top, shade: 0.5, seg: 4, out: () => [0, 0, -1] },
    )
    for (const y of [0.88, 1.0, 1.12, 1.24])
      shape.egg(0.04, y, -0.1395 + Math.abs(y - 1.1) * -0.03, 0.011, 0.011, 0.005, drape, {
        slot: SLOT.dark,
        seg: 8,
        rows: 4,
      })
  } else {
    const hem = { hoodie: 0.915, crew: 0.915, jacket: 0.905, tee: 0.9 }[top],
      g = top === 'tee' ? 0.012 : 0.008,
      wide = (0.178 * (1 + w)) / 2 + g
    shape.tube(
      [
        [0, hem, 0.004, wide, 0.12 + g, 0.124 + g],
        [0, hem + 0.012, 0.004, wide + 0.003, 0.124 + g, 0.127 + g],
        [0, hem + 0.05, 0.004, wide - 0.006 + loose, 0.116 + g + loose, 0.118 + g + loose],
        ...wear,
      ],
      spine,
      { seg: 26 },
    )
    if (top !== 'tee')
      shape.tube(
        [
          [0, hem - 0.024, 0.004, wide - 0.012, 0.115, 0.118],
          [0, hem - 0.02, 0.004, wide + 0.001, 0.123 + g, 0.126 + g],
          [0, hem + 0.024, 0.004, wide + 0.004, 0.125 + g, 0.128 + g],
          [0, hem + 0.028, 0.004, wide - 0.01, 0.115, 0.118],
        ],
        spine,
        { seg: 26, slot: SLOT.top, shade: 0.8 },
      )
  }
  // Collar, zip, hood and pocket: the bits you see when you look down at yourself.
  const round = (r, y, z, from, to, thick, high, dip = 0) =>
      Array.from({ length: 15 }, (_, i) => {
        const a = lerp(from, to, i / 14),
          front = Math.max(0, Math.cos(a))
        return [Math.sin(a) * r, y - front * dip, z - Math.cos(a) * r * 0.92, high, thick]
      }),
    outward = (x, y, z) => [x, 0, z - 0.01]
  if (top === 'tee' || top === 'crew')
    shape.sweep(round(0.066, 1.492, 0.008, -Math.PI, Math.PI, 0.007, 0.011, 0.022), spine, {
      slot: SLOT.top,
      shade: 0.8,
      out: outward,
    })
  if (top === 'hoodie') {
    shape.sweep(round(0.083, 1.485, 0.012, -2.75 + Math.PI * 2, 0.35, 0.026, 0.036, 0.022), spine, {
      seg: 10,
      out: outward,
    })
    shape.sweep(
      [
        [0, 1.5, 0.1, 0.05, 0.024],
        [0, 1.46, 0.135, 0.1, 0.034],
        [0, 1.41, 0.142, 0.1, 0.032],
        [0, 1.36, 0.132, 0.066, 0.02],
        [0, 1.33, 0.122, 0.02, 0.008],
      ],
      spine,
      { seg: 12, out: () => [0, 0, 1], shade: 0.94 },
    )
    shape.sweep(
      [
        [0, 0.985, -0.122, 0.125, 0.013],
        [0, 1.0, -0.126, 0.13, 0.016],
        [0, 1.07, -0.127, 0.122, 0.017],
        [0, 1.13, -0.13, 0.086, 0.016],
        [0, 1.145, -0.127, 0.08, 0.01],
      ],
      spine,
      { seg: 14, box: 3, out: () => [0, 0, -1], shade: 0.9 },
    )
    for (const s of [-1, 1])
      shape.sweep(
        [
          [s * 0.036, 1.45, -0.092, 0.0035, 0.0035],
          [s * 0.042, 1.4, -0.127, 0.0035, 0.0035],
          [s * 0.043, 1.33, -0.143, 0.0035, 0.0035],
          [s * 0.043, 1.27, -0.143, 0.005, 0.005],
        ],
        spine,
        { seg: 5, slot: SLOT.trim, out: () => [0, 0, -1] },
      )
  }
  if ((top === 'jacket' && !hood) || long) {
    shape.tube(
      [
        [0, 1.46, 0.004, 0.07, 0.075, 0.07],
        [0, 1.5, 0.006, 0.062, 0.06, 0.064],
        [0, 1.515, 0.008, 0.057, 0.054, 0.06],
      ],
      spine,
      { slot: SLOT.under, seg: 16 },
    )
    shape.sweep(
      round(long ? 0.078 : 0.072, 1.505, 0.01, 0.42, Math.PI * 2 - 0.42, 0.01, long ? 0.04 : 0.032, 0.014),
      spine,
      { seg: 8, box: 3, out: (x, y, z) => [x, 0.25, z], shade: 0.92 },
    )
  }
  if (top === 'jacket' && !hood)
    shape.sweep(
      [
        [0, 0.935, -0.143, 0.006, 0.003],
        [0, 1.0, -0.131, 0.007, 0.004],
        [0, 1.1, -0.126, 0.007, 0.004],
        [0, 1.2, -0.133, 0.007, 0.004],
        [0, 1.3, -0.142, 0.007, 0.004],
        [0, 1.38, -0.134, 0.007, 0.004],
        [0, 1.45, -0.103, 0.007, 0.004],
      ],
      spine,
      { slot: SLOT.trim, seg: 4, out: () => [0, 0, -1] },
    )
  // Arms and hands
  for (const s of [-1, 1]) {
    const x = s * 0.17,
      on = arm(s),
      bare = top === 'tee',
      t = bare ? 0 : loose,
      k = slight ? 0.88 : 1,
      hand = s < 0 ? BONE.handL : BONE.handR,
      grip = hand + 1,
      thumb = s < 0 ? BONE.thumbL : BONE.thumbR
    const sleeve = [
      [1.464, 0.012],
      [1.456, 0.032],
      [1.435, 0.048],
      [1.405, 0.055],
      [1.36, 0.056],
      [1.3, 0.052],
      [1.24, 0.049],
      [1.19, 0.046],
      [1.15, 0.0455],
      [1.115, 0.0455],
      [1.07, 0.046],
      [1.0, 0.042],
      [0.94, 0.036],
      [0.9, 0.0305],
      [0.885, 0.0275],
    ]
    const tube = (rows, more, look) =>
      shape.tube(
        rows.map(([y, r]) => [
          x - s * Math.max(0, y - 1.4) * 0.5,
          y,
          y < 1.2 && y > 1.08 ? 0.003 : 0,
          r * k + more * (y > 1.45 ? 0.6 : 1),
          r * k * 1.06 + more,
        ]),
        on,
        look,
      )
    if (bare) {
      tube(
        sleeve.filter(r => r[0] < 1.36),
        0,
        { slot: SLOT.skin },
      )
      tube([...sleeve.filter(r => r[0] > 1.27), [1.225, 0.06], [1.215, 0.061], [1.213, 0.05]], 0.006, {
        slot: SLOT[arms],
      })
    } else {
      tube([...sleeve.slice(0, -2), [0.915, 0.038], [0.905, 0.034]], t, { slot: SLOT[arms] })
      shape.tube(
        [
          [x, 0.925, 0, 0.037, 0.039],
          [x, 0.92, 0, 0.042, 0.044],
          [x, 0.885, 0, 0.038, 0.04],
          [x, 0.88, 0, 0.03, 0.032],
        ],
        s < 0 ? BONE.foreL : BONE.foreR,
        { shade: 0.8 },
      )
    }
    // Palms face the legs, thumbs point ahead. gripL and gripR curl the fingers, thumbL and thumbR fold the thumbs.
    const wrist = (px, y) => {
      const q = smooth(0.9, 0.86, y)
      return [hand - 1, 1 - q, hand, q]
    }
    shape.tube(
      [
        [x, 0.91, 0, 0.022, 0.028],
        [x, 0.87, 0, 0.0205, 0.0275],
        [x, 0.85, -0.001, 0.021, 0.033],
        [x, 0.825, -0.002, 0.0195, 0.041],
        [x, 0.795, -0.001, 0.0165, 0.0425],
        [x, 0.776, 0.001, 0.0135, 0.0405],
        [x, 0.771, 0.001, 0.009, 0.036],
      ],
      wrist,
      { slot: SLOT[hands], seg: 14, box: 2.5 },
    )
    for (const [i, [z, r, l]] of [
      [-0.031, 0.0088, 0.074],
      [-0.0105, 0.0094, 0.083],
      [0.0105, 0.009, 0.077],
      [0.031, 0.008, 0.06],
    ].entries())
      shape.sweep(
        [
          [x, 0.79, z, r, r],
          [x - s * 0.001, 0.776, z, r * 1.04, r * 1.04],
          [x - s * 0.006, 0.776 - l * 0.42, z * 0.97, r * 0.94, r * 0.94],
          [x - s * 0.016, 0.776 - l * 0.76, z * 0.94, r * 0.88, r * 0.88],
          [x - s * 0.025, 0.776 - l * 0.96, z * 0.92, r * 0.72, r * 0.72],
          [x - s * 0.028, 0.776 - l, z * 0.92, r * 0.3, r * 0.3],
        ],
        grip,
        { slot: SLOT[hands], seg: 7, out: () => [1, 0, 0], shade: 0.97 + (i % 2) * 0.03 },
      )
    shape.sweep(
      [
        [x - s * 0.004, 0.858, -0.018, 0.013, 0.013],
        [x - s * 0.008, 0.838, -0.036, 0.0135, 0.0135],
        [x - s * 0.012, 0.812, -0.052, 0.0115, 0.0115],
        [x - s * 0.017, 0.787, -0.061, 0.0105, 0.0105],
        [x - s * 0.022, 0.768, -0.065, 0.008, 0.008],
        [x - s * 0.024, 0.762, -0.066, 0.003, 0.003],
      ],
      (px, y) => (y > 0.848 ? [hand, 1] : [hand, smooth(0.822, 0.848, y), thumb, 1 - smooth(0.822, 0.848, y)]),
      { slot: SLOT[hands], seg: 8, out: () => [1, 0, 0] },
    )
  }
  // Legs and shoes
  if (bottom !== 'skirt')
    shape.tube(
      [
        [0, 0.822, 0.01, 0.02, 0.03, 0.04],
        [0, 0.835, 0.008, 0.07, 0.066, 0.085],
        [0, 0.865, 0.005, 0.13, 0.09, 0.113],
        [0, 0.9, 0.004, 0.158, 0.1, 0.124],
        [0, 0.94, 0.004, 0.157, 0.106, 0.118],
        [0, 0.975, 0.004, 0.146, 0.1, 0.104],
        [0, 0.985, 0.004, 0.13, 0.09, 0.09],
      ],
      (x, y) => {
        const k = smooth(0.9, 0.8, y) * 0.5,
          r = smooth(-0.05, 0.05, x)
        return [BONE.hips, 1 - k, BONE.thighL, k * (1 - r), BONE.thighR, k * r]
      },
      { slot: SLOT.legs, seg: 22 },
    )
  else
    shape.tube(
      [
        [0, 0.5, 0.008, 0.19, 0.15, 0.15],
        [0, 0.505, 0.008, 0.225, 0.182, 0.186],
        [0, 0.6, 0.007, 0.212, 0.168, 0.172],
        [0, 0.72, 0.006, 0.196, 0.148, 0.155],
        [0, 0.84, 0.005, 0.18, 0.126, 0.138],
        [0, 0.93, 0.004, 0.162, 0.112, 0.12],
        [0, 1.0, 0.004, 0.148, 0.102, 0.102],
        [0, 1.01, 0.004, 0.138, 0.09, 0.09],
      ],
      drape,
      { slot: SLOT.legs, seg: 26 },
    )
  for (const s of [-1, 1]) {
    const x = s * 0.092,
      on = leg(s),
      foot = s < 0 ? BONE.footL : BONE.footR,
      toe = foot + 1
    const limb = [
      [0.94, 0.04, 0.055],
      [0.92, 0.06, 0.072],
      [0.88, 0.077, 0.085],
      [0.81, 0.087, 0.088],
      [0.77, 0.084, 0.086],
      [0.7, 0.074, 0.079],
      [0.6, 0.062, 0.066],
      [0.545, 0.056, 0.061],
      [0.505, 0.054, 0.06],
      [0.465, 0.051, 0.056],
      [0.41, 0.05, 0.057],
      [0.35, 0.05, 0.058],
      [0.27, 0.043, 0.048],
      [0.19, 0.035, 0.039],
      [0.13, 0.032, 0.036],
      [0.1, 0.033, 0.038],
    ]
    // Under a long coat only the lower half shows, and the top half would poke through.
    const upper = long
      ? [
          [0.72, 0.04, 0.04],
          [0.71, 0.066, 0.072],
        ]
      : limb.slice(0, 5)
    const tube = (rows, more, slot, look = {}) =>
      shape.tube(
        rows.map(([y, a, z]) => [x, y, 0.012 * smooth(0.5, 0.36, y) * smooth(0.12, 0.3, y), a + more, z + more]),
        on,
        { slot, seg: 16, ...look },
      )
    if (bottom === 'trousers')
      tube(
        [
          ...upper,
          ...limb.slice(5, 10),
          [0.41, 0.056, 0.062],
          [0.35, 0.057, 0.063],
          [0.27, 0.056, 0.061],
          [0.19, 0.057, 0.062],
          [0.13, 0.058, 0.064],
          [0.095, 0.06, 0.068],
          [0.083, 0.061, 0.069],
          [0.081, 0.05, 0.055],
        ],
        0.007,
        SLOT.legs,
      )
    else if (bottom === 'slim') {
      tube([...upper, ...limb.slice(5, 13), [0.19, 0.04, 0.044], [0.15, 0.039, 0.043]], 0.004, SLOT.legs)
      tube(
        [
          [0.165, 0.036, 0.04],
          [0.16, 0.042, 0.046],
          [0.125, 0.041, 0.045],
          [0.12, 0.034, 0.038],
        ],
        0.003,
        SLOT.legs,
        { shade: 0.8 },
      )
    } else
      tube([[bottom === 'skirt' ? 0.66 : 0.78, 0.04, 0.04], ...limb.slice(bottom === 'skirt' ? 6 : 5)], 0, SLOT.shin)
    if (bottom === 'shorts')
      tube(
        [
          ...limb.slice(0, 5),
          [0.7, 0.083, 0.089],
          [0.6, 0.084, 0.09],
          [0.54, 0.086, 0.092],
          [0.53, 0.086, 0.092],
          [0.528, 0.07, 0.075],
        ],
        0.006,
        SLOT.legs,
      )
    if (bottom !== 'trousers')
      tube(
        [
          [0.2, 0.03, 0.034],
          [0.195, 0.039, 0.043],
          [0.13, 0.036, 0.04],
          [0.08, 0.034, 0.04],
        ],
        0,
        bottom === 'slim' ? SLOT.under : SLOT.sole,
      )
    const step = (px, y, z) => {
        const k = smooth(-0.09, -0.14, z)
        return [foot, 1 - k, toe, k]
      },
      lip = s * 0.004
    // Upper, then a sole that wraps up a little at the sides.
    shape.sweep(
      [
        [x, 0.03, 0.078, 0.012, 0.02],
        [x, 0.042, 0.073, 0.028, 0.036],
        [x, 0.052, 0.05, 0.036, 0.048],
        [x, 0.056, 0.015, 0.0375, 0.053],
        [x, 0.054, -0.02, 0.039, 0.05],
        [x, 0.046, -0.055, 0.042, 0.041],
        [x + lip, 0.038, -0.095, 0.046, 0.031],
        [x + lip, 0.033, -0.13, 0.047, 0.026],
        [x + lip * 0.5, 0.029, -0.162, 0.041, 0.022],
        [x, 0.026, -0.183, 0.029, 0.017],
        [x, 0.024, -0.192, 0.012, 0.01],
      ],
      step,
      { slot: SLOT.shoe, seg: 14, box: 2.4, flat: true },
    )
    shape.sweep(
      [
        [x, 0.015, 0.086, 0.014, 0.014],
        [x, 0.015, 0.08, 0.032, 0.015],
        [x, 0.0145, 0.05, 0.04, 0.0145],
        [x, 0.0135, -0.02, 0.041, 0.0135],
        [x + lip, 0.013, -0.095, 0.0495, 0.013],
        [x + lip, 0.013, -0.135, 0.0505, 0.013],
        [x + lip * 0.5, 0.014, -0.17, 0.043, 0.014],
        [x, 0.015, -0.192, 0.03, 0.015],
        [x, 0.015, -0.201, 0.012, 0.013],
      ],
      step,
      { slot: SLOT.sole, seg: 12, box: 4, flat: true },
    )
    shape.sweep(
      [
        [x, 0.092, 0.036, 0.034, 0.012],
        [x, 0.095, 0.005, 0.038, 0.012],
        [x, 0.088, -0.022, 0.033, 0.01],
      ],
      foot,
      { slot: SLOT.shoe, shade: 0.8, seg: 10 },
    )
    shape.sweep(
      [
        [x, 0.1, -0.026, 0.013, 0.006],
        [x, 0.089, -0.05, 0.015, 0.005],
        [x + lip, 0.07, -0.088, 0.017, 0.004],
      ],
      foot,
      { slot: SLOT.sole, shade: 0.92, seg: 6, box: 4 },
    )
  }
  if (scarf) wrapScarf(shape, spine, deep)
  if (bag === 'tote') hangTote(shape, spine)
  else if (bag) {
    const chest = BONE.chest
    shape.tube(
      [
        [0, 1.02, 0.2, 0.1, 0.04, 0.05],
        [0, 1.03, 0.2, 0.135, 0.07, 0.075],
        [0, 1.12, 0.205, 0.148, 0.08, 0.09],
        [0, 1.28, 0.205, 0.146, 0.08, 0.082],
        [0, 1.39, 0.2, 0.13, 0.07, 0.066],
        [0, 1.435, 0.19, 0.1, 0.052, 0.045],
        [0, 1.445, 0.185, 0.06, 0.03, 0.026],
      ],
      chest,
      { slot: SLOT.bag, seg: 22, box: 3.4 },
    )
    shape.tube(
      [
        [0, 1.06, 0.285, 0.08, 0.02, 0.02],
        [0, 1.07, 0.285, 0.11, 0.03, 0.032],
        [0, 1.18, 0.285, 0.112, 0.03, 0.036],
        [0, 1.23, 0.28, 0.1, 0.03, 0.022],
        [0, 1.24, 0.275, 0.07, 0.02, 0.01],
      ],
      chest,
      { slot: SLOT.bag, shade: 0.8, seg: 16, box: 3.2 },
    )
    for (const s of [-1, 1])
      shape.sweep(
        [
          [0.07, 1.4, 0.15, 0.02, 0.007],
          [0.085, 1.45, 0.1, 0.023, 0.007],
          [0.092, 1.474, 0.05, 0.024, 0.008],
          [0.097, 1.481, 0.0, 0.024, 0.008],
          [0.1, 1.465, -0.05, 0.024, 0.008],
          [0.106, 1.42, 0, 0.024, 0.007],
          [0.11, 1.36, 0, 0.023, 0.007],
          [0.115, 1.28, 0, 0.02, 0.006],
          [0.125, 1.2, 0, 0.015, 0.005],
          [0.142, 1.12, 0, 0.013, 0.004],
          [0.158, 1.08, -0.01, 0.013, 0.004],
          [0.15, 1.06, 0.07, 0.013, 0.004],
          [0.12, 1.05, 0.14, 0.013, 0.004],
        ].map(([x, y, z, a, b], i) =>
          i > 4 && i < 10
            ? [s * x * w, y, -deep(x * w, y), a, b]
            : [s * x * w, y + (i > 0 && i < 5 ? ease(y) * 0.6 : 0), z, a, b],
        ),
        chest,
        {
          slot: SLOT.bag,
          shade: 0.9,
          seg: 6,
          box: 4,
          out: (x, y, z) => [x * (y > 1.44 ? 0.2 : 1), Math.max(0, y - 1.38) * 5, z],
        },
      )
    shape.sweep(
      [
        [-0.035, 1.435, 0.165, 0.008, 0.004],
        [-0.02, 1.468, 0.165, 0.008, 0.004],
        [0.02, 1.468, 0.165, 0.008, 0.004],
        [0.035, 1.435, 0.165, 0.008, 0.004],
      ],
      chest,
      { slot: SLOT.bag, seg: 5, out: (x, y) => [x, y - 1.42, 0] },
    )
  }
  if (outfit)
    OUTFIT_SHAPES[outfit](shape, { BONE, SLOT, spine, drape, arm, leg, deep, wear, loose, thin: slight ? 0.88 : 1 })
  return shape
}

const SKULL = [0.0755, 0.121, 0.097],
  CENTRE = [0, 1.692, -0.004],
  SIT = 0.034
const bump = (x, y, z, cx, cy, cz, r) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r))
// The face: narrow at the jaw, flat at the front, with sockets, cheeks and a chin. jaw: metres an open mouth takes the chin
// down. cheeks: how far a smile pushes them out, from 0 to 1.
function face(dx, dy, dz, jaw = 0, cheeks = 0) {
  const low = Math.max(0, -dy),
    front = Math.max(0, -dz)
  let x = dx * SKULL[0] * (1 - 0.2 * low ** 2 + 0.16 * bump(low, 0, 0, 0.78, 0, 0, 0.22)),
    y = dy * SKULL[1],
    z = dz * SKULL[2] * (dz < 0 ? 1 - 0.08 * front : 1.04 - 0.34 * low)
  z -= low * front * 0.012
  const ax = Math.abs(dx)
  z +=
    0.0095 * bump(ax, dy, 0, 0.4, 0.07, 0, 0.2) * front -
    0.006 * bump(ax, dy, 0, 0.5, -0.24, 0, 0.24) * front -
    0.008 * bump(ax, dy, 0, 0, -0.88, 0, 0.24) * front -
    0.004 * bump(ax, dy, 0, 0.35, 0.3, 0, 0.22) * front -
    0.009 * cheeks * bump(ax, dy, 0, 0.55, -0.2, 0, 0.2) * front
  y -= jaw * dropped(CENTRE[1] + y) * Math.min(1, front * 2.5)
  return [CENTRE[0] + x, CENTRE[1] + y, CENTRE[2] + z]
}
// How far forward the skin is at a spot on the front of the face at rest.
function skinAt(x, y) {
  const dy = (y - CENTRE[1]) / SKULL[1],
    dx = x / face(1, dy, 0)[0]
  return face(dx, dy, -Math.sqrt(1 - dx * dx - dy * dy))[2]
}
// Everything above the neck is drawn round 1.692. This sets it down on the shoulders at its real size.
function sit(shape) {
  for (let i = 0; i < shape.at.length; i += 3) {
    const k = smooth(1.5, 1.58, shape.at[i + 1]),
      big = 1 + 0.07 * k
    shape.at[i] *= big
    shape.at[i + 1] = lerp(shape.at[i + 1], CENTRE[1] - SIT + (shape.at[i + 1] - CENTRE[1]) * big, k)
    shape.at[i + 2] *= big
  }
  return shape
}
// The parts of a face that move. pose: { eyes, brows, mouth }, by their names in faces-shape.js.
function addFace(shape, pose) {
  const on = BONE.head
  sculpt(
    shape,
    {
      SLOT,
      on,
      skinAt,
      head: (jaw, cheeks) =>
        shape.ball((x, y, z) => face(x, y, z, jaw, cheeks), on, {
          slot: SLOT.skin,
          seg: 30,
          rows: 24,
          shade: (x, y, z) =>
            1 - 0.2 * smooth(-0.6, -0.95, y) - (z < 0 ? 0.1 * bump(Math.abs(x), y, 0, 0.4, 0.07, 0, 0.16) : 0),
        }),
    },
    pose,
  )
  return shape
}
// Every pose of a face, for both levels of detail.
export const facePoses = () =>
  once('face poses', () => posePicture([FINE, ROUGH], (detail, pose) => sit(addFace(new Shape(detail), pose))))
function buildHead({ hair, hat, slight, gear, over, hood, outfit }, detail) {
  const shape = new Shape(detail),
    on = BONE.head,
    neck = (x, y) => {
      const k = smooth(1.48, 1.57, y)
      return [BONE.chest, 1 - k, on, k]
    },
    r = slight ? 0.046 : 0.053
  shape.tube(
    [
      [0, 1.44, 0.012, r * 1.25, r * 1.1],
      [0, 1.49, 0.012, r * 1.06, r * 1.04],
      [0, 1.54, 0.01, r, r],
      [0, 1.6, 0.008, r, r],
      [0, 1.64, 0.01, r * 0.9, r * 0.9],
    ],
    neck,
    { slot: SLOT.skin, seg: 14 },
  )
  shape.column = facePoses().starts.get(detail)
  addFace(shape, AT_REST)
  // Nose
  shape.sweep(
    [
      [0, 1.7, -0.083, 0.003, 0.003],
      [0, 1.694, -0.0885, 0.006, 0.006],
      [0, 1.687, -0.0945, 0.0095, 0.009],
      [0, 1.68, -0.097, 0.0115, 0.0105],
      [0, 1.673, -0.094, 0.009, 0.008],
      [0, 1.668, -0.088, 0.004, 0.004],
    ],
    on,
    { slot: SLOT.skin, seg: 10, out: () => [0, 0, -1] },
  )
  // Ears
  for (const s of [-1, 1])
    shape.ball(
      (x, y, z) => [s * (0.0755 + x * s * 0.009 + Math.max(0, z) * 0.008), 1.69 + y * 0.03, 0.006 + z * 0.017],
      on,
      { slot: SLOT.skin, shade: 0.93, seg: 10, rows: 8 },
    )
  // Hair is a shell that dives under the skin below the hairline.
  const shell = (line, thick, look, spread = 0) =>
    shape.ball(
      (x, y, z) => {
        const az = Math.atan2(Math.abs(x), -z) / Math.PI,
          edge = line(az),
          k = smooth(edge - 0.09, edge + 0.1, y),
          t = thick(x, y, z),
          low = Math.max(0, -y)
        const full = [x * (SKULL[0] + t) * (1 + spread * low), y * (SKULL[1] + t), z * (SKULL[2] + t) + 0.004],
          skin = face(x, y, z)
        return [0, 1, 2].map(i => lerp(CENTRE[i] + (skin[i] - CENTRE[i]) * 0.93, CENTRE[i] + full[i], k))
      },
      on,
      { seg: 34, rows: 26, ...look },
    )
  // Hairline height by how far round you go: brow, temple, ear, nape.
  const line = (brow, temple, ear, nape) => az =>
    az < 0.25
      ? lerp(brow, temple, smooth(0.08, 0.25, az))
      : az < 0.55
        ? lerp(temple, ear, smooth(0.25, 0.42, az))
        : lerp(ear, nape, smooth(0.55, 0.8, az))
  const covered = hat || (gear && !over),
    flat = covered ? 0.55 : 1,
    tuft = (x, y, z) => Math.sin(x * 19 + z * 7) * Math.sin(z * 17 + y * 5) * 0.0022
  const styles = {
    short: [
      line(0.56, 0.5, 0.06, -0.5),
      (x, y, z) => (y > 0 ? 0.012 + 0.012 * y + 0.005 * Math.max(0, -z) : 0.008) * flat + tuft(x, y, z),
    ],
    crop: [line(0.6, 0.5, 0.1, -0.42), () => 0.0055 * flat],
    bob: [line(0.6, 0.1, -0.8, -0.78), (x, y, z) => (y > 0.3 ? 0.014 * flat : 0.02) + tuft(x, y, z) * 0.7, {}, 0.22],
    long: [line(0.6, 0.12, -0.5, -0.8), (x, y, z) => (y > 0.3 ? 0.013 * flat : 0.016) + tuft(x, y, z) * 0.7, {}, 0.14],
    tail: [line(0.58, 0.46, 0.05, -0.45), (x, y, z) => 0.008 * flat + Math.max(0, z) * 0.004],
    bun: [line(0.58, 0.46, 0.05, -0.45), () => 0.009 * flat],
    curls: [
      line(0.52, 0.42, -0.05, -0.62),
      (x, y, z) =>
        0.03 * (covered && y > 0.25 ? 0.2 : 1) + Math.sin(x * 23) * Math.sin(y * 21 + 1) * Math.sin(z * 22 + 2) * 0.008,
    ],
  }[hair]
  if (!hood) shell(styles[0], styles[1], { slot: SLOT.hair, ...styles[2], shade: (x, y) => 0.9 + 0.1 * y }, styles[3])
  const flow = (x, y) => {
    const k = smooth(1.42, 1.6, y)
    return [BONE.chest, 1 - k, on, k]
  }
  if (!hood && hair === 'long')
    shape.sweep(
      [
        [0, 1.72, 0.07, 0.06, 0.03],
        [0, 1.64, 0.078, 0.08, 0.032],
        [0, 1.55, 0.083, 0.088, 0.03],
        [0, 1.46, 0.1, 0.092, 0.026],
        [0, 1.37, 0.123, 0.088, 0.02],
        [0, 1.31, 0.128, 0.07, 0.013],
        [0, 1.295, 0.127, 0.05, 0.005],
      ],
      flow,
      { slot: SLOT.hair, seg: 16, box: 2.4, out: () => [0, 0, 1], shade: 0.88 },
    )
  if (!hood && hair === 'tail')
    shape.sweep(
      [
        // Under a costume hat it is tied lower, clear of the brim.
        ...(gear && !over
          ? [
              [0, 1.668, 0.085, 0.016, 0.014],
              [0, 1.67, 0.115, 0.024, 0.017],
              [0, 1.662, 0.14, 0.03, 0.02],
            ]
          : [
              [0, 1.742, 0.092, 0.016, 0.016],
              [0, 1.748, 0.118, 0.024, 0.022],
              [0, 1.72, 0.145, 0.03, 0.025],
            ]),
        [0, gear && !over ? 1.63 : 1.65, 0.155, 0.032, 0.025],
        [0, 1.57, 0.15, 0.028, 0.021],
        [0, 1.5, 0.142, 0.018, 0.014],
        [0, 1.47, 0.138, 0.006, 0.005],
      ],
      flow,
      { slot: SLOT.hair, seg: 10, out: (x, y) => [0, y > 1.7 ? 1 : 0, 1], shade: 0.9 },
    )
  if (!hood && hair === 'bun')
    shape.egg(0, covered ? 1.69 : 1.775, covered ? 0.12 : 0.092, 0.036, 0.034, 0.033, on, {
      slot: SLOT.hair,
      seg: 14,
      rows: 10,
      shade: 0.9,
    })
  if (hat)
    shell(
      hat === 'cap' ? line(0.44, 0.42, 0.3, 0.12) : line(0.36, 0.3, 0.1, 0.02),
      (x, y) => (hat === 'cap' ? 0.02 : 0.021 + 0.012 * Math.max(0, y)),
      { slot: SLOT.hat },
    )
  const band = (y0, y1, grow, look) =>
    shape.tube(
      [
        [0, y0 - 0.002, 0.001, 0.083, 0.104],
        [0, y0, 0.001, 0.084 + grow, 0.105 + grow],
        [0, y1, 0.001, 0.083 + grow, 0.103 + grow],
        [0, y1 + 0.003, 0.001, 0.078, 0.098],
      ].map(([x, y, z, a, b]) => [x, y, z, a, b, b + 0.006]),
      on,
      { slot: SLOT.hat, seg: 26, ...look },
    )
  if (hat === 'beanie') band(1.718, 1.757, 0.012, { shade: 0.82 })
  if (hat === 'cap')
    shape.sweep(
      [
        [0, 1.752, -0.075, 0.07, 0.006],
        [0, 1.753, -0.1, 0.076, 0.0055],
        [0, 1.748, -0.13, 0.07, 0.005],
        [0, 1.742, -0.155, 0.05, 0.0045],
        [0, 1.739, -0.166, 0.02, 0.003],
      ],
      on,
      { slot: SLOT.hat, shade: 0.85, seg: 14 },
    )
  if (hood) HOOD_SHAPES[outfit](shape, { SLOT, on, neck, shell, line })
  if (gear) HAT_SHAPES[gear](shape, { SLOT, on })
  return sit(shape)
}

/* ---------- Colours ---------- */
const SHOES = [0xd9d6cf, 0x2a2b2e, 0x8c2f2a, 0x34507a, 0x6b6f74, 0x6a4a30],
  BAGS = [0x2b2d30, 0x2f4536, 0x39435a, 0x6b3029, 0x77623f],
  HATTED = [0x2a2c31, 0x7a2e2b, 0x34507a, 0xa87b2e, 0x4c5a45, 0x8b8f94]

// Everything about someone's looks, worked out from one number so all players see the same person. Whatever they chose
// themselves (look-logic.js) goes on top. The rolls stay the same either way, so nothing else about them changes.
export function style(look = 0) {
  const { look: number, chosen } = split(look)
  return chosen ? choosing(rolled(number), choicesOf(chosen)) : rolled(number)
}
function choosing(own, want) {
  const top = want.top ?? own.top,
    asked = want.bottom ?? own.bottom,
    // A coat hangs open over the legs, and only trousers are drawn that high.
    bottom = top === 'coat' && !LONG.includes(asked) ? 'trousers' : asked,
    skin = want.skin ?? own.colors.skin,
    slight = want.body ?? own.slight
  return {
    ...own,
    ...{ slight, top, bottom },
    tall: slight === own.slight ? own.tall : own.tall + tallness(slight) - tallness(own.slight),
    hair: want.hair ?? own.hair,
    hat: want.hair ? '' : own.hat, // it would hide the hair they asked for
    colors: {
      ...own.colors,
      skin,
      top: want.topColour ?? own.colors.top,
      legs: want.legsColour ?? own.colors.legs,
      hair: want.hairColour ?? own.colors.hair,
      shin: bottom === 'skirt' && own.colors.shin === TIGHTS ? TIGHTS : skin,
    },
  }
}
const TIGHTS = 0x1d1e22,
  tallness = slight => (slight ? 0.955 : 0.985)
function rolled(look) {
  const roll = chance(Math.imul((Math.abs(Math.trunc(look)) || 0) + 1, 0x9e3779b1) ^ 0x5bd1e995)
  const one = list => list[Math.floor(roll() * list.length)],
    odds = pairs => {
      let r = roll() * pairs.reduce((n, p) => n + p[1], 0)
      for (const [v, w] of pairs) if ((r -= w) < 0) return v
      return pairs[0][0]
    }
  const slight = roll() < 0.5,
    top = odds([
      ['hoodie', 38],
      ['jacket', 30],
      ['tee', 18],
      ['coat', 14],
    ])
  const bottom =
    top === 'coat'
      ? odds([
          ['trousers', 6],
          ['slim', 4],
        ])
      : odds([
          ['trousers', 52],
          ['slim', 24],
          ['shorts', top === 'tee' ? 26 : 10],
          ['skirt', slight ? 20 : 3],
        ])
  const hair = slight
    ? odds([
        ['long', 32],
        ['tail', 24],
        ['bob', 18],
        ['bun', 14],
        ['curls', 8],
        ['short', 4],
      ])
    : odds([
        ['short', 56],
        ['crop', 22],
        ['curls', 14],
        ['long', 5],
        ['bun', 3],
      ])
  const hat =
      hair === 'curls' || hair === 'bun'
        ? ''
        : odds([
            ['', 72],
            ['beanie', 17],
            ['cap', 11],
          ]),
    bag = roll() < 0.55,
    skin = one(SKIN),
    leg = one(LEGS),
    shirt = one(top === 'coat' ? COATS : top === 'tee' ? TEES : CLOTH)
  return {
    slight,
    top,
    bottom,
    hair,
    hat,
    bag,
    tall: tallness(slight) + roll() * 0.045,
    seed: roll() * 100,
    colors: {
      top: shirt,
      trim: one([0xd8d5cc, 0x8f9499, 0x1b1c1f]),
      legs: leg,
      skin,
      hair: one(HAIR),
      shoe: one(SHOES),
      sole: one([0xe6e3db, 0xe6e3db, 0x34363a]),
      bag: one(BAGS),
      hat: one(HATTED),
      dark: 0x1a1210,
      white: 0xe9e5df,
      shin: bottom === 'skirt' && roll() < 0.55 ? TIGHTS : skin,
      under: one([0xd8d5cc, 0x2b2d32, 0x6d7480]),
      gob: 0x2a0c0d,
      tongue: 0xb8525a,
    },
  }
}
// A shop dummy in pale wood, for costumes that stand around campus waiting to be found.
const WOOD = 0xc9ab82,
  DUMMY = {
    ...style(0),
    ...{ slight: false, top: 'tee', bottom: 'slim', hair: 'crop', hat: '', bag: false, tall: 1 },
    // Its eyes are painted on. Costumes use the same two colours for theirs.
    colors: { ...Object.fromEntries(SLOTS.map(slot => [slot, WOOD])), dark: 0x1a1210, white: 0xe9e5df },
  }
const SHINE = { skin: 0.58, hair: 0.62, shoe: 0.7, sole: 0.75, bag: 0.78, dark: 0.25, white: 0.35 }
const colour = new THREE.Color()

/* ---------- Materials ---------- */
// Where someone's prints start in the spare room of their bone texture, after the bones and the colours.
const KEPT = BONES.length * 4 + SLOTS.length
// And their face, right after those.
export const FACE = KEPT + PRINT_SLOTS
// Shader code: kept(i) is the four numbers in slot i, counted from the first print.
const READ_KEPT = `vec4 kept(int i) { int wide = textureSize(boneTexture, 0).x, spot = ${KEPT} + i; return texelFetch(boneTexture, ivec2(spot % wide, spot / wide), 0); }`
const paint = s => {
  s.uniforms.uPrints = { value: atlas() }
  s.uniforms.uPoses = { value: facePoses().picture }
  s.vertexShader = s.vertexShader
    .replace(
      '#include <common>',
      '#include <common>\nattribute vec2 tint; attribute vec2 moves; varying vec4 vTint; varying vec3 vRest; varying float vCloth; varying float vPlace;',
    )
    .replace(
      '#include <skinning_pars_vertex>',
      `#include <skinning_pars_vertex>\nuniform highp sampler2D uPoses;\n${READ_KEPT}`,
    )
    .replace(
      '#include <beginnormal_vertex>',
      `#include <beginnormal_vertex>\nvec3 placed = position;${MOVED(PRINT_SLOTS)}`,
    )
    .replace('#include <begin_vertex>', 'vec3 transformed = placed;')
    .replace(
      '#include <skinbase_vertex>',
      `#include <skinbase_vertex>
      int wide = textureSize(boneTexture, 0).x, spot = ${BONES.length * 4} + int(tint.x + .5);
      vTint = texelFetch(boneTexture, ivec2(spot % wide, spot / wide), 0); vTint.rgb *= tint.y;
      vRest = position; vCloth = tint.x == 4. ? 2. : tint.x < 2.5 && tint.x != 1. ? 1. : 0.;
      int slot = int(tint.x + .5), pull = int(skinIndex.x);
      vPlace = slot == ${SLOT.bag} ? 3. : slot == ${SLOT.hat} || slot == ${SLOT.cap} ? 4. : slot == ${SLOT.skin} ? 0. : pull >= ${BONE.armL} && pull <= ${BONE.gripR} ? 2. : slot == ${SLOT.legs} && pull >= ${BONE.thighL} ? 5. : slot == ${SLOT.top} ? 1. : 0.;`,
    )
  // Cloth gets folds, deepest at the elbows, knees and waist. They fade out before they would shimmer.
  s.fragmentShader = s.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec4 vTint; varying vec3 vRest; varying float vCloth; varying float vPlace;
      uniform highp sampler2D boneTexture;
      ${READ_KEPT}
      ${PRINT}`,
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      diffuseColor.rgb *= vTint.rgb;
      print(diffuseColor.rgb, vRest, int(vPlace + .5));
      if (vCloth > 1.5) { float a = atan(vRest.x, vRest.z + .01) * 26. + vRest.y * 9.; diffuseColor.rgb *= 1. + .2 * (sin(a) * .5 + sin(a * 2.7 + 1.) * .5) * (1. - smoothstep(.002, .008, fwidth(vRest.y) + fwidth(vRest.x))); }`,
    )
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vTint.a;')
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      float far = max(fwidth(vRest.y), max(fwidth(vRest.x), fwidth(vRest.z)));
      if (vCloth > .5 && vCloth < 1.5 && far < .012) {
        vec3 q = vRest * vec3(1., 1., 1.3);
        float bend = .35 + exp(-pow((q.y - 1.13) * 11., 2.)) + exp(-pow((q.y - .5) * 10., 2.)) + .8 * exp(-pow((q.y - .16) * 14., 2.)) + .5 * exp(-pow((q.y - .93) * 14., 2.));
        float fold = (sin(q.y * 74. + sin(q.x * 31. + q.z * 23.) * 2.2) * .5 + sin(q.y * 41. - q.x * 38. + sin(q.z * 37.) * 1.7) * .5) * .0021 * bend;
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px);
        float det = dot(px, r1);
        vec3 slope = sign(det) * (dFdx(fold) * r1 + dFdy(fold) * r2);
        normal = normalize(mix(normal, normalize(abs(det) * normal - slope), 1. - smoothstep(.004, .012, far)));
      }`,
    )
}
const solid = () =>
  once('solid', () =>
    shared(
      Object.assign(new THREE.MeshStandardMaterial(), {
        onBeforeCompile: paint,
        customProgramCacheKey: () => 'person',
      }),
    ),
  )
const ghostly = () =>
  once('ghost', () =>
    shared(new THREE.MeshBasicMaterial({ color: 0xffb47a, transparent: true, opacity: 0.34, depthWrite: false })),
  )
// Draws nothing but still casts a shadow: your own head, seen from inside it.
export const unseen = once('unseen', () =>
  shared(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })),
)

/* ---------- Putting someone together ---------- */
// look is a number, 'dummy', or a ready-made style, like the students' in students.js. wear is a costume, from costumes.js. It goes into the same two shapes, so it costs nothing extra to draw.
export function shapePerson(root, look, ghost, wear = '') {
  let own = look === 'dummy' ? DUMMY : typeof look === 'object' ? look : style(ghost ? 0 : look),
    worn = wear
  const joints = {}
  const bones = BONES.map(([name, parent, x, y, z]) => {
    const b = (joints[name] = new THREE.Bone()),
      p = BONES[BONE[parent]] ?? [0, 0, 0, 0, 0]
    b.name = name
    b.position.set(x - p[2], y - p[3], z - p[4])
    ;(parent ? joints[parent] : root).add(b)
    return b
  })
  joints.all.scale.setScalar(own.tall)
  const skeleton = new THREE.Skeleton(bones, INVERSES).computeBoneTexture()
  const mesh = () => {
    const m = new THREE.SkinnedMesh(undefined, ghost ? ghostly() : solid())
    m.bind(skeleton, new THREE.Matrix4())
    m.boundingSphere = REACH
    m.castShadow = m.receiveShadow = !ghost
    root.add(m)
    return m
  }
  const body = mesh(),
    head = mesh()
  let s, wears, tops
  // Seen from a few steps away: head and body in one piece, with far fewer corners.
  const shape = () => {
    const rough = Boolean(root.userData.rough)
    body.geometry = rough
      ? once(`rough ${wears} ${tops}`, () => buildBody(s, ROUGH).add(buildHead(s, ROUGH)).done())
      : once(`body ${wears}`, () => buildBody(s, FINE).done())
    if (!rough) head.geometry = once(`head ${tops}`, () => buildHead(s, FINE).done())
    head.visible = !rough
  }
  const plain = on => {
    if (root.userData.rough === on) return
    root.userData.rough = on
    shape()
  }
  // Puts a costume on, or '' for their own clothes. The same body keeps moving, so this can happen at any time.
  const dress = wear => {
    s = dressed(own, (worn = wear))
    wears = [s.top, s.bottom, s.bag, s.slight, s.outfit, s.arms, s.scarf].join(' ')
    // Nobody sees the hair under a hood, so everyone in one can share it.
    tops = [s.hood ? '' : s.hair, s.hat, s.slight, s.gear, s.hood && s.outfit].join(' ')
    SLOTS.forEach((slot, i) => {
      colour.set(s.colors[slot] ?? 0)
      const rough = s.shine?.[slot] ?? SHINE[slot] ?? 0.88
      skeleton.boneMatrices.set([colour.r, colour.g, colour.b, rough], (BONES.length * 4 + i) * 4)
    })
    writePrints(skeleton.boneMatrices, KEPT * 4, s.prints)
    skeleton.boneTexture.needsUpdate = true
    shape()
  }
  dress(wear)
  // Moves their face towards { eyes, brows, mouth }, by their names in faces-shape.js, or puts it there at once if there is
  // no dt. The bone texture goes to the graphics chip again every frame anyway, so this costs nothing more.
  const express = (face, dt) => writeFace(skeleton.boneMatrices, FACE * 4, face, dt)
  // Turns the same body into someone else, in the same costume, and gives back their style.
  const become = look => {
    own = style(look)
    joints.all.scale.setScalar(own.tall)
    dress(worn)
    return own
  }
  return { joints, body, head, plain, dress, become, express, style: own }
}
// A phone that turns up in the right hand only when it is needed.
export function phoneProp(hand) {
  const m = new THREE.Mesh(
    once('phone', () => shared(new THREE.BoxGeometry(0.009, 0.15, 0.073))),
    once('phone paint', () =>
      shared(new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.25, emissive: 0x2a3b4d })),
    ),
  )
  m.position.set(-0.028, -0.115, -0.008)
  m.castShadow = true
  hand.add(m)
  return m
}
// Two straight fingers for the right hand, for scissors. The hand's own four all curl together.
export function twoFingers(hand, skin) {
  const m = new THREE.Mesh(
    once('two fingers', () => {
      const parts = [
        [-0.031, -0.2, 0.074],
        [-0.0105, 0.16, 0.083],
      ].map(([z, tilt, long]) =>
        new THREE.CapsuleGeometry(0.0092, long, 4, 8)
          .translate(0, -long / 2, 0)
          .rotateX(tilt)
          .translate(-0.002, -0.078, z),
      )
      return shared(mergeGeometries(parts))
    }),
    new THREE.MeshStandardMaterial({ color: skin, roughness: SHINE.skin }),
  )
  m.castShadow = m.receiveShadow = true
  hand.add(m)
  return m
}
