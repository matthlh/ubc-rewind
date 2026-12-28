// Turns the campus files into walls, roofs, ground, doors and things you bump into.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { breathe, tired } from '../engine/breathe.js'
import { chunks, empty, sendOnce } from '../ground/land.js'
import { farLight } from '../engine/sunlight.js'
import { facadeMaterial, styleFor, SINK_V } from './facade.js'
import { HANDBUILT } from './handbuilt.js'
import { fixed, still } from '../engine/herd.js'
import { Kit } from './kit.js'
import { dressOutside } from './inside-build.js'
import { furnish, indoors } from './inside-logic.js'
import { eaves, equipment, heading, KIND, roofing, roofMaterial } from './roof.js'
import { solidTo, Tops } from '../ground/tops.js'

const pairs = flat => {
  const out = []
  for (let i = 0; i + 1 < flat.length; i += 2) out.push(new THREE.Vector2(flat[i], flat[i + 1]))
  if (out.length > 1 && out[0].equals(out.at(-1))) out.pop()
  return out
}
const area = ring =>
  ring.reduce((s, p, i) => {
    const q = ring[(i + 1) % ring.length]
    return s + p.x * q.y - q.x * p.y
  }, 0) / 2

// scan: { id: [ground floor height, lowest ground beside it, [[a, b, c, outer ring, ...holes], ...]] }, from scripts/scan-buildings.py.
// Each roof piece is a tilted plane: height = a * x + b * z + c.
// tones: { id: [[red, green, blue, plants] per roof piece] }, in thousandths, from scripts/scan-roofs.py.
export function readBuildings(campus, world, scan = null, tones = null) {
  const [lng, lat] = world.origin,
    [mx, mz] = world.scale
  return campus.buildings.features.map(({ properties: p, geometry: g }) => {
    const polys = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
      .map(poly =>
        poly.map(ring => pairs(ring.flatMap(([x, y]) => [(x - lng) * mx, (lat - y) * mz]))).filter(r => r.length > 2),
      )
      .filter(poly => poly.length)
    // A building modelled by hand says where its ground floor is. Its upper floors can reach out over you.
    const hand = HANDBUILT[p.id],
      base = hand?.base && [[hand.base.map(([u, v]) => new THREE.Vector2(...hand.place(u, v)))]]
    const walls = (base ?? polys).flatMap(edges)
    const all = polys.flat(2),
      box = [
        Math.min(...all.map(v => v.x)),
        Math.max(...all.map(v => v.x)),
        Math.min(...all.map(v => v.y)),
        Math.max(...all.map(v => v.y)),
      ]
    const [floor, low, roofs] = scan?.[p.id] ?? [0, 0, null]
    const parts = roofs
      ? roofs.map(([a, b, c, ...rings]) =>
          part(
            a,
            b,
            c,
            rings.map(pairs).filter(r => r.length > 2),
          ),
        )
      : polys.map(poly => part(0, 0, floor + p.height, poly))
    if (!hand || hand.rest) level(parts)
    parts.forEach((q, i) => {
      q.tone = tones?.[p.id]?.[i]?.map(v => v / 1000) ?? null
    })
    const height = roofs ? Math.max(...parts.map(q => q.top)) - floor : p.height
    const gates = passages(p.id),
      lining = gates.flatMap(g => linings(g, polys)),
      rooms = scan && indoors(p.id),
      // What stops you: every wall, less the openings.
      solid = rooms
        ? rooms.walls
        : gates.length
          ? [...walls.flatMap(w => cut(w, gates)).filter(w => !w.high), ...lining]
          : walls
    return {
      ...p,
      ...{
        height,
        record: p.height,
        polys,
        base,
        hand,
        walls,
        solid,
        gates,
        lining,
        box,
        parts,
        floor,
        low,
        indoors: rooms,
      },
      doors: [],
      year: p.year ?? 0,
    }
  })
}
// Ways through at ground level, under the floors above: from one side to the other in metres, how wide and how high.
const PASSAGES = {
  // The buses to UBC Exchange drive in under the residence.
  VBL10370: [{ from: [361, -376.6], to: [337.4, -365.6], wide: 9.5, high: 5 }],
}
const passages = id =>
  (PASSAGES[id] ?? []).map(({ from, to, wide, high }) => {
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]),
      dx = (to[0] - from[0]) / len,
      dz = (to[1] - from[1]) / len
    return {
      high,
      half: wide / 2,
      len,
      // How far along the passage a point is, and how far to its side.
      along: (x, z) => (x - from[0]) * dx + (z - from[1]) * dz,
      across: (x, z) => (z - from[1]) * dx - (x - from[0]) * dz,
      at: (s, d) => new THREE.Vector2(from[0] + dx * s - dz * d, from[1] + dz * s + dx * d),
    }
  })
