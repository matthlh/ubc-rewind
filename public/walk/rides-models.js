// The bike, the shared scooter and the longboard, built from tubes, rings and lofts.
// Each faces -z, stands on y = 0 and has the rider's feet or hips over the origin, to fit the poses in people.js.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { KINDS } from './rides-logic.js'

/* ---------- Finishes: colour, roughness, metalness, and whether it takes the frame colour ---------- */
const PAINT = [0xffffff, .32, .15, 1], CHROME = [0xc9ced1, .22, .95, 0], STEEL = [0x9ba1a5, .38, .85, 0], BLACK = [0x17191b, .5, .25, 0], RUBBER = [0x1a1a1b, .92, 0, 0], LEATHER = [0x3a2417, .62, 0, 0], GRIP = [0x4a3021, .8, 0, 0]
const LAMP = [0xf5f2e6, .12, .1, 0], RED = [0xa3110f, .25, .1, 0], WICKER = [0x2a2c2e, .55, .4, 0], CREAM = [0xe9e2d2, .4, .05, 0], PLUM = [0x4b2a63, .38, .1, 0], CORAL = [0xf0705a, .4, .05, 0], GRIT = [0x202122, .98, 0, 0], AMBER = [0xe58a1c, .35, .05, 0]

const v3 = (x, y, z) => new THREE.Vector3(x, y, z), UP = v3(0, 1, 0), X = v3(1, 0, 0)
function finish(g, [colour, rough, metal, paint]) {
  const n = g.attributes.position.count, c = new THREE.Color(colour), color = new Float32Array(n * 3), look = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { color[i * 3] = c.r; color[i * 3 + 1] = c.g; color[i * 3 + 2] = c.b; look[i * 3] = rough; look[i * 3 + 1] = metal; look[i * 3 + 2] = paint }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3)); g.setAttribute('aLook', new THREE.BufferAttribute(look, 3)); g.deleteAttribute('uv')
  if (!g.index) g.setIndex([...Array(n).keys()])
  return g
}
const join = list => mergeGeometries(list)
const rod = (a, b, r, f, sides = 8, r2 = r) => { const A = v3(...a), B = v3(...b), d = B.clone().sub(A), len = d.length(); return finish(new THREE.CylinderGeometry(r2, r, len, sides, 1, r < .008 || sides < 5).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2), f) }
const both = (make) => [make(-1), make(1)]
const hose = (points, r, f, steps = 16, sides = 6) => finish(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => v3(...p)), false, 'centripetal'), steps, r, sides), f)
const box = (w, h, d, x, y, z, f, tilt = 0) => finish(new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z), f)
const ball = (r, x, y, z, f, sx = 1, sy = 1, sz = 1, n = 12) => finish(new THREE.SphereGeometry(r, n, Math.ceil(n * .7)).scale(sx, sy, sz).translate(x, y, z), f)
const ring = (r, tube, f, sides, round) => finish(new THREE.TorusGeometry(r, tube, sides, round).rotateY(Math.PI / 2), f)
// An axle or disc lying across the way you ride.
const drum = (r, wide, x, y, z, f, sides = 14) => finish(new THREE.CylinderGeometry(r, r, wide, sides).rotateZ(Math.PI / 2).translate(x, y, z), f)

// Skin over a row of rings. Each ring is a list of [x, y, z] with the same count.
function skin(rings, f, caps = true) {
  const n = rings[0].length, p = rings.flat(2), index = []
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; index.push(a, a + n, b, b, a + n, b + n) }
  if (caps) for (const [i, turn] of [[0, 1], [rings.length - 1, 0]]) for (let j = 1; j + 1 < n; j++) index.push(i * n, i * n + j + (turn ? 0 : 1), i * n + j + (turn ? 1 : 0))
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.setIndex(index); g.computeVertexNormals()
  return finish(g, f)
}
// A mudguard: a thin curved strip that follows the wheel from one angle to another. Angle 0 is up, going forward.
function guard(r, wide, from, to, y, z, f, steps) {
  const rings = []
  for (let i = 0; i <= steps; i++) { const a = from + ((to - from) * i) / steps, at = (x, k) => [x, y + Math.cos(a) * (r + k), z - Math.sin(a) * (r + k)], h = wide / 2; rings.push([at(-h, -.012), at(-h * .55, 0), at(h * .55, 0), at(h, -.012), at(h * .5, -.003), at(-h * .5, -.003)]) }
  return skin(rings, f)
}

