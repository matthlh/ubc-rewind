// The look of a person: bones, clothes, hair and colours. How they move is in limbs-motion.js.
// Each body is one skinned mesh and each head another. Shapes and materials are shared by everyone who wears the same thing,
// and each person's colours ride along in the spare room of their bone texture, so sixty people cost about 120 draws.
import * as THREE from 'three'

// name, parent, then where the joint sits on someone standing straight with their arms down.
export const BONES = [
  ['all', null, 0, 0, 0], ['hips', 'all', 0, .96, 0], ['chest', 'hips', 0, 1.1, .01], ['head', 'chest', 0, 1.5, .012],
  ['armL', 'chest', -.17, 1.42, 0], ['foreL', 'armL', -.17, 1.13, 0], ['handL', 'foreL', -.17, .87, 0], ['gripL', 'handL', -.17, .782, 0],
  ['armR', 'chest', .17, 1.42, 0], ['foreR', 'armR', .17, 1.13, 0], ['handR', 'foreR', .17, .87, 0], ['gripR', 'handR', .17, .782, 0],
  ['thighL', 'hips', -.092, .93, 0], ['shinL', 'thighL', -.092, .505, 0], ['footL', 'shinL', -.092, .085, 0], ['toeL', 'footL', -.092, .02, -.115],
  ['thighR', 'hips', .092, .93, 0], ['shinR', 'thighR', .092, .505, 0], ['footR', 'shinR', .092, .085, 0], ['toeR', 'footR', .092, .02, -.115],
]
const B = Object.fromEntries(BONES.map(([name], i) => [name, i]))
const INVERSES = BONES.map(([, , x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z))
const SLOTS = ['top', 'trim', 'legs', 'skin', 'hair', 'shoe', 'sole', 'bag', 'hat', 'dark', 'white', 'lip', 'shin', 'under'], S = Object.fromEntries(SLOTS.map((name, i) => [name, i]))
const COARSE = Boolean(globalThis.matchMedia?.('(pointer: coarse)').matches)
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const lerp = (a, b, k) => a + (b - a) * k

/* ---------- Building shapes ---------- */
class Shape {
  constructor() { this.at = []; this.tint = []; this.bone = []; this.pull = []; this.index = [] }
  // on(x, y, z) says which bones pull a point: [bone, weight, bone, weight, ...].
  point(x, y, z, slot, shade, on) {
    const w = typeof on === 'function' ? on(x, y, z) : [on, 1]
    this.at.push(x, y, z); this.tint.push(slot, shade)
    for (let i = 0; i < 4; i++) { this.bone.push(w[i * 2] ?? 0); this.pull.push(w[i * 2 + 1] ?? 0) }
    return this.at.length / 3 - 1
  }
  // Joins rows of points into a skin and turns it the right way out.
  skin(rows, closed = true) {
    const from = this.index.length, n = rows[0].length, p = this.at
    for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < (closed ? n : n - 1); i++) { const j = (i + 1) % n, a = rows[r][i], b = rows[r][j], c = rows[r + 1][i], d = rows[r + 1][j]; this.index.push(a, c, b, b, c, d) }
    if (closed) for (const [row, flip] of [[rows[0], 1], [rows.at(-1), 0]]) for (let i = 1; i + 1 < n; i++) this.index.push(row[0], row[flip ? i : i + 1], row[flip ? i + 1 : i])
    let volume = 0
    for (let i = from; i < this.index.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => this.index[i + k] * 3); volume += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]) }
    if (volume < 0) for (let i = from; i < this.index.length; i += 3) [this.index[i], this.index[i + 1]] = [this.index[i + 1], this.index[i]]
  }
  // Rings stacked up or down. ring = [x, y, z, half width, front depth, back depth]
  tube(rings, on, { slot = 0, shade = 1, seg = 14, box = 2 } = {}) {
    if (COARSE) seg = Math.max(6, Math.round(seg * .7))
    this.skin(rings.map(([x, y, z, w, front, back = front]) => Array.from({ length: seg }, (_, i) => {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), px = Math.sign(c) * Math.abs(c) ** (2 / box), pz = Math.sign(s) * Math.abs(s) ** (2 / box)
      return this.point(x + px * w, y, z + pz * (s < 0 ? front : back), slot, typeof shade === 'function' ? shade(x + px * w, y, z + pz) : shade, on)
    })))
  }
  // A strip or tube that follows a path. knot = [x, y, z, half width, half thickness], out(x, y, z) is which way its thickness points.
  sweep(knots, on, { slot = 0, shade = 1, seg = 8, box = 2, out = () => [0, 1, 0], flat = false } = {}) {
    const t = new THREE.Vector3(), o = new THREE.Vector3(), side = new THREE.Vector3()
    this.skin(knots.map(([x, y, z, w, h], k) => {
      const a = knots[Math.max(0, k - 1)], b = knots[Math.min(knots.length - 1, k + 1)]
      t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); side.crossVectors(t, o.set(...out(x, y, z))).normalize(); o.crossVectors(side, t)
      return Array.from({ length: seg }, (_, i) => {
        const g = (i + .5) / seg * Math.PI * 2, c = Math.cos(g), s = Math.sin(g), u = Math.sign(c) * Math.abs(c) ** (2 / box) * w, v = Math.sign(s) * Math.abs(s) ** (2 / box) * h
        return this.point(x + side.x * u + o.x * v, flat ? Math.max(0, y + side.y * u + o.y * v) : y + side.y * u + o.y * v, z + side.z * u + o.z * v, slot, shade, on)
      })
    }))
  }
  // A ball, or anything ball-like: form(direction) returns the point for that direction.
  ball(form, on, { slot = 0, shade = 1, seg = 14, rows = 10 } = {}) {
    if (COARSE) { seg = Math.max(6, Math.round(seg * .7)); rows = Math.max(5, Math.round(rows * .7)) }
    this.skin(Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: seg }, (_, i) => {
      const e = (Math.min(.997, Math.max(.003, r / rows)) - .5) * Math.PI, a = i / seg * Math.PI * 2, d = [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)], p = form(...d)
      return this.point(...p, slot, typeof shade === 'function' ? shade(...d) : shade, on)
    })))
  }
  egg(x, y, z, a, b, c, on, look) { this.ball((dx, dy, dz) => [x + dx * a, y + dy * b, z + dz * c], on, look) }
  done() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute('tint', new THREE.Float32BufferAttribute(this.tint, 2))
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.bone, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.pull, 4))
    g.setIndex(this.index); g.computeVertexNormals(); g.boundingSphere = REACH
    return shared(g)
  }
}
// Shared pieces outlive any one person, so clearing a person away must not free them.
const shared = thing => { thing.dispose = () => {}; return thing }
const REACH = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.7)
const cache = new Map(), once = (key, build) => { if (!cache.has(key)) cache.set(key, build()); return cache.get(key) }

