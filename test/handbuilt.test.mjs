import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { closest, inside, level, Numbers, placeDoors, Walls } from '../public/walk/buildings/campus.js'
import { HANDBUILT, outside } from '../public/walk/buildings/handbuilt.js'
import { Kit, made, TEXTURE } from '../public/walk/buildings/kit.js'
import { layout, surfaces } from '../scripts/bake-ikb.mjs'
import { layout as bakedLayout, shade } from '../public/walk/buildings/ikb-shade.js'
import * as campus from './helpers/campus.mjs'

const world = campus.read('ubcv.world'),
  buildings = campus.buildings(),
  land = campus.land(),
  walls = new Walls(buildings, []),
  houses = Object.keys(HANDBUILT).map(id => buildings.find(b => b.id === id))

test('every hand-built building is one on the map, and its ground floor is inside its outline', () => {
  for (const b of houses) {
    assert.ok(b, 'there is no such building')
    if (b.hand.rest) {
      // Partly by hand: the scan still draws most of it.
      const kept = b.parts.filter(b.hand.rest)
      assert.equal(b.parts.length - kept.length, 1, b.name)
      continue
    }
    for (const [ring] of b.base)
      for (const v of ring) {
        const near = Math.min(...b.polys[0].map((r, i) => (i ? 9 : edge(r, v))))
        assert.ok(inside({ polys: b.polys }, v.x, v.y) || near < 0.6, `${b.name}: ${v.x}, ${v.y} is outside`)
      }
  }
})
function edge(ring, v) {
  return Math.min(
    ...ring.map((a, i) => {
      const b = ring[(i + 1) % ring.length]
      return closest({ a, b, len: a.distanceTo(b) }, v.x, v.y).d
    }),
  )
}

test('what they are made of is all real numbers, near the building, and small enough to draw', () => {
  for (const b of houses) {
    const list = () => new Proxy({}, { get: (t, k) => (t[k] ??= []) }),
      [wall, roof, shade, glass] = [list(), list(), list(), list()]
    b.hand.build(new Kit({ wall, roof, shade, glass, land, b, place: b.hand.place }))
    // One RGBA tint per vertex keeps all clear panes in the same draw.
    assert.equal(glass.color.length, (glass.position.length / 3) * 4, b.name)
    let triangles = 0
    for (const part of [wall, roof, shade, glass]) {
      for (const [name, a] of Object.entries(part))
        assert.ok(
          a.every(v => Number.isFinite(v)),
          `${b.name} ${name}`,
        )
      const p = part.position
      triangles += p.length / 9
      for (let i = 0; i < p.length; i += 3) {
        assert.ok(p[i] > b.box[0] - 6 && p[i] < b.box[1] + 6, `${b.name} x ${p[i]}`)
        assert.ok(p[i + 2] > b.box[2] - 6 && p[i + 2] < b.box[3] + 6, `${b.name} z ${p[i + 2]}`)
        assert.ok(p[i + 1] > b.low - 6 && p[i + 1] < b.floor + b.height + 3, `${b.name} height ${p[i + 1]}`)
      }
    }
    const budget = b.id === 'VBL10080' ? 20000 : 14000
    assert.ok(triangles < budget, `${b.name} has ${triangles} triangles`)
  }
})

test('a wall draws what is set into it, and leaves a hole where it is given nothing to draw', () => {
  const list = () => new Proxy({}, { get: (t, k) => (t[k] ??= []) }),
    b = houses[0],
    triangles = look => {
      const [wall, roof, shade, glass] = [list(), list(), list(), list()],
        kit = new Kit({ wall, roof, shade, glass, land, b, place: (u, v) => [u, v] })
      kit.facade([0, 0], [10, 0], 90, 96, made(TEXTURE.stone, [1, 1, 1]), [{ s0: 4, s1: 6, y0: 92, y1: 94, look }])
      return wall.position.length / 9
    }
  // The wall on each side of the hole, under it and over it, and then what is in it.
  assert.equal(triangles(made(TEXTURE.cedar, [1, 1, 1])), 10)
  assert.equal(triangles(null), 8)
})

test('you can walk up the steps outside a hand-built building, from the ground to its door', () => {
  const { place, floor } = HANDBUILT.VBL10080,
    high = outside(HANDBUILT.VBL10080),
    // The middle of the Learning Centre's west door, in its own metres.
    [MID, DOOR] = [-1.1, 28.3]
  assert.equal(floor(MID, DOOR + 1), floor(MID, DOOR + 6), 'the bridge and the landing are one level floor')
  assert.equal(floor(MID, DOOR - 1), undefined)
  assert.equal(floor(MID, 60), undefined)
  assert.equal(high(...place(MID, DOOR + 6)), floor(MID, DOOR + 6), 'a spot in the world finds the same floor')
  // Walking in from the plaza, nothing is more than a step up, and the steps start within a step of the ground.
  for (const along of [MID - 6, MID, MID + 6]) {
    let feet = land.at(...place(along, 60))
    // The landing ends 4 m short of the door, and only the bridge in its middle goes on.
    for (let across = 60; across > DOOR + (along === MID ? 1 : 4); across -= 0.1) {
      const [x, z] = place(along, across),
        top = Math.max(land.at(x, z), high(x, z))
      assert.ok(top - feet < 0.35, `a rise of ${(top - feet).toFixed(2)} m, ${across.toFixed(1)} m west`)
      feet = top
    }
    assert.equal(feet, floor(MID, DOOR + 1), 'and you arrive at the height of the door')
  }
})

