// The raccoon and the coyote that sometimes turn up near you after dark. What they do is in night-animals-logic.js.
// Everyone has their own: they are not shared between players. How they look is guessed. See docs/BUILDING.md
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { painted, solid } from '../engine/shapes.js'
import { TAU } from '../engine/maths.js'
import { onMap } from '../ground/edge-logic.js'
import { isNight, NightAnimals } from './night-animals-logic.js'

const STEEP = 1.3, // metres of rise over two metres of ground: more than that is a bank or a cliff
  SHADOW = 30, // metres within which one casts a shadow
  CHECK = 1, // seconds between asking whether it is night and whether you are indoors
  AROUND = 90, // metres: students and guards further off than this do not matter to an animal near you
  CROWD = 24 // the most people it takes notice of at once

/* ---------- The models ---------- */
// Facing -z with their feet at the origin, in metres. A body and two pairs of legs that step in turn. Sizes and colours are
// guesses, and each animal is under 900 triangles.
const lump = (c, [rx, ry, rz], [x, y, z], tilt = 0) => {
  const g = new THREE.SphereGeometry(1, 8, 6).scale(rx, ry, rz)
  if (tilt) g.rotateX(tilt)
  return painted(g.translate(x, y, z), c)
}
const ear = (c, r, h, x, y, z) => painted(new THREE.ConeGeometry(r, h, 4).translate(x, y + h / 2, z), c)
const leg = (c, w, h, x, z) => painted(new THREE.BoxGeometry(w, h, w).translate(x, h / 2, z), c)
const SHAPES = {
  coyote() {
    const fur = 0x8a7a66,
      pale = 0xc9bca6,
      dark = 0x2a2522
    return {
      body: [
        lump(fur, [0.15, 0.17, 0.42], [0, 0.52, 0.04]),
        lump(pale, [0.11, 0.1, 0.34], [0, 0.44, 0.04]),
        lump(fur, [0.11, 0.15, 0.17], [0, 0.62, -0.36], -0.5),
        lump(fur, [0.095, 0.1, 0.13], [0, 0.74, -0.5]),
        lump(pale, [0.045, 0.042, 0.11], [0, 0.71, -0.64]),
        lump(dark, [0.02, 0.02, 0.02], [0, 0.715, -0.75]),
        ...[-1, 1].map(s => ear(fur, 0.045, 0.12, s * 0.06, 0.8, -0.47)),
        lump(fur, [0.065, 0.065, 0.24], [0, 0.42, 0.6], 0.75),
        lump(dark, [0.045, 0.045, 0.07], [0, 0.28, 0.75], 0.75),
      ],
      legs: [-0.3, 0.36].map(z => s => leg(fur, 0.055, 0.44, s * 0.09, z)),
      stride: 0.9,
      swing: 0.11,
      bob: 0.025,
    }
  },
  raccoon() {
    const fur = 0x76726c,
      pale = 0xd8d4cc,
      dark = 0x1c1a19
    return {
      body: [
        lump(fur, [0.13, 0.13, 0.24], [0, 0.21, 0.04]),
        lump(fur, [0.085, 0.075, 0.09], [0, 0.2, -0.27]),
        lump(dark, [0.088, 0.028, 0.05], [0, 0.215, -0.31]),
        lump(pale, [0.036, 0.03, 0.06], [0, 0.18, -0.36]),
        lump(dark, [0.014, 0.014, 0.014], [0, 0.185, -0.42]),
        ...[-1, 1].map(s => ear(fur, 0.03, 0.05, s * 0.06, 0.255, -0.25)),
        // Rings down its tail.
        ...[0, 1, 2, 3, 4].map(i =>
          lump(
            i % 2 ? dark : fur,
            [0.055 - i * 0.004, 0.055 - i * 0.004, 0.05],
            [0, 0.17 - i * 0.012, 0.3 + i * 0.075],
          ),
        ),
      ],
      legs: [-0.14, 0.2].map(z => s => leg(dark, 0.045, 0.13, s * 0.08, z)),
      stride: 0.34,
      swing: 0.04,
      bob: 0.012,
    }
  },
}
// One of an animal, drawn with its own see-through paint so it can fade in and out.
function model(kind) {
  const { body, legs, ...gait } = SHAPES[kind](),
    look = Object.assign(solid().clone(), { transparent: true, opacity: 0 }),
    part = pieces => Object.assign(new THREE.Mesh(mergeGeometries(pieces), look), { receiveShadow: true }),
    [front, back] = legs,
    // Front left steps with back right, and the other two together.
    parts = [part(body), part([front(-1), back(1)]), part([front(1), back(-1)])],
    whole = new THREE.Group()
  whole.add(...parts)
  whole.rotation.order = 'YXZ'
  whole.visible = false
  return { whole, parts, look, beat: 0, ...gait }
}