/* ---------- Clothes ---------- */
const TOPS = ['hoodie', 'jacket', 'tee', 'coat'], BOTTOMS = ['trousers', 'slim', 'shorts', 'skirt'], HAIRS = ['short', 'crop', 'bob', 'long', 'tail', 'bun', 'curls'], HATS = ['', 'beanie', 'cap']
const spine = (x, y) => { const k = smooth(.98, 1.2, y); return [B.hips, 1 - k, B.chest, k] }
// Skirts and coats hang from the hips and get pushed along by whichever leg is under them.
const drape = (x, y) => { if (y > .98) return spine(x, y); const k = smooth(.95, .6, y) * .86, right = smooth(-.09, .09, x); return [B.hips, 1 - k, B.thighL, k * (1 - right), B.thighR, k * right] }
const arm = s => { const u = s < 0 ? B.armL : B.armR, f = u + 1; return (x, y) => { const c = smooth(1.41, 1.47, y) * .55, k = smooth(1.175, 1.085, y); return c > 0 ? [u, 1 - c, B.chest, c] : [u, 1 - k, f, k] } }
const leg = s => { const u = s < 0 ? B.thighL : B.thighR; return (x, y) => { const c = smooth(.86, .95, y) * .7, k = smooth(.56, .45, y); return c > 0 ? [u, 1 - c, B.hips, c] : [u, 1 - k, u + 1, k] } }

