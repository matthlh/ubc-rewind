// The things people meet up at: sculptures, cairns, fountains, bells and gates, plus skybridges, bus shelters and masts.
// Positions are OpenStreetMap's. Sizes marked "real" are the ones the Belkin gallery publishes; the rest are judged by eye.
// Artworks here are plain stand-ins, not copies. Poles and house posts are plain cedar on purpose: their carvings belong to
// the artists and families who made them, so go and see the real ones.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const TAU = Math.PI * 2, rand = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
const C = { rust: [.17, .068, .034], concrete: [.42, .41, .38], old: [.3, .29, .265], bronze: [.16, .115, .06], green: [.13, .21, .17], granite: [.4, .39, .38], marble: [.78, .77, .74], white: [.76, .75, .72], cedar: [.24, .13, .068], wood: [.2, .12, .065], yellow: [.72, .42, .025], steel: [.55, .57, .58], dark: [.035, .037, .04], shingle: [.1, .075, .055], paint: [.62, .63, .62], red: [.4, .045, .035], brick: [.3, .14, .09] }
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z)
const tube = (top, low, h, x = 0, y = 0, z = 0, n = 16) => new THREE.CylinderGeometry(top, low, h, n).translate(x, y + h / 2, z)
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz).translate(x, y, z)
const lathe = (profile, n = 24) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), n)
const between = (a, b, r, r2 = r, n = 8) => { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b); return new THREE.CylinderGeometry(r2, r, p.distanceTo(q), n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2) }
const sweep = (points, r, n = 40, round = 10, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed), n, r, round, closed)
// A slab with a drawn outline, standing up.
const slab = (outline, deep) => { const s = new THREE.Shape(outline.map(p => new THREE.Vector2(...p))); return new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 1 }).translate(0, 0, -deep / 2) }
const twist = (g, amount, h) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = amount * p.getY(i) / h, x = p.getX(i), z = p.getZ(i); p.setX(i, x * Math.cos(a) - z * Math.sin(a)); p.setZ(i, x * Math.sin(a) + z * Math.cos(a)) } g.computeVertexNormals(); return g }
const bell = (r, y, x = 0, z = 0) => lathe([[r, 0], [r * .96, r * .12], [r * .8, r * .5], [r * .72, r * 1.1], [r * .62, r * 1.45], [r * .3, r * 1.62], [0, r * 1.66]], 28).translate(x, y, z)

