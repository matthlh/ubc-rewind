// Sports fields: turf, courts and tracks, with their lines, goals and hoops. Shapes come from OpenStreetMap by way of
// scripts/scan-extras.py. The lines follow each sport's usual sizes, shrunk to fit, since nobody maps the paint.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { onWay, pairs, piecesOf, QUAD } from '../engine/maths.js'

const arc = (x, y, r, from, to) => {
  const n = Math.max(4, Math.ceil((Math.abs(to - from) * r) / 1.2))
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n
    return [x + Math.cos(a) * r, y + Math.sin(a) * r]
  })
}
const rect = (x0, y0, x1, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
  [x0, y0],
]
const TAU = Math.PI * 2

// Every line of a sport on a field L long and W wide, measured from its middle. Lines that stay inside the field.
export function markings(sport, L, W) {
  const halfLong = L / 2,
    halfWide = W / 2,
    out = [],
    both = f => {
      for (const s of [-1, 1]) f(s)
    }
  if (sport === 'soccer') {
    const k = Math.min(1, W / 62, L / 92)
    out.push(
      rect(-halfLong, -halfWide, halfLong, halfWide),
      [
        [0, -halfWide],
        [0, halfWide],
      ],
      arc(0, 0, 9.15 * k, 0, TAU),
    )
    both(s => {
      out.push(
        [
          [s * halfLong, -20.16 * k],
          [s * (halfLong - 16.5 * k), -20.16 * k],
          [s * (halfLong - 16.5 * k), 20.16 * k],
          [s * halfLong, 20.16 * k],
        ],
        [
          [s * halfLong, -9.16 * k],
          [s * (halfLong - 5.5 * k), -9.16 * k],
          [s * (halfLong - 5.5 * k), 9.16 * k],
          [s * halfLong, 9.16 * k],
        ],
      )
      const a = Math.acos(5.5 / 9.15)
      out.push(arc(s * (halfLong - 11 * k), 0, 9.15 * k, (s > 0 ? Math.PI : 0) - a, (s > 0 ? Math.PI : 0) + a))
    })
  } else if (sport === 'rugby') {
    const goal = Math.min(halfLong - 6, 50)
    out.push(rect(-halfLong, -halfWide, halfLong, halfWide), [
      [0, -halfWide],
      [0, halfWide],
    ])
    both(s => {
      for (const d of [goal, goal - 22])
        out.push([
          [s * d, -halfWide],
          [s * d, halfWide],
        ])
      for (let y = -halfWide; y < halfWide; y += 6)
        out.push([
          [s * 10, y],
          [s * 10, Math.min(halfWide, y + 3)],
        ])
      for (const y of [halfWide - 5, halfWide - 15])
        for (let x = 2; x < goal; x += 8)
          out.push(
            [
              [s * x, y],
              [s * (x + 4), y],
            ],
            [
              [s * x, -y],
              [s * (x + 4), -y],
            ],
          )
    })
  } else if (sport === 'canadian_football') {
    // 110 yards between goal lines, 65 wide, with end zones 20 deep.
    const yd = Math.min(0.9144, L / 152, W / 66),
      h = 32.5 * yd
    out.push(rect(-75 * yd, -h, 75 * yd, h))
    for (let y = -55; y <= 55; y += 5)
      out.push([
        [y * yd, -h],
        [y * yd, h],
      ])
    for (let y = -55; y <= 55; y++)
      both(s =>
        out.push([
          [y * yd, s * 8.5 * yd - 0.3],
          [y * yd, s * 8.5 * yd + 0.3],
        ]),
      )
  } else if (sport === 'field_hockey') {
    out.push(rect(-halfLong, -halfWide, halfLong, halfWide), [
      [0, -halfWide],
      [0, halfWide],
    ])
    both(s => {
      out.push([
        [s * (halfLong - 22.9), -halfWide],
        [s * (halfLong - 22.9), halfWide],
      ])
      const a = s > 0 ? Math.PI / 2 : -Math.PI / 2
      out.push([
        ...arc(s * halfLong, s * 1.83, 14.63, a, a + Math.PI / 2),
        ...arc(s * halfLong, -s * 1.83, 14.63, a + Math.PI / 2, a + Math.PI),
      ])
    })
  } else if (sport === 'basketball') {
    const a = Math.min(halfLong - 0.4, 14.3),
      b = Math.min(halfWide - 0.3, 7.6)
    out.push(
      rect(-a, -b, a, b),
      [
        [0, -b],
        [0, b],
      ],
      arc(0, 0, 1.8, 0, TAU),
    )
    both(s => {
      out.push(
        [
          [s * a, -2.45],
          [s * (a - 5.8), -2.45],
          [s * (a - 5.8), 2.45],
          [s * a, 2.45],
        ],
        arc(s * (a - 5.8), 0, 1.8, 0, TAU),
      )
      const r = Math.min(6.75, b - 0.4),
        c = s > 0 ? Math.PI : 0
      out.push([
        [s * a, r * (s > 0 ? 1 : -1)],
        ...arc(s * (a - 1.6), 0, r, c - Math.PI / 2, c + Math.PI / 2),
        [s * a, -r * (s > 0 ? 1 : -1)],
      ])
    })
  } else if (sport === 'tennis') {
    const s1 = halfWide * 0.75
    out.push(
      rect(-halfLong, -halfWide, halfLong, halfWide),
      [
        [-halfLong, -s1],
        [halfLong, -s1],
      ],
      [
        [-halfLong, s1],
        [halfLong, s1],
      ],
      [
        [-6.4, 0],
        [6.4, 0],
      ],
    )
    both(s =>
      out.push([
        [s * 6.4, -s1],
        [s * 6.4, s1],
      ]),
    )
  }
  return out
}

