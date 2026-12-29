// The squirrel on the grass by the engineers' E. An eastern grey, in the black coat many of Vancouver's have. What it does
// is in squirrel-logic.js. Everyone sees the same one in the same place, from the clock they share.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Ways } from './carry-logic.js'
import { chance, clamp, lerp, smooth, wrap } from '../engine/maths.js'
import { vancouver } from '../crowd/crowd-plan.js'
import { LAWN, LEAVE, PET, Squirrel, stamp, TICKS, trunk } from './squirrel-logic.js'
import { pathsOf } from '../engine/paths.js'
import { note } from '../engine/sounds.js'

const SIZE = 1.18, // a little bigger than life, or you would never see it in the grass
  SEE = 75, // metres
  FUR = [0.024, 0.019, 0.017],
  BELLY = [0.058, 0.042, 0.033],
  FRINGE = [0.06, 0.047, 0.038]

/* ---------- The model ---------- */
// Facing -z with its feet at the origin, in metres. The joints: [name, parent, x, y, z].
const JOINTS = [
  ['root', null, 0, 0, 0],
  ['hips', 'root', 0, 0.07, 0.058],
  ['chest', 'hips', 0, 0.082, -0.03],
  ['head', 'chest', 0, 0.1, -0.085],
  ...[-1, 1].flatMap(s => [
    [`thigh${s}`, 'root', s * 0.03, 0.066, 0.056],
    [`foot${s}`, `thigh${s}`, s * 0.036, 0.016, 0.082],
    [`arm${s}`, 'chest', s * 0.022, 0.072, -0.056],
    [`paw${s}`, `arm${s}`, s * 0.026, 0.04, -0.05],
  ]),
  ...[0, 1, 2, 3, 4].map(i => [`tail${i}`, i ? `tail${i - 1}` : 'hips', 0, 0.086, 0.094 + i * 0.05]),
]
const AT = Object.fromEntries(JOINTS.map(([n, , ...p], i) => [n, { i, p }]))