function wheel(r, fine) {
  const out = [ring(r - .0175, .0175, RUBBER, fine ? 8 : 4, fine ? 40 : 15), drum(.017, .07, 0, 0, 0, STEEL, fine ? 12 : 4)]
  if (fine) out.push(ring(r - .036, .0085, CHROME, 5, 40), drum(.006, .13, 0, 0, 0, STEEL, 6), ...both(s => drum(.027, .004, s * .028, 0, 0, STEEL, 16)))
  const n = fine ? 32 : 8
  for (let i = 0; i < n; i++) {
    // Real spokes leave the hub at a slant and cross each other.
    const a = (i / n) * Math.PI * 2, side = i % 2 ? 1 : -1, b = a + (i % 4 < 2 ? .95 : -.95), h = .025, o = r - .04
    out.push(rod([side * .028, Math.cos(b) * h, Math.sin(b) * h], [side * .003, Math.cos(a) * o, Math.sin(a) * o], fine ? .0011 : .0016, CHROME, 3))
  }
  if (fine) out.push(rod([0, -(r - .045), 0], [0, -(r - .085), 0], .003, BLACK, 5), box(.012, .035, .02, .012, r * .55, 0, AMBER))
  return join(out)
}

/* ---------- City bike ---------- */
const BIKE = KINDS.bike, HUB = BIKE.wheel, PEDAL = [0, .3, -.2]
// The steering line leans back 20 degrees. t metres up it from hub height.
const AXIS = v3(0, .94, .342).normalize(), onAxis = y => [0, y, -.727 + (y - .34) * .364]
function bikeParts(fine) {
  const s = fine ? 14 : 4, [hx, hy, hz] = onAxis(.80)
  const frame = [
    rod(onAxis(.715), onAxis(.885), .0195, PAINT, s), rod(onAxis(.745), PEDAL, .0165, PAINT, s), rod(onAxis(.855), [0, .8, -.028], .0145, PAINT, s),
    rod([0, .28, -.2069], [0, .815, -.0229], .0155, PAINT, s), rod([0, .8, -.028], [0, .915, .0045], .0125, CHROME, s),
    ...both(i => rod([i * .03, .3, -.19], [i * .062, .34, .3], .0085, PAINT, fine ? 8 : 4)), ...both(i => rod([i * .014, .785, -.03], [i * .062, .34, .3], .0075, PAINT, fine ? 8 : 4)),
    guard(.366, .054, -2.05, .95, HUB, .3, PAINT, fine ? 28 : 6), drum(.022, .075, ...PEDAL, STEEL, s), drum(.034, .018, .05, HUB, .3, STEEL, fine ? 18 : 6),
    // Saddle: a narrow nose opening to a broad back.
    skin([[-.165, .012, .012, .938], [-.15, .024, .022, .94], [-.08, .032, .028, .938], [-.01, .055, .032, .937], [.05, .088, .036, .941], [.1, .092, .034, .948], [.128, .066, .022, .95], [.136, .02, .008, .945]].map(([z, w, h, y]) => Array.from({ length: fine ? 16 : 6 }, (_, i, l = fine ? 16 : 6) => { const a = (i / l) * Math.PI * 2, c = Math.cos(a), e = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** .8 * w, y + (e > 0 ? e * .4 : e * 1.1) * h, z] })), LEATHER),
    // Chain, and the guard over it.
    rod([.05, .383, -.2], [.05, .373, .3], .0045, BLACK, 4), rod([.05, .218, -.2], [.05, .307, .3], .0045, BLACK, 4),
    ball(.024, 0, .56, .663, RED, .9, 1.1, .5, fine ? 12 : 5),
  ]
  if (fine) frame.push(
    skin([[-.3, .012], [-.23, .02], [-.05, .022], [.18, .016], [.26, .006]].map(([z, h]) => [[.058, .39 + h, z], [.072, .388 + h * .8, z], [.074, .388 - h, z], [.071, .388 - h, z], [.069, .386 + h * .7, z], [.058, .386 + h, z]]), PAINT),
    rod(onAxis(.708), onAxis(.722), .024, CHROME, 16), rod(onAxis(.878), onAxis(.894), .024, CHROME, 16), rod([0, .806, -.0265], [0, .822, -.022], .0195, STEEL, 12),
    ...both(i => rod([i * .021, .912, -.05], [i * .021, .912, .06], .0035, CHROME, 6)), ...both(i => rod([i * .021, .912, .055], [i * .045, .925, .1], .0035, CHROME, 6)), ...both(i => rod([i * .021, .912, -.05], [i * .008, .93, -.13], .0035, CHROME, 6)), box(.05, .025, .03, 0, .912, .004, STEEL),
    // Rear rack.
    ...both(i => hose([[i * .06, .735, .03], [i * .06, .74, .1], [i * .06, .74, .42], [i * .03, .74, .47], [0, .74, .475]], .005, BLACK, 14)), ...[.12, .2, .28, .36].map(z => rod([-.06, .74, z], [.06, .74, z], .004, BLACK, 6)), ...both(i => rod([i * .062, .345, .305], [i * .06, .738, .3], .0045, BLACK, 6)),
    rod([0, .71, .3], [0, .738, .3], .004, BLACK, 6), rod([0, .56, .64], [0, .57, .625], .005, BLACK, 6),
    ...both(i => rod([i * .058, .345, .31], [i * .025, .52, .612], .002, STEEL, 5)), ...both(i => drum(.009, .016, i * .07, HUB, .3, STEEL, 6)),
    rod([-.045, .32, .1], [-.115, .026, .19], .0065, STEEL, 8), ball(.011, -.116, .023, .19, BLACK, 1, 1, 1, 8),       // kickstand, folded in when you ride
    hose([[.012, .95, -.6], [.03, .87, -.53], [.021, .83, -.45], [.021, .81, -.2], [.016, .79, -.05], [.01, .72, -.01]], .0024, BLACK, 26, 5),
    drum(.0165, .034, 0, .52, -.355, CHROME, 12), rod([0, .355, -.25], [0, .335, -.23], .0168, STEEL, 12))
  const steer = [
    ...both(i => hose([[0, .7, -.597], [i * .035, .695, -.6], [i * .05, .65, -.618], [i * .052, .5, -.69], [i * .054, .34, -.78]], .0095, PAINT, fine ? 16 : 3, fine ? 8 : 3)),
    rod(onAxis(.88), onAxis(1.03), .0125, CHROME, s), rod(onAxis(1.022), [0, 1.045, -.55], .012, CHROME, s),
    hose([[-.335, 1.022, -.465], [-.225, 1.018, -.535], [-.13, 1.036, -.57], [-.05, 1.045, -.555], [0, 1.045, -.55], [.05, 1.045, -.555], [.13, 1.036, -.57], [.225, 1.018, -.535], [.335, 1.022, -.465]], .0108, CHROME, fine ? 44 : 9, fine ? 10 : 3),
    ...both(i => rod([i * .23, 1.0185, -.532], [i * .342, 1.0225, -.4605], .0165, GRIP, fine ? 14 : 5)),
    guard(.366, .054, -1.35, .55, HUB, -.78, PAINT, fine ? 20 : 5),
    rod([0, .735, -.598], [0, .755, -.665], .006, BLACK, 5), finish(new THREE.CylinderGeometry(.036, .024, .06, fine ? 18 : 6).rotateX(-Math.PI / 2).translate(0, .762, -.69), BLACK), ball(.034, 0, .762, -.72, LAMP, 1, 1, .35, fine ? 16 : 6),
  ]
  if (fine) steer.push(
    ball(.013, .345, 1.0228, -.4585, BLACK), ball(.013, -.345, 1.0228, -.4585, BLACK),
    ...both(i => hose([[i * .19, 1.018, -.565], [i * .2, 1.008, -.595], [i * .24, 1, -.59], [i * .315, 1.002, -.54]], .0048, CHROME, 12, 6)), ...both(i => rod([i * .185, 1.02, -.555], [i * .205, 1.012, -.578], .009, BLACK, 8)),
    hose([[.195, 1.012, -.59], [.12, .99, -.66], [.02, .93, -.65], [0, .76, -.625]], .0024, BLACK, 20, 5), hose([[-.195, 1.012, -.59], [-.12, 1, -.65], [-.02, .97, -.63], [.012, .95, -.6]], .0024, BLACK, 20, 5),
    // The bell.
    finish(new THREE.SphereGeometry(.027, 18, 8, 0, Math.PI * 2, 0, Math.PI * .5).translate(-.155, 1.05, -.558), CHROME), drum(.007, .012, -.155, 1.046, -.558, BLACK, 8), ball(.0045, -.155, 1.079, -.558, STEEL, 1, 1, 1, 8),
    ...both(i => rod([i * .056, .345, -.78], [i * .027, .32, -.415], .002, STEEL, 5)), ...both(i => drum(.009, .014, i * .062, HUB, -.78, STEEL, 6)), rod([0, .7, -.605], [0, .665, -.62], .005, STEEL, 6),
    rod(onAxis(1.02), onAxis(1.045), .017, CHROME, 14))
  // Wire basket, wider at the top.
  const basket = [], levels = fine ? 5 : 2, Y0 = .835, Y1 = 1.055
  const edge = (k, i) => { const w = .125 + .04 * k, a = -.695 + .025 * k, b = -.9 - .045 * k, y = Y0 + (Y1 - Y0) * k; return [[-w, y, a], [w, y, a], [w, y, b], [-w, y, b]][i % 4] }
  for (let l = 0; l < levels; l++) { const k = l / (levels - 1), r = l === levels - 1 ? .005 : .0022; for (let i = 0; i < 4; i++) basket.push(rod(edge(k, i), edge(k, i + 1), fine ? r : r * 1.4, WICKER, fine ? 5 : 3)) }
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
  for (let i = 0; i < 4; i++) for (let j = 0, n = fine ? 9 : 3; j < n; j++) basket.push(rod(mix(edge(0, i), edge(0, i + 1), j / n), mix(edge(1, i), edge(1, i + 1), j / n), fine ? .0019 : .0028, WICKER, 3))
  if (fine) for (let j = 1; j < 8; j++) { basket.push(rod(mix(edge(0, 0), edge(0, 1), j / 8), mix(edge(0, 3), edge(0, 2), j / 8), .0019, WICKER, 3)); if (j < 6) basket.push(rod(mix(edge(0, 1), edge(0, 2), j / 6), mix(edge(0, 0), edge(0, 3), j / 6), .0019, WICKER, 3)) }
  basket.push(rod([-.06, 1.04, -.56], [-.06, 1.035, -.675], .005, BLACK, 5), rod([.06, 1.04, -.56], [.06, 1.035, -.675], .005, BLACK, 5), rod([0, .72, -.607], [0, .835, -.72], .006, BLACK, 5))
  // Right crank points down at angle 0, left points up.
  const crank = [...both(i => rod([i * .064, 0, 0], [i * .071, -i * .17, 0], .0095, CHROME, fine ? 8 : 4)), drum(.0085, .15, 0, 0, 0, STEEL, 6), ring(.082, .0035, STEEL, fine ? 5 : 3, fine ? 36 : 10).translate(.05, 0, 0)]
  if (fine) { for (let i = 0; i < 5; i++) { const a = i * 1.2566; crank.push(rod([.052, 0, 0], [.05, Math.cos(a) * .08, Math.sin(a) * .08], .006, CHROME, 5)) } for (let i = 0; i < 36; i++) { const a = i * .17453; crank.push(finish(new THREE.BoxGeometry(.003, .006, .005).translate(0, .087, 0).rotateX(a).translate(.05, 0, 0), STEEL)) } }
  const pedal = [box(.085, .016, .062, 0, 0, 0, BLACK), ...(fine ? [box(.012, .024, .066, .038, 0, 0, STEEL), box(.012, .024, .066, -.038, 0, 0, STEEL), box(.04, .01, .003, 0, 0, .0325, AMBER), box(.04, .01, .003, 0, 0, -.0325, AMBER)] : [])]
  return { frame: join(frame), steer: join(steer), basket: join(basket), wheel: wheel(HUB, fine), crank: join(crank), pedal: join(pedal), pivot: [hx, hy, hz] }
}

