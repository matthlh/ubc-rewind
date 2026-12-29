// The ground: laser-scanned heights, painted with UBC's survey of every road, path, lawn and bed.
import * as THREE from 'three'
import { fetchAgain } from '../engine/again.js'
import { breathe, tired } from '../engine/breathe.js'
import { screen } from './edge-logic.js'
import { onto } from '../engine/lines.js'
import { addTo } from '../engine/maths.js'
import { passPlace } from '../engine/shader.js'
import { groundMesh, GRID, STEP, X0, Z0 } from './ground-mesh.js'
import { NOISE, pictures, stack } from '../buildings/facade.js'
import { fixed } from '../engine/herd.js'
import { cutGround } from '../buildings/inside-logic.js'
import { farLight } from '../engine/sunlight.js'
import { skyLook, wetGround } from './light.js'

const SIZE = (GRID - 1) * STEP
export const SEA = 0.6
// Humps the scan left under the low part of the Totem Park house c̓əsnaʔəm leləm̓, up to 2.4 m high, which came up through
// its walls. The ground around them is flat. [x, z, how far they reach, the height of the ground around].
const HUMPS = [
  [74.4, 934, 10, 78.85],
  [72.5, 960, 9, 78.6],
]
// What stands on the ground is drawn first, at 0, so the ground behind it costs nothing. The sky and the mountains fill what is left.
export const ORDER = { trees: 1, ground: 2, sea: 3, sky: 90, peaks: 91 }
// Put these on the far wall of the view, behind everything that has depth.
export const FAR_WALL = 'gl_Position.z = gl_Position.w;'

async function unpack(url) {
  const res = await fetchAgain(url)
  if (!res.ok) return null
  return new Int16Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}