function buildBody(top, bottom, bag, slight) {
  const m = new Shape(), w = slight ? .92 : 1, loose = { hoodie: .014, jacket: .011, tee: .004, coat: .013 }[top], long = top === 'coat'
  // Trunk
  const trunk = [[1.0, .154, .106, .106], [1.08, .15, .108, .1], [1.16, .156, .113, .102], [1.24, .169, .121, .11], [1.31, .175, .126, .117], [1.37, .178, .118, .12], [1.41, .172, .106, .116], [1.44, .156, .09, .105], [1.462, .137, .076, .093], [1.48, .105, .065, .082], [1.494, .076, .057, .073], [1.5, .06, .05, .064]]
  if (slight) { trunk[1][1] = .138; trunk[2][1] = .144; trunk[3][2] += .008; trunk[4][2] += .004 }
  const ease = y => loose * smooth(1.5, 1.4, y), wear = trunk.map(([y, a, f, b]) => [0, y, .004, a * w + ease(y), f + ease(y), b + ease(y)])
  if (long) {
    m.tube([[0, .56, .01, .215, .165, .17], [0, .565, .01, .22, .17, .175], [0, .68, .008, .208, .158, .162], [0, .8, .006, .196, .146, .15], [0, .92, .004, .183, .134, .136], ...wear], drape, { seg: 26 })
    m.sweep([[.012, .57, -.17, .006, .004], [.012, .8, -.149, .006, .004], [.012, .98, -.133, .006, .004], [.012, 1.1, -.125, .006, .004], [.012, 1.25, -.135, .006, .004], [.012, 1.36, -.131, .006, .004]], drape, { slot: S.top, shade: .5, seg: 4, out: () => [0, 0, -1] })
    for (const y of [.88, 1.0, 1.12, 1.24]) m.egg(.04, y, -.1395 + Math.abs(y - 1.1) * -.03, .011, .011, .005, drape, { slot: S.dark, seg: 8, rows: 4 })
  } else {
    const hem = { hoodie: .915, jacket: .905, tee: .9 }[top], g = top === 'tee' ? .012 : .008, wide = .178 * (1 + w) / 2 + g
    m.tube([[0, hem, .004, wide, .12 + g, .124 + g], [0, hem + .012, .004, wide + .003, .124 + g, .127 + g], [0, hem + .05, .004, wide - .006 + loose, .116 + g + loose, .118 + g + loose], ...wear], spine, { seg: 26 })
    if (top !== 'tee') m.tube([[0, hem - .024, .004, wide - .012, .115, .118], [0, hem - .02, .004, wide + .001, .123 + g, .126 + g], [0, hem + .024, .004, wide + .004, .125 + g, .128 + g], [0, hem + .028, .004, wide - .01, .115, .118]], spine, { seg: 26, slot: S.top, shade: .8 })
  }
  // Collar, zip, hood and pocket: the bits you see when you look down at yourself.
  const round = (r, y, z, from, to, thick, high, dip = 0) => Array.from({ length: 15 }, (_, i) => { const a = lerp(from, to, i / 14), front = Math.max(0, Math.cos(a)); return [Math.sin(a) * r, y - front * dip, z - Math.cos(a) * r * .92, high, thick] }), outward = (x, y, z) => [x, 0, z - .01]
  if (top === 'tee') m.sweep(round(.066, 1.492, .008, -Math.PI, Math.PI, .007, .011, .022), spine, { slot: S.top, shade: .8, out: outward })
  if (top === 'hoodie') {
    m.sweep(round(.083, 1.485, .012, -2.75 + Math.PI * 2, .35, .026, .036, .022), spine, { seg: 10, out: outward })
    m.sweep([[0, 1.5, .1, .05, .024], [0, 1.46, .135, .1, .034], [0, 1.41, .142, .1, .032], [0, 1.36, .132, .066, .02], [0, 1.33, .122, .02, .008]], spine, { seg: 12, out: () => [0, 0, 1], shade: .94 })
    m.sweep([[0, .985, -.122, .125, .013], [0, 1.0, -.126, .13, .016], [0, 1.07, -.127, .122, .017], [0, 1.13, -.13, .086, .016], [0, 1.145, -.127, .08, .01]], spine, { seg: 14, box: 3, out: () => [0, 0, -1], shade: .9 })
    for (const s of [-1, 1]) m.sweep([[s * .036, 1.45, -.092, .0035, .0035], [s * .042, 1.4, -.127, .0035, .0035], [s * .043, 1.33, -.143, .0035, .0035], [s * .043, 1.27, -.143, .005, .005]], spine, { seg: 5, slot: S.trim, out: () => [0, 0, -1] })
  }
  if (top === 'jacket' || long) {
    m.tube([[0, 1.46, .004, .07, .075, .07], [0, 1.5, .006, .062, .06, .064], [0, 1.515, .008, .057, .054, .06]], spine, { slot: S.under, seg: 16 })
    m.sweep(round(long ? .078 : .072, 1.505, .01, .42, Math.PI * 2 - .42, .01, long ? .04 : .032, .014), spine, { seg: 8, box: 3, out: (x, y, z) => [x, .25, z], shade: .92 })
  }
  if (top === 'jacket') m.sweep([[0, .935, -.143, .006, .003], [0, 1.0, -.131, .007, .004], [0, 1.1, -.126, .007, .004], [0, 1.2, -.133, .007, .004], [0, 1.3, -.142, .007, .004], [0, 1.38, -.134, .007, .004], [0, 1.45, -.103, .007, .004]], spine, { slot: S.trim, seg: 4, out: () => [0, 0, -1] })
  // Arms and hands
  for (const s of [-1, 1]) {
    const x = s * .17, on = arm(s), bare = top === 'tee', t = bare ? 0 : loose, k = slight ? .88 : 1, hand = s < 0 ? B.handL : B.handR, grip = hand + 1
    const sleeve = [[1.464, .012], [1.456, .032], [1.435, .048], [1.405, .055], [1.36, .056], [1.3, .052], [1.24, .049], [1.19, .046], [1.15, .0455], [1.115, .0455], [1.07, .046], [1.0, .042], [.94, .036], [.9, .0305], [.885, .0275]]
    const tube = (rows, more, look) => m.tube(rows.map(([y, r]) => [x - s * Math.max(0, y - 1.4) * .5, y, y < 1.2 && y > 1.08 ? .003 : 0, r * k + more * (y > 1.45 ? .6 : 1), r * k * 1.06 + more]), on, look)
    if (bare) { tube(sleeve.filter(r => r[0] < 1.36), 0, { slot: S.skin }); tube([...sleeve.filter(r => r[0] > 1.27), [1.225, .06], [1.215, .061], [1.213, .05]], .006) }
    else {
      tube([...sleeve.slice(0, -2), [.915, .038], [.905, .034]], t)
      m.tube([[x, .925, 0, .037, .039], [x, .92, 0, .042, .044], [x, .885, 0, .038, .04], [x, .88, 0, .03, .032]], s < 0 ? B.foreL : B.foreR, { shade: .8 })
    }
    // Palms face the legs, thumbs point ahead. gripL and gripR curl the fingers.
    const wrist = (px, y) => { const q = smooth(.9, .86, y); return [hand - 1, 1 - q, hand, q] }
    m.tube([[x, .91, 0, .022, .028], [x, .87, 0, .0205, .0275], [x, .85, -.001, .021, .033], [x, .825, -.002, .0195, .041], [x, .795, -.001, .0165, .0425], [x, .776, .001, .0135, .0405], [x, .771, .001, .009, .036]], wrist, { slot: S.skin, seg: 14, box: 2.5 })
    for (const [i, [z, r, l]] of [[-.031, .0088, .074], [-.0105, .0094, .083], [.0105, .009, .077], [.031, .008, .06]].entries()) m.sweep([[x, .79, z, r, r], [x - s * .001, .776, z, r * 1.04, r * 1.04], [x - s * .006, .776 - l * .42, z * .97, r * .94, r * .94], [x - s * .016, .776 - l * .76, z * .94, r * .88, r * .88], [x - s * .025, .776 - l * .96, z * .92, r * .72, r * .72], [x - s * .028, .776 - l, z * .92, r * .3, r * .3]], grip, { slot: S.skin, seg: 7, out: () => [1, 0, 0], shade: .97 + (i % 2) * .03 })
    m.sweep([[x - s * .004, .858, -.018, .013, .013], [x - s * .008, .838, -.036, .0135, .0135], [x - s * .012, .812, -.052, .0115, .0115], [x - s * .017, .787, -.061, .0105, .0105], [x - s * .022, .768, -.065, .008, .008], [x - s * .024, .762, -.066, .003, .003]], hand, { slot: S.skin, seg: 8, out: () => [1, 0, 0] })
  }
  // Legs and shoes
  if (bottom !== 'skirt') m.tube([[0, .822, .01, .02, .03, .04], [0, .835, .008, .07, .066, .085], [0, .865, .005, .13, .09, .113], [0, .9, .004, .158, .1, .124], [0, .94, .004, .157, .106, .118], [0, .975, .004, .146, .1, .104], [0, .985, .004, .13, .09, .09]], (x, y) => { const k = smooth(.9, .8, y) * .5, r = smooth(-.05, .05, x); return [B.hips, 1 - k, B.thighL, k * (1 - r), B.thighR, k * r] }, { slot: S.legs, seg: 22 })
  else m.tube([[0, .5, .008, .19, .15, .15], [0, .505, .008, .225, .182, .186], [0, .6, .007, .212, .168, .172], [0, .72, .006, .196, .148, .155], [0, .84, .005, .18, .126, .138], [0, .93, .004, .162, .112, .12], [0, 1.0, .004, .148, .102, .102], [0, 1.01, .004, .138, .09, .09]], drape, { slot: S.legs, seg: 26 })
  for (const s of [-1, 1]) {
    const x = s * .092, on = leg(s), foot = s < 0 ? B.footL : B.footR, toe = foot + 1
    const limb = [[.94, .04, .055], [.92, .06, .072], [.88, .077, .085], [.81, .087, .088], [.77, .084, .086], [.7, .074, .079], [.6, .062, .066], [.545, .056, .061], [.505, .054, .06], [.465, .051, .056], [.41, .05, .057], [.35, .05, .058], [.27, .043, .048], [.19, .035, .039], [.13, .032, .036], [.1, .033, .038]]
    // Under a long coat only the lower half shows, and the top half would poke through.
    const upper = long ? [[.72, .04, .04], [.71, .066, .072]] : limb.slice(0, 5)
    const tube = (rows, more, slot, look = {}) => m.tube(rows.map(([y, a, z]) => [x, y, .012 * smooth(.5, .36, y) * smooth(.12, .3, y), a + more, z + more]), on, { slot, seg: 16, ...look })
    if (bottom === 'trousers') tube([...upper, ...limb.slice(5, 10), [.41, .056, .062], [.35, .057, .063], [.27, .056, .061], [.19, .057, .062], [.13, .058, .064], [.095, .06, .068], [.083, .061, .069], [.081, .05, .055]], .007, S.legs)
    else if (bottom === 'slim') { tube([...upper, ...limb.slice(5, 13), [.19, .04, .044], [.15, .039, .043]], .004, S.legs); tube([[.165, .036, .04], [.16, .042, .046], [.125, .041, .045], [.12, .034, .038]], .003, S.legs, { shade: .8 }) }
    else tube([[bottom === 'skirt' ? .66 : .78, .04, .04], ...limb.slice(bottom === 'skirt' ? 6 : 5)], 0, S.shin)
    if (bottom === 'shorts') tube([...limb.slice(0, 5), [.7, .083, .089], [.6, .084, .09], [.54, .086, .092], [.53, .086, .092], [.528, .07, .075]], .006, S.legs)
    if (bottom !== 'trousers') tube([[.2, .03, .034], [.195, .039, .043], [.13, .036, .04], [.08, .034, .04]], 0, bottom === 'slim' ? S.under : S.sole)
    const step = (px, y, z) => { const k = smooth(-.09, -.14, z); return [foot, 1 - k, toe, k] }, lip = s * .004
    // Upper, then a sole that wraps up a little at the sides.
    m.sweep([[x, .03, .078, .012, .02], [x, .042, .073, .028, .036], [x, .052, .05, .036, .048], [x, .056, .015, .0375, .053], [x, .054, -.02, .039, .05], [x, .046, -.055, .042, .041], [x + lip, .038, -.095, .046, .031], [x + lip, .033, -.13, .047, .026], [x + lip * .5, .029, -.162, .041, .022], [x, .026, -.183, .029, .017], [x, .024, -.192, .012, .01]], step, { slot: S.shoe, seg: 14, box: 2.4, flat: true })
    m.sweep([[x, .015, .086, .014, .014], [x, .015, .08, .032, .015], [x, .0145, .05, .04, .0145], [x, .0135, -.02, .041, .0135], [x + lip, .013, -.095, .0495, .013], [x + lip, .013, -.135, .0505, .013], [x + lip * .5, .014, -.17, .043, .014], [x, .015, -.192, .03, .015], [x, .015, -.201, .012, .013]], step, { slot: S.sole, seg: 12, box: 4, flat: true })
    m.sweep([[x, .092, .036, .034, .012], [x, .095, .005, .038, .012], [x, .088, -.022, .033, .01]], foot, { slot: S.shoe, shade: .8, seg: 10 })
    m.sweep([[x, .1, -.026, .013, .006], [x, .089, -.05, .015, .005], [x + lip, .07, -.088, .017, .004]], foot, { slot: S.sole, shade: .92, seg: 6, box: 4 })
  }
  if (bag) {
    const chest = B.chest
    m.tube([[0, 1.02, .2, .1, .04, .05], [0, 1.03, .2, .135, .07, .075], [0, 1.12, .205, .148, .08, .09], [0, 1.28, .205, .146, .08, .082], [0, 1.39, .2, .13, .07, .066], [0, 1.435, .19, .1, .052, .045], [0, 1.445, .185, .06, .03, .026]], chest, { slot: S.bag, seg: 22, box: 3.4 })
    m.tube([[0, 1.06, .285, .08, .02, .02], [0, 1.07, .285, .11, .03, .032], [0, 1.18, .285, .112, .03, .036], [0, 1.23, .28, .1, .03, .022], [0, 1.24, .275, .07, .02, .01]], chest, { slot: S.bag, shade: .8, seg: 16, box: 3.2 })
    // Straps lie on whatever the trunk is wearing, so work out how deep it is there.
    const deep = (x, y) => { let i = 0; while (i < wear.length - 2 && wear[i + 1][1] < y) i++; const [, y0, , a0, f0] = wear[i], [, y1, , a1, f1] = wear[i + 1], q = Math.min(1, Math.max(0, (y - y0) / (y1 - y0))); return lerp(f0, f1, q) * Math.sqrt(Math.max(.02, 1 - (x / lerp(a0, a1, q)) ** 2)) }
    for (const s of [-1, 1]) m.sweep([[.07, 1.4, .15, .02, .007], [.085, 1.45, .1, .023, .007], [.092, 1.474, .05, .024, .008], [.097, 1.481, .0, .024, .008], [.1, 1.465, -.05, .024, .008], [.106, 1.42, 0, .024, .007], [.11, 1.36, 0, .023, .007], [.115, 1.28, 0, .02, .006], [.125, 1.2, 0, .015, .005], [.142, 1.12, 0, .013, .004], [.158, 1.08, -.01, .013, .004], [.15, 1.06, .07, .013, .004], [.12, 1.05, .14, .013, .004]].map(([x, y, z, a, b], i) => i > 4 && i < 10 ? [s * x * w, y, -deep(x * w, y), a, b] : [s * x * w, y + (i > 0 && i < 5 ? ease(y) * .6 : 0), z, a, b]), chest, { slot: S.bag, shade: .9, seg: 6, box: 4, out: (x, y, z) => [x * (y > 1.44 ? .2 : 1), Math.max(0, y - 1.38) * 5, z] })
    m.sweep([[-.035, 1.435, .165, .008, .004], [-.02, 1.468, .165, .008, .004], [.02, 1.468, .165, .008, .004], [.035, 1.435, .165, .008, .004]], chest, { slot: S.bag, seg: 5, out: (x, y) => [x, y - 1.42, 0] })
  }
  return m.done()
}