export default function make(game) {
  if (game.id !== 'ubcv') return {}
  const { scene, land, walls, me, state, others } = game
  const free = (x, z) => {
    for (const c of walls.near(x, z, 1.5))
      for (const [a, b, t] of c.trunks) if ((a - x) ** 2 + (b - z) ** 2 < (0.4 + t) ** 2) return false
    return true
  }
  // Ground a person could stand on, outdoors: on the map, dry, not a bank, not in a building and not in a tree or a bench.
  // Far out, the drawn ground is only roughly the real height (the same limits as parked rides in rides.js).
  const open = (x, z) =>
    onMap(x, z) &&
    (land.flat || (x <= 1490 && z <= 1940 && z >= -890)) &&
    (land.flat || land.at(x, z) >= 1) &&
    Math.abs(land.at(x + 1, z) - land.at(x - 1, z)) < STEEP &&
    Math.abs(land.at(x, z + 1) - land.at(x, z - 1)) < STEEP &&
    !walls.within(x, z, game.buildings, state.year) &&
    !game.indoors?.(x, z) &&
    free(x, z)
  // Phones get one at a time. Features cannot see the graphics level, so that is the only thing that changes.
  const animals = new NightAnimals({ open, most: game.phone ? 1 : 2 }),
    drawn = animals.pool.map(() => ({})), // for each one out, a model of each kind, made when first needed
    mine = { x: 0, z: 0, speed: 0 },
    folk = [mine],
    spare = []
  let night = false,
    indoors = false,
    check = 0

  function gather() {
    mine.x = me.pos.x
    mine.z = me.pos.z
    mine.speed = me.speed ?? 0
    let n = 1
    for (const p of others.people.values())
      if (p.to) {
        const f = (spare[n] ??= { x: 0, z: 0, speed: 0 })
        f.x = p.body.position.x
        f.z = p.body.position.z
        f.speed = p.speed ?? 0
        folk[n++] = f
      }
    // Students and guards count too, so it keeps away from them as it does from players.
    for (const c of game.crowd) {
      const at = c.pos
      if (n >= CROWD || !at || Math.abs(at.x - mine.x) > AROUND || Math.abs(at.z - mine.z) > AROUND) continue
      const f = (spare[n] ??= { x: 0, z: 0, speed: 0 })
      f.x = at.x
      f.z = at.z
      f.speed = 0
      folk[n++] = f
    }
    folk.length = n
  }
  function draw(a, slot, dt) {
    for (const kind in slot) slot[kind].whole.visible = a.out && kind === a.kind
    if (!a.out) return
    const m = (slot[a.kind] ??= model(a.kind))
    if (!m.whole.parent) scene.add(m.whole)
    m.whole.visible = true
    m.beat = a.speed > 0.05 ? (m.beat + (a.speed * dt) / m.stride) % 1 : 0
    const s = Math.sin(m.beat * TAU),
      dx = Math.sin(a.yaw) * 0.3,
      dz = Math.cos(a.yaw) * 0.3,
      slope = Math.atan2(land.at(a.x - dx, a.z - dz) - land.at(a.x + dx, a.z + dz), 0.6)
    m.whole.position.set(a.x, land.at(a.x, a.z) + Math.abs(s) * m.bob, a.z)
    m.whole.rotation.set(slope, a.yaw, 0)
    m.parts[1].position.z = s * m.swing
    m.parts[2].position.z = -s * m.swing
    m.look.opacity = a.seen
    const shade = a.seen > 0.9 && Math.hypot(a.x - me.pos.x, a.z - me.pos.z) < SHADOW
    for (const p of m.parts) p.castShadow = shade
  }
  return {
    update(dt) {
      if (!state.started || dt <= 0) return
      if ((check -= dt) <= 0) {
        check = CHECK
        night = isNight(game)
        indoors = !!game.indoors?.()
      }
      // By day, with none about, there is nothing to do.
      if (!night && !animals.count) return
      gather()
      animals.step(Math.min(dt, 0.1), night, indoors, folk)
      for (let i = 0; i < animals.pool.length; i++) draw(animals.pool[i], drawn[i], dt)
    },
  }
}