// A skin round a row of rings: [x, y, z, half width, half height, colour, { joint: how much }, colour underneath].
function skin(rings, sides = 12, along = 'z') {
  const pos = [],
    colour = [],
    at = [],
    much = [],
    index = []
  rings.forEach(([x, y, z, rx, ry, top, weights, under = top], k) => {
    const names = Object.entries(weights)
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2,
        s = Math.sin(a) * rx,
        c = Math.cos(a) * ry,
        low = smooth(0.15, -0.55, Math.cos(a))
      if (along === 'z') pos.push(x + s, y + c, z)
      else pos.push(x + s, y, z + c)
      for (let j = 0; j < 3; j++) colour.push(lerp(top[j], under[j], along === 'z' ? low : 0))
      for (let j = 0; j < 4; j++) {
        at.push(names[j] ? AT[names[j][0]].i : 0)
        much.push(names[j]?.[1] ?? 0)
      }
      if (k && i) {
        const n = sides + 1,
          p = k * n + i
        index.push(p - 1, p, p - n, p - 1, p - n, p - n - 1)
      }
    }
  })
  return whole(pos, colour, at, much, index)
}
function whole(pos, colour, at, much, index) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(at, 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(much, 4))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
// Long hair: tips pushed out and swept back, unevenly, so its edge is not a clean line.
function tufted(g) {
  const p = g.attributes.position,
    r = chance(7)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i) - 0.086,
      out = 0.9 + r() * 0.34
    if (i % 19 === 0 || i % 19 === 18) continue
    p.setXYZ(i, x * out, y * out + 0.086, p.getZ(i) + (out - 0.9) * Math.hypot(x, y) * 0.9)
  }
  g.computeVertexNormals()
  return g
}
function blob(joint, colour, [x, y, z], [rx, ry, rz], turn = [0, 0, 0], detail = 14) {
  const g = new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.7))
    .scale(rx, ry, rz)
    .applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)))
    .translate(x, y, z)
  const n = g.attributes.position.count,
    fill = v => Array.from({ length: n }, () => v).flat()
  return whole([...g.attributes.position.array], fill(colour), fill([AT[joint].i, 0, 0, 0]), fill([1, 0, 0, 0]), [
    ...g.index.array,
  ])
}
function model() {
  const spine = [
      [0, 0.072, 0.106, 0.001, 0.001, { hips: 1 }],
      [0, 0.073, 0.101, 0.02, 0.022, { hips: 1 }],
      [0, 0.077, 0.084, 0.036, 0.038, { hips: 1 }],
      [0, 0.083, 0.056, 0.0425, 0.047, { hips: 1 }],
      [0, 0.0865, 0.024, 0.0395, 0.0455, { hips: 0.85, chest: 0.15 }],
      [0, 0.086, -0.006, 0.035, 0.041, { hips: 0.5, chest: 0.5 }],
      [0, 0.0845, -0.034, 0.0325, 0.0365, { hips: 0.12, chest: 0.88 }],
      [0, 0.0865, -0.056, 0.03, 0.0335, { chest: 1 }],
      [0, 0.095, -0.074, 0.0262, 0.0295, { chest: 0.6, head: 0.4 }],
      [0, 0.105, -0.087, 0.0262, 0.0285, { head: 1 }],
      [0, 0.1105, -0.101, 0.0282, 0.0292, { head: 1 }],
      [0, 0.1105, -0.116, 0.0265, 0.0272, { head: 1 }],
      [0, 0.1065, -0.13, 0.0212, 0.0222, { head: 1 }],
      [0, 0.1015, -0.142, 0.0155, 0.0165, { head: 1 }],
      [0, 0.0985, -0.151, 0.011, 0.0115, { head: 1 }],
      [0, 0.0975, -0.1565, 0.006, 0.0062, { head: 1 }],
      [0, 0.0975, -0.158, 0.001, 0.001, { head: 1 }],
    ].map(([x, y, z, rx, ry, w]) => [x, y, z, rx, ry, FUR, w, BELLY]),
    rings = 22,
    tail = Array.from({ length: rings + 1 }, (_, k) => {
      const f = k / rings,
        z = 0.088 + f * 0.27,
        n = clamp((z - 0.094) / 0.05, 0, 4),
        i = Math.min(3, Math.floor(n)),
        fat = smooth(-0.3, 0.42, f) * (f > 0.7 ? Math.sqrt(Math.max(0, 1 - ((f - 0.7) / 0.3) ** 2)) : 1),
        c = FUR.map((v, j) => lerp(v, FRINGE[j], smooth(0.5, 1, f) * 0.7))
      return [
        ...[0, 0.086, z, Math.max(0.001, fat * 0.042), Math.max(0.001, fat * 0.026), c],
        { [`tail${i}`]: 1 - (n - i), [`tail${i + 1}`]: n - i },
        c.map((v, j) => lerp(v, FRINGE[j], 0.7)),
      ]
    })
  const limbs = [-1, 1].flatMap(s => [
    // Haunch, shin and long foot.
    blob(`thigh${s}`, FUR, [s * 0.0295, 0.058, 0.055], [0.0155, 0.037, 0.033], [0.5, 0, s * -0.14], 18),
    blob(`thigh${s}`, FUR, [s * 0.036, 0.026, 0.068], [0.0105, 0.02, 0.0145], [-0.7, 0, 0], 8),
    blob(`foot${s}`, FUR, [s * 0.036, 0.008, 0.052], [0.0095, 0.0075, 0.036], [0, 0, 0], 8),
    skin(
      [
        [0.019, 0.099, -0.053, 0.001, 0.001, 'arm'],
        [0.0195, 0.095, -0.053, 0.008, 0.011, 'arm'],
        [0.0215, 0.082, -0.054, 0.0118, 0.0158, 'arm'],
        [0.024, 0.06, -0.054, 0.0115, 0.0135, 'arm'],
        [0.026, 0.04, -0.051, 0.0085, 0.0095, 'both'],
        [0.026, 0.02, -0.056, 0.0065, 0.0072, 'paw'],
        [0.026, 0.008, -0.062, 0.0078, 0.011, 'paw'],
        [0.026, 0.001, -0.064, 0.0065, 0.01, 'paw'],
        [0.026, 0, -0.064, 0.001, 0.001, 'paw'],
      ]
        .reverse()
        .map(([x, y, z, rx, ry, w]) => [
          ...[s * x, y, z, rx, ry, FUR],
          w === 'both' ? { [`arm${s}`]: 0.5, [`paw${s}`]: 0.5 } : { [`${w}${s}`]: 1 },
        ]),
      8,
      'y',
    ),
    blob('head', FUR, [s * 0.0185, 0.1375, -0.0945], [0.0088, 0.0135, 0.0045], [0.1, s * 0.6, s * -0.3], 10),
    blob('head', BELLY, [s * 0.0194, 0.1365, -0.0974], [0.0055, 0.0095, 0.0026], [0.1, s * 0.6, s * -0.3], 8),
    // A brown ring round the eye, the eye, and the light in it.
    blob('head', [0.11, 0.078, 0.056], [s * 0.0226, 0.1155, -0.1175], [0.0036, 0.0066, 0.0076], [0, s * 0.32, 0], 12),
    blob('head', [0.004, 0.003, 0.003], [s * 0.0236, 0.1156, -0.118], [0.0042, 0.0052, 0.0058], [0, s * 0.32, 0], 12),
    blob('head', [0.9, 0.9, 0.9], [s * 0.0272, 0.1177, -0.1195], [0.0009, 0.0011, 0.0011], [0, 0, 0], 5),
  ])
  const g = mergeGeometries([
    skin(spine, 14),
    tufted(skin(tail, 18)),
    ...limbs,
    blob('head', [0.012, 0.009, 0.009], [0, 0.0993, -0.1565], [0.0042, 0.0032, 0.003], [0, 0, 0], 6),
  ])
  const bones = JOINTS.map(([name]) => Object.assign(new THREE.Bone(), { name })),
    of = Object.fromEntries(bones.map(b => [b.name, b]))
  JOINTS.forEach(([name, parent, ...p]) => {
    const up = parent ? AT[parent].p : [0, 0, 0]
    of[name].position.set(p[0] - up[0], p[1] - up[1], p[2] - up[2])
    if (parent) of[parent].add(of[name])
  })
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }))
  mesh.add(of.root)
  of.root.updateMatrixWorld(true)
  mesh.bind(new THREE.Skeleton(bones))
  mesh.castShadow = true
  mesh.frustumCulled = false
  const nut = new THREE.Mesh(
    new THREE.SphereGeometry(0.0095, 8, 6).scale(1, 1.25, 1),
    new THREE.MeshStandardMaterial({ color: 0x7a4c22, roughness: 0.7 }),
  )
  nut.position.set(0, 0.088 - AT.head.p[1], -0.163 - AT.head.p[2])
  of.head.add(nut)
  return { mesh, of, nut }
}