const SKULL = [.0755, .121, .097], CENTRE = [0, 1.692, -.004], SIT = .034
const bump = (x, y, z, cx, cy, cz, r) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r))
// The face: narrow at the jaw, flat at the front, with sockets, cheeks and a chin.
function face(dx, dy, dz) {
  const low = Math.max(0, -dy), front = Math.max(0, -dz)
  let x = dx * SKULL[0] * (1 - .2 * low ** 2 + .16 * bump(low, 0, 0, .78, 0, 0, .22)), y = dy * SKULL[1], z = dz * SKULL[2] * (dz < 0 ? 1 - .08 * front : 1.04 - .34 * low)
  z -= low * front * .012
  const ax = Math.abs(dx)
  z += .0095 * bump(ax, dy, 0, .4, .07, 0, .2) * front - .006 * bump(ax, dy, 0, .5, -.24, 0, .24) * front - .008 * bump(ax, dy, 0, 0, -.88, 0, .24) * front - .004 * bump(ax, dy, 0, .35, .3, 0, .22) * front
  return [CENTRE[0] + x, CENTRE[1] + y, CENTRE[2] + z]
}
function buildHead(hair, hat, slight) {
  const m = new Shape(), on = B.head, neck = (x, y) => { const k = smooth(1.48, 1.57, y); return [B.chest, 1 - k, on, k] }, r = slight ? .046 : .053
  m.tube([[0, 1.44, .012, r * 1.25, r * 1.1], [0, 1.49, .012, r * 1.06, r * 1.04], [0, 1.54, .01, r, r], [0, 1.6, .008, r, r], [0, 1.64, .01, r * .9, r * .9]], neck, { slot: S.skin, seg: 14 })
  m.ball(face, on, { slot: S.skin, seg: 30, rows: 24, shade: (x, y, z) => 1 - .2 * smooth(-.6, -.95, y) - (z < 0 ? .1 * bump(Math.abs(x), y, 0, .4, .07, 0, .16) : 0) })
  // Nose
  m.sweep([[0, 1.712, -.082, .0085, .006], [0, 1.697, -.0885, .0085, .0085], [0, 1.682, -.0965, .0105, .0105], [0, 1.672, -.1, .0145, .0105], [0, 1.665, -.096, .0135, .007], [0, 1.658, -.093, .006, .004]], on, { slot: S.skin, seg: 10, out: () => [0, 0, -1] })
  for (const s of [-1, 1]) {
    m.egg(s * .0305, 1.7005, -.0755, .0145, .0105, .011, on, { slot: S.white, seg: 12, rows: 8 })
    m.egg(s * .0302, 1.7, -.0838, .0068, .0076, .0035, on, { slot: S.dark, seg: 10, rows: 6 })
    m.sweep([[s * .0155, 1.7035, -.0835, .0025, .0025], [s * .023, 1.7095, -.086, .0035, .003], [s * .032, 1.711, -.0845, .004, .003], [s * .04, 1.7085, -.0795, .0035, .003], [s * .046, 1.7035, -.073, .002, .002]], on, { slot: S.skin, shade: .72, seg: 6, out: () => [0, 0, -1] })
    m.sweep([[s * .013, 1.7205, -.089, .0035, .0025], [s * .026, 1.7255, -.0895, .004, .003], [s * .04, 1.7245, -.083, .0033, .0025], [s * .05, 1.719, -.073, .0015, .0015]], on, { slot: S.hair, shade: .85, seg: 6, out: () => [0, 0, -1] })
    m.ball((x, y, z) => [s * (.0755 + (x * s) * .009 + Math.max(0, z) * .008), 1.69 + y * .03, .006 + z * .017], on, { slot: S.skin, shade: .93, seg: 10, rows: 8 })
  }
  m.sweep([[-.024, 1.6375, -.083, .002, .002], [-.012, 1.6355, -.0935, .0042, .004], [0, 1.6352, -.0965, .0046, .0045], [.012, 1.6355, -.0935, .0042, .004], [.024, 1.6375, -.083, .002, .002]], on, { slot: S.lip, seg: 8, out: () => [0, 0, -1] })
  // Hair is a shell that dives under the skin below the hairline.
  const shell = (line, thick, look, spread = 0) => m.ball((x, y, z) => {
    const az = Math.atan2(Math.abs(x), -z) / Math.PI, edge = line(az), k = smooth(edge - .09, edge + .1, y), t = thick(x, y, z), low = Math.max(0, -y)
    const full = [x * (SKULL[0] + t) * (1 + spread * low), y * (SKULL[1] + t), z * (SKULL[2] + t) + .004], skin = face(x, y, z)
    return [0, 1, 2].map(i => lerp(CENTRE[i] + (skin[i] - CENTRE[i]) * .93, CENTRE[i] + full[i], k))
  }, on, { seg: 34, rows: 26, ...look })
  // Hairline height by how far round you go: brow, temple, ear, nape.
  const line = (brow, temple, ear, nape) => az => az < .25 ? lerp(brow, temple, smooth(.08, .25, az)) : az < .55 ? lerp(temple, ear, smooth(.25, .42, az)) : lerp(ear, nape, smooth(.55, .8, az))
  const flat = hat ? .55 : 1, tuft = (x, y, z) => Math.sin(x * 19 + z * 7) * Math.sin(z * 17 + y * 5) * .0022
  const styles = {
    short: [line(.56, .5, .06, -.5), (x, y, z) => ((y > 0 ? .012 + .012 * y + .005 * Math.max(0, -z) : .008) * flat) + tuft(x, y, z)],
    crop: [line(.6, .5, .1, -.42), () => .0055 * flat],
    bob: [line(.6, .1, -.8, -.78), (x, y, z) => (y > .3 ? .014 * flat : .02) + tuft(x, y, z) * .7, {}, .22],
    long: [line(.6, .12, -.5, -.8), (x, y, z) => (y > .3 ? .013 * flat : .016) + tuft(x, y, z) * .7, {}, .14],
    tail: [line(.58, .46, .05, -.45), (x, y, z) => .008 * flat + Math.max(0, z) * .004],
    bun: [line(.58, .46, .05, -.45), () => .009 * flat],
    curls: [line(.52, .42, -.05, -.62), (x, y, z) => (.03 * (hat && y > .25 ? .2 : 1)) + Math.sin(x * 23) * Math.sin(y * 21 + 1) * Math.sin(z * 22 + 2) * .008],
  }[hair]
  shell(styles[0], styles[1], { slot: S.hair, ...styles[2], shade: (x, y) => .9 + .1 * y }, styles[3])
  const flow = (x, y) => { const k = smooth(1.42, 1.6, y); return [B.chest, 1 - k, on, k] }
  if (hair === 'long') m.sweep([[0, 1.72, .07, .06, .03], [0, 1.64, .078, .08, .032], [0, 1.55, .083, .088, .03], [0, 1.46, .1, .092, .026], [0, 1.37, .123, .088, .02], [0, 1.31, .128, .07, .013], [0, 1.295, .127, .05, .005]], flow, { slot: S.hair, seg: 16, box: 2.4, out: () => [0, 0, 1], shade: .88 })
  if (hair === 'tail') m.sweep([[0, 1.742, .092, .016, .016], [0, 1.748, .118, .024, .022], [0, 1.72, .145, .03, .025], [0, 1.65, .155, .032, .025], [0, 1.57, .15, .028, .021], [0, 1.5, .142, .018, .014], [0, 1.47, .138, .006, .005]], flow, { slot: S.hair, seg: 10, out: (x, y) => [0, y > 1.7 ? 1 : 0, 1], shade: .9 })
  if (hair === 'bun') m.egg(0, hat ? 1.69 : 1.775, hat ? .12 : .092, .036, .034, .033, on, { slot: S.hair, seg: 14, rows: 10, shade: .9 })
  if (hat) shell(hat === 'cap' ? line(.44, .42, .3, .12) : line(.36, .3, .1, .02), (x, y) => hat === 'cap' ? .02 : .021 + .012 * Math.max(0, y), { slot: S.hat })
  const band = (y0, y1, grow, look) => m.tube([[0, y0 - .002, .001, .083, .104], [0, y0, .001, .084 + grow, .105 + grow], [0, y1, .001, .083 + grow, .103 + grow], [0, y1 + .003, .001, .078, .098]].map(([x, y, z, a, b]) => [x, y, z, a, b, b + .006]), on, { slot: S.hat, seg: 26, ...look })
  if (hat === 'beanie') band(1.718, 1.757, .012, { shade: .82 })
  if (hat === 'cap') m.sweep([[0, 1.752, -.075, .07, .006], [0, 1.753, -.1, .076, .0055], [0, 1.748, -.13, .07, .005], [0, 1.742, -.155, .05, .0045], [0, 1.739, -.166, .02, .003]], on, { slot: S.hat, shade: .85, seg: 14 })
  // Everything above the neck was drawn round 1.692. Set it down on the shoulders at its real size.
  for (let i = 0; i < m.at.length; i += 3) { const k = smooth(1.5, 1.58, m.at[i + 1]), big = 1 + .07 * k; m.at[i] *= big; m.at[i + 1] = lerp(m.at[i + 1], CENTRE[1] - SIT + (m.at[i + 1] - CENTRE[1]) * big, k); m.at[i + 2] *= big }
  return m.done()
}

