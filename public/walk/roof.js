// Roofs: what they are made of, the edges that hang over, and the boxes on top.
// Colours are measured from space (scripts/scan-roofs.py). The material and the equipment are worked out from shape, use and colour.
import * as THREE from 'three'

export const KIND = { plain: 0, gravel: 1, felt: 2, membrane: 3, shingle: 4, metal: 5, planted: 6, parking: 7 }
const rand = n => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

// The way most of the walls run, so seams and boxes sit square to the building.
export function heading(walls) {
  let x = 0,
    y = 0
  for (const w of walls) {
    const a = Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 4
    x += Math.cos(a) * w.len
    y += Math.sin(a) * w.len
  }
  return Math.atan2(y, x) / 4
}

export function roofing(b, p, s, plant, square) {
  // Little tilted bits of a big flat roof are the same roof, not a different one.
  const main = b.parts.reduce((m, q) => (q.size > m.size ? q : m)),
    same = p !== main && !b.home && main.tilt < 0.12 && p.tilt < 0.4 && p.size < main.size * 0.4
  const flat = same || p.tilt < 0.12
  // A satellite pixel covers 100 m2, so a small piece's own colour is mostly noise. Lean on the main roof for those.
  const own = same ? 0 : p === main || b.home ? 1 : Math.min(1, Math.max(0, (p.size - 60) / 500)),
    seen = p.tone && main.tone ? p.tone.map((v, i) => v * own + main.tone[i] * (1 - own)) : p.tone
  let kind, color
  if (seen) {
    const [r, g, bl, plants] = seen,
      bright = r * 0.3 + g * 0.6 + bl * 0.1
    kind =
      b.use === 'Parking' && flat && p.size > 400
        ? KIND.parking
        : !flat
          ? b.home || p.size < 200
            ? KIND.shingle
            : KIND.metal
          : plants > 0.42 && p.size > 140
            ? KIND.planted
            : bright > 0.27
              ? KIND.membrane
              : bright < 0.095
                ? KIND.felt
                : KIND.gravel
    // Leaves hanging over a roof tint it green from above. Unless it really is planted, take that back out.
    const calm = kind === KIND.planted ? 0 : Math.min(1, plants * 2.5 + 0.15),
      lift = Math.max(0.035, bright * 0.74) / Math.max(bright, 0.01)
    color = [r, g, bl].map(v => Math.min(0.8, (v + (bright - v) * calm) * lift))
  } else {
    kind = flat ? KIND.gravel : KIND.shingle
    color = (flat ? s.roof : s.pitched).map(v => v * (flat ? 0.115 : 0.5))
  }
  if (plant) {
    kind = KIND.felt
    color = color.map(v => Math.min(0.3, v * 1.12))
  }
  // Texture runs down the slope on a pitched roof, and along the walls on a flat one. In metres.
  const turn = flat ? square : Math.atan2(p.b, p.a) - Math.PI / 2,
    c = Math.cos(turn),
    n = Math.sin(turn),
    long = flat ? 1 : Math.hypot(1, p.tilt)
  return { kind, color, uv: (x, z) => [x * c + z * n, (-x * n + z * c) * long] }
}

const push = (to, corners, normal, color, look, year, deep, uv) => {
  for (const i of [0, 1, 2, 0, 2, 3]) {
    const c = corners[i]
    to.position.push(...c)
    to.normal.push(...normal)
    to.color.push(...color)
    to.aRoof.push(...look)
    to.aYear.push(year)
    to.aTop.push(deep)
    to.uv.push(...(uv ? uv(c[0], c[2]) : [0, 0]))
  }
}

// Sloped roofs hang past the wall. Returns false for a flat one.
export function eaves(to, p, sides, { kind, cover, uv, trim, year, deep, seed }) {
  if (p.tilt < 0.12 || p.tilt > 1.3 || p.size < 14) return false
  const out = 0.42,
    thick = 0.16,
    meet = new Map()
  for (const e of sides)
    if (!e.next)
      for (const v of [e.a, e.b]) {
        const k = `${v.x},${v.y}`
        if (!meet.has(k)) meet.set(k, [])
        meet.get(k).push(e)
      }
  // Where two hanging edges meet, run both out to a shared corner.
  const reach = v => {
    const [e, f] = meet.get(`${v.x},${v.y}`)
    if (!f) return [v.x + e.nx * out, v.y + e.nz * out]
    const x = e.nx + f.nx,
      z = e.nz + f.nz,
      k = Math.min(1.6, 2 / Math.max(0.4, x * x + z * z))
    return [v.x + x * k * out, v.y + z * k * out]
  }
  const l = Math.hypot(p.a, 1, p.b),
    up = [-p.a / l, 1 / l, -p.b / l],
    down = up.map(v => -v),
    edge = trim.map(v => v * 0.45)
  for (const e of sides) {
    if (e.next) continue
    const A = reach(e.a),
      B = reach(e.b),
      y = (x, z) => p.at(x, z) + 0.012,
      a = [e.a.x, y(e.a.x, e.a.y), e.a.y],
      b = [e.b.x, y(e.b.x, e.b.y), e.b.y],
      c = [B[0], y(...B), B[1]],
      d = [A[0], y(...A), A[1]],
      low = v => [v[0], v[1] - thick, v[2]]
    push(to, [a, b, c, d], up, cover, [kind, seed], year, deep, uv)
    push(to, [low(d), low(c), low(b), low(a)], down, edge, [0, 0], year, deep)
    push(to, [low(d), low(c), c, d], [e.nx, 0, e.nz], edge, [0, 0], year, deep)
  }
  return true
}