// [colour, geometry, shiny?] pieces, sitting on y = 0. Lengths in metres.
const pole = h => () => [[C.cedar, tube(.34, .42, h, 0, 0, 0, 20)], [C.concrete, tube(.75, .8, .18)]]
const figure = (h, colour) => [[colour, lathe([[.0, 0], [.34, 0], [.3, .2], [.22, .5], [.2, .56], [.25, .72], [.2, .82], [.07, .86], [0, .87]].map(([r, y]) => [r * h * .55, y * h]), 18)], [colour, ball(h * .062, 0, h * .92, 0, .85, 1.12, .95)]]
const MODELS = {
  // Two free-standing twisting blades, 7 m tall (real).
  fork: () => [-1, 1].map(s => [C.rust, twist(new THREE.BoxGeometry(.62, 7, .3, 2, 24, 1).translate(0, 3.5, 0), s * .85, 7).translate(s * .62, 0, s * .25)]),
  // Three stacked, squared-off C shapes, 2.2 m (real).
  forms: () => [[0, .72, 0], [.74, .66, 1.3], [1.42, .74, 2.7]].map(([y, h, turn]) => [C.old, slab([[-.5, 0], [.5, 0], [.5, h * .3], [-.12, h * .32], [-.12, h * .68], [.42, h * .7], [.42, h], [-.5, h]], .74).rotateY(turn).translate(0, y, 0)]),
  // Four slim figures back to back with their arms raised, 3.5 m (real).
  risers: () => [0, 1, 2, 3].flatMap(i => { const a = (i * Math.PI) / 2, x = Math.sin(a) * .3, z = Math.cos(a) * .3, o = Math.sin(a + 1.57) * .16, p = Math.cos(a + 1.57) * .16; return [[C.bronze, lathe([[.03, 0], [.12, .3], [.1, 1.2], [.17, 1.75], [.12, 2.05], [.2, 2.5], [.05, 2.68], [0, 2.69]], 10).scale(1, 1, .8).translate(x, 0, z), 1], [C.bronze, ball(.1, x, 2.82, z, .85, 1.25, 1), 1], [C.bronze, between([x + o, 2.42, z + p], [x + o * 1.7, 3.5, z + p * 1.7], .045, .02), 1], [C.bronze, between([x - o, 2.42, z - p], [x - o * 1.7, 3.35, z - p * 1.7], .045, .02), 1]] }),
  // A pile of concrete "firewood", 214 pieces, 1.8 m high and 3.7 m long (real).
  woodpile: () => { const out = []; let n = 0; for (let row = 0; row < 11; row++) for (let i = 0; i < 20 && n < 214; i++, n++) { const r = .083 + rand(n) * .016, x = -1.78 + i * .186 + (row % 2) * .08 + (rand(n + 9) - .5) * .03; out.push([C.old.map(v => v * (.75 + rand(n + 50) * .5)), new THREE.CylinderGeometry(r, r, .46 + rand(n + 80) * .05, 5 + (n % 3)).rotateZ(rand(n) * 6).rotateX(Math.PI / 2).rotateZ(rand(n + 4) * 6).translate(x, .1 + row * .165, (rand(n + 30) - .5) * .04)]) } return out },
  boat: () => [[C.marble, slab([[-.74, .25], [-.5, 0], [.5, 0], [.8, .28], [.2, .3]], .42).translate(0, .22, 0)], [C.marble, slab([[0, 0], [.52, 0], [0, .92]], .09).translate(.04, .55, 0)], [C.marble, slab([[0, 0], [-.4, 0], [0, .7]], .09).translate(-.04, .55, 0)]],
  // Two big leaning yellow slabs, about 9.7 by 4.4 m (real).
  plates: () => [[C.yellow, slab([[-4.8, 0], [1.2, 0], [2.4, 2.9], [-3.6, 2.9]], .32).rotateX(-.22).rotateY(.12)], [C.yellow, slab([[-1.2, .5], [4.8, 1.2], [4.8, 4.35], [-1.2, 3.4]], .32).rotateX(.18).rotateY(-.3).translate(0, 0, .9)]],
  // A smooth stone figure bent right over, just under a metre (real).
  planter: () => [[C.granite, ball(.32, 0, .42, -.12, .95, 1, 1.15)], [C.granite, ball(.25, 0, .55, .16, 1, .8, 1.1)], [C.granite, ball(.14, 0, .34, .36)], [C.granite, between([-.17, .5, .2], [-.12, .06, .38], .075, .06)], [C.granite, between([.17, .5, .2], [.12, .06, .38], .075, .06)], [C.granite, box(.62, .12, .8)]],
  mother: () => [[C.concrete, box(1, .7, 1)], [C.bronze, ball(.3, 0, 1.02, 0, 1, 1.1, .9), 1], [C.bronze, ball(.14, .02, 1.5, 0, .9, 1.2, 1), 1], [C.bronze, ball(.15, .1, 1.14, .24, 1, 1.1, .8), 1], [C.bronze, ball(.09, .12, 1.34, .27), 1], [C.bronze, sweep([[-.28, 1.25, 0], [-.28, 1.02, .25], [.05, .98, .36], [.24, 1.1, .3]], .065, 16), 1]],
  // A tapering heap of fieldstones with a flat cap.
  cairn: () => { const out = [[C.old, tube(.62, 1.02, 2.5, 0, .1, 0, 8)], [C.concrete, tube(1.45, 1.5, .22)], [C.concrete, tube(.5, .66, .3, 0, 2.55)], [C.bronze, box(.62, .44, .05, 0, 1.15, .93).rotateY(Math.PI), 1]]; for (let i = 0; i < 230; i++) { const y = .3 + ((i % 13) / 13) * 2.3 + rand(i) * .05, a = (Math.floor(i / 13) / 18 + (i % 2) * .028 + rand(i + 5) * .02) * TAU, r = .98 - (y / 2.6) * .38, s = .18 + rand(i + 40) * .09; out.push([C.granite.map(v => v * (.5 + rand(i + 70) * .65)), new THREE.DodecahedronGeometry(s).scale(1.15, .8, .7).rotateY(a).translate(Math.sin(a) * r, y, Math.cos(a) * r)]) } return out },
  // Open timber frame with a hipped roof over one large bronze bell.
  belltower: () => [...[[-1.7, -1.7], [1.7, -1.7], [1.7, 1.7], [-1.7, 1.7]].map(([x, z]) => [C.wood, box(.3, 4.3, .3, x, .3, z)]), [C.concrete, box(5, .3, 5)], ...[-1.7, 1.7].flatMap(v => [[C.wood, box(4.4, .26, .22, 0, 4.2, v)], [C.wood, box(.22, .26, 4.4, v, 3.95, 0)]]), [C.wood, box(.26, .3, 3.6, 0, 4.2, 0)], [C.shingle, new THREE.ConeGeometry(4.1, 1.9, 4, 1).rotateY(Math.PI / 4).translate(0, 5.45, 0)], [C.shingle, box(5.9, .12, 5.9, 0, 4.42, 0)], [C.green, bell(.85, 2.35), 1], [C.wood, between([0, 1.9, -2.7], [0, 1.95, -.98], .1)]],
  bellframe: () => [[C.wood, box(.2, 2.4, .2, -.8)], [C.wood, box(.2, 2.4, .2, .8)], [C.wood, box(2.2, .2, .24, 0, 2.4)], [C.green, bell(.42, 1.45), 1], [C.concrete, box(2.2, .1, 1)]],
  bust: () => [[C.granite, box(.55, 1.35, .5)], [C.bronze, ball(.3, 0, 1.5, 0, 1, .62, .6), 1], [C.bronze, tube(.08, .1, .2, 0, 1.6), 1], [C.bronze, ball(.15, 0, 1.92, .01, .85, 1.2, 1), 1]],
  // A robed figure holding a torch up in both hands.
  goddess: () => [[C.concrete, box(1.3, .9, 1.3)], ...figure(2.5, C.white).map(([c, g]) => [c, g.translate(0, .9, 0)]), [C.white, between([-.3, 2.82, .02], [.02, 3.62, .2], .085, .06)], [C.white, between([.3, 2.82, .02], [.06, 3.62, .2], .085, .06)], [C.white, tube(.1, .05, .5, .04, 3.5, .2)], [C.white, ball(.13, .04, 4.08, .2, .8, 1.4, .8)]],
  // Two carved gateposts under one long shingled roof, 6.5 m across (real).
  gate: () => [...[-3, -1.15, 1.15, 3].flatMap(x => [[C.wood, box(.34, 3.1, .34, x, 0, 0)], [C.wood, box(.44, .16, .44, x, 1.5, 0)]]), [C.wood, box(6.6, .3, .34, 0, 3.05)], [C.wood, box(1.7, .24, .3, -2.07, 2.2)], [C.wood, box(1.7, .24, .3, 2.07, 2.2)], [C.shingle, slab([[-.85, 0], [.85, 0], [0, .8]], 7.2).rotateY(Math.PI / 2).translate(0, 3.4, 0)], ...Array.from({ length: 9 }, (_, i) => [C.wood, box(.07, .75, .06, -2.75 + (i % 5) * .34 + (i > 4 ? 3.86 : 0), .2)])],
  checkers: () => { const out = [], s = .95; for (let i = 0; i < 64; i++) { const x = i % 8, z = i >> 3, dark = (x + z) % 2; out.push([dark ? C.dark : C.white, box(s, .05, s, (x - 3.5) * s, .02, (z - 3.5) * s)]); if (dark && (z < 3 || z > 4)) out.push([z < 3 ? C.red : C.dark.map(v => v * 1.8), tube(.34, .36, .13, (x - 3.5) * s, .07, (z - 3.5) * s, 20)]) } return out },
  anchor: () => [[C.concrete, tube(1.1, 1.2, .3)], [C.old, between([0, .3, 0], [0, 3, 0], .1)], [C.old, between([-.75, 2.5, 0], [.75, 2.5, 0], .07)], [C.old, new THREE.TorusGeometry(.2, .05, 8, 20).translate(0, 3.2, 0)], [C.old, new THREE.TorusGeometry(1, .11, 8, 24, Math.PI * .8).rotateZ(Math.PI * 1.1).translate(0, 1.45, 0)]],
  // Wartime concrete: a stubby three-storey tower with slot windows, painted all over by whoever got there last.
  searchlight: () => { const out = [[C.old, box(4.6, 9, 4.6)], [C.old, box(5.3, .35, 5.3, 0, 9)], [C.old, box(5, .25, 5, 0, 5.7)]]; for (const [x, z, w, d] of [[0, 2.31, 3, .06], [0, -2.31, 3, .06], [2.31, 0, .06, 3], [-2.31, 0, .06, 3]]) out.push([C.dark, box(w, 1.5, d, x, 6.6, z)], [C.dark, box(w * .3, .9, d, x, 3.5, z)]); for (let i = 0; i < 260; i++) { const a = ((i % 4) * Math.PI) / 2, hue = new THREE.Color().setHSL(rand(i + 7), .7, .12 + rand(i + 3) * .3), r = .12 + rand(i + 20) * .3, g = i % 3 ? new THREE.RingGeometry(r * .72, r, 14, 1, rand(i) * 6, 2 + rand(i + 1) * 4) : new THREE.PlaneGeometry(r * 3, r * .8), u = (rand(i + 11) - .5) * 3.4; out.push([[hue.r, hue.g, hue.b], g.rotateZ((rand(i + 2) - .5) * .7).translate(u, .5 + rand(i + 60) ** 1.4 * 2.7, 2.312 + i * .0002).rotateY(a)]) } return out },
  battery: () => [[C.old, new THREE.RingGeometry(4.6, 6.6, 40).rotateX(-Math.PI / 2).translate(0, .32, 0)], [C.old, tube(6.6, 6.7, .5, 0, -.18, 0, 40)], [C.concrete.map(v => v * .8), tube(4.55, 4.55, .1, 0, .22, 0, 40)], [C.old, tube(1.3, 1.4, .5, 0, .2)]],
  // The carriage in its glass room. The room itself is drawn with the glass.
  carriage: () => [[C.concrete, box(11.6, .16, 7.2)], [C.dark, slab([[-1, .75], [1.05, .75], [1.25, 1.35], [.95, 1.5], [.2, 1.45], [.1, 2.2], [-1.15, 2.2], [-1.3, 1.35]], 1.15).translate(0, .1, 0)], ...[[-1.05, .58, .75], [-1.05, .58, -.75], [1.15, .46, .75], [1.15, .46, -.75]].flatMap(([x, r, z]) => [[C.dark, new THREE.TorusGeometry(r, .035, 6, 28).translate(x, r + .18, z)], ...Array.from({ length: 6 }, (_, i) => [C.dark, between([x, r + .18, z], [x + Math.cos(i * 1.047) * r, r + .18 + Math.sin(i * 1.047) * r, z], .018)])]), [C.dark, between([1.2, .7, .3], [3, .62, .3], .035)], [C.dark, between([1.2, .7, -.3], [3, .62, -.3], .035)]],
  tank: () => [[C.steel, tube(1.1, 1.1, 5.5, 0, .2, 0, 28), 1], [C.steel, ball(1.1, 0, 5.7, 0, 1, .35, 1), 1]],
  chimney: () => [[C.steel, tube(.66, .7, 24, 0, 0, 0, 24), 1]],
  plinth: () => [[C.granite, box(1, 1, .4)], [C.bronze, box(.7, .5, .03, 0, .35, .2), 1]],
}