/* ---------- Colours ---------- */
const CLOTH = [0x1f3a5f, 0x7a2e2b, 0x3c4a3a, 0x3f4147, 0xb0762c, 0x5a4468, 0x2f6a6b, 0x8d939b, 0xc9c2b2, 0x24262b, 0x9c5a4a, 0x4d6d8f], COATS = [0x8a6f4d, 0x2b2d33, 0x565b63, 0x3a3f35, 0x6f5a48], TEES = [0xd8d5cc, 0x2c3038, 0x7d8f7a, 0xb65a44, 0x3e5c86, 0xc99c3d]
const LEGS = [0x23262d, 0x33435f, 0x5b5346, 0x4b5c78, 0x3a3d42, 0x7a7059], SKIN = [0xd9a585, 0xcc936c, 0xbd8258, 0xa36a42, 0x7d4c2e, 0x573522], HAIR = [0x17120f, 0x1d1613, 0x3a2416, 0x6b4526, 0x9a7a4d, 0x7a3b20, 0x55504c]
const SHOES = [0xd9d6cf, 0x2a2b2e, 0x8c2f2a, 0x34507a, 0x6b6f74, 0x6a4a30], BAGS = [0x2b2d30, 0x2f4536, 0x39435a, 0x6b3029, 0x77623f], HATTED = [0x2a2c31, 0x7a2e2b, 0x34507a, 0xa87b2e, 0x4c5a45, 0x8b8f94]