export class Land {
  static async load(id) {
    const [ground, far, trees, beach] = await Promise.all([
      ...['ground', 'far', 'trees'].map(n => unpack(`/campuses/${id}.${n}.gz`).catch(() => null)),
      fetchAgain(`/campuses/${id}.beach.json`)
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
    return new Land(ground, far, trees, beach)
  }
  // Heights arrive as differences along each row, because small numbers compress well.
  constructor(ground, far, trees, beach = null) {
    this.flat = !ground
    this.far = far
    if (trees) {
      this.trees = []
      for (let i = 0; i < trees.length; i += 4)
        this.trees.push([trees[i] / 10, trees[i + 1] / 10, trees[i + 2] / 10, trees[i + 3]])
      this.trees.push(...screen(this.trees))
    }
    if (!ground) return
    this.h = new Float32Array(GRID * GRID)
    for (let j = 0, k = 0; j < GRID; j++)
      for (let i = 0, v = 0; i < GRID; i++, k++) {
        v = (v + ground[k]) & 65535
        this.h[k] = v / 100 - 10
      }
    for (const hump of HUMPS) this.shave(...hump)
    this.beach = beach
    if (beach) this.trails(beach.trails)
  }
  shave(x, z, reach, y) {
    for (let j = Math.ceil((z - reach - Z0) / STEP); Z0 + j * STEP < z + reach; j++)
      for (let i = Math.ceil((x - reach - X0) / STEP); X0 + i * STEP < x + reach; i++) {
        const d = Math.hypot(X0 + i * STEP - x, Z0 + j * STEP - z) / reach,
          k = j * GRID + i
        if (d < 1 && this.h[k] > y) this.h[k] += (y - this.h[k]) * Math.min(1, (1 - d) * 4)
      }
  }
  // The trails down to the beach. The scan only knows the ground to a metre or two, too rough to climb, so each trail gets
  // a smooth floor of its own, and the hillside is cut or filled to meet it. Has to happen before the ground is drawn.
  trails(list) {
    this.decks = new Map()
    const shape = new Map()
    for (const t of list) {
      const line = []
      for (const [kind, ...f] of t.parts)
        for (let i = 0; i + 3 < f.length; i += 2) {
          const n = Math.max(1, Math.round(Math.hypot(f[i + 2] - f[i], f[i + 3] - f[i + 1])))
          for (let k = line.length ? 1 : 0; k <= n; k++) {
            const x = f[i] + ((f[i + 2] - f[i]) * k) / n,
              z = f[i + 1] + ((f[i + 3] - f[i + 1]) * k) / n
            line.push({ x, z, y: this.at(x, z), kind })
          }
        }
      // Even out the climb over about 9 m each way, and keep both ends where the ground is.
      const raw = line.map(p => p.y),
        end = raw.length - 1,
        get = i => (i < 0 ? 2 * raw[0] - raw[-i] : i > end ? 2 * raw[end] - raw[2 * end - i] : raw[i])
      line.forEach((p, i) => {
        let sum = 0,
          all = 0
        for (let d = -9; d <= 9; d++) {
          const w = Math.exp(-(d * d) / 32)
          sum += get(i + d) * w
          all += w
        }
        p.y = i && i < end ? sum / all : raw[i]
      })
      t.line = line
      const half = t.wide / 2
      for (let i = 0; i < end; i++) {
        const a = line[i],
          b = line[i + 1],
          deck = { a, b, half }
        const reach = (r, step, see) => {
          for (let v = Math.floor((Math.min(a.z, b.z) - r - Z0) / step); v <= (Math.max(a.z, b.z) + r - Z0) / step; v++)
            for (
              let u = Math.floor((Math.min(a.x, b.x) - r - X0) / step);
              u <= (Math.max(a.x, b.x) + r - X0) / step;
              u++
            )
              see(u, v)
        }
        reach(half + 0.8, 4, (u, v) => {
          addTo(this.decks, v * 1100 + u, deck)
        })
        reach(half + 6.5, STEP, (u, v) => {
          const n = onto(a.x, a.z, b.x, b.z, X0 + u * STEP, Z0 + v * STEP),
            k = v * GRID + u,
            old = shape.get(k)
          if (n.d < half + 6.5 && !(old && old[0] <= n.d)) shape.set(k, [n.d, a.y + (b.y - a.y) * n.t, half])
        })
      }
    }
    for (const [k, [d, y, half]] of shape) {
      const t = Math.max(0, Math.min(1, (d - half - 2.2) / 4.3))
      this.h[k] += (y - 0.14 - this.h[k]) * (1 - t * t * (3 - 2 * t))
    }
  }
  // The trail floor here: { d: metres past its side, y }, or null. Where a trail doubles back, both legs share the height,
  // more from the nearer one, so there is no jump between them.
  deck(x, z) {
    let near = Infinity,
      sum = 0,
      all = 0
    for (const { a, b, half } of this.decks?.get(Math.floor((z - Z0) / 4) * 1100 + Math.floor((x - X0) / 4)) ?? []) {
      const n = onto(a.x, a.z, b.x, b.z, x, z),
        reach = half + 0.8
      if (n.d >= reach) continue
      const w = (1 - n.d / reach) ** 2 / (n.d * n.d + 0.08)
      sum += (a.y + (b.y - a.y) * n.t) * w
      all += w
      near = Math.min(near, n.d - half)
    }
    return all ? { d: near, y: sum / all } : null
  }
  // high is the height of something that may be upstairs in a building. Without it you get the ground floor.
  at(x, z, high) {
    if (this.flat) return 0
    if (this.floors) for (const f of this.floors) if (f.near(x, z)) return f.floorAt(x, z, this.bare(x, z), high)
    const y = this.bare(x, z),
      // Every trail is in the west, so most of the map skips the search.
      deck = x < 160 && this.decks ? this.deck(x, z) : null
    return deck ? y + (deck.y - y) * Math.min(1, 1 - deck.d / 0.8) : y
  }
  // The ground without the trails on it.
  bare(x, z) {
    const u = Math.max(0, Math.min(GRID - 1.001, (x - X0) / STEP)),
      v = Math.max(0, Math.min(GRID - 1.001, (z - Z0) / STEP)),
      i = u | 0,
      j = v | 0,
      f = u - i,
      g = v - j,
      k = j * GRID + i,
      h = this.h
    return (h[k] * (1 - f) + h[k + 1] * f) * (1 - g) + (h[k + GRID] * (1 - f) + h[k + GRID + 1] * f) * g
  }
}

// Once the graphics chip has its own copy, let go of ours. Together they were too much for a phone, which then reloads the page.
// Only for shapes that never change and that nothing reads later.
const NOTHING = new Float32Array(0)
function letGo() {
  const { buffer } = this.array
  this.array = NOTHING
  empty(buffer)
}
// Gives the memory back now. Otherwise it waits for the browser to tidy up, which may be long after the page has run out.
export const empty = buffer => buffer.transfer?.(0)
export function sendOnce(g) {
  // The renderer measures a shape the first time it draws it, so do that while the points are still here.
  if (!g.boundingSphere) g.computeBoundingSphere()
  for (const a of [g.index, ...Object.values(g.attributes)]) a?.onUpload(letGo)
  return g
}

// Cut a big mesh into pieces that share one set of points, so whatever is behind you is never drawn.
// size is how wide each square is, or a function that numbers the piece a point belongs to.
export function chunks(g, size) {
  const p = g.attributes.position.array,
    index = g.index?.array,
    n = index?.length ?? p.length / 3,
    pieces = new Map(),
    of = new Uint16Array(n / 3),
    number = typeof size === 'function' ? size : (x, z) => Math.floor(x / size) * 65536 + Math.floor(z / size)
  for (let i = 0; i < n; i += 3) {
    const a = (index ? index[i] : i) * 3,
      key = number(p[a], p[a + 2])
    let piece = pieces.get(key)
    if (!piece) pieces.set(key, (piece = { i: pieces.size, n: 0 }))
    piece.n += 3
    of[i / 3] = piece.i
  }
  const parts = [...pieces.values()].map(({ n }) => ({ index: new Uint32Array(n), n: 0, box: new THREE.Box3() }))
  for (let i = 0; i < n; i++) {
    const part = parts[of[(i / 3) | 0]],
      { min, max } = part.box,
      id = index ? index[i] : i,
      x = p[id * 3],
      y = p[id * 3 + 1],
      z = p[id * 3 + 2]
    part.index[part.n++] = id
    if (x < min.x) min.x = x
    if (y < min.y) min.y = y
    if (z < min.z) min.z = z
    if (x > max.x) max.x = x
    if (y > max.y) max.y = y
    if (z > max.z) max.z = z
  }
  return parts.map(({ index, box }) => {
    const part = new THREE.BufferGeometry()
    for (const k in g.attributes) part.setAttribute(k, g.attributes[k])
    part.setIndex(new THREE.BufferAttribute(index, 1))
    part.boundingBox = box
    part.boundingSphere = box.getBoundingSphere(new THREE.Sphere())
    return sendOnce(part)
  })
}

/* ---------- What covers the ground ---------- */
// Two pictures seen from above say what each spot is made of: one of the whole campus, one sharp one around you.
// Each colour channel is a surface, so edges stay crisp and cost nothing extra to draw.
// An empty picture on the graphics chip, to copy others into.
export function blank(renderer, width, height, options) {
  const t = new THREE.DataTexture(null, width, height)
  Object.assign(t, {
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
    needsUpdate: true,
    ...options,
  })
  t.source.dataReady = false
  renderer.initTexture(t)
  return t
}
const COVER = { road: 0, path: 1, paver: 2, gravel: 3, bed: 4, lawn: 5, water: 6, wood: 7 }
class Cover {
  constructor(renderer, layers, trees, small) {
    this.renderer = renderer
    this.scene = new THREE.Scene()
    const position = [],
      what = []
    for (const [kind, list] of layers)
      for (const v of list) {
        position.push(v[0], 0, v[1])
        what.push(COVER[kind])
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    g.setAttribute('what', new THREE.Float32BufferAttribute(what, 1))
    const mesh = new THREE.Mesh(
      sendOnce(g),
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
        vertexShader:
          'in float what; flat out int w; void main(){ w = int(what + .5); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:
          'precision highp float; flat in int w; layout(location=0) out vec4 a; layout(location=1) out vec4 b; void main(){ a = vec4(w==0, w==1, w==2, w==3); b = vec4(w==4, w==5, w==6, w==7); }',
      }),
    )
    mesh.frustumCulled = false
    this.scene.add(mesh)
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10)
    this.camera.up.set(0, 0, -1)
    const target = size => {
      const t = new THREE.WebGLRenderTarget(size, size, {
        count: 2,
        samples: 4,
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        anisotropy: 8,
      })
      for (const x of t.textures)
        Object.assign(x, {
          generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter,
          anisotropy: 8,
          colorSpace: THREE.NoColorSpace,
        })
      return t
    }
    this.near = target(small ? 1024 : 2048)
    this.wide = [0, 1].map(() => blank(renderer, this.near.width * 2, this.near.width * 2, { anisotropy: 8 }))
    this.box = new THREE.Vector4(0, 0, 1, 1)
    this.reach = small ? 60 : 104
    // Smooth edges take four times the memory while drawing, so the big picture is made from four small ones.
    const part = SIZE / 4,
      at = new THREE.Vector2(),
      side = this.near.width
    for (let i = 0; i < 4; i++) {
      const [right, down] = [i % 2, i >> 1]
      this.draw(this.near, X0 + part * (1 + 2 * right), Z0 + part * (1 + 2 * down), part)
      this.wide.forEach((to, k) => {
        // The smaller versions are made once, after the last one.
        to.mipmapsAutoUpdate = i === 3
        renderer.copyTextureToTexture(this.near.textures[k], to, null, at.set(right * side, (1 - down) * side))
      })
    }
    // How much sky each spot loses to the trees above it.
    const spots = new Float32Array(trees.length * 4)
    trees.forEach(([x, z, h, kind], i) =>
      spots.set([x, z, (h || 9) * (kind === 2 ? 0.3 : 0.5) + 0.8, kind === 2 ? 0.5 : 0.42], i * 4),
    )
    const disc = new THREE.InstancedBufferGeometry()
    disc.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, 1, 1, 0, -1, -1, 0, -1, -1, 0, 1, 1, 0, 1], 3),
    )
    disc.setAttribute('at', new THREE.InstancedBufferAttribute(spots, 4))
    disc.instanceCount = trees.length
    const dim = new THREE.Mesh(
      disc,
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.ZeroFactor,
        blendDst: THREE.SrcColorFactor,
        vertexShader:
          'attribute vec4 at; varying vec3 v; void main(){ v = vec3(position.xz, at.w); gl_Position = projectionMatrix * modelViewMatrix * vec4(at.x + position.x * at.z, 0., at.y + position.z * at.z, 1.); }',
        fragmentShader:
          'varying vec3 v; void main(){ float d = max(0., 1. - length(v.xy)); gl_FragColor = vec4(vec3(1. - v.z * d * (2. - d)), 1.); }',
      }),
    )
    dim.frustumCulled = false
    const cover = this.scene,
      size = small ? 2048 : 4096
    this.scene = new THREE.Scene().add(dim)
    this.shade = new THREE.WebGLRenderTarget(size, size, {
      format: THREE.RedFormat,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    })
    this.draw(this.shade, X0 + SIZE / 2, Z0 + SIZE / 2, SIZE / 2, 0xffffff)
    this.scene = cover
    disc.dispose()
  }
  draw(target, x, z, half, empty = 0) {
    Object.assign(this.camera, { left: -half, right: half, top: half, bottom: -half })
    this.camera.position.set(x, 5, z)
    this.camera.lookAt(x, 0, z)
    this.camera.updateProjectionMatrix()
    const old = this.renderer.getRenderTarget(),
      clear = this.renderer.getClearColor(new THREE.Color()),
      alpha = this.renderer.getClearAlpha(),
      auto = this.renderer.shadowMap.autoUpdate
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.setRenderTarget(target)
    this.renderer.setClearColor(empty, empty ? 1 : 0)
    this.renderer.clear()
    this.renderer.render(this.scene, this.camera)
    this.renderer.setRenderTarget(old)
    this.renderer.setClearColor(clear, alpha)
    this.renderer.shadowMap.autoUpdate = auto
  }
  follow(x, z) {
    if (this.last && Math.hypot(x - this.last[0], z - this.last[1]) < this.reach * 0.2) return
    this.last = [x, z]
    this.draw(this.near, x, z, this.reach)
    this.box.set(x - this.reach, z - this.reach, 1 / (this.reach * 2), 1 / (this.reach * 2))
  }
}