// name, credit, model, x, z, how far it turns, solid radius
export const PLACES = [
  ['Tuning Fork', 'Gerhard Class, 1968', 'fork', -281.8, -182, .49, 1.1],
  ['Three Forms', 'Robert Clothier, 1956', 'forms', -246.5, -269.8, .4, .7],
  ['Transcendence', 'Jack Harman, 1961', 'risers', -362.5, -325.1, 0, .6],
  ['Wood for the People', 'Myfanwy MacLeod, 2002', 'woodpile', -257.9, -308.4, -.49, 1.6],
  ['Classical Toy Boat', 'Glenn Lewis, 1987', 'boat', -346.2, -395.9, .6, .7],
  ['Millennial Time Machine', 'Rodney Graham, 2003', 'carriage', -145.9, -223, 2.36, 0],
  ['Cumbria', 'Robert Murray, 1967', 'plates', -200.2, 172.1, .49, 0],
  ['Man About to Plant Alfalfa', 'George Norris, 1967', 'planter', 133.3, 488.6, 1, .5],
  ['Mother and Child', 'George Norris, 1955', 'mother', 402.9, 170.3, 0, .7],
  ['Great Trek Cairn', 'Built by students, 1922', 'cairn', -77.7, -25.9, .49, 1.5],
  ['Pacific Bell', 'At the Asian Centre', 'belltower', -435.9, -160.9, .49, 0],
  ['C.K. Choi Memorial Bell', '', 'bellframe', -373.8, -146.8, .49, .9],
  ['Rabindranath Tagore', '', 'bust', -402.7, -148.1, 0, .45],
  ['Goddess of Democracy', 'Unveiled in 1991', 'goddess', 81.9, -275, 0, .8],
  ['Sopron Gate', 'A gift for the foresters who came from Hungary', 'gate', 293.4, 619.5, -.26, 0],
  ['Giant Checkerboard', '', 'checkers', 368.4, 707.8, .25, 0],
  ['Anchor', 'Christel Fuoss-Moore', 'anchor', 1368.2, -1511.2, 0, 1],
  ['Searchlight tower', 'Built for the Second World War', 'searchlight', -659.4, -604.2, .3, 3.1],
  ['Searchlight tower', 'Built for the Second World War', 'searchlight', -297.2, -917.7, .1, 3.1],
  ['Point Grey Battery', 'Gun position, Second World War', 'battery', -555, -387.4, 0, 0],
  ['Point Grey Battery', 'Gun position, Second World War', 'battery', -510.2, -508.6, 0, 0],
  ['Class of 2002', '', 'plinth', -137.2, -547.2, .49, .6],
  ['H.R. MacMillan', '', 'plinth', 306.9, 632.5, .49, .6],
  ['', '', 'tank', .9, -54.3, 0, 1.2],
  ['', '', 'chimney', 535.1, 441.3, 0, .8], ['', '', 'chimney', 536.1, 443.3, 0, .8], ['', '', 'chimney', 537.2, 445.3, 0, .8],
  // Plain cedar, in the right place, with the right name.
  ['Reconciliation Pole', 'James Hart, 7idansuu (Edenshaw), 2017', pole(16.8), null, 262.2, 604.6, .6],
  ['Musqueam Post', 'Brent Sparrow Jr.', pole(9), null, 100, 13.5, .6],
  ['Victory Through Honour', 'Ellen Neel, 1948. This one is from 2004', pole(5.15), null, -8.3, -334.3, .6],
  ['House Post of qiyǝplenǝxʷ', '2012', pole(3.6), null, -91.5, -535.1, .6],
  ['House Post of c̓səmlenəxʷ', '1974', pole(3.6), null, 7.3, 870.3, .6],
  ...[[-521.2, -369.5], [-606.2, -410.8], [-614, -392.7], [-590.2, -403.1], [-582, -401.6], [-582.5, -446.7]].map(([x, z]) => ['Pole at the Museum of Anthropology', '', pole(9), null, x, z, .6]),
].map(([name, by, model, ...r]) => (r[0] === null ? { name, by, model, x: r[1], z: r[2], turn: 0, solid: r[3] } : { name, by, model: MODELS[model], kind: model, x: r[0], z: r[1], turn: r[2], solid: r[3] }))
// Not models of their own, but worth a name when you stand by them. The cairn is in gags.js, where you can repaint it.
const NAMED = [{ name: 'The Shadow', by: 'Esther Shalev-Gerz, 2018', x: 127, z: -97, near: 22 }, { name: 'Martha Piper Fountain', by: '', x: -21.6, z: 78.3, near: 13 }, { name: 'Frank E. Buck Fountain', by: '', x: -67, z: -195.1, near: 10 }, { name: 'Engineers’ Cairn', by: 'The big red E', x: 132.2, z: 364.9, near: 10 }]