// Everything about someone's looks, worked out from one number so all players see the same person.
export function style(look = 0) {
  let h = (Math.imul((Math.abs(Math.trunc(look)) || 0) + 1, 0x9e3779b1) ^ 0x5bd1e995) >>> 0
  const roll = () => { h = (h + 0x6d2b79f5) >>> 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const one = list => list[Math.floor(roll() * list.length)], odds = pairs => { let r = roll() * pairs.reduce((n, p) => n + p[1], 0); for (const [v, w] of pairs) if ((r -= w) < 0) return v; return pairs[0][0] }
  const slight = roll() < .5, top = odds([['hoodie', 38], ['jacket', 30], ['tee', 18], ['coat', 14]])
  const bottom = top === 'coat' ? odds([['trousers', 6], ['slim', 4]]) : odds([['trousers', 52], ['slim', 24], ['shorts', top === 'tee' ? 26 : 10], ['skirt', slight ? 20 : 3]])
  const hair = slight ? odds([['long', 32], ['tail', 24], ['bob', 18], ['bun', 14], ['curls', 8], ['short', 4]]) : odds([['short', 56], ['crop', 22], ['curls', 14], ['long', 5], ['bun', 3]])
  const hat = hair === 'curls' || hair === 'bun' ? '' : odds([['', 72], ['beanie', 17], ['cap', 11]]), bag = roll() < .55, skin = one(SKIN), leg = one(LEGS), shirt = one(top === 'coat' ? COATS : top === 'tee' ? TEES : CLOTH)
  return { slight, top, bottom, hair, hat, bag, tall: (slight ? .955 : .985) + roll() * .045, seed: roll() * 100,
    colors: { top: shirt, trim: one([0xd8d5cc, 0x8f9499, 0x1b1c1f]), legs: leg, skin, hair: one(HAIR), shoe: one(SHOES), sole: one([0xe6e3db, 0xe6e3db, 0x34363a]), bag: one(BAGS), hat: one(HATTED), dark: 0x1a1210, white: 0xe9e5df, lip: skin, shin: bottom === 'skirt' && roll() < .55 ? 0x1d1e22 : skin, under: one([0xd8d5cc, 0x2b2d32, 0x6d7480]) } }
}
const ROUGH = { skin: .58, lip: .5, hair: .62, shoe: .7, sole: .75, bag: .78, dark: .25, white: .35 }
const colour = new THREE.Color()

/* ---------- Materials ---------- */
const paint = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 tint; varying vec4 vTint; varying vec3 vRest; varying float vCloth;')
    .replace('#include <skinbase_vertex>', `#include <skinbase_vertex>
      int wide = textureSize(boneTexture, 0).x, spot = ${BONES.length * 4} + int(tint.x + .5);
      vTint = texelFetch(boneTexture, ivec2(spot % wide, spot / wide), 0); vTint.rgb *= tint.y;
      vRest = position; vCloth = tint.x == 4. ? 2. : tint.x < 2.5 && tint.x != 1. ? 1. : 0.;`)
  // Cloth gets folds, deepest at the elbows, knees and waist. They fade out before they would shimmer.
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTint; varying vec3 vRest; varying float vCloth;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= vTint.rgb;
      if (vCloth > 1.5) { float a = atan(vRest.x, vRest.z + .01) * 26. + vRest.y * 9.; diffuseColor.rgb *= 1. + .2 * (sin(a) * .5 + sin(a * 2.7 + 1.) * .5) * (1. - smoothstep(.002, .008, fwidth(vRest.y) + fwidth(vRest.x))); }`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vTint.a;')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float far = max(fwidth(vRest.y), max(fwidth(vRest.x), fwidth(vRest.z)));
      if (vCloth > .5 && vCloth < 1.5 && far < .012) {
        vec3 q = vRest * vec3(1., 1., 1.3);
        float bend = .35 + exp(-pow((q.y - 1.13) * 11., 2.)) + exp(-pow((q.y - .5) * 10., 2.)) + .8 * exp(-pow((q.y - .16) * 14., 2.)) + .5 * exp(-pow((q.y - .93) * 14., 2.));
        float fold = (sin(q.y * 74. + sin(q.x * 31. + q.z * 23.) * 2.2) * .5 + sin(q.y * 41. - q.x * 38. + sin(q.z * 37.) * 1.7) * .5) * .0021 * bend;
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px);
        float det = dot(px, r1);
        vec3 slope = sign(det) * (dFdx(fold) * r1 + dFdy(fold) * r2);
        normal = normalize(mix(normal, normalize(abs(det) * normal - slope), 1. - smoothstep(.004, .012, far)));
      }`)
}
const solid = () => once('solid', () => shared(Object.assign(new THREE.MeshStandardMaterial(), { onBeforeCompile: paint, customProgramCacheKey: () => 'person' })))
const ghostly = () => once('ghost', () => shared(new THREE.MeshBasicMaterial({ color: 0xffb47a, transparent: true, opacity: .34, depthWrite: false })))
// Draws nothing but still casts a shadow: your own head, seen from inside it.
export const unseen = once('unseen', () => shared(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })))