/* ---------- Shared e-scooter, in colours nobody rents out ---------- */
function scooterParts(fine) {
  const s = fine ? 16 : 6, foot = [0, .17, -.485], head = [0, 1, -.36], up = v3(0, .83, .125).normalize()
  const slab = (y0, y1, w, z0, z1, f, cut = .05) => skin([[y0, .97], [y0 + (y1 - y0) * .3, 1], [y1 - (y1 - y0) * .2, 1], [y1, .97]].map(([y, k]) => { const a = w * k, r = cut; return [[-a, y, z1 - r], [-a, y, z0 + r], [-a + r * .3, y, z0 + r * .3], [-a + r, y, z0], [a - r, y, z0], [a - r * .3, y, z0 + r * .3], [a, y, z0 + r], [a, y, z1 - r], [a - r * .3, y, z1 - r * .3], [a - r, y, z1], [-a + r, y, z1], [-a + r * .3, y, z1 - r * .3]] }), f)
  const frame = [
    slab(.062, .113, .085, -.36, .36, PLUM), slab(.112, .12, .074, -.32, .31, GRIT, .035),
    rod([0, .1, -.34], [0, .19, -.462], .03, PLUM, s, .026), rod([0, .145, -.489], [0, .245, -.474], .031, PLUM, s),
    ...both(i => skin([[.3, .06, .1], [.4, .07, .115], [.5, .09, .128], [.525, .098, .122]].map(([z, a, b]) => [[i * .047, a, z], [i * .06, a, z], [i * .06, b, z], [i * .047, b, z]]), PLUM)),
    guard(.128, .07, -1.75, .55, .11, .5, CORAL, fine ? 16 : 6), box(.045, .022, .01, 0, .13, .634, RED, -.2),
  ]
  if (fine) frame.push(...[-.2, -.12, -.04, .04, .12, .2].map(z => box(.1, .0016, .012, 0, .1205, z, BLACK)), ...both(i => box(.004, .014, .4, i * .0855, .09, 0, CORAL)), rod([-.06, .075, .1], [-.125, .012, .17], .006, STEEL, 8), ball(.01, -.126, .011, .171, BLACK, 1, 1, 1, 8), drum(.012, .13, 0, .11, .5, STEEL, 8), drum(.045, .012, .036, .11, .5, STEEL, 20), box(.05, .003, .08, 0, .062, .33, BLACK))
  const steer = [
    rod(foot, [0, .3, -.4655], .024, CREAM, s), rod([0, .27, -.47], [0, .8, -.39], .0305, CREAM, s, .027), rod([0, .79, -.3915], [0, 1.005, -.3595], .021, CREAM, s),
    rod([0, .36, -.4565], [0, .52, -.4325], .0315, CORAL, s), hose([[-.285, 1.017, -.345], [-.14, 1.018, -.352], [0, 1.02, -.36], [.14, 1.018, -.352], [.285, 1.017, -.345]], .0135, BLACK, fine ? 20 : 6, fine ? 10 : 5),
    ...both(i => rod([i * .165, 1.0175, -.351], [i * .29, 1.017, -.345], .0175, RUBBER, fine ? 14 : 5)),
    ...both(i => rod([i * .025, .225, -.479], [i * .046, .11, -.52], .012, PLUM, fine ? 10 : 4)), box(.1, .03, .05, 0, .222, -.482, PLUM, .15),
    guard(.126, .066, -1, .7, .11, -.52, CORAL, fine ? 14 : 5), box(.052, .06, .035, 0, .92, -.4, BLACK, -.15), ball(.022, 0, .922, -.418, LAMP, 1, 1, .35, fine ? 16 : 6),
    box(.075, .02, .062, 0, 1.038, -.36, BLACK, .5),
  ]
  if (fine) steer.push(box(.05, .001, .036, 0, 1.0485, -.3545, [0x5fd0c0, .2, 0, 0], .5), ...both(i => hose([[i * .15, 1.018, -.37], [i * .165, 1.008, -.4], [i * .27, 1.005, -.392]], .0045, STEEL, 10)), ball(.013, .145, 1.026, -.338, CORAL, 1.2, .7, 1), hose([[.15, 1.01, -.38], [.08, .99, -.41], [.02, .95, -.4], [.012, .8, -.42]], .0025, BLACK, 14, 5), hose([[-.15, 1.01, -.38], [-.08, .985, -.41], [-.02, .95, -.4], [-.012, .8, -.42]], .0025, BLACK, 14, 5), rod([0, .26, -.4715], [0, .285, -.4678], .034, BLACK, 18), drum(.012, .11, 0, .11, -.52, STEEL, 8), finish(new THREE.SphereGeometry(.02, 14, 6, 0, 6.2832, 0, 1.57).translate(-.115, 1.033, -.35), CHROME))
  const tyre = [finish(new THREE.LatheGeometry([[.07, -.02], [.096, -.024], [.108, -.014], [.11, 0], [.108, .014], [.096, .024], [.07, .02]].map(p => new THREE.Vector2(...p)), fine ? 30 : 12).rotateZ(Math.PI / 2), RUBBER), drum(.074, .036, 0, 0, 0, CREAM, fine ? 26 : 10)]
  if (fine) for (let i = 0; i < 6; i++) { const a = i * 1.0472; tyre.push(drum(.012, .038, 0, Math.cos(a) * .047, Math.sin(a) * .047, PLUM, 10)) }
  return { frame: join(frame), steer: join(steer), wheel: join(tyre), pivot: foot, axis: up }
}