export function raiseLandmarks({ scene, land, walls, extras, uniforms, phone }) {
  const heaps = { matte: [], metal: [], glass: [] }, solid = []
  const add = (heap, g, colour) => { const p = g.index ? g.toNonIndexed() : g; p.deleteAttribute('uv'); const n = p.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(colour, i * 3); p.setAttribute('color', new THREE.BufferAttribute(c, 3)); heaps[heap].push(p) }
  const lowest = (x, z, r) => Math.min(land.at(x, z), land.at(x + r, z), land.at(x - r, z), land.at(x, z + r), land.at(x, z - r))
  for (const p of PLACES) {
    const m = new THREE.Matrix4().makeRotationY(p.turn).setPosition(p.x, p.kind === 'carriage' ? land.at(p.x, p.z) : lowest(p.x, p.z, .6) - .03, p.z)
    for (const [colour, g, shiny] of p.model()) add(shiny ? 'metal' : 'matte', g.applyMatrix4(m), colour)
    if (p.solid) walls.block(p.x, p.z, p.solid)
    const post = (x, z, r) => { const v = new THREE.Vector3(x, 0, z).applyMatrix4(m); walls.block(v.x, v.z, r) }
    if (p.kind === 'belltower') for (const x of [-1.7, 1.7]) for (const z of [-1.7, 1.7]) post(x, z, .3)
    if (p.kind === 'gate') for (const x of [-3, -2.5, -2, -1.5, -1.15, 1.15, 1.5, 2, 2.5, 3]) post(x, 0, .25)
    if (p.kind === 'plates') for (let x = -4.5; x <= 4.5; x += .7) post(x, .4, .6)
    if (p.kind === 'carriage') {
      for (const [w, d, x, z] of [[11.4, .04, 0, 3.5], [11.4, .04, 0, -3.5], [.04, 7, 5.7, 0], [.04, 7, -5.7, 0]]) add('glass', box(w, 3.4, d, x, .16, z).applyMatrix4(m), [.5, .6, .6])
      add('matte', box(12, .28, 7.6, 0, 3.56).applyMatrix4(m), C.concrete)
      for (let i = 0; i <= 14; i++) for (const s of [-1, 1]) post(-5.7 + i * .814, s * 3.5, .42); for (let i = 1; i < 9; i++) for (const s of [-1, 1]) post(s * 5.7, -3.5 + i * .78, .4)
    }
  }

  /* ---- skybridges, canopies ---- */
  const upright = (flat, low, high, heap, colour, grow = 0) => {
    const ring = []; for (let i = 0; i < flat.length; i += 2) ring.push(new THREE.Vector2(flat[i], -flat[i + 1]))
    add(heap, new THREE.ExtrudeGeometry(new THREE.Shape(ring), { depth: high - low, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, low, 0), colour); return grow
  }
  const bigger = (flat, k) => { let x = 0, z = 0; const n = flat.length / 2; for (let i = 0; i < n; i++) { x += flat[i * 2] / n; z += flat[i * 2 + 1] / n } return flat.map((v, i) => (i % 2 ? z + (v - z) * k : x + (v - x) * k)) }
  for (const [low, high, flat] of extras?.bridges ?? []) { upright(flat, low, low + .45, 'matte', C.paint); upright(flat, high - .4, high, 'matte', C.paint); upright(bigger(flat, .985), low + .45, high - .4, 'glass', [.16, .2, .22]) }
  for (const [top, post, solar, flat] of extras?.roofs ?? []) {
    upright(flat, top - .22, top, 'matte', solar ? [.02, .03, .07] : C.paint)
    const pts = []; for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]])
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length, put = new Set()
    pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7)); for (let k = 0; k < n; k++) {
      let x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n; const d = Math.hypot(cx - x, cz - z) || 1; x += ((cx - x) / d) * .5; z += ((cz - z) / d) * .5
      const key = `${Math.round(x / 3)},${Math.round(z / 3)}`; if (put.has(key)) continue; put.add(key)
      const foot = solar ? top - post : land.at(x, z); if (top - foot < .5) continue
      add('metal', tube(.09, .09, top - .2 - foot, x, foot, z, 8), C.steel); if (!solar) walls.block(x, z, .15)
    } })
  }

  /* ---- floodlights and radio masts ---- */
  const lamps = []
  for (const [x, z, h, kind, lift, facing] of extras?.masts ?? []) {
    const y = land.at(x, z) + lift, m = new THREE.Matrix4().makeRotationY(facing).setPosition(x, y, z), put = (g, c, heap = 'metal') => add(heap, g.applyMatrix4(m), c)
    if (kind) { put(tube(.09, .26, h, 0, 0, 0, 8), C.steel); for (const k of [.72, .86]) if (h > 10) for (let i = 0; i < 3; i++) put(box(.28, 1.6, .16, Math.sin(i * 2.09) * .75, h * k, Math.cos(i * 2.09) * .75).applyMatrix4(new THREE.Matrix4()), C.paint) }
    else { put(tube(.1, .19, h, 0, 0, 0, 8), C.steel); put(box(2.6, .1, .1, 0, h - .3, 0), C.steel); for (const u of [-1.05, -.35, .35, 1.05]) { put(box(.5, .42, .3, u, h - .25, .12), C.dark); lamps.push(new THREE.PlaneGeometry(.42, .34).rotateX(.35).translate(u, h - .06, .29).applyMatrix4(m)) } }
    if (!lift) walls.block(x, z, .3)
  }

  /* ---- fountains ---- */
  const drops = []
  for (const [x, z, r, pool] of extras?.fountains ?? []) {
    const y = lowest(x, z, Math.min(r, 3)), jets = pool || r > 4 ? 5 : 1, high = Math.min(4, 1.1 + r * .33)
    if (r < 4 && !pool) { add('matte', new THREE.RingGeometry(r * .86, r, 32).rotateX(-Math.PI / 2).translate(x, y + .45, z), C.concrete); add('matte', tube(r, r, .5, x, y - .05, z, 32), C.concrete); add('metal', tube(r * .87, r * .87, .02, x, y + .4, z, 32), [.05, .09, .1]); add('matte', new THREE.CylinderGeometry(r * .86, r * .86, .1, 32, 1, true).translate(x, y + .42, z), C.old); walls.block(x, z, r) }
    for (let j = 0; j < jets; j++) { const a = (j / 4) * TAU, d = j ? r * .45 : 0; for (let i = 0; i < (phone ? 60 : 170); i++) drops.push(x + Math.sin(a) * d, y + .35, z + Math.cos(a) * d, high * (j ? .55 : 1) * (.8 + rand(i + j * 7) * .25), rand(i * 3 + j), rand(i * 5 + 11 + j) * TAU) }
  }
  if (drops.length) {
    const n = drops.length / 6, at = new Float32Array(n * 3), more = new Float32Array(n * 3); for (let i = 0; i < n; i++) { at.set(drops.slice(i * 6, i * 6 + 3), i * 3); more.set(drops.slice(i * 6 + 3, i * 6 + 6), i * 3) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('more', new THREE.BufferAttribute(more, 3))
    const spray = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: uniforms.uTime },
      vertexShader: 'attribute vec3 more; uniform float uTime; varying float a; void main(){ float up = sqrt(19.6 * more.x), life = up / 4.9, t = fract(uTime / life + more.y) * life; vec3 p = position; p.y += up * t - 4.9 * t * t; p.xz += vec2(sin(more.z), cos(more.z)) * t * (.1 + .2 * fract(more.y * 7.3)); vec4 v = modelViewMatrix * vec4(p, 1.); a = .55 * smoothstep(0., .1, t) * (1. - smoothstep(140., 220., -v.z)); gl_PointSize = clamp(34. / -v.z, 1., 7.) * (.7 + t); gl_Position = projectionMatrix * v; }',
      fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; gl_FragColor = vec4(.86, .92, .95, a * (1. - d * d)); }' }))
    spray.frustumCulled = false; spray.name = 'spray'; scene.add(spray)
  }

  const LOOK = { matte: { roughness: .85 }, metal: { roughness: .42, metalness: .55 }, glass: { roughness: .08, metalness: .3, transparent: true, opacity: .42, side: THREE.DoubleSide, depthWrite: false } }
  for (const [k, list] of Object.entries(heaps)) if (list.length) { const m = new THREE.Mesh(mergeGeometries(list), worn(new THREE.MeshStandardMaterial({ vertexColors: true, ...LOOK[k] }), k === 'glass')); m.name = `landmarks ${k}`; m.receiveShadow = true; m.castShadow = k !== 'glass'; scene.add(m); if (k !== 'glass') { m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); solid.push(m) } }
  if (lamps.length) scene.add(new THREE.Mesh(mergeGeometries(lamps), new THREE.MeshStandardMaterial({ color: 0xe8eef0, roughness: .2, metalness: .4 })))
  shadow(scene, land)
  const all = [...PLACES.filter(p => p.name), ...NAMED]
  return { solid, near(x, z) { let best = null, far = Infinity; for (const p of all) { const d = Math.hypot(p.x - x, p.z - z) - (p.near ?? 9); if (d < 0 && d < far) { far = d; best = p } } return best } }
}