const GROUND = [
  ['asphalt', 3.2],
  ['paving', 2.4],
  ['concrete', 3],
  ['gravel', 2],
  ['leaves', 2],
  ['grass', 2.6],
]

// Start fetching these early.
export const groundPhotos = small =>
  Promise.all(
    ['diff', 'nor'].map(kind =>
      pictures(
        GROUND.map(g => g[0]),
        kind,
        small,
      ),
    ),
  )

// The shape of the ground, worked out by a worker so the page stays free. Without workers the page does it itself.
const besides = h =>
  new Promise((done, no) => {
    const worker = new Worker(new URL('./ground-worker.js', import.meta.url), { type: 'module' })
    worker.onmessage = e => {
      done(e.data)
      worker.terminate()
    }
    worker.onerror = no
    worker.postMessage(h)
  }).catch(() => groundMesh(h))
function surface({ position, normal, index }) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(position, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
  g.setIndex(new THREE.BufferAttribute(index, 1))
  return g
}

export async function layLand({
  scene,
  renderer,
  land,
  layers,
  trees,
  uniforms,
  anisotropy,
  small,
  photos,
  holes = [],
}) {
  // The paths to the stairs are packed gravel, and nobody else's map has them.
  const gravel = (land.beach?.trails ?? []).flatMap(({ line, wide }) =>
    line.slice(1).flatMap((b, i) => {
      const a = line[i],
        l = Math.hypot(b.x - a.x, b.z - a.z) || 1,
        [ox, oz] = [(-(b.z - a.z) / l) * wide * 0.5, ((b.x - a.x) / l) * wide * 0.5]
      if (a.kind !== 'path') return []
      const [p, q, r, s] = [[a.x - ox, a.z - oz], [a.x + ox, a.z + oz], [b.x + ox, b.z + oz], [b.x - ox, b.z - oz]] // prettier-ignore
      return [p, q, r, p, r, s]
    }),
  )
  // Worked out beside the page, while the pictures are still on their way.
  const meshed = land.flat ? null : besides(land.h)
  const cover = new Cover(renderer, [...layers, ['gravel', gravel]], trees, small),
    [colour, bumps] = await photos,
    diff = await stack(renderer, colour, true, anisotropy),
    nor = await stack(renderer, bumps, false, anisotropy)
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 })
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, {
      tD: { value: diff },
      tN: { value: nor },
      wA: { value: cover.wide[0] },
      wB: { value: cover.wide[1] },
      nA: { value: cover.near.textures[0] },
      nB: { value: cover.near.textures[1] },
      uBox: { value: cover.box },
      tShade: { value: cover.shade.texture },
      uTime: uniforms.uTime,
      uWet: wetGround,
    })
    farLight(s, uniforms, 'vP', 'normalize(vUp)')
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vUp = normal;')
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      uniform highp sampler2DArray tD; uniform highp sampler2DArray tN; uniform sampler2D wA; uniform sampler2D wB; uniform sampler2D nA; uniform sampler2D nB; uniform sampler2D tShade; uniform vec4 uBox; uniform float uTime; uniform float uWet;
      varying vec3 vP; varying vec3 vUp;
      ${NOISE}
      vec3 rgb(vec2 p, float size, float layer, float turned){
        vec2 uv = p / size; vec3 a = texture(tD, vec3(uv.x, -uv.y, layer)).rgb;
        if (turned < .5) return a;
        vec2 u2 = mat2(.8, .6, -.6, .8) * uv * .37 + .31; vec3 b = texture(tD, vec3(u2, layer)).rgb;
        return mix(a, b, mix(smoothstep(.3, .7, vnoise(p * .15)) * .75, .5, smoothstep(12., 60., length(p - cameraPosition.xz)))); }
      // Round stones: which way each leans, a number of its own, and how high it stands.
      vec4 cobble(vec2 p){ vec2 c = floor(p), f = p - c, lean = vec2(0.); float a = 9., id = 0.;
        for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 o = vec2(float(i), float(j)), q = c + o; float turn = hash1(q + 53.) * 3.14, fat = .75 + .7 * hash1(q + 19.);
          vec2 d = o + vec2(hash1(q), hash1(q + 37.)) - f; d = vec2(d.x * cos(turn) + d.y * sin(turn), (d.y * cos(turn) - d.x * sin(turn)) * 1.45) * fat; float l = dot(d, d);
          if (l < a) { a = l; id = hash1(q + 71.); lean = -(o - f + vec2(hash1(q), hash1(q + 37.))); } }
        return vec4(lean, id, 1. - smoothstep(.1, .62, a)); }
      vec3 bump(vec2 p, float size, float layer){ vec2 uv = p / size; vec3 n = texture(tN, vec3(uv.x, -uv.y, layer)).xyz * 2. - 1.; return n; }`,
      )
      .replace(
        '#include <map_fragment>',
        `
        vec2 g = vP.xz; float away = length(vP - cameraPosition);
        vec2 wu = (g - vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)})) / ${SIZE.toFixed(1)}; wu.y = 1. - wu.y;
        float open = max(.3, texture2D(tShade, wu).r); vec4 A = texture2D(wA, wu), B = texture2D(wB, wu);
        vec2 nu = (g - uBox.xy) * uBox.zw; vec2 e = min(nu, 1. - nu);
        float inside = smoothstep(0., .08, min(e.x, e.y)); nu.y = 1. - nu.y;
        if (inside > 0.) { A = mix(A, texture2D(nA, nu), inside); B = mix(B, texture2D(nB, nu), inside); }
        float steep = 1. - normalize(vUp).y, big = vnoise(g * .045), mid = vnoise(g * .4), fine = vnoise(g * 3.1);
        // Lawns and beds meet along a ragged line. Roads and paths do not.
        float bed = smoothstep(.35, .65, B.r + (fine - .5) * .5 * step(.02, B.r) * step(B.r, .98));
        float hard = A.r + A.g + A.b + A.a;
        vec3 col = vec3(0.), n3 = vec3(0.); float rgh = 0.;
        float bare = clamp(1. - hard - B.r - B.g - B.b - B.a, 0., 1.);
        if (A.r > .01) {
          vec3 c = rgb(g, 3.2, 0., 1.) * vec3(.62, .61, .6);
          c *= .84 + .3 * big; c = mix(c, c * .72, smoothstep(.58, .75, vnoise(g * .11 + 9.)) * .6);   // patches where it was dug up
          float crack = abs(vnoise(g * .7 + 3. * vnoise(g * 1.9)) - .5); c *= mix(.84, 1., smoothstep(.0, .012 + away * .0006, crack));
          col += c * A.r; n3 += bump(g, 3.2, 0.) * A.r; rgh += (.86 - .1 * big) * A.r; }
        if (A.g > .01) {
          // Broomed concrete slabs, poured on a grid, which is what most of UBC's walks are.
          vec3 c = rgb(g, 3., 2., 1.); c = mix(vec3(dot(c, vec3(.33))), c, .6) * vec3(1.3, 1.24, 1.1);
          vec2 t = mat2(.8829, .4695, -.4695, .8829) * g / 1.8, f = abs(fract(t) - .5); float w = .006 + away * .0007;
          float joint = smoothstep(.5 - w * 2., .5 - w * .5, max(f.x, f.y)) * clamp(1.6 - away * .03, 0., 1.);
          c *= (.9 + .17 * hash1(floor(t))) * (1. - .45 * joint) * (.86 + .22 * mid) * (.88 + .2 * big);
          col += c * A.g; n3 += bump(g, 3., 2.) * A.g; rgh += .88 * A.g; }
        if (A.b > .01) {
          // Main Mall's paving: grey stones of mixed shades in staggered rows.
          vec2 t = mat2(.8829, .4695, -.4695, .8829) * g / vec2(.52, .26); float row = floor(t.y); t.x += .5 * mod(row, 2.) + .17 * hash1(vec2(row, 3.));
          vec2 id = floor(t), f = abs(fract(t) - .5); float w = .012 + away * .0016, seen = clamp(1.25 - away * .022, 0., 1.);
          float joint = max(smoothstep(.5 - w * 1.2, .5 - w * .2, f.x), smoothstep(.5 - w * 2.4, .5 - w * .4, f.y)), tone = hash1(id);
          vec3 c = rgb(g, 3., 2., 1.); c = vec3(dot(c, vec3(.33))) * mix(vec3(1.07, 1.06, 1.05), vec3(1.16, 1.1, 1.02), hash1(id + 7.));
          c *= mix(.94, .72 + .36 * tone + .12 * step(.8, tone), seen) * (1. - .55 * joint * seen) * (.86 + .24 * big) * (.92 + .14 * mid);
          col += c * A.b; n3 += (bump(g, 3., 2.) + vec3((hash1(id + 2.) - .5) * .1, (hash1(id + 5.) - .5) * .1, 0.) * seen) * A.b; rgh += (.74 + .12 * tone) * A.b; }
        if (A.a > .01) { col += rgb(g, 2., 3., 1.) * A.a; n3 += bump(g, 2., 3.) * A.a; rgh += .95 * A.a; }
        float soil = min(1., B.r + B.a) + bare * smoothstep(.62, .75, mid) * .5;
        if (soil > .01) { vec3 c = rgb(g, 2., 4., 1.) * vec3(.62, .55, .44); c = mix(c, vec3(.05, .075, .02) * (.7 + fine), smoothstep(.4, .7, mid * .6 + big * .4) * mix(.55, .9, B.a)); col += c * soil; n3 += bump(g, 2., 4.) * soil; rgh += soil; }
        float turf = clamp(B.g + bare - bare * smoothstep(.62, .75, mid) * .5, 0., 1.);
        if (turf > .01) {
          vec3 c = rgb(g, 2.6, 5., 1.); float l = dot(c, vec3(.3, .6, .1));
          c = mix(vec3(l), c, .6) * vec3(.4, .55, .225);
          c = mix(c, vec3(l) * vec3(.72, .7, .34), smoothstep(.5, .9, vnoise(g * .09 + 4.)) * .6);             // dry patches
          c *= .78 + .3 * mid + .12 * big;
          col += c * turf; n3 += bump(g, 2.6, 5.) * turf; rgh += turf; }
        if (B.b > .01) {
          vec2 e = vec2(.05, 0.); float r = vnoise(g * 3. + uTime * .9) + .6 * vnoise(g * 7. - uTime * 1.3), fall = exp(-away * .02);
          vec3 rip = vec3((r - vnoise((g + e) * 3. + uTime * .9) - .6 * vnoise((g + e) * 7. - uTime * 1.3)) * 2.2, (r - vnoise((g + e.yx) * 3. + uTime * .9) - .6 * vnoise((g + e.yx) * 7. - uTime * 1.3)) * 2.2, 0.) * fall;
          col += vec3(.018, .034, .036) * B.b; n3 += (vec3(0., 0., 1.) + rip) * B.b; rgh += .08 * B.b; }
        // A concrete kerb wherever a road meets anything else.
        float kerb = smoothstep(.3, .42, A.r) * smoothstep(.72, .6, A.r) * inside * step(.02, B.r + B.g + A.g + A.b + bare); col = mix(col, vec3(.3, .295, .28) * (.8 + .3 * fine), kerb * .8);
        // Sea cliffs and beach.
        float cliff = smoothstep(.2, .42, steep) * step(vP.y, 78.) * ${land.flat ? '0.' : '1.'} * (1. - min(1., hard));
        vec3 sand = mix(vec3(.36, .3, .21), vec3(.24, .2, .14), vnoise(vec2(vP.y * .9, g.x * .02))) * (.8 + .4 * fine);
        col = mix(col, mix(sand, col * .8, smoothstep(.3, .55, fine * .35 + mid * .35 + big * .5)), cliff);
        float shore = smoothstep(4.7, 3.7, vP.y + (big - .5) * 1.4) * ${land.flat ? '0.' : '1.'}, damp = 0.;
        if (shore > .01) {
          // Grey sand from the Fraser in the south, cobbles from the cliff north of Trail 4. Darker where the tide has been.
          float stony = smoothstep(-240., -400., g.y) * smoothstep(3.9, 3., vP.y + mid) * step(g.x, 200.), near = exp(-away * .05); vec3 stones = vec3(0., 0., 1.);
          float ripple = vnoise(vec2(dot(g, vec2(.8, .6)) * 3.2 + big * 5., dot(g, vec2(-.6, .8)) * .55)), grain = vnoise(g * 19.);
          vec3 c = mix(vec3(.178, .164, .139), vec3(.138, .128, .11), big) * (.8 + .22 * mid + .12 * vnoise(g * vec2(.09, .3)) + (.12 * grain + .14 * ripple) * near);
          float wrack = vP.y + (vnoise(g * .23) - .5) * .7; c = mix(c, vec3(.075, .06, .042), smoothstep(.55, .7, vnoise(g * vec2(7., 11.)) * .6 + vnoise(g * 2.1) * .4) * smoothstep(2.75, 3., wrack) * smoothstep(3.5, 3.15, wrack) * .8);   // bark and weed left by high tides
          stony = max(stony, smoothstep(.62, .75, big) * smoothstep(2.2, 1.5, vP.y) * .7);
          if (stony > .01) { vec4 k = cobble(g * 6.), l = cobble(g * 17. + 9.); k = mix(l * vec4(.6, .6, 1., .8), k, smoothstep(.3, .45, k.w) * step(.35, k.z)); float sharp = exp(-away * .1);
            vec3 s = mix(vec3(.085, .088, .088), vec3(.25, .235, .21), mix(.5, k.z * k.z, sharp)) * mix(.8, .25 + .85 * k.w, sharp) * (.75 + .5 * mid); c = mix(c, s, stony); stones = vec3(k.xy * .6 * sharp, 1.); }
          // The water runs up the sand and slides back, leaving it wet.
          float wash = ${SEA.toFixed(1)} + .035 + (.05 + .05 * sin(uTime * .55 + big * 7.)) * (.6 + .8 * vnoise(vec2(dot(g, vec2(.7, .7)) * .16, uTime * .12)));
          damp = smoothstep(1.55, .75, vP.y + big * .3); c *= mix(1., .5, damp);
          float lap = smoothstep(wash, wash - .02, vP.y); c = mix(c, vec3(.06, .078, .08), lap * .75);
          float foam = smoothstep(.05, 0., abs(vP.y - wash)) * smoothstep(.3, .85, vnoise(g * 1.6 + uTime * .1) * .6 + vnoise(g * 4.) * .4); c = mix(c, vec3(.42, .44, .43), foam * .7 * smoothstep(160., 30., away));
          damp = max(damp * .7, lap); col = mix(col, c, shore); n3 = mix(n3, mix(vec3((ripple - .5) * .25 * near, 0., 1.), stones, stony), shore); }
        // Rain darkens everything a little, and roads and paths most. Water stands on them in shallow pools.
        if (uWet > 0.) {
          float paved = min(1., hard), pool = smoothstep(.5, .68, big * .6 + mid * .4) * paved * smoothstep(.06, .02, steep);
          col *= mix(1., mix(.74, .52, paved), uWet); n3.xy *= 1. - .85 * pool * uWet; rgh = mix(rgh, mix(.45, .12, pool), paved * uWet); }
        diffuseColor.rgb = col;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = clamp(mix(mix(rgh, .95, max(cliff, shore)), .3, damp * shore), .05, 1.);',
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{
        vec3 up = normalize(vUp), tx = normalize(vec3(up.y, -up.x, 0.)), tz = normalize(cross(tx, up));
        n3 = normalize(vec3(n3.xy * .9, max(n3.z, .3))); float fade = clamp(1.3 - away * .012, .25, 1.);
        normal = normalize((viewMatrix * vec4(normalize(up + (tx * n3.x - tz * n3.y) * fade), 0.)).xyz); }`,
      )
      .replace(
        '#include <aomap_fragment>',
        'reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open;',
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
        float wet = clamp(hard, 0., 1.) + B.b * 6. + damp * shore * 2. + uWet * (.25 + min(1., hard)); material.specularF90 = clamp(.06 + .3 * wet, 0., .62); material.specularColor = material.specularColorBlended = vec3(.004 + .026 * min(wet, 1.));`,
      )
  }
  let geometry
  if (land.flat) {
    geometry = new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2).translate(X0 + SIZE / 2, 0, Z0 + SIZE / 2)
  } else {
    geometry = surface(cutGround(await meshed, [...(land.floors ?? []).flatMap(f => f.holes()), ...holes]))
  }
  await breathe()
  for (const part of land.flat ? [geometry] : chunks(geometry, 256)) {
    const mesh = new THREE.Mesh(part, material)
    mesh.receiveShadow = true
    mesh.renderOrder = ORDER.ground
    scene.add(fixed(mesh))
  }
  if (!land.flat) scene.add(sea(uniforms))
  return { follow: (x, z) => cover.follow(x, z), triangles: (geometry.index?.count ?? 0) / 3 }
}

