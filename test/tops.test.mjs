import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Walls } from '../public/walk/buildings/campus.js'
import { KINDS } from '../public/walk/travel/cars-logic.js'
import { carStep, carTop } from '../public/walk/travel/cars-models.js'
import { solidTo, Tops } from '../public/walk/ground/tops.js'
import { makeYou } from '../public/walk/people/you.js'
import { JUMP } from '../public/walk/people/pace.js'

const DT = 1 / 60
// Flat ground at a height, one thing on it, and you beside it.
function world(level = 30) {
  const walls = new Walls([], []),
    me = {
      pos: {
        x: 0,
        y: level,
        z: 0,
        clone() {
          return { ...this }
        },
      },
      vx: 0,
      vz: 0,
      vy: 0,
      up: 0,
      on: 0,
      yaw: 0,
      speed: 0,
    }
  const game = {
    me,
    walls,
    buildings: [],
    land: { at: () => level },
    state: { year: 2026 },
    mods: [],
    cheat: {},
    id: 'x',
  }
  return { me, walls, you: makeYou(game), level }
}
const walk = (w, seconds, wish) => {
  let most = 0
  for (let t = 0; t < seconds; t += DT) {
    const before = w.me.pos.y
    w.you.move(DT, { f: 0, s: 0, ...wish })
    most = Math.max(most, w.me.pos.y - before)
  }
  return most
}
const bench = w => {
  w.walls.block(0, -2, 0.28, w.level + 0.48)
  w.walls.block(0.6, -2, 0.28, w.level + 0.48)
  w.walls.block(-0.6, -2, 0.28, w.level + 0.48)
  w.walls.tops.add({ x: 0, z: -2, turn: 0, wide: 0.95, long: 0.3, high: 0.48 })
}

test('a bench stops you on foot, and holds you up once you jump onto it', () => {
  const w = world()
  bench(w)
  walk(w, 2, { f: 1 })
  assert.equal(w.me.up, 0)
  assert.ok(w.me.pos.z > -1.6, 'walking does not get you up there')
  w.me.vy = JUMP
  walk(w, 0.3, { f: 1 })
  walk(w, 1)
  assert.ok(Math.abs(w.me.up - 0.48) < 1e-6, `standing at ${w.me.up}`)
  // Jump again from up here, and come back down on it.
  w.me.vy = JUMP
  walk(w, 0.3)
  assert.ok(w.me.up > 1)
  walk(w, 1)
  assert.ok(Math.abs(w.me.up - 0.48) < 1e-6)
  // Walk off the front.
  walk(w, 1, { f: -1 })
  assert.equal(w.me.up, 0)
})

test('stepping off never throws you sideways', () => {
  const w = world()
  bench(w)
  w.me.pos.z = -2
  w.me.pos.y += 0.48
  w.me.up = w.me.on = 0.48
  let fastest = 0
  for (let i = 0; i < 90; i++) {
    const { x, z } = w.me.pos
    w.you.move(DT, { f: -1, s: 0 })
    fastest = Math.max(fastest, Math.hypot(w.me.pos.x - x, w.me.pos.z - z) / DT)
  }
  assert.ok(fastest < 7, `${fastest} m/s`)
})

test('you can get up on every kind of car, from any side, and on to the roof', () => {
  KINDS.forEach((k, kind) => {
    for (const from of [0, 1, 2, 3]) {
      const w = world(),
        turn = (from * Math.PI) / 2,
        half = from % 2 ? k.wide / 2 : k.long / 2,
        x = 0,
        z = -half - 1.6,
        long = k.long / 2 - 0.85
      for (const d of [-long, 0, long])
        w.walls.block(x + Math.sin(turn) * d, z + Math.cos(turn) * d, 0.92, w.level + carStep(kind))
      w.walls.tops.add({ x, z, turn, wide: k.wide / 2, long: k.long / 2, high: (a, b) => carTop(kind, a, b) })
      walk(w, 1.5, { f: 1 })
      assert.equal(w.me.up, 0, `${k.name} ${from}`)
      w.me.vy = JUMP
      walk(w, 0.75, { f: 1 })
      assert.ok(w.me.up > 0.6, `${k.name} from ${from}: ${w.me.up}`)
      walk(w, 0.5)
      assert.equal(w.me.up, w.me.on, 'standing on it')
    }
    assert.ok(Math.abs(carTop(kind, 0, 0) - k.high) < 0.01)
    assert.equal(carTop(kind, k.wide, 0), 0)
    assert.equal(carTop(kind, 0, k.long), 0)
  })
})

test('tops turn with the thing they are on', () => {
  const tops = new Tops()
  tops.add({ x: 100, z: 50, turn: Math.PI / 2, wide: 0.95, long: 0.3, high: 0.48 })
  assert.equal(tops.at(100, 50.8), 0.48)
  assert.equal(tops.at(100.8, 50), 0)
  assert.equal(solidTo(undefined, 5), 1)
  assert.equal(solidTo(1, 0), 1)
  assert.equal(solidTo(1, 1), 0)
})

test('you jump as high on a slow computer as on a fast one', () => {
  for (const fps of [144, 60, 30, 20]) {
    const w = world()
    w.me.vy = JUMP
    let top = 0
    for (let i = 0; i < fps; i++) {
      w.you.move(1 / fps, { f: 0, s: 0 })
      top = Math.max(top, w.me.up)
    }
    assert.ok(Math.abs(top - 0.735) < 0.01, `${top} m at ${fps} frames a second`)
    assert.equal(w.me.up, 0)
  }
})