const through = (g, x, z) => {
  const s = g.along(x, z)
  return s > 0 && s < g.len && Math.abs(g.across(x, z)) < g.half
}
// Cuts a wall where a passage goes through it. The piece above the opening comes back with high set.
export function cut(wall, gates) {
  let pieces = [wall]
  for (const g of gates)
    pieces = pieces.flatMap(w => {
      const { a, b } = w,
        da = g.across(a.x, a.y),
        db = g.across(b.x, b.y)
      if (w.high || Math.abs(da - db) < 0.01) return [w]
      const [t0, t1] = [(-g.half - da) / (db - da), (g.half - da) / (db - da)]
          .map(t => Math.max(0, Math.min(1, t)))
          .sort((p, q) => p - q),
        mid = a.clone().lerp(b, (t0 + t1) / 2)
      if ((t1 - t0) * w.len < 0.05 || !through(g, mid.x, mid.y)) return [w]
      return [
        [0, t0],
        [t0, t1, g.high],
        [t1, 1],
      ]
        .filter(([p, q]) => (q - p) * w.len > 0.05)
        .map(([p, q, high]) => ({ ...w, a: a.clone().lerp(b, p), b: a.clone().lerp(b, q), len: (q - p) * w.len, high }))
    })
  return pieces
}
// The two sides of a passage, only where the building is really there.
function linings(g, polys) {
  const out = []
  for (const side of [-1, 1]) {
    let from = null
    for (let s = 0; s <= g.len + 0.25; s += 0.25) {
      const p = g.at(s, side * (g.half + 0.02)),
        solid = s <= g.len && inside({ polys }, p.x, p.y)
      if (solid && from === null) from = s
      if (!solid && from !== null) {
        const a = g.at(from, side * g.half),
          b = g.at(s, side * g.half),
          len = a.distanceTo(b),
          // Facing the middle of the passage.
          m = g.at((from + s) / 2, 0),
          nx = (m.x - (a.x + b.x) / 2) / g.half,
          nz = (m.y - (a.y + b.y) / 2) / g.half,
          flip = (b.x - a.x) * nz - (b.y - a.y) * nx < 0
        if (len > 0.4) out.push({ a: flip ? b : a, b: flip ? a : b, len, nx, nz })
        from = null
      }
    }
  }
  return out
}
// On a mostly flat roof, the scan reads a plant room, pipes or a tree over the edge as a small tilted piece with a ragged
// outline, and its walls came out as torn grey slabs. Those are laid level, at the height of their middle.
export function level(parts) {
  const all = parts.reduce((sum, q) => sum + q.size, 0),
    flat = parts.filter(q => q.tilt < 0.03)
  if (flat.reduce((sum, q) => sum + q.size, 0) < all * 0.55) return
  parts.forEach((q, i) => {
    const o = q.rings[0],
      round = o.reduce((sum, v, j) => sum + v.distanceTo(o[(j + 1) % o.length]), 0)
    if (q.tilt < 0.2 || o.length <= 12 || q.size > all * 0.12 || round * round < 28 * q.size) return
    const y = o.reduce((sum, v) => sum + q.at(v.x, v.y), 0) / o.length
    // Only what stands on a bigger flat roof, or just about lies on it.
    if (flat.some(f => f.size > q.size && y - f.c > -0.8 && y - f.c < 3.5)) parts[i] = part(0, 0, y, q.rings)
  })
}
function part(a, b, c, rings) {
  const o = rings[0],
    xs = o.map(v => v.x),
    zs = o.map(v => v.y),
    at = (x, z) => a * x + b * z + c
  return {
    a,
    b,
    c,
    at,
    rings,
    tilt: Math.hypot(a, b),
    size: Math.abs(area(o)),
    top: Math.max(...o.map(v => at(v.x, v.y))),
    box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)],
    polys: [rings],
  }
}
function edges(poly) {
  const out = []
  poly.forEach((ring, hole) => {
    const turn = (area(ring) > 0 ? 1 : -1) * (hole ? -1 : 1)
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length],
        len = a.distanceTo(b)
      if (len < 0.05) return
      const nx = (turn * (b.y - a.y)) / len,
        nz = (turn * -(b.x - a.x)) / len
      // Run every wall left to right as seen from outside.
      const flip = (b.x - a.x) * nz - (b.y - a.y) * nx < 0
      out.push({ a: flip ? b : a, b: flip ? a : b, len, nx, nz })
    })
  })
  return out
}

// A list of numbers that grows. An ordinary list takes twice the room, and there are 25 million numbers in the roofs.
class Numbers {
  constructor() {
    this.room = new Float32Array(1 << 14)
    this.length = 0
  }
  push(...values) {
    const end = this.length + values.length
    if (end > this.room.length) {
      const more = new Float32Array(Math.max(end, Math.ceil(this.room.length * 1.5)))
      more.set(this.room)
      empty(this.room.buffer)
      this.room = more
    }
    for (let i = 0; i < values.length; i++) this.room[this.length + i] = values[i]
    this.length = end
  }
  get all() {
    return this.room.subarray(0, this.length)
  }
}
const lists = names => Object.fromEntries(names.split(' ').map(name => [name, new Numbers()]))