/* ---------- How it holds itself ---------- */
// Joint: [turn about x, y, z]. up: how far its back is raised, and so on. Blended from one to the next.
const ARMS = (x, paw, out = 0) => ({
  'arm-1': [x, 0, out],
  arm1: [x, 0, -out],
  'paw-1': [paw, 0, 0],
  paw1: [paw, 0, 0],
})
const TAIL = (...bends) => Object.fromEntries(bends.map((b, i) => [`tail${i}`, [b, 0, 0]]))
const SHAPES = {
  // On all fours, tail curled up over its back and out again.
  stand: { hips: [0.1, 0, 0], head: [-0.05, 0, 0], ...ARMS(-0.1, 0), ...TAIL(-0.6, -0.75, -0.35, 0.6, 0.8) },
  // Up on its haunches, paws to its chest.
  sit: {
    hips: [0.95, 0, 0],
    chest: [0.2, 0, 0],
    head: [-1.0, 0, 0],
    ...ARMS(-0.25, 1.35, 0.14),
    ...TAIL(-1.95, -0.75, 0.05, 0.6, 0.85),
  },
  eat: {
    hips: [0.88, 0, 0],
    chest: [-0.1, 0, 0],
    head: [-1.02, 0, 0],
    ...ARMS(0.12, 1.5, 0.24),
    ...TAIL(-1.95, -0.75, 0.05, 0.6, 0.85),
  },
  run: { hips: [0, 0, 0], head: [0.05, 0, 0], ...ARMS(0, 0), ...TAIL(-0.25, -0.05, 0.1, 0.05, 0) },
  // Flat to the bark, arms out ahead.
  cling: {
    hips: [-0.06, 0, 0],
    chest: [0.1, 0, 0],
    head: [0.45, 0, 0],
    ...ARMS(0.9, -0.3, 0.35),
    ...TAIL(-0.3, 0.1, 0.12, 0.05, -0.1),
  },
  // Leaning into your hand.
  pet: {
    hips: [0.02, 0, 0],
    chest: [-0.12, 0, 0],
    head: [0.12, 0, 0.16],
    ...ARMS(0.1, 0),
    ...TAIL(-1.0, -0.6, -0.3, 0.5, 0.75),
  },
}