/* ---------- Longboard ---------- */
function boardParts(fine) {
  const L = .53, n = fine ? 24 : 9, tops = [-1, -.78, 0, .78, 1], rings = z => { const e = z / L, w = .118 * Math.sqrt(Math.max(0, 1 - Math.abs(e) ** 4.5)) * (1 - .1 * e * e), rise = .12 + .012 * e ** 4 - .002; return tops.map(t => [t * w, rise + Math.abs(t) ** 2.5 * .004, z]) }
  const at = i => -L * Math.cos((i / n) * Math.PI), list = [...Array(n + 1)].map((_, i) => rings(at(i)))
  const sheet = (drop, f, flip) => { const p = list.flat().flatMap(([x, y, z]) => [x * (drop ? .985 : 1), y - drop, z]), index = []; for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const a = i * 5 + j, q = [a, a + 5, a + 1, a + 1, a + 5, a + 6]; index.push(...(flip ? [q[0], q[2], q[1], q[3], q[5], q[4]] : q)) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.setIndex(index); g.computeVertexNormals(); return finish(g, f) }
  const rim = side => { const p = [], index = []; list.forEach((r, i) => { const e = r[side < 0 ? 0 : 4]; p.push(...e, e[0] * .985, e[1] - .012, e[2]); if (i) { const a = (i - 1) * 2, q = [a, a + 1, a + 2, a + 2, a + 1, a + 3]; index.push(...(side < 0 ? q : [q[0], q[2], q[1], q[3], q[5], q[4]])) } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.setIndex(index); g.computeVertexNormals(); return finish(g, PAINT) }
  const deck = [sheet(0, GRIT, false), sheet(.012, PAINT, true), rim(-1), rim(1)]
  if (fine) for (const z of [-.36, .36]) for (const x of [-.022, .022]) for (const o of [-.03, .03]) deck.push(drum(.004, .003, 0, 0, 0, CHROME, 8).rotateZ(Math.PI / 2).translate(x, .1195, z + o))
  // Stripes under the deck, which you see when it leans on a wall.
  for (const [z, w, f] of [[-.09, .07, CORAL], [0, .05, CREAM], [.075, .04, [0x2b6f77, .5, 0, 0]]]) deck.push(box(.2, .0012, w, 0, .1048, z, f))
  const trucks = [], under = [-.36, .36]
  for (const z of under) { const i = Math.sign(z); trucks.push(box(.052, .01, .078, 0, .101, z, STEEL), rod([0, .098, z], [0, .05, z + i * .02], .014, STEEL, fine ? 10 : 4), rod([-.05, .04, z], [.05, .04, z], .011, STEEL, fine ? 10 : 4), rod([-.115, .036, z], [.115, .036, z], .004, CHROME, 6)); if (fine) trucks.push(drum(.012, .014, 0, 0, 0, CORAL, 12).rotateZ(Math.PI / 2).translate(0, .074, z + i * .01)) }
  const pair = both(i => finish(new THREE.LatheGeometry([[.012, -.024], [.03, -.024], [.036, -.016], [.036, .016], [.03, .024], [.012, .024]].map(p => new THREE.Vector2(...p)), fine ? 22 : 8).rotateZ(Math.PI / 2).translate(i * .098, 0, 0), AMBER)).concat(both(i => drum(.013, .05, i * .098, 0, 0, STEEL, fine ? 12 : 5)))
  if (fine) pair.push(...both(i => box(.0495, .003, .012, i * .098, .02, 0, CREAM)))
  return { frame: join(trucks), deck: join(deck), wheel: join(pair) }
}

const MAKE = { bike: bikeParts, scooter: scooterParts, board: boardParts }, cache = {}
export const parts = (kind, fine = true) => (cache[kind + fine] ??= MAKE[kind](fine))
const AT = { bike: { front: [0, HUB, -.78], back: [0, HUB, .3], axis: AXIS }, scooter: { front: [0, .11, -.52], back: [0, .11, .5], axis: v3(0, .83, .125).normalize() }, board: { front: [0, .036, -.36], back: [0, .036, .36] } }

// The whole thing as one shape, for the many that just stand there.
export function parked(kind, { fine, basket }) {
  const p = parts(kind, fine), a = AT[kind], out = [p.frame], turn = new THREE.Matrix4()
  const add = (g, ...m) => { const c = g.clone(); for (const x of m) c.applyMatrix4(x); out.push(c) }, move = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z)
  if (p.steer) {
    // Nobody leaves the bars dead straight.
    turn.makeRotationAxis(a.axis, kind === 'bike' ? .2 : -.14)
    const about = [move(...p.pivot.map(v => -v)), turn, move(...p.pivot)]
    add(p.steer, ...about); if (basket && p.basket) add(p.basket, ...about); add(p.wheel, move(...a.front), ...about)
  } else add(p.wheel, move(...a.front))
  add(p.wheel, move(...a.back)); if (p.deck) out.push(p.deck)
  if (p.crank) { const c = new THREE.Matrix4().makeRotationX(1.25); add(p.crank, c, move(...PEDAL)); for (const i of [-1, 1]) { const q = v3(i * .122, -i * .17, 0).applyMatrix4(c); add(p.pedal, move(q.x + PEDAL[0], q.y + PEDAL[1], q.z + PEDAL[2])) } }
  return join(out)
}

// One material does for all of it. Roughness and shine come with each point, and only painted parts take the frame colour.
export function material() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 })
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aLook; varying vec2 vLook;')
      .replace('#include <color_vertex>', 'vColor = vec4(color, 1.); vLook = aLook.xy;\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb *= mix(vec3(1.), instanceColor.rgb, aLook.z);\n#endif')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLook;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vLook.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vLook.y;')
  }
  return m
}