export async function buildCampus({
  scene,
  renderer,
  photos,
  herds,
  buildings,
  world,
  land,
  uniforms,
  anisotropy,
  progress,
}) {
  const loader = new THREE.TextureLoader()
  const tex = (name, srgb) => {
    const t = loader.load(`/textures/${name}.webp`)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = anisotropy
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    return t
  }

  /* ---- walls, roofs, edges ---- */
  const wall = lists('position normal aM aWall aWin aLook aTint aGlass aAccent aYear aTop')
  const roof = lists('position normal uv color aRoof aYear aTop')
  const shade = lists('position alpha aYear')
  const clear = lists('position normal aYear aTop')
  const quad = (to, corners) => {
    for (const i of [0, 1, 2, 0, 2, 3]) to.push(...corners[i])
  }
  const fill = (to, value, n = 6) => {
    for (let i = 0; i < n; i++) to.push(...value)
  }
  // Inside a passage: plain concrete sides and a ceiling.
  function dressPassage(g, b) {
    const top = s => {
      const p = g.at(s, 0)
      return land.at(p.x, p.y) + g.high
    }
    const plain = [KIND.plain, b.style.seed],
      grey = [0.2, 0.2, 0.195]
    const face = (corners, normal) => {
      quad(roof.position, corners)
      fill(roof.normal, normal)
      fill(roof.uv, [0, 0])
      fill(roof.color, grey)
      fill(roof.aRoof, plain)
      fill(roof.aYear, [b.year])
      fill(roof.aTop, [b.height + 6])
    }
    for (const { a, b: z, nx, nz } of b.lining)
      face(
        [
          [a.x, land.at(a.x, a.y) - 0.3, a.y],
          [z.x, land.at(z.x, z.y) - 0.3, z.y],
          [z.x, top(g.along(z.x, z.y)) + 0.1, z.y],
          [a.x, top(g.along(a.x, a.y)) + 0.1, a.y],
        ],
        [nx, 0, nz],
      )
    const N = Math.ceil(g.len / 1.5)
    for (let i = 0; i < N; i++) {
      const [s, e] = [(i / N) * g.len, ((i + 1) / N) * g.len]
      for (let d = -g.half; d < g.half - 0.01; d += g.half / 4) {
        const mid = g.at((s + e) / 2, d + g.half / 8)
        if (!inside(b, mid.x, mid.y)) continue
        const at = (q, w) => {
          const p = g.at(q, w)
          return [p.x, top(q), p.y]
        }
        face([at(s, d), at(e, d), at(e, d + g.half / 4), at(s, d + g.half / 4)], [0, -1, 0])
      }
    }
  }
  let built = 0
  for (const b of buildings) {
    if (tired()) {
      progress((built / buildings.length) * 0.7)
      await breathe()
    }
    built++
    b.style = styleFor(b)
    if (b.hand) {
      const kit = new Kit({ wall, roof, shade, glass: clear, land, b, place: b.hand.place })
      if (b.hand.base) kit.grounded(b.hand.base)
      b.hand.build(kit)
      if (!b.hand.rest) continue
      b.parts = b.parts.filter(b.hand.rest)
    }
    // One you can go into has its own walls and doors.
    if (b.indoors) {
      dressOutside(roof, b, land)
      continue
    }
    const whole = [b.year],
      deep = [b.height + 6],
      square = heading(b.walls)
    for (const p of b.parts) {
      const s = styleFor(b, (p.box[0] + p.box[1]) / 2, (p.box[2] + p.box[3]) / 2, p.tilt > 0.22)
      // Small raised blocks on a roof are fan rooms and lift heads: plain metal, no windows.
      const plant =
        p.size < 90 &&
        b.parts.length > 2 &&
        b.parts.some(
          q =>
            q !== p &&
            q.size > p.size * 2 &&
            p.top - q.top > 0.8 &&
            p.box[0] > q.box[0] - 1 &&
            p.box[1] < q.box[1] + 1 &&
            p.box[2] > q.box[2] - 1 &&
            p.box[3] < q.box[3] + 1,
        )
      const { kind, color: cover, uv } = roofing(b, p, s, plant, square),
        from0 = v => (v.x + v.y) / 3,
        look = [kind, s.seed]
      const lip = p.tilt < 0.03 && !plant && p.top - b.floor > 4.5 ? 0.45 : 0,
        sides = edges(p.rings)
      for (const e of sides) {
        const cx = (e.a.x + e.b.x) / 2 + e.nx * 0.14,
          cz = (e.a.y + e.b.y) / 2 + e.nz * 0.14
        e.next = b.parts.find(
          q => q !== p && cx > q.box[0] && cx < q.box[1] && cz > q.box[2] && cz < q.box[3] && inside(q, cx, cz),
        )
      }
      const hung =
        !plant &&
        !s.sloped &&
        eaves(roof, p, sides, { kind, cover, uv, trim: s.trim, year: b.year, deep: deep[0], seed: s.seed })
      for (const e of b.gates.length ? sides.flatMap(e => (e.next ? [e] : cut(e, b.gates))) : sides) {
        const { a, b: z, len, nx, nz, next, high } = e
        const ta = p.at(a.x, a.y),
          tz = p.at(z.x, z.y)
        let ba, bz
        if (next) {
          ba = next.at(a.x, a.y)
          bz = next.at(z.x, z.y)
          if (ta - ba < 0.12 && tz - bz < 0.12) continue
          ba = Math.min(ba, ta)
          bz = Math.min(bz, tz)
        } else if (high) ba = bz = land.at((a.x + z.x) / 2, (a.y + z.y) / 2) + high
        else ba = bz = Math.min(b.low, land.at(a.x, a.y), land.at(z.x, z.y)) - 0.6
        // Little steps in a roof are roofing, not wall.
        if (next && ta - ba < 1.5 && tz - bz < 1.5) {
          quad(roof.position, [
            [a.x, ba, a.y],
            [z.x, bz, z.y],
            [z.x, tz, z.y],
            [a.x, ta, a.y],
          ])
          fill(roof.normal, [nx * 0.5, 0.866, nz * 0.5])
          quad(roof.uv, [
            [from0(a), 0],
            [from0(z), 0],
            [from0(z), 0.3],
            [from0(a), 0.3],
          ])
          fill(roof.color, cover)
          fill(roof.aRoof, [KIND.plain, s.seed])
          fill(roof.aYear, whole)
          fill(roof.aTop, deep)
          continue
        }
        const rise = next && ta - ba < 1.2 && tz - bz < 1.2 ? 0 : lip,
          A = ta + rise,
          Z = tz + rise
        // Windows line up along the whole side of a building, not just this piece of it.
        const side = next
          ? null
          : b.walls.find(w => w.nx * nx + w.nz * nz > 0.995 && closest(w, (a.x + z.x) / 2, (a.y + z.y) / 2).d < 0.12)
        const from = side
            ? ((a.x - side.a.x) * (side.b.x - side.a.x)) / side.len +
              ((a.y - side.a.y) * (side.b.y - side.a.y)) / side.len
            : 0,
          run = side?.len ?? len
        quad(wall.position, [
          [a.x, ba, a.y],
          [z.x, bz, z.y],
          [z.x, Z, z.y],
          [a.x, A, a.y],
        ])
        quad(wall.aM, [
          [from, ba - b.floor],
          [from + len, bz - b.floor],
          [from + len, Z - b.floor],
          [from, A - b.floor],
        ])
        fill(wall.normal, [nx, 0, nz])
        fill(wall.aTint, plant ? [0.95, 0.97, 1] : s.tint)
        fill(wall.aGlass, s.glass)
        fill(wall.aAccent, plant ? [0, 0, 0, 0] : s.accent)
        fill(wall.aYear, whole)
        fill(wall.aTop, deep)
        const bays = Math.max(1, Math.round(run / s.bay))
        const tall = Math.min(A, Z) - b.floor,
          storey = (tall - 0.45) / Math.max(1, Math.round((tall - 0.45) / s.floor))
        fill(wall.aWall, [run / bays, storey > 2.2 ? storey : s.floor, tall, run])
        fill(wall.aWin, plant || len < 1.5 || run < 1.7 ? [0, 0, 0, 0] : s.win)
        fill(wall.aLook, plant ? [5, 3, 0, s.seed] : [s.layer, s.size, s.kind, s.seed])
        // Metal cap along the top edge.
        const o = 0.07,
          i = -0.26,
          x = (q, k) => q.x + nx * k,
          y = (q, k) => q.y + nz * k,
          up = 0.06
        if (!(hung && !next) && (!next || ta - ba > 1.2)) {
          quad(roof.position, [
            [x(a, o), A + up, y(a, o)],
            [x(z, o), Z + up, y(z, o)],
            [x(z, i), Z + up, y(z, i)],
            [x(a, i), A + up, y(a, i)],
          ])
          fill(roof.normal, [0, 1, 0])
          quad(roof.position, [
            [x(a, o), A - 0.16, y(a, o)],
            [x(z, o), Z - 0.16, y(z, o)],
            [x(z, o), Z + up, y(z, o)],
            [x(a, o), A + up, y(a, o)],
          ])
          fill(roof.normal, [nx, 0, nz])
          if (rise) {
            quad(roof.position, [
              [x(z, i), Z - rise, y(z, i)],
              [x(a, i), A - rise, y(a, i)],
              [x(a, i), A + up, y(a, i)],
              [x(z, i), Z + up, y(z, i)],
            ])
            fill(roof.normal, [-nx, 0, -nz])
          }
          const n = rise ? 18 : 12
          fill(
            roof.color,
            s.trim.map(v => v * 0.3),
            n,
          )
          fill(roof.aRoof, [KIND.plain, 0], n)
          fill(roof.aYear, whole, n)
          fill(roof.aTop, deep, n)
          fill(roof.uv, [0, 0], n)
        }
        if (!next && !high) {
          const g = (q, k) => land.at(x(q, k), y(q, k)) + 0.04
          quad(shade.position, [
            [a.x, g(a, 0), a.y],
            [z.x, g(z, 0), z.y],
            [x(z, 2.4), g(z, 2.4), y(z, 2.4)],
            [x(a, 2.4), g(a, 2.4), y(a, 2.4)],
          ])
          quad(shade.alpha, [[1], [1], [0], [0]])
          fill(shade.aYear, whole)
        }
      }
      const [outer, ...holes] = p.rings,
        all = p.rings.flat(),
        l = Math.hypot(p.a, 1, p.b),
        normal = [-p.a / l, 1 / l, -p.b / l]
      for (const f of THREE.ShapeUtils.triangulateShape(outer, holes)) {
        const [u, q, r] = f.map(i => all[i])
        for (const v of (q.x - u.x) * (r.y - u.y) - (q.y - u.y) * (r.x - u.x) < 0 ? [u, q, r] : [u, r, q]) {
          roof.position.push(v.x, p.at(v.x, v.y), v.y)
          roof.normal.push(...normal)
          roof.uv.push(...uv(v.x, v.y))
          roof.color.push(...cover)
          roof.aRoof.push(...look)
          roof.aYear.push(b.year)
          roof.aTop.push(deep[0])
        }
      }
    }
    equipment(roof, b, square, deep[0])
    for (const g of b.gates) dressPassage(g, b)
  }
  const geometry = async (o, sizes) => {
    const g = new THREE.BufferGeometry()
    for (const k in o) {
      if (tired()) await breathe()
      g.setAttribute(k, new THREE.BufferAttribute(o[k].all, sizes[k]))
      // Code that stays around would keep it.
      o[k] = null
    }
    return g
  }
  const wallLook = [
    await geometry(wall, {
      position: 3,
      normal: 3,
      aM: 2,
      aWall: 4,
      aWin: 4,
      aLook: 4,
      aTint: 3,
      aGlass: 4,
      aAccent: 4,
      aYear: 1,
      aTop: 1,
    }),
    await facadeMaterial(renderer, await photos, uniforms, anisotropy),
  ]
  progress(0.8)
  await breathe()
  const sinking = (material, extra = '', lit = false) => {
    material.onBeforeCompile = shader => {
      if (lit) farLight(shader, uniforms, 'vAt', 'normalize(vUpward)')
      shader.uniforms.uYear = uniforms.uYear
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float aYear; attribute float aTop; uniform float uYear; varying float vY; varying vec3 vAt; varying vec3 vUpward;',
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\n${SINK_V}\nvY = transformed.y; vAt = transformed; vUpward = vec3(0., 1., 0.);\n${lit ? 'vUpward = normal;' : ''}`,
        )
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vY; varying vec3 vAt; varying vec3 vUpward;')
        .replace('#include <clipping_planes_fragment>', `if (vY < -.02) discard;\n${extra}`)
    }
    return material
  }
  const roofLook = [
    await geometry(roof, { position: 3, normal: 3, uv: 2, color: 3, aRoof: 2, aYear: 1, aTop: 1 }),
    roofMaterial(
      sinking(
        new THREE.MeshStandardMaterial({ map: tex('gravel_diff', true), vertexColors: true, roughness: 0.95 }),
        '',
        true,
      ),
    ),
  ]
  const depth = () =>
    sinking(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }))
  const shadow = depth(),
    solid = []
  for (const [g, material] of [wallLook, roofLook]) {
    await breathe()
    for (const part of chunks(g, 120)) {
      const mesh = new THREE.Mesh(part, material)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.customDepthMaterial = shadow
      scene.add(still(mesh))
      solid.push(mesh)
    }
  }

  // Glass you can see through, on the hand-built ones only.
  if (clear.position.length) {
    const mesh = new THREE.Mesh(
      sendOnce(await geometry(clear, { position: 3, normal: 3, aYear: 1, aTop: 1 })),
      sinking(
        new THREE.MeshStandardMaterial({
          color: 0x9fc0c4,
          roughness: 0.05,
          metalness: 0.25,
          transparent: true,
          opacity: 0.2,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    )
    scene.add(still(mesh))
  }

  const shadeMesh = new THREE.Mesh(
    sendOnce(await geometry(shade, { position: 3, alpha: 1, aYear: 1 })),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -8,
      uniforms: { uYear: uniforms.uYear },
      vertexShader:
        'attribute float alpha; attribute float aYear; uniform float uYear; varying float a; void main(){ a = alpha * clamp(uYear - aYear + 1., 0., 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(.02, .025, .03, a * a * .42); }',
    }),
  )
  shadeMesh.renderOrder = -4
  shadeMesh.frustumCulled = false
  scene.add(fixed(shadeMesh))

  /* ---- real door positions, set into the nearest wall ---- */
  await breathe()
  const byId = new Map(buildings.map(b => [b.id, b]))
  for (const [x, z, main, id] of world.doors) {
    const b = byId.get(id)
    if (!b) continue
    let best = null,
      // The glass of a hand-built one can stand well back under the floors above.
      far = b.hand ? 8 : 6
    for (const w of b.walls) {
      const c = closest(w, x, z)
      if (c.d < far && w.len > 1.6) {
        far = c.d
        best = { x: c.x, z: c.z, w, t: c.t }
      }
    }
    if (!best) continue
    const half = Math.min(1.2, best.w.len / 2) / best.w.len,
      t = Math.min(1 - half, Math.max(half, best.t))
    b.doors.push({
      x: best.w.a.x + (best.w.b.x - best.w.a.x) * t,
      z: best.w.a.y + (best.w.b.y - best.w.a.y) * t,
      nx: best.w.nx,
      nz: best.w.nz,
      main: Boolean(main),
      wall: best.w,
    })
  }
  for (const b of buildings) if (b.indoors) Object.assign(b, { doors: b.indoors.doors(), sign: b.indoors.nameplate() })
  const list = buildings.flatMap(b =>
    (b.indoors ? [] : b.doors).map(d => {
      d.y = land.at(d.x + d.nx * 0.8, d.z + d.nz * 0.8)
      return { ...d, year: b.year, top: b.height, under: Boolean(b.hand) }
    }),
  )
  const part = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)
  const frame = mergeGeometries([
    part(2.3, 0.12, 0.16, 0, 2.5, 0.06),
    part(0.12, 2.5, 0.16, -1.09, 1.25, 0.06),
    part(0.12, 2.5, 0.16, 1.09, 1.25, 0.06),
    part(0.07, 2.5, 0.12, 0, 1.25, 0.06),
    part(2.2, 0.22, 0.1, 0, 0.11, 0.06),
    part(0.035, 0.9, 0.07, -0.13, 1.15, 0.15),
    part(0.035, 0.9, 0.07, 0.13, 1.15, 0.15),
  ])
  const canopy = mergeGeometries([part(4.2, 0.16, 1.9, 0, 2.95, 0.95), part(4.2, 0.05, 0.06, 0, 2.84, 1.86)])
  const doorways = (parts, items) => {
    if (!items.length) return
    const m = new THREE.Matrix4(),
      herd = herds.add({ room: items.length, extras: { aYear: 1, aTop: 1 }, levels: [{ parts }] })
    items.forEach((d, i) => {
      herd.set(i, m.makeRotationY(Math.atan2(d.nx, d.nz)).setPosition(d.x, d.y, d.z), d.x, d.y + 1.5, d.z, 3)
      herd.data.aYear.from[i] = d.year
      herd.data.aTop.from[i] = 5
    })
    herd.changed(items.length)
  }
  const metal = () => sinking(new THREE.MeshStandardMaterial({ color: 0x24282b, roughness: 0.4, metalness: 0.6 }))
  const glass = sinking(new THREE.MeshStandardMaterial({ color: 0x1a2226, roughness: 0.06, metalness: 0.75 }))
  doorways(
    [
      { geometry: frame, material: metal(), cast: false },
      { geometry: new THREE.PlaneGeometry(2.2, 2.5).translate(0, 1.25, 0.045), material: glass, cast: false },
    ],
    list,
  )
  doorways(
    [{ geometry: canopy, material: metal(), depth: depth() }],
    list.filter(d => d.main && d.top > 4.5 && !d.under),
  )

  /* ---- the clock on the clock tower ---- */
  for (const b of buildings.filter(b => /Clock Tower/.test(b.name))) {
    const xs = b.walls.flatMap(w => [w.a.x, w.b.x]),
      zs = b.walls.flatMap(w => [w.a.y, w.b.y])
    const group = new THREE.Group(),
      now = new Date(),
      cx = (Math.min(...xs) + Math.max(...xs)) / 2,
      cz = (Math.min(...zs) + Math.max(...zs)) / 2
    for (const w of [...b.walls].sort((p, q) => q.len - p.len).slice(0, 4)) {
      const face = new THREE.Group(),
        r = Math.min(1.45, w.len * 0.36)
      face.add(
        new THREE.Mesh(
          new THREE.CircleGeometry(r, 48),
          new THREE.MeshStandardMaterial({ color: 0xf1efe6, roughness: 0.5 }),
        ),
      )
      const hand = (len, wide, turn) => {
        const h = new THREE.Mesh(
          new THREE.PlaneGeometry(wide, len).translate(0, len * 0.42, 0.03),
          new THREE.MeshStandardMaterial({ color: 0x111517 }),
        )
        h.rotation.z = -turn
        face.add(h)
      }
      for (let i = 0; i < 12; i++) {
        const tick = new THREE.Mesh(
          new THREE.PlaneGeometry(0.08, 0.28).translate(0, r * 0.84, 0.02),
          new THREE.MeshStandardMaterial({ color: 0x111517 }),
        )
        tick.rotation.z = (i * Math.PI) / 6
        face.add(tick)
      }
      hand(r * 0.55, 0.14, ((now.getHours() % 12) + now.getMinutes() / 60) * (Math.PI / 6))
      hand(r * 0.82, 0.09, now.getMinutes() * (Math.PI / 30))
      face.position.set((w.a.x + w.b.x) / 2 + w.nx * 0.06, b.floor + b.height - 4, (w.a.y + w.b.y) / 2 + w.nz * 0.06)
      face.rotation.y = Math.atan2(w.nx, w.nz)
      group.add(face)
    }
    group.userData = { year: b.year, cx, cz }
    scene.add(group)
    b.extras = group
  }
  return solid
}

// Every surveyed surface as triangles, in the order they lie on top of each other.
export function surfaces(world, campus, buildings, paved = []) {
  const [lng, lat] = world.origin,
    [mx, mz] = world.scale
  const cut = list => {
    const out = []
    for (const rings of list) {
      const [outer, ...holes] = rings.map(pairs).filter(r => r.length > 2)
      if (!outer) continue
      const all = [outer, ...holes].flat()
      for (const f of THREE.ShapeUtils.triangulateShape(outer, holes)) for (const i of f) out.push([all[i].x, all[i].y])
    }
    return out
  }
  const of = (list, ...kinds) => cut(list.filter(x => kinds.includes(x[0])).map(x => x.slice(1)))
  const wood = campus.forest.features
    .flatMap(({ geometry: g }) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates))
    .map(poly => poly.map(r => r.flatMap(([x, y]) => [(x - lng) * mx, (lat - y) * mz])))
  return [
    ['bed', cut(wood)],
    ['gravel', cut(buildings.flatMap(b => b.polys.map(poly => poly.map(r => r.flatMap(v => [v.x, v.y])))))],
    // Paving under the floors that reach out.
    [
      'path',
      cut(buildings.filter(b => b.base).flatMap(b => b.polys.map(poly => poly.map(r => r.flatMap(v => [v.x, v.y]))))),
    ],
    ['road', of(world.hard, 'road')],
    ['path', of(world.hard, 'path', 'concrete')],
    ['paver', paved],
    ['gravel', of(world.hard, 'gravel')],
    ['bed', of(world.soft, 'bed', 'wild').concat(of(world.pools, 'planted'))],
    ['lawn', of(world.soft, 'lawn')],
    ['water', of(world.pools, 'water')],
  ]
}

export function closest(w, x, z) {
  const dx = w.b.x - w.a.x,
    dz = w.b.y - w.a.y
  const t = Math.max(0, Math.min(1, ((x - w.a.x) * dx + (z - w.a.y) * dz) / (w.len * w.len)))
  const cx = w.a.x + dx * t,
    cz = w.a.y + dz * t
  return { x: cx, z: cz, t, d: Math.hypot(x - cx, z - cz) }
}
// The buildings whose outline could cover this spot, from a grid of 32 m squares. Asking all 900 each time was slow.
const grids = new WeakMap()
export function buildingsNear(buildings, x, z) {
  let grid = grids.get(buildings)
  if (!grid) {
    grids.set(buildings, (grid = new Map()))
    for (const b of buildings)
      for (let i = Math.floor(b.box[0] / 32); i <= b.box[1] / 32; i++)
        for (let j = Math.floor(b.box[2] / 32); j <= b.box[3] / 32; j++) {
          const k = i * 4096 + j
          if (!grid.has(k)) grid.set(k, [])
          grid.get(k).push(b)
        }
  }
  return grid.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)) ?? NONE
}
const NONE = []
export function inside(b, x, z) {
  return (b.base ?? b.polys).some(poly => {
    let hit = false
    for (const ring of poly)
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
        if (
          ring[i].y > z !== ring[j].y > z &&
          x < ((ring[j].x - ring[i].x) * (z - ring[i].y)) / (ring[j].y - ring[i].y) + ring[i].x
        )
          hit = !hit
    return hit
  })
}

/* ---------- Finding walls near you ---------- */
export class Walls {
  constructor(buildings, trees) {
    this.cells = new Map()
    this.size = 12
    this.tops = new Tops()
    for (const b of buildings)
      for (const w of b.solid) {
        const x0 = Math.floor(Math.min(w.a.x, w.b.x) / 12),
          x1 = Math.floor(Math.max(w.a.x, w.b.x) / 12),
          z0 = Math.floor(Math.min(w.a.y, w.b.y) / 12),
          z1 = Math.floor(Math.max(w.a.y, w.b.y) / 12)
        for (let i = x0; i <= x1; i++)
          for (let j = z0; j <= z1; j++) {
            this.cell(i, j).walls.push({ w, b })
            if (b.indoors) this.cell(i, j).indoors = b
          }
      }
    for (const { hand } of buildings) for (const [u, v, r] of hand?.posts ?? []) this.block(...hand.place(u, v), r)
    for (const b of buildings) if (b.indoors) furnish(this, b)
    for (const [x, z, h] of trees)
      this.cell(Math.floor(x / 12), Math.floor(z / 12)).trunks.push([x, z, Math.min(0.55, 0.12 + (h || 8) * 0.014)])
  }
  // Posts, benches and hedges stop you too. If it has a top (its height, like land.at gives), you can jump up there.
  block(x, z, r, top) {
    this.cell(Math.floor(x / 12), Math.floor(z / 12)).trunks.push(top === undefined ? [x, z, r] : [x, z, r, top])
  }
  cell(i, j) {
    const k = `${i},${j}`
    if (!this.cells.has(k)) this.cells.set(k, { walls: [], trunks: [] })
    return this.cells.get(k)
  }
  *near(x, z, r) {
    for (let i = Math.floor((x - r) / 12); i <= Math.floor((x + r) / 12); i++)
      for (let j = Math.floor((z - r) / 12); j <= Math.floor((z + r) / 12); j++) {
        const c = this.cells.get(`${i},${j}`)
        if (c) yield c
      }
  }
  // Slide along walls and trunks instead of stopping dead.
  push(pos, radius, year) {
    for (let pass = 0; pass < 3; pass++)
      for (const c of this.near(pos.x, pos.z, 1)) {
        if (c.indoors?.year <= year) c.indoors.indoors.push(pos, radius)
        for (const { w, b } of c.walls) {
          if (b.year > year || w.block) continue
          const n = closest(w, pos.x, pos.z)
          if (n.d >= radius) continue
          const side = (pos.x - n.x) * w.nx + (pos.z - n.z) * w.nz
          if (side > -0.6) {
            const k = radius - (side >= 0 ? n.d : -n.d)
            pos.x += w.nx * k
            pos.z += w.nz * k
          }
        }
        for (const [x, z, r, top] of c.trunks) {
          const solid = solidTo(top, pos.y),
            dx = pos.x - x,
            dz = pos.z - z,
            d = Math.hypot(dx, dz) || 0.001,
            deep = (r + radius * 0.6) * solid - d,
            // Dropping off the edge of something, you are eased out from it and not thrown.
            k = solid < 1 ? Math.min(deep, 0.03) : deep
          if (k > 0) {
            pos.x += (dx / d) * k
            pos.z += (dz / d) * k
          }
        }
      }
  }
  // Is any building standing here? Only looks at buildings with a corner nearby.
  within(x, z, buildings, year) {
    return buildingsNear(buildings, x, z).some(
      b =>
        b.year <= year &&
        x > b.box[0] &&
        x < b.box[1] &&
        z > b.box[2] &&
        z < b.box[3] &&
        (b.indoors ? b.indoors.shut(x, z) : inside(b, x, z) && !b.gates?.some(g => through(g, x, z))),
    )
  }
  // One small step. If two buildings touching each other would squeeze you through, you stay put.
  step(pos, dx, dz, radius, buildings, year) {
    const { x, z } = pos
    pos.x += dx
    pos.z += dz
    this.push(pos, radius, year)
    if (this.within(pos.x, pos.z, buildings, year)) {
      pos.x = x
      pos.z = z
    }
  }
  // Stand someone in the nearest open spot if a building is around them.
  eject(pos, buildings, year) {
    if (!this.within(pos.x, pos.z, buildings, year)) return
    for (let r = 1.5; r < 250; r += 1.5)
      for (let k = 0; k < 24; k++) {
        const x = pos.x + Math.cos((k * Math.PI) / 12) * r,
          z = pos.z + Math.sin((k * Math.PI) / 12) * r
        if (
          !this.within(x, z, buildings, year) &&
          !this.within(x + 0.5, z, buildings, year) &&
          !this.within(x - 0.5, z, buildings, year) &&
          !this.within(x, z + 0.5, buildings, year) &&
          !this.within(x, z - 0.5, buildings, year)
        ) {
          pos.x = x
          pos.z = z
          return
        }
      }
  }
  // The first wall you are looking at, within reach.
  look(x, z, dx, dz, reach, year) {
    let best = null
    const seen = new Set()
    for (const c of this.near(x, z, reach))
      for (const { w, b } of c.walls) {
        if (seen.has(w) || b.year > year || dx * w.nx + dz * w.nz >= 0) continue
        seen.add(w)
        const ex = w.b.x - w.a.x,
          ez = w.b.y - w.a.y,
          det = dx * -ez + dz * ex
        if (Math.abs(det) < 1e-6) continue
        const t = ((w.a.x - x) * -ez + (w.a.y - z) * ex) / det,
          s = (dx * (w.a.y - z) - dz * (w.a.x - x)) / det
        if (t > 0 && t < (best?.t ?? reach) && s >= 0 && s <= 1) best = { t, w, b, x: x + dx * t, z: z + dz * t }
      }
    return best
  }
}