/* ---------- Putting someone together ---------- */
export function shapePerson(root, look, ghost) {
  const s = style(ghost ? 0 : look), joints = {}
  const bones = BONES.map(([name, parent, x, y, z]) => {
    const b = joints[name] = new THREE.Bone(), p = BONES[B[parent]] ?? [0, 0, 0, 0, 0]
    b.name = name; b.position.set(x - p[2], y - p[3], z - p[4]);
    (parent ? joints[parent] : root).add(b)
    return b
  })
  joints.all.scale.setScalar(s.tall)
  const skeleton = new THREE.Skeleton(bones, INVERSES).computeBoneTexture()
  SLOTS.forEach((slot, i) => { colour.set(s.colors[slot]); if (slot === 'lip') colour.multiply(new THREE.Color(.8, .56, .55)); skeleton.boneMatrices.set([colour.r, colour.g, colour.b, ROUGH[slot] ?? .88], (BONES.length * 4 + i) * 4) })
  const mesh = geometry => {
    const m = new THREE.SkinnedMesh(geometry, ghost ? ghostly() : solid())
    m.bind(skeleton, new THREE.Matrix4()); m.boundingSphere = REACH; m.castShadow = m.receiveShadow = !ghost
    root.add(m)
    return m
  }
  const body = mesh(once(`body ${s.top} ${s.bottom} ${s.bag} ${s.slight}`, () => buildBody(s.top, s.bottom, s.bag, s.slight)))
  const head = mesh(once(`head ${s.hair} ${s.hat} ${s.slight}`, () => buildHead(s.hair, s.hat, s.slight)))
  return { joints, body, head, style: s }
}
// A phone that turns up in the right hand only when it is needed.
export function phoneProp(hand) {
  const m = new THREE.Mesh(once('phone', () => shared(new THREE.BoxGeometry(.009, .15, .073))), once('phone paint', () => shared(new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: .25, emissive: 0x2a3b4d }))))
  m.position.set(-.028, -.115, -.008); m.castShadow = true
  hand.add(m)
  return m
}