const painted = new Map()
function paint(kind, part, colour) {
  const key = `${kind} ${part} ${colour}`
  if (painted.has(key)) return painted.get(key)
  const g = parts(kind)[part], c = new THREE.Color(colour), look = g.attributes.aLook, out = new THREE.BufferGeometry()
  for (const k in g.attributes) out.setAttribute(k, k === 'color' ? g.attributes[k].clone() : g.attributes[k])
  out.setIndex(g.index)
  for (let i = 0; i < look.count; i++) if (look.getZ(i)) out.attributes.color.setXYZ(i, c.r, c.g, c.b)
  painted.set(key, out)
  return out
}

// One you can ride: everything that turns is its own piece.
export function makeVehicle(kind, { paint: colour = 0x1f4068, basket = false } = {}, look) {
  const root = new THREE.Group(), a = AT[kind], p = parts(kind), axis = a.axis
  root.rotation.order = 'YXZ'
  const mesh = (part, to, cast = true) => { const m = new THREE.Mesh(paint(kind, part, colour), look); m.castShadow = cast; m.receiveShadow = true; to.add(m); return m }
  mesh('frame', root)
  let bars = null, front, crank, pedals = [], deck = null
  if (p.steer) {
    bars = new THREE.Group(); bars.position.set(...p.pivot); root.add(bars)
    const inner = new THREE.Group(); inner.position.set(...p.pivot.map(v => -v)); bars.add(inner)
    mesh('steer', inner); if (basket && p.basket) mesh('basket', inner)
    front = mesh('wheel', inner)
  } else front = mesh('wheel', root)
  const back = mesh('wheel', root)
  front.position.set(...a.front); back.position.set(...a.back)
  if (p.crank) { crank = mesh('crank', root); crank.position.set(...PEDAL); for (const i of [-1, 1]) { const q = mesh('pedal', crank, false); q.position.set(i * .122, -i * .17, 0); pedals.push(q) } }
  if (p.deck) deck = mesh('deck', root)
  const r = KINDS[kind].wheel
  // a is the left foot: sin(a) of the way up, cos(a) of the way forward. The right foot is opposite. The pedals stay level.
  const spin = a => { if (crank) { crank.rotation.x = a - Math.PI / 2; for (const q of pedals) q.rotation.x = -crank.rotation.x } }
  spin(.3)
  return {
    root, kind, colour, basket, spin,
    // dist is metres rolled since last time, steer is the bar angle in radians.
    turn(dist, steer = 0, crankAngle = null, tilt = 0) {
      front.rotation.x = (front.rotation.x - dist / r) % 6.283185; back.rotation.x = front.rotation.x
      bars?.quaternion.setFromAxisAngle(axis, steer)
      if (crankAngle !== null) spin(crankAngle)
      if (deck) deck.rotation.z = tilt
    },
    remove() { root.removeFromParent() },
  }
}