test('the south terrace at IKB meets the path, stays level at both doors and stops at the glass', () => {
  const b = houses.find(b => b.id === 'VBL10080'),
    { place, floor } = b.hand,
    high = outside(b.hand),
    top = floor(28.8, 23)
  assert.ok(Number.isFinite(top))
  assert.equal(top, floor(36.4, 23))
  assert.equal(floor(31, 28), undefined)
  // Enter from the south where the existing map steps reach the terrace path.
  for (const w of [23.1, 23.6, 24.1]) {
    let feet = land.at(...place(56, w))
    for (let s = 56; s > 28; s -= 0.1) {
      const p = place(s, w),
        y = Math.max(land.at(...p), high(...p))
      assert.ok(y - feet < 0.35, `step too tall at ${s}, ${w}`)
      feet = y
    }
    assert.equal(feet, top)
  }
  let feet = land.at(...place(47.4, 30))
  for (let w = 30; w > 25; w -= 0.06) {
    const p = place(47.4, w),
      y = Math.max(land.at(...p), high(...p))
    assert.ok(y - feet < 0.35, `riser too tall at ${w}`)
    feet = y
  }
  assert.equal(feet, top)
  const [x, z] = place(32, 26.25),
    pos = { x, z }
  walls.push(pos, 0.38, b.year)
  assert.ok(Math.hypot(pos.x - x, pos.z - z) > 0.12)
})

test('a shadow drawn on a wall is two triangles of soft shade, as dark at each corner as it was asked to be', () => {
  const list = () => new Proxy({}, { get: (t, k) => (t[k] ??= []) }),
    [wall, roof, shade, glass] = [list(), list(), list(), list()],
    b = houses[0],
    kit = new Kit({ wall, roof, shade, glass, land, b, place: (u, v) => [u, v] })
  kit.shadow(
    [
      [0, 0, 10],
      [4, 0, 10],
      [4, 0, 12],
      [0, 0, 12],
    ],
    [0, 0, 1, 0.5],
  )
  assert.equal(shade.position.length, 18)
  assert.deepEqual(shade.position.slice(6, 9), [4, 12, 0])
  // Corners 0, 1, 2 and then 0, 2, 3.
  assert.deepEqual(shade.alpha, [0, 0, 1, 0, 1, 0.5])
  assert.deepEqual(shade.aYear, Array(6).fill(b.year))
  assert.equal(wall.position.length + roof.position.length + glass.position.length, 0)
  // A piece that is dark at one bottom corner is cut from that corner, whichever side it is on.
  const corner = dark => {
    const far = list()
    new Kit({ wall, roof, shade: far, glass, land, b, place: (u, v) => [u, v] }).shadow(
      [
        [0, 0, 10],
        [4, 0, 10],
        [4, 0, 12],
        [0, 0, 12],
      ],
      dark,
    )
    return far.alpha
  }
  assert.deepEqual(corner([1, 0, 0, 0]), [1, 0, 0, 1, 0, 0])
  assert.deepEqual(corner([0, 1, 0, 0]), [1, 0, 0, 1, 0, 0])
})

test('the IKB bake fits its walls and trim and only tints the new part of the campus buffers', () => {
  const raw = surfaces()
  assert.equal(layout(raw), bakedLayout, 'rebuild the light with node scripts/bake-ikb.mjs')
  const bytes = Buffer.from(shade, 'base64')
  const count = raw.reduce((n, p) => n + p.position.length / 3, 0)
  assert.equal(bytes.length, Math.ceil(count / 2))

  const b = houses.find(b => b.id === 'VBL10080')
  const list = () => new Proxy({}, { get: (t, k) => (t[k] ??= new Numbers()) })
  const [wall, roof] = [list(), list()]
  for (const colours of [wall.aTint, roof.color]) colours.push(0.25, 0.5, 0.75)
  b.hand.build(new Kit({ wall, roof, shade: list(), glass: list(), land, b, place: b.hand.place }))

  for (const [colours, original] of [
    [wall.aTint.all, raw[0].aTint],
    [roof.color.all, raw[1].color],
  ]) {
    assert.deepEqual([...colours.slice(0, 3)], [0.25, 0.5, 0.75])
    const ratios = original.flatMap((c, i) => (i % 3 || !c ? [] : [colours[i + 3] / c]))
    assert.ok(
      ratios.some(v => v < 0.8),
      'no occlusion in the game buffer',
    )
    assert.ok(
      ratios.some(v => v > 1.05),
      'no sunlit edges in the game buffer',
    )
  }
})