function holds(p, x, z) {
  let hit = false
  for (const ring of p.rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
      if (
        ring[i].y > z !== ring[j].y > z &&
        x < ((ring[j].x - ring[i].x) * (z - ring[i].y)) / (ring[j].y - ring[i].y) + ring[i].x
      )
        hit = !hit
  return hit
}

// Air handlers, fans, ducts, vents and skylights. Real roofs are covered in them, but no open map says where, so these are guesses.
export function equipment(to, b, square, deep) {
  if (
    b.home ||
    b.use === 'Parking' ||
    /Clock Tower|Museum of Anth|House of Learning|Chan Centre|Stadium|Pavilion Garden/.test(b.name)
  )
    return
  const c = Math.cos(square),
    n = Math.sin(square),
    labs = /Lab|Scien|Chem|Bio|Phys|Pharm|Hospital|Hennings|Wesbrook|Medical|Engineering|AERL|TRIUMF/.test(b.name)
  const box = (x, y, z, w, h, d, color, u = 0, v = 0) => {
    const p = (i, j, k) => {
      const s = u + (i * w) / 2,
        t = v + (j * d) / 2
      return [x + s * c - t * n, y + k * h, z + s * n + t * c]
    }
    push(to, [p(-1, -1, 1), p(-1, 1, 1), p(1, 1, 1), p(1, -1, 1)], [0, 1, 0], color, [0, 0], b.year, deep)
    push(to, [p(1, -1, 0), p(1, -1, 1), p(1, 1, 1), p(1, 1, 0)], [c, 0, n], color, [0, 0], b.year, deep)
    push(to, [p(-1, 1, 0), p(-1, 1, 1), p(-1, -1, 1), p(-1, -1, 0)], [-c, 0, -n], color, [0, 0], b.year, deep)
    push(to, [p(1, 1, 0), p(1, 1, 1), p(-1, 1, 1), p(-1, 1, 0)], [-n, 0, c], color, [0, 0], b.year, deep)
    push(to, [p(-1, -1, 0), p(-1, -1, 1), p(1, -1, 1), p(1, -1, 0)], [n, 0, -c], color, [0, 0], b.year, deep)
  }
  const metal = [0.3, 0.31, 0.32],
    dark = [0.05, 0.053, 0.056],
    pale = [0.42, 0.43, 0.42],
    glass = [0.12, 0.17, 0.2]
  for (const [i, p] of b.parts.entries()) {
    if (p.tilt > 0.03 || p.size < 160 || p.top - b.floor < 4) continue
    const want = Math.min(26, Math.round(p.size / (labs ? 95 : 210))),
      used = [],
      seed = i * 97 + b.walls.length * 13 + Math.round(p.size)
    for (let k = 0, placed = 0; k < want * 6 && placed < want; k++) {
      const r = q => rand(seed + k * 7.31 + q * 53.7),
        x = p.box[0] + (p.box[1] - p.box[0]) * r(1),
        z = p.box[2] + (p.box[3] - p.box[2]) * r(2),
        pick = r(3),
        big = pick < 0.4,
        room = big ? 3.4 : 1.8
      if (!holds(p, x, z) || used.some(u => Math.hypot(u[0] - x, u[1] - z) < room + u[2])) continue
      if (
        [0, 1, 2, 3, 4, 5, 6, 7].some(a => {
          const qx = x + Math.cos(a * 0.785) * room,
            qz = z + Math.sin(a * 0.785) * room
          return (
            !holds(p, qx, qz) ||
            b.parts.some(
              q =>
                q !== p &&
                q.top > p.top + 0.3 &&
                qx > q.box[0] &&
                qx < q.box[1] &&
                qz > q.box[2] &&
                qz < q.box[3] &&
                holds(q, qx, qz),
            )
          )
        })
      )
        continue
      used.push([x, z, room])
      placed++
      const y = p.top
      if (big) {
        const w = 2 + r(4) * 1.6,
          d = 1.5 + r(5) * 0.6,
          h = 1.1 + r(6) * 0.7,
          tone = metal.map(v => v * (0.8 + r(7) * 0.4))
        box(x, y, z, w * 0.92, 0.2, d * 0.92, dark)
        box(x, y + 0.2, z, w, h, d, tone)
        box(
          x,
          y + 0.35,
          z,
          w * 0.7,
          h * 0.6,
          d + 0.03,
          dark.map(v => v * 2.2),
        )
        for (const s of w > 2.7 ? [-1, 1] : [0]) {
          box(x, y + 0.2 + h, z, 0.95, 0.14, 0.95, tone, s * w * 0.24)
          box(x, y + 0.34 + h, z, 0.78, 0.02, 0.78, dark, s * w * 0.24)
        }
        if (r(8) > 0.5)
          box(
            x,
            y + 0.35,
            z,
            1.9,
            0.42,
            0.5,
            pale.map(v => v * 0.8),
            w / 2 + 0.9,
          )
      } else if (pick < 0.62) {
        box(x, y, z, 1.35, 0.3, 1.35, pale)
        box(x, y + 0.3, z, 1.2, 0.1, 1.2, glass)
      } else if (pick < 0.85) {
        const h = labs ? 1.6 + r(4) * 1.5 : 0.7
        box(x, y, z, 0.7, 0.25, 0.7, metal)
        box(x, y + 0.25, z, 0.34, h, 0.34, metal)
        box(x, y + 0.25 + h, z, 0.5, 0.08, 0.5, dark)
      } else
        for (const s of [-0.5, 0, 0.5])
          box(
            x,
            y,
            z,
            0.11,
            0.55 + r(5 + s) * 0.3,
            0.11,
            dark.map(v => v * 1.6),
            s,
          )
    }
  }
}

export function roofMaterial(material) {
  const before = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aRoof; varying vec2 vRoof; varying vec2 vM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoof = aRoof; vM = uv;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      varying vec2 vRoof; varying vec2 vM;
      float roofGloss = .95;
      float rh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float rn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rh(i), rh(i + vec2(1., 0.)), f.x), mix(rh(i + vec2(0., 1.)), rh(i + 1.), f.x), f.y); }
      // A line every "gap" metres that fades to its average, not to shimmer, when it gets thin on screen.
      float rl(float x, float gap, float wide) { float d = abs(fract(x / gap) - .5) * gap, w = max(fwidth(x), 1e-4); return smoothstep(gap * .5 - wide - w, gap * .5 - wide + w * .5, d) * clamp(wide * 3. / w, 0., 1.); }`,
      )
      .replace(
        '#include <map_fragment>',
        `
        int kind = int(vRoof.x + .5);
        vec2 m = vM; float close = clamp(1.4 - fwidth(m.x + m.y) * 3., 0., 1.);
        vec3 grit = kind == 0 ? vec3(1.) : mix(vec3(1.), texture2D(map, m / 2.4).rgb / vec3(.0522, .0464, .0378), .8);
        float blot = rn(m * .11 + vRoof.y * 40.) * .6 + rn(m * .42 + 9.) * .4, tone = 1.;
        if (kind == 1) { tone = .84 + .32 * blot; }
        else if (kind == 2) {
          vec2 roll = vec2(floor(m.x), floor(m.y / 8. + rh(vec2(floor(m.x), 3.)))); grit = mix(vec3(1.), grit, .5);
          tone = (.86 + .22 * mix(.5, rh(roll), close) + .16 * (blot - .5)) * (1. - .3 * rl(m.x, 1., .03)); roofGloss = .85;
        } else if (kind == 3) {
          grit = mix(vec3(1.), grit, .06); tone = (.9 + .16 * blot) * (1. - .13 * rl(m.x, 2.4, .03)) * (1. - .08 * rl(m.y, 12., .03));
          tone *= 1. - .16 * smoothstep(.58, .8, rn(m * .19 + 31.)); roofGloss = .55;
        } else if (kind == 4) {
          float row = floor(m.y / .15); vec2 tab = vec2(floor(m.x / .32 + rh(vec2(row, 1.))), row); float fine = clamp(1.2 - fwidth(m.y) * 9., 0., 1.); grit = mix(vec3(1.), grit, .5);
          tone = (.88 + .24 * mix(.5, rh(tab), fine)) * (1. - .35 * smoothstep(.7, 1., fract(m.y / .15)) * fine) * (.92 + .16 * blot);
        } else if (kind == 5) {
          grit = vec3(1.); tone = (.95 + .1 * blot) * (1. - .34 * rl(m.x, .45, .022)) * (1. + .16 * rl(m.x + .05, .45, .02)); roofGloss = .42;
        } else if (kind == 6) {
          float a = rn(m * 1.7), b = rn(m * .5 + 17.); grit = mix(vec3(.75, 1.02, .6), vec3(1.35, .9, .62), smoothstep(.55, .8, b)) * (.6 + .8 * a); tone = 1.;
        } else if (kind == 7) {
          // Two rows of stalls either side of each driving lane.
          float lane = fract(m.y / 17.4) * 17.4, stall = step(lane, 5.4) + step(12., lane); grit = mix(vec3(1.), grit, .45);
          tone = .9 + .18 * blot - .12 * stall * smoothstep(.35, .75, rn(vec2(floor(m.x / 2.6) * 3.1, lane * .5)));
          tone += (1.6 * stall * rl(m.x, 2.6, .05)) * close;
        }
        diffuseColor.rgb *= grit * tone;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roofGloss;')
  }
  return material
}