function sea(uniforms) {
  const material = new THREE.MeshStandardMaterial({ color: 0x1d3a42, roughness: 0.16, metalness: 0 })
  material.onBeforeCompile = s => {
    s.uniforms.uTime = uniforms.uTime
    passPlace(s)
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vP; uniform float uTime;\n${NOISE}
      float swell(vec2 p){ return vnoise(p * .11 + uTime * .22) + .5 * vnoise(p * .31 - uTime * .3) + .22 * vnoise(p * 1.1 + uTime * .7); }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{ float d = length(vP - cameraPosition), k = .5 / (1. + d * .004); vec2 e = vec2(.6 + d * .004, 0.);
        float a = swell(vP.xz); normal = normalize((viewMatrix * vec4(normalize(vec3((a - swell(vP.xz + e.xy)) * k, e.x, (a - swell(vP.xz + e.yx)) * k)), 0.)).xyz); }`,
      )
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(90000, 90000).rotateX(-Math.PI / 2), material)
  m.position.y = SEA
  m.renderOrder = ORDER.sea
  return fixed(m)
}

/* ---------- The North Shore, Bowen Island and the city, from the national elevation model ---------- */
// Which spots of the mountains to draw: 1 for each one that no nearer ridge hides from campus. heights: rows of `across` spots.
// X and Z give where a column and a row are.
async function slopesInSight(heights, across, X, Z) {
  const seen = new Uint8Array(heights.length),
    AROUND = 1440,
    ridge = new Float32Array(AROUND).fill(-1),
    // Nearest first. Each number is the distance in 1/16 m, then which spot it is, because plain numbers sort fast.
    order = new Float64Array(heights.length),
    SPOT = 2 ** 20
  let count = 0
  for (let k = 0; k < heights.length; k++)
    if (heights[k] > 2) order[count++] = Math.round(Math.hypot(X(k % across), Z((k / across) | 0)) * 16) * SPOT + k
  await breathe()
  let n = 0
  for (const o of order.subarray(0, count).sort()) {
    if (++n % 4096 === 0 && tired()) await breathe()
    const k = o % SPOT,
      x = X(k % across),
      z = Z((k / across) | 0),
      d = Math.hypot(x, z),
      a = Math.floor((Math.atan2(z, x) / Math.PI / 2 + 0.5) * AROUND) % AROUND,
      wide = Math.max(1, Math.ceil(((60 / d) * AROUND) / 6.28)),
      lift = (heights[k] - 60) / d
    if (d < 3000 || lift + 0.012 > ridge[a]) seen[k] = 1
    if (d <= 3000) continue
    for (let i = -wide + 1; i < wide; i++) {
      const q = (a + i + AROUND) % AROUND
      if (lift > ridge[q]) ridge[q] = lift
    }
  }
  return seen
}
export async function mountains(land, haze) {
  if (!land.far) return null
  const W = 1001,
    H = 751,
    D = 80,
    h = new Int16Array(W * H),
    position = [],
    index = [],
    colour = [],
    slot = new Int32Array(W * H).fill(-1)
  for (let j = 0, k = 0; j < H; j++) for (let i = 0, v = 0; i < W; i++, k++) h[k] = v += land.far[k]
  const X = i => i * D - 40000,
    Z = j => j * D - 45000,
    get = (i, j) => h[Math.max(0, Math.min(H - 1, j)) * W + Math.max(0, Math.min(W - 1, i))]
  const c = new THREE.Color(),
    forest = new THREE.Color(0x24372f),
    rock = new THREE.Color(0x5b5f5e),
    snow = new THREE.Color(0xe9eef2),
    town = new THREE.Color(0x49524c)
  const seen = await slopesInSight(h, W, X, Z)
  const point = (i, j) => {
    const k = j * W + i
    if (slot[k] < 0) {
      slot[k] = position.length / 3
      const y = h[k],
        x = X(i),
        z = Z(j),
        dx = get(i - 1, j) - get(i + 1, j),
        dz = get(i, j - 1) - get(i, j + 1),
        l = Math.hypot(dx, 2 * D, dz),
        light = Math.max(0, (dx * -0.6 + 2 * D * 0.62 + dz * 0.5) / l),
        d = Math.hypot(x, z)
      position.push(x, y - (d * d) / 14e6, z) // the Earth curves away
      const n = Math.sin(i * 12.9 + j * 78.2) * 43758.5,
        r = n - Math.floor(n)
      c.copy(forest)
        .lerp(
          town,
          Math.max(0, Math.min(1, (260 - y) / 220)) * Math.max(0, Math.min(1, (x - 1500) / 5000)) * (0.35 + r * 0.5),
        )
        .lerp(rock, Math.max(0, Math.min(0.7, (y - 1050) / 500)))
        .lerp(snow, Math.max(0, Math.min(0.95, (y - 1180 - r * 160) / 330)))
      c.multiplyScalar(0.45 + light * 1.15).lerp(haze, 1 - Math.exp(-d / 40000))
      colour.push(c.r, c.g, c.b)
    }
    return slot[k]
  }
  for (let j = 0; j < H - 1; j++) {
    if (tired()) await breathe()
    for (let i = 0; i < W - 1; i++) {
      const x = X(i),
        z = Z(j)
      if (x > X0 - D && x < X0 + SIZE && z > Z0 - D && z < Z0 + SIZE) continue
      if (!seen[j * W + i]) continue
      if (Math.max(get(i, j), get(i + 1, j), get(i, j + 1), get(i + 1, j + 1)) < 3) continue
      const a = point(i, j),
        b = point(i + 1, j),
        d = point(i, j + 1),
        e = point(i + 1, j + 1)
      index.push(a, d, b, b, d, e)
    }
  }
  await breathe()
  const g = new THREE.BufferGeometry(),
    material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false }),
    peaks = new THREE.Group()
  // Nothing lights the mountains, so they take the sky's own tint, and go dark with it at night.
  material.color = skyLook.tint.value
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3))
  g.setIndex(index)
  await breathe()
  material.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n${FAR_WALL}`)
  }
  // Cut like a cake around campus, so only the slices in front of you are drawn.
  const slice = (x, z) => Math.floor((Math.atan2(z, x) / Math.PI / 2 + 0.5) * 16)
  for (const part of chunks(g, slice)) peaks.add(new THREE.Mesh(part, material))
  peaks.renderOrder = ORDER.peaks
  return peaks
}