test('the glass entrance keeps its mapped door for directions without a second frame in front of it', () => {
  const b = campus.buildings().find(b => b.id === 'VBL10080')
  const frames = placeDoors([b], world, land)
  const door = b.doors.find(d => d.main)
  assert.ok(Number.isFinite(door.y))
  assert.equal(frames.length, b.doors.length - 1)
  assert.ok(frames.every(d => !d.main))
  const [east, west] = b.hand.mainDoors(door, b.name)
  assert.ok(east.nx > 0 && west.nx < 0)
  assert.ok(east.y > door.y + 2.6 && west.y > b.hand.floor(-1.1, 29) + 2)
  for (const sign of [east, west])
    assert.equal(sign.label.replaceAll('.', ''), b.name.toUpperCase().replaceAll('.', ''))
})

test('their real doors are beside a ground-floor wall', () => {
  for (const b of houses) {
    const doors = world.doors.filter(d => d[3] === b.id)
    assert.ok(doors.some(d => d[2]))
    for (const [x, z] of doors) assert.ok(Math.min(...b.walls.map(w => closest(w, x, z).d)) < 8, `${b.name} ${x}, ${z}`)
  }
})

test('you can walk under the Nest where its upper floors reach out, but not through its columns', () => {
  const nest = HANDBUILT.VBL10407,
    spot = (u, v) => {
      const [x, z] = nest.place(u, v)
      return { x, z }
    },
    b = houses.find(b => b.id === 'VBL10407')
  // From University Boulevard, past the leaning column, to the glass by the doors.
  const pos = spot(125, 5),
    to = spot(99, 5),
    [dx, dz] = [(to.x - pos.x) / 130, (to.z - pos.z) / 130]
  for (let i = 0; i < 130; i++) walls.step(pos, dx, dz, 0.38, buildings, 2026)
  assert.ok(inside({ polys: b.polys }, pos.x, pos.z), 'stopped at the edge of the floors above')
  assert.ok(Math.hypot(pos.x - to.x, pos.z - to.z) < 0.5)
  for (const [u, v, r] of nest.posts) {
    const p = spot(u, v)
    walls.push(p, 0.38, 2026)
    p.x += 0.01
    walls.push(p, 0.38, 2026)
    const [x, z] = nest.place(u, v)
    assert.ok(Math.hypot(p.x - x, p.z - z) >= r * 0.9 || inside(b, x, z), `stood inside the column at ${u}, ${v}`)
  }
})

test('the map gives no door where a hand-built building has modelled the way in', () => {
  const b = houses.find(b => b.id === 'VBL10080'),
    high = outside(b.hand),
    [x, z] = b.hand.place(-1.1, 29)
  assert.ok(
    world.doors.some(d => d[3] === b.id && Math.hypot(d[0] - x, d[1] - z) < 3),
    'the map has a door here',
  )
  placeDoors(buildings, world, land)
  assert.ok(b.doors.length > 0, 'its other doors are kept')
  for (const d of b.doors) assert.equal(high(d.x + d.nx * 0.8, d.z + d.nz * 0.8), -Infinity)
})

test('the glass round the landing of the Learning Centre stops you, but not before the library was built', () => {
  const b = houses.find(b => b.id === 'VBL10080'),
    [u, v] = b.hand.posts[0],
    stand = year => {
      const [x, z] = b.hand.place(u, v),
        pos = { x: x + 0.01, z }
      walls.push(pos, 0.38, year)
      return Math.hypot(pos.x - x, pos.z - z)
    }
  assert.ok(stand(b.year) > 0.2, 'pushed off the rail')
  // The rail starts at the wall, so there is no way round its end.
  assert.ok(Math.abs(v - 28.3) < 0.2, 'the first post is against the wall')
  assert.ok(stand(b.year - 1) < 0.02, 'nothing there yet')
})

test('a small torn piece on a flat roof is laid level, and a real slope is left alone', () => {
  const piece = (a, c, rings, size) => ({ a, b: 0, c, rings, size, tilt: Math.abs(a), at: x => a * x + c }),
    // A comb: 14 corners, and a long way round for its size.
    comb = [
      ...[
        [0, 0],
        [9, 0],
        [9, 5],
        [8, 5],
        [8, 1],
        [6, 1],
        [6, 5],
      ],
      ...[
        [5, 5],
        [5, 1],
        [3, 1],
        [3, 5],
        [2, 5],
        [2, 1],
        [0, 1],
      ],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    square = [
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
    ].map(([x, y]) => new THREE.Vector2(x, y))
  const parts = [piece(0, 10, [square], 900), piece(0.5, 9, [comb], 21), piece(0.5, 9, [square], 16)]
  level(parts)
  assert.equal(parts[1].tilt, 0)
  assert.ok(parts[1].top > 9 && parts[1].top < 13.5)
  assert.equal(parts[2].tilt, 0.5)
})