const TURF = [0.045, 0.115, 0.04],
  RED = [0.23, 0.06, 0.045],
  TAN = [0.42, 0.33, 0.22],
  ASPHALT = [0.1, 0.1, 0.1],
  COURT = [0.045, 0.12, 0.1],
  CLAY = [0.3, 0.15, 0.085],
  WHITE = [0.78, 0.78, 0.75],
  CONCRETE = [0.36, 0.35, 0.33]
const colourOf = (kind, sport, surface) => {
  if (kind === 'track') return RED
  if (surface === 'artificial_turf') return TURF
  if (surface === 'sand') return TAN
  if (sport === 'tennis') return COURT
  if (sport === 'basketball') return ASPHALT
  if (surface === 'concrete' || surface === 'asphalt' || sport === 'table_tennis') return CONCRETE
  return null // real grass: the lawn is already there
}

export function layFields({ scene, land, walls, fields, lanes = [] }) {
  if (!fields?.length) return { covers: [] }
  const flat = { position: [], color: [] },
    paint = { position: [], color: [] },
    posts = [],
    nets = [],
    hoops = [], // [x, z, which way it faces], under the middle of the ring
    covers = []
  // Cut big triangles up so the surface follows the ground.
  const lay = (a, b, c, up, colour, deep = 0) => {
    const d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]),
      ab = d(a, b),
      bc = d(b, c),
      ca = d(c, a),
      long = Math.max(ab, bc, ca)
    if (long > 7 && deep < 14) {
      const [p, q, r] = long === ab ? [a, b, c] : long === bc ? [b, c, a] : [c, a, b],
        m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
      lay(p, m, r, up, colour, deep + 1)
      lay(m, q, r, up, colour, deep + 1)
      return
    }
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    for (const p of cross < 0 ? [a, b, c] : [a, c, b]) {
      flat.position.push(p[0], land.at(p[0], p[1]) + up, p[1])
      flat.color.push(...colour)
    }
  }
  const area = (rings, up, colour) => {
    const v = rings.map(r => pairs(r).map(p => new THREE.Vector2(...p))),
      all = v.flat()
    for (const f of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1)))
      lay(...f.map(i => [all[i].x, all[i].y]), up, colour)
  }
  const stroke = (line, wide, colour, up = 0.055) => {
    for (const { a, b, length, dx, dz } of piecesOf(line)) {
      if (length < 0.02) continue
      const n = Math.ceil(length / 6)
      const corner = ([px, pz], side) => {
        const x = px - ((dz * wide) / 2) * side,
          z = pz + ((dx * wide) / 2) * side
        return [x, land.at(x, z) + up, z]
      }
      for (let k = 0; k < n; k++) {
        const from = onWay(a, b, k, n),
          to = onWay(a, b, k + 1, n),
          corners = [corner(from, -1), corner(from, 1), corner(to, 1), corner(to, -1)]
        for (const i of QUAD) {
          paint.position.push(...corners[i])
          paint.color.push(...colour)
        }
      }
    }
  }
  const pole = (x, z, h, r = 0.055, base = 0) =>
    posts.push(new THREE.CylinderGeometry(r, r, h, 8).translate(x, land.at(x, z) + base + h / 2, z))
  const bar = (x0, y0, z0, x1, y1, z1, r = 0.05) => {
    const a = new THREE.Vector3(x0, y0, z0),
      b = new THREE.Vector3(x1, y1, z1),
      g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 6)
    g.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()),
    )
    posts.push(g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
  }

  const seen = []
  fields.forEach(([kind, sport, surface, [cx, cz, turn, long, wide], ...rings], n) => {
    const c = Math.cos(turn),
      s = Math.sin(turn),
      // From metres along and across the field, to where that is on campus.
      at = ([u, v]) => [cx + u * c - v * s, cz + u * s + v * c],
      colour = colourOf(kind, sport, surface)
    // Two sports often share one field. Lay it once and paint both sets of lines, the second in yellow.
    const shared = kind !== 'track' && seen.some(([x, z]) => Math.hypot(x - cx, z - cz) < 6)
    if (kind !== 'track') seen.push([cx, cz])
    if (colour && !shared) {
      area(rings, 0.03 + (n % 5) * 0.002, colour)
      covers.push(rings)
    }
    if (kind === 'track') return
    const field = { sport, cx, cz, turn, long, wide, at, colour }
    if (sport === 'baseball' || sport === 'softball') return diamond(field, pairs(rings[0]))
    for (const line of markings(sport, long - 0.3, wide - 0.3))
      stroke(
        line.map(at),
        sport === 'basketball' || sport === 'tennis' ? 0.06 : 0.12,
        shared ? [0.62, 0.5, 0.1] : WHITE,
      )
    if (sport === 'soccer' || sport === 'field_hockey') for (const end of [-1, 1]) netGoal(field, end)
    if ((sport === 'rugby' || sport === 'canadian_football') && !shared) for (const end of [-1, 1]) uprights(field, end)
    if (sport === 'basketball') for (const end of long > 20 ? [-1, 1] : [1]) hoop(field, end)
    if (sport === 'tennis') tennisNet(field)
    if (sport === 'table_tennis') tennisTable(field)
  })
  // Home plate is the square corner of the field: the corner of its box that the outline reaches.
  function homeCorner({ long, wide, at }, outline) {
    const away = ([a, b]) => {
      const [x, z] = at([(a * long) / 2, (b * wide) / 2])
      return Math.min(...outline.map(p => Math.hypot(p[0] - x, p[1] - z)))
    }
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].sort((p, q) => away(p) - away(q))[0] // prettier-ignore
  }
  function diamond(field, outline) {
    const { sport, turn, long, wide, at, colour } = field,
      [a, b] = homeCorner(field, outline),
      home = [a * (long / 2 - 4), b * (wide / 2 - 4)],
      base = sport === 'baseball' ? 27.4 : 18.3,
      // From metres along the two lines that leave home plate.
      on = (first, third) => at([home[0] - a * first, home[1] - b * third])
    const fan = [on(0, 0)]
    for (let i = 0; i <= 12; i++) {
      const angle = ((i / 12) * Math.PI) / 2
      fan.push(on(Math.cos(angle) * base * 1.45, Math.sin(angle) * base * 1.45))
    }
    for (let i = 2; i < fan.length; i++) lay(fan[0], fan[i - 1], fan[i], 0.04, CLAY)
    const inner = [on(3, 3), on(base - 3, 3), on(base - 3, base - 3), on(3, base - 3)],
      green = colour ?? [0.09, 0.15, 0.04]
    lay(inner[0], inner[1], inner[2], 0.048, green)
    lay(inner[0], inner[2], inner[3], 0.048, green)
    const mound = arc(home[0] - a * base * 0.47, home[1] - b * base * 0.47, 2.6, 0, TAU).map(at)
    for (let i = 2; i < mound.length; i++) lay(mound[0], mound[i - 1], mound[i], 0.056, CLAY)
    stroke([on(0, 0), on(wide * 0.8, 0)], 0.1, WHITE, 0.062)
    stroke([on(0, 0), on(0, wide * 0.8)], 0.1, WHITE, 0.062)
    for (const p of [on(0, 0), on(base, 0), on(base, base), on(0, base)])
      posts.push(new THREE.BoxGeometry(0.4, 0.06, 0.4).rotateY(-turn).translate(p[0], land.at(...p) + 0.08, p[1]))
  }
  function netGoal({ sport, long, wide, at }, end) {
    const k = Math.min(1, wide / 62),
      half = (sport === 'soccer' ? 3.66 : 1.83) * k,
      tall = (sport === 'soccer' ? 2.44 : 2.14) * Math.max(0.8, k),
      deep = 1.6
    const [a, b, backA, backB] = [
        [(end * long) / 2, -half],
        [(end * long) / 2, half],
        [end * (long / 2 + deep), -half],
        [end * (long / 2 + deep), half],
      ].map(at),
      y = land.at(...a)
    pole(...a, tall)
    pole(...b, tall)
    bar(a[0], y + tall, a[1], b[0], y + tall, b[1])
    bar(a[0], y + tall, a[1], backA[0], y + 0.05, backA[1], 0.02)
    bar(b[0], y + tall, b[1], backB[0], y + 0.05, backB[1], 0.02)
    bar(backA[0], y + 0.05, backA[1], backB[0], y + 0.05, backB[1], 0.02)
    const v = (p, h) => [p[0], y + h, p[1]]
    nets.push(
      [v(a, tall), v(b, tall), v(backB, 0.05), v(backA, 0.05)],
      [v(a, 0), v(a, tall), v(backA, 0.05), v(backA, 0.05)],
      [v(b, 0), v(b, tall), v(backB, 0.05), v(backB, 0.05)],
    )
    for (const p of [a, b]) walls.block(p[0], p[1], 0.12)
  }
  // Rugby has two tall posts. Football has one that splits in two.
  function uprights({ sport, long, wide, at }, end) {
    const rugby = sport === 'rugby',
      goal = rugby ? Math.min(long / 2 - 6, 50) : 55 * Math.min(0.9144, long / 152, wide / 66),
      half = rugby ? 2.8 : 2.82,
      [a, b, middle] = [
        [end * goal, -half],
        [end * goal, half],
        [end * goal, 0],
      ].map(at),
      y = land.at(...middle)
    if (rugby) {
      pole(...a, 11, 0.07)
      pole(...b, 11, 0.07)
      for (const p of [a, b]) walls.block(p[0], p[1], 0.15)
    } else {
      pole(...middle, 3.05, 0.11)
      pole(...a, 9, 0.05, 3.05)
      pole(...b, 9, 0.05, 3.05)
      walls.block(middle[0], middle[1], 0.2)
    }
    bar(a[0], y + 3.05, a[1], b[0], y + 3.05, b[1], 0.06)
  }
  // hoops.js draws them, and hoop-logic.js has what a ball does there.
  function hoop({ long, at }, end) {
    const edge = Math.min(long / 2 - 0.4, 14.3),
      foot = at([end * (edge + 0.7), 0]),
      rim = at([end * (edge - 1.6), 0])
    hoops.push([...rim, Math.atan2(rim[0] - foot[0], rim[1] - foot[1])])
  }
  function tennisNet({ wide, at }) {
    const a = at([0, -wide / 2 - 0.9]),
      b = at([0, wide / 2 + 0.9]),
      y = land.at(...a)
    pole(...a, 1.07)
    pole(...b, 1.07)
    nets.push([
      [a[0], y + 0.02, a[1]],
      [b[0], y + 0.02, b[1]],
      [b[0], y + 1, b[1]],
      [a[0], y + 1, a[1]],
    ])
    for (let i = 0; i <= 12; i++) walls.block(...onWay(a, b, i, 12), 0.3)
  }
  function tennisTable({ cx, cz, turn }) {
    const y = land.at(cx, cz)
    posts.push(
      new THREE.BoxGeometry(2.74, 0.06, 1.52).rotateY(-turn).translate(cx, y + 0.76, cz),
      new THREE.BoxGeometry(0.4, 0.74, 1.1).rotateY(-turn).translate(cx, y + 0.37, cz),
    )
    walls.block(cx, cz, 0.9)
  }
  for (const l of lanes) stroke(pairs(l), 0.06, WHITE)

  const mesh = (o, order, factor, rough) => {
    const g = new THREE.BufferGeometry(),
      up = new Float32Array(o.position.length)
    for (let i = 1; i < up.length; i += 3) up[i] = 1
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.position, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(o.color, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(up, 3))
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: rough,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: factor,
      polygonOffsetUnits: factor * 2,
    })
    // A little wear, so a hundred metres of turf is not one flat colour.
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vG;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xz;')
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec2 vG; float h2(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }',
        )
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\nfloat far = length(vViewPosition); diffuseColor.rgb *= .8 + .22 * vn(vG * .07) + .12 * vn(vG * .6) + .3 * (vn(vG * 34.) - .5) * clamp(1.2 - far * .04, 0., 1.);',
        )
    }
    const out = new THREE.Mesh(g, m)
    Object.assign(out, { receiveShadow: true, renderOrder: order })
    scene.add(out)
    return out
  }
  mesh(flat, -3.6, -5, 0.95)
  mesh(paint, -3.4, -8, 0.85)
  if (posts.length) {
    const m = new THREE.Mesh(
      mergeGeometries(posts.map(g => (g.index ? g.toNonIndexed() : g))),
      new THREE.MeshStandardMaterial({ color: 0xe9e9e4, roughness: 0.45, metalness: 0.1 }),
    )
    m.castShadow = m.receiveShadow = true
    scene.add(m)
  }
  if (nets.length) {
    const c = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }),
      x = c.getContext('2d')
    x.strokeStyle = '#fff'
    x.lineWidth = 3
    x.strokeRect(0, 0, 32, 32)
    const map = new THREE.CanvasTexture(c)
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    const position = [],
      uv = [],
      d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
    for (const q of nets) {
      const u = d(q[0], q[1]) / 0.16,
        v = d(q[1], q[2]) / 0.16,
        t = [
          [0, 0],
          [u, 0],
          [u, v],
          [0, v],
        ]
      for (const i of QUAD) {
        position.push(...q[i])
        uv.push(...t[i])
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.computeVertexNormals()
    scene.add(
      new THREE.Mesh(
        g,
        new THREE.MeshStandardMaterial({
          map,
          transparent: true,
          opacity: 0.75,
          side: THREE.DoubleSide,
          depthWrite: false,
          roughness: 0.9,
        }),
      ),
    )
  }
  return { covers, hoops }
}