// Stains, streaks and grain, so stone and steel do not look like plastic.
function worn(m, clean) {
  if (clean) return m
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vG; float h3(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + 1.), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 q = mod(vG, 512.); float fade = clamp(1.3 - length(vViewPosition) * .03, 0., 1.);
        float k = .7 + .3 * n3(q * 1.3) + .22 * n3(q * vec3(5., .7, 5.)) - .12 + fade * (.34 * (n3(q * 26.) - .5) + .2 * (n3(q * 80.) - .5)); diffuseColor.rgb *= diffuseColor.rgb * .18 + k * .74; }`)
  }
  return m
}

// The Shadow: a fir's silhouette in darker paving, 100 m long and 25 wide (real), lying across the plaza by the Nest.
function shadow(scene, land) {
  const base = [149.2, -52.6], tip = [104.6, -142.1], L = Math.hypot(tip[0] - base[0], tip[1] - base[1]), ux = (tip[0] - base[0]) / L, uz = (tip[1] - base[1]) / L, position = [], color = [], cell = .5
  const limbs = Array.from({ length: 46 }, (_, i) => ({ t: .27 + (i / 46) * .73 + rand(i) * .012, side: i % 2 ? 1 : -1, long: (.35 + rand(i + 9) * .65) * 12.5 * Math.pow(1 - i / 47, .6), rise: .12 + rand(i + 30) * .3, wide: .5 + rand(i + 50) * 1.1 }))
  for (let a = 0; a < L; a += cell) for (let b = -12.8; b < 12.8; b += cell) {
    const t = a / L, side = Math.abs(b); let dark = side < 1.55 * (1 - t) + .25 ? 1 : 0
    if (!dark) for (const q of limbs) { const u = b * q.side; if (u < 0 || u > q.long) continue; const d = Math.abs(a - (q.t * L + u * q.rise * (u / q.long - .4))); if (d < q.wide * (1.1 - u / q.long) + rand(Math.floor(a / cell) * 71 + Math.floor(b / cell)) * .9) { dark = .85; break } }
    if (!dark) continue
    const v = .045 + rand(Math.round(a * 7 + b * 131)) * .05, w = (p, q) => { const x = base[0] + ux * p - uz * q, z = base[1] + uz * p + ux * q; return [x, land.at(x, z) + .035, z] }
    for (const c of [w(a, b), w(a, b + cell), w(a + cell, b + cell), w(a, b), w(a + cell, b + cell), w(a + cell, b)]) { position.push(...c); color.push(v, v * 1.02, v * 1.1) }
  }
  const g = new THREE.BufferGeometry(), up = new Float32Array(position.length); for (let i = 1; i < up.length; i += 3) up[i] = 1
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.setAttribute('normal', new THREE.BufferAttribute(up, 3))
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide, transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 }))
  Object.assign(m, { receiveShadow: true, renderOrder: -3.5 }); scene.add(m)
}