export default function make(game) {
  if (game.id !== 'ubcv') return {}
  const { scene, land, walls, me, state, others, calm } = game
  let ways = null,
    squirrel = null,
    drawn = null
  pathsOf(game.id).then(p => p && (ways = new Ways(p)))
  const free = r => (x, z) => {
      for (const c of walls.near(x, z, r + 1))
        for (const [a, b, t] of c.trunks) if ((a - x) ** 2 + (b - z) ** 2 < (r + t) ** 2) return false
      return true
    },
    open = free(0.1),
    roomy = free(0.3),
    grass = (x, z) => roomy(x, z) && ways.gap(x, z) > 0.35
  function wake() {
    const trees = (land.trees ?? [])
      .filter(([x, z, h, kind]) => !kind && h > 11 && Math.hypot(x - LAWN.x, z - LAWN.z) < 27)
      .map(([x, z, h]) => ({ x, z, h }))
    // It runs right up to a tree, so the tree it is going to is not in its way.
    squirrel = new Squirrel({ trees, grass, open: (x, z) => open(x, z) || squirrel?.tree?.near(x, z) })
    for (const t of trees) t.near = (x, z) => Math.hypot(x - t.x, z - t.z) < 0.9
    drawn = model()
    drawn.mesh.scale.setScalar(SIZE)
    scene.add(drawn.mesh)
  }

  /* ---------- Moving its joints ---------- */
  const held = Object.fromEntries(JOINTS.map(([n]) => [n, [0, 0, 0]])),
    out = new THREE.Vector3(),
    ahead = new THREE.Vector3(),
    side = new THREE.Vector3(),
    frame = new THREE.Matrix4(),
    want = new THREE.Quaternion()
  let clock = 0,
    beat = 0,
    flick = 0,
    nextFlick = 3
  function draw(dt, far) {
    const { mesh, of, nut } = drawn,
      { mode } = squirrel,
      fast = squirrel.speed > 4,
      // How far it is on the way from its last step to this one.
      part = clamp(now() * TICKS - squirrel.tick),
      between = (a, b) => lerp(a, b, part),
      going = squirrel.speed > 0.05 && ['hop', 'come', 'dash'].includes(mode),
      onTree = ['up', 'cling', 'down'].includes(mode),
      shape =
        SHAPES[going ? 'run' : onTree ? 'cling' : mode === 'come' ? 'stand' : squirrel.watched ? 'sit' : mode] ??
        SHAPES.stand
    clock += dt
    const k = 1 - Math.exp(-dt * (going || onTree ? 16 : 9))
    for (const [name] of JOINTS) {
      const to = shape[name] ?? ZERO,
        n = held[name]
      for (let i = 0; i < 3; i++) n[i] += (to[i] - n[i]) * k
      of[name].rotation.set(...n)
    }
    // Hops: both back feet push together, then both front ones land. Little arcs pottering, long ones in a hurry.
    const length = fast ? 0.62 : 0.26
    beat = going || mode === 'up' || mode === 'down' ? (beat + (squirrel.speed * dt) / (onTree ? 0.3 : length)) % 1 : 0
    let rise = 0
    if (going) {
      const s = Math.sin(beat * Math.PI * 2),
        c = Math.cos(beat * Math.PI * 2),
        big = fast ? 1 : 0.75
      rise = Math.max(0, Math.sin(beat * Math.PI * 1.35)) * (fast ? 0.075 : 0.045)
      of.hips.rotation.x += c * 0.26 * big
      of.chest.rotation.x += -s * 0.3 * big
      of.head.rotation.x += (s * 0.3 - c * 0.26) * big
      for (const e of [-1, 1]) {
        of[`arm${e}`].rotation.x += (s * 1.0 + e * 0.1) * big
        of[`thigh${e}`].rotation.x += -s * 0.95 * big - 0.2
        of[`foot${e}`].rotation.x += (s * 0.6 - 0.1) * big
      }
      for (let i = 0; i < 5; i++) of[`tail${i}`].rotation.x += Math.sin(beat * Math.PI * 2 - 0.9 - i * 0.7) * 0.2 * big
    } else if (onTree && squirrel.speed > 0.05) {
      const s = Math.sin(beat * Math.PI * 2)
      for (const e of [-1, 1]) {
        of[`arm${e}`].rotation.x += s * e * 0.5
        of[`thigh${e}`].rotation.x += -s * e * 0.45
      }
    }
    // Small things: breath, a look round, chewing, and a flick of the tail.
    of.chest.rotation.x += Math.sin(clock * 7) * 0.012
    if (mode === 'sit' || mode === 'stand') of.head.rotation.y += Math.sin(clock * 0.9) * Math.sin(clock * 0.37) * 0.5
    nut.visible = mode === 'eat'
    if (mode === 'eat') {
      const chew = Math.sin(clock * 21)
      of.head.rotation.x += chew * 0.035 - 0.05
      for (const e of [-1, 1]) of[`paw${e}`].rotation.x += Math.sin(clock * 10.5 + e) * 0.09
    }
    if (mode === 'pet') {
      of.hips.rotation.x += Math.sin(clock * 3.6) * 0.05
      of.head.rotation.x += Math.sin(clock * 3.6 + 0.6) * 0.1
      of.tail1.rotation.y += Math.sin(clock * 2.6) * 0.2
      of.tail3.rotation.y += Math.sin(clock * 2.6 - 1) * 0.3
    }
    if ((nextFlick -= dt) < 0) {
      nextFlick = mode === 'cling' ? 0.7 + Math.random() : 2.5 + Math.random() * 5
      flick = 1
    }
    flick = Math.max(0, flick - dt * 2.4)
    if (flick) {
      const f = Math.sin(flick * Math.PI * 4) * flick
      of.tail1.rotation.x += f * 0.28
      of.tail3.rotation.x += f * 0.35
      of.tail4.rotation.y += f * 0.5
    }
    // Where it is, standing on the ground or on the bark.
    if (onTree) {
      const { tree } = squirrel,
        round = between(squirrel.round0, squirrel.round) + squirrel.slide,
        up = between(squirrel.up0, squirrel.up),
        r = trunk(tree.h, up)
      out.set(Math.sin(round), 0, Math.cos(round))
      ahead.set(0, mode === 'down' ? 1 : -1, 0) // its tail end
      side.crossVectors(out, ahead)
      want.setFromRotationMatrix(frame.makeBasis(side, out, ahead))
      mesh.quaternion.slerp(want, 1 - Math.exp(-dt * 12))
      mesh.position.set(tree.x + out.x * r, land.at(tree.x, tree.z) - 0.08 + up + 0.12, tree.z + out.z * r)
    } else {
      const s = 0.12,
        x = between(squirrel.x0, squirrel.x),
        z = between(squirrel.z0, squirrel.z),
        dx = Math.sin(squirrel.yaw) * s,
        dz = Math.cos(squirrel.yaw) * s,
        slope = Math.atan2(land.at(x - dx, z - dz) - land.at(x + dx, z + dz), s * 2)
      want.setFromEuler(spin.set(slope, squirrel.yaw, 0))
      mesh.quaternion.slerp(want, 1 - Math.exp(-dt * 16))
      mesh.position.set(x, land.at(x, z) + rise * SIZE, z)
    }
    mesh.castShadow = far < 30
  }
  const spin = new THREE.Euler(0, 0, 0, 'YXZ'),
    ZERO = [0, 0, 0]

  /* ---------- Petting ---------- */
  let petting = 0,
    asked = 0, // seconds left for it to come, before you give up on it
    rustle = 0
  const mine = { x: 0, z: 0, yaw: 0, speed: 0 },
    folk = [],
    now = () => (game.clock?.real ?? vancouver(Date.now())) * 60
  // Something you did to it, for you and for everyone else.
  function does(what) {
    const n = [what, stamp(now()), mine.x, mine.z, mine.yaw]
    squirrel.told(n)
    game.tell('squirrel', n)
  }
  function stop() {
    petting = asked = 0
    if (me.act === 'pet') me.act = ''
    if (['come', 'pet'].includes(squirrel.mode)) does(LEAVE)
  }
  function pet() {
    if (me.act || !squirrel.tame(mine)) return
    game.hands?.drop()
    petting = 4.8
    asked = 1
    does(PET)
    me.act = 'pet'
    me.vx = me.vz = 0
  }
  game.squirrel = {
    get it() {
      return squirrel
    },
  }
  return {
    offer() {
      if (petting) return { text: 'Get up', d: 0, act: stop }
      if (!squirrel || me.act || game.ride?.kind || game.cairn?.up || me.up > 0.3) return null
      const d = Math.hypot(squirrel.x - me.pos.x, squirrel.z - me.pos.z)
      // It will not wait about, so it comes before the stone.
      return squirrel.tame(mine) ? { text: 'Pet the squirrel', d: d - 1.5, act: pet } : null
    },
    move(dt, { f, s, jump }) {
      if (petting && (Math.hypot(f, s) > 0.1 || jump)) stop()
    },
    update(dt) {
      const far = Math.hypot(me.pos.x - LAWN.x, me.pos.z - LAWN.z)
      if (!squirrel) {
        if (far < SEE && ways && state.started) wake()
        if (!squirrel) return
      }
      drawn.mesh.visible = far < SEE
      if (far > SEE) return
      Object.assign(mine, { x: me.pos.x, z: me.pos.z, yaw: me.yaw, speed: me.speed })
      squirrel.until(now())
      // Everyone tells the others what they did to it themselves.
      const minds = state.started && !me.up ? squirrel.minds(mine) : null
      if (minds !== null) does(minds)
      folk.length = 0
      folk.push(mine)
      for (const p of others.people.values()) if (p.to) folk.push(p.body.position)
      squirrel.notice(folk, dt)
      if (petting) {
        petting -= dt
        asked -= dt
        const here = ['come', 'pet'].includes(squirrel.mode)
        if (here) asked = 0
        const way = Math.atan2(me.pos.x - squirrel.x, me.pos.z - squirrel.z)
        me.yaw += wrap(way - me.yaw) * (1 - Math.exp(-dt * 5))
        // Look down at it, unless you asked for less motion.
        if (!calm) me.pitch += (-1.38 - me.pitch) * (1 - Math.exp(-dt * 4))
        if ((!here && asked <= 0) || petting <= 0 || me.act !== 'pet') stop()
        else if (squirrel.mode === 'pet' && (rustle -= dt) < 0) {
          rustle = 0.87 // once a stroke
          note(1500, 900, 0.09, { type: 'triangle', loud: 0.006 })
        }
      }
      draw(dt, far)
    },
    hear(id, { k, n }) {
      if (k === 'squirrel') squirrel?.told(n)
    },
    fresh() {
      if (petting) stop()
    },
  }
}
