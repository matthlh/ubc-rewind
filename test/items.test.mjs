import test from 'node:test'
import assert from 'node:assert/strict'
import { Walls } from '../public/walk/campus.js'
import { AWAY, FASTEST, Flight, hits, ITEMS, KINDS, throwSpeed } from '../public/walk/items-logic.js'
import { clear } from '../public/walk/spots.js'
import { buildings, land as campus, read } from './helpers/campus.mjs'
import { serve, until, wait } from './helpers/server.mjs'

const flat = { ground: () => 10 },
  thrown = (kind, v, world = flat) => new Flight(kind, 0, 11.5, 0, ...v).finish(world)

test('a harder throw goes further, and none goes faster than the server allows', () => {
  const far = p => Math.hypot(...['x', 'z'].map(k => thrown('basketball', throwSpeed(0, 0.3, p))[k]))
  assert.ok(far(0) > 4 && far(0) < far(0.5) && far(0.5) < far(1), [0, 0.5, 1].map(far).join())
  assert.ok(far(1) < 100)
  for (const pitch of [-1.2, 0, 1.2]) assert.ok(Math.hypot(...throwSpeed(1, pitch, 1, [7, 0])) < FASTEST + 6)
  const [x, , z] = throwSpeed(Math.PI / 2, 0, 1)
  assert.ok(x < -5 && Math.abs(z) < 1e-9, 'it goes the way you face')
})

test('a ball bounces lower each time, rolls, and stops on the ground', () => {
  const f = new Flight('basketball', 0, 13, 0, 2, 0, 0),
    tops = []
  let rising = false
  while (!f.still) {
    const was = f.vy
    f.step(flat)
    if (was <= 0 && f.vy > 0) rising = true
    if (rising && f.vy <= 0) {
      tops.push(f.y)
      rising = false
    }
    assert.ok(f.y >= 10 + KINDS.basketball.r - 1e-9, 'never below the ground')
  }
  assert.ok(tops.length >= 4, `${tops.length} bounces`)
  for (let i = 1; i < tops.length; i++) assert.ok(tops[i] < tops[i - 1])
  assert.ok(tops[0] > 11 && tops[0] < 12.5, `first bounce to ${tops[0]}`)
  assert.ok(f.x > 3, 'it rolled')
  assert.ok(Math.abs(f.y - 10 - KINDS.basketball.r) < 0.01)
  const pack = thrown('backpack', [4, 0, 0])
  assert.ok(pack.x < f.x, 'a backpack does not roll away')
})

test('a ball rolls down a hill', () => {
  const f = new Flight('soccer', 0, 10.12, 0, 0, 0, 0)
  for (let i = 0; i < 300; i++) f.step({ ground: x => 10 - x * 0.25 })
  assert.ok(f.x > 2 && f.vx > 0)
})

test('a ball comes back off a wall, and stays on its side of it', () => {
  const world = {
    ground: () => 10,
    block(p, r) {
      if (p.x < 5 - r) return null
      p.x = 5 - r
      return [-1, 0, 0]
    },
  }
  const f = new Flight('basketball', 0, 11.5, 0, 12, 2, 1)
  let back = false
  while (!f.still) {
    f.step(world)
    assert.ok(f.x <= 5)
    back ||= f.vx < -5
  }
  assert.ok(back)
})

test('everyone works out the same landing, however fast their computer draws', () => {
  const run = dt => {
    const f = new Flight('soccer', 0, 11.5, 0, 9, 5, -3)
    for (let i = 0; i < 5000 && !f.still; i++) f.run(dt, flat)
    return f
  }
  const [a, b] = [run(1 / 144), run(1 / 20)]
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1e-6)
})

test('a quick ball hits someone in its way, and a slow or high one does not', () => {
  const at = (v, y = 11.2) => {
    const f = new Flight('basketball', -0.2, y, 0, v, 0, 0)
    f.step(flat)
    return hits(f, 0, 10, 0)
  }
  assert.ok(at(14) >= 0.6, 'a hard throw knocks you over')
  assert.ok(at(6) > 0 && at(6) < 0.6)
  assert.equal(at(2), 0)
  assert.equal(at(14, 12.6), 0)
  // Even one fast enough to pass through someone in a single step.
  const f = new Flight('soccer', -1, 11.2, 0, 180, 0, 0)
  f.step(flat)
  assert.ok(hits(f, 0, 10, 0) > 0)
})

test('a hard throw at someone nearby reaches them', () => {
  for (const [kind, away] of [
    ['basketball', 3],
    ['basketball', 6],
    ['basketball', 9],
    ['soccer', 7],
  ]) {
    // From beside your ear, at someone on the same ground, looking level.
    const f = new Flight(kind, 0.18, 11.5, 0, ...throwSpeed(0, 0, 1))
    let hit = 0
    while (!f.still && !hit) {
      f.step(flat)
      hit = hits(f, 0, 10, -away)
    }
    assert.ok(hit > 0.45, `${kind} at ${away} m: ${hit}`)
  }
})

test('everything lies somewhere you can reach it', () => {
  const list = buildings({ extras: read('ubcv.extras') }),
    land = campus(),
    walls = new Walls(list, land.trees)
  assert.equal(ITEMS.filter(i => Math.hypot(i[1] - 132, i[2] - 365) < 12).length, 5, 'some of it is around the E')
  for (const [kind, x, z] of ITEMS) {
    assert.ok(KINDS[kind], kind)
    assert.ok(land.at(x, z) > 1, `${kind} at ${x}, ${z} is in the sea`)
    assert.ok(clear(x, z, 0.3, { buildings: list, walls }), `${kind} at ${x}, ${z} is in something`)
  }
})

const at = (p, x, z) => p.send({ t: 'at', x, y: 0, z, r: 0, a: '' })
const did = (p, k) => p.got.filter(m => m.t === 'do' && m.k === k)

test('one person holds a thing, others see it land, and someone new is told where it is', async t => {
  const { player } = await serve(t),
    [a, b] = [await player({ name: 'a' }), await player({ name: 'b' })],
    [, x, z] = ITEMS[0]
  at(a, x, z)
  at(b, x + 1, z)
  await until(() => b.got.some(m => m.t === 'at' || m.t === 'who'))
  await wait(150)
  a.send({ t: 'do', k: 'grab', n: [0], to: 0 })
  await until(() => did(b, 'grab').length)
  b.send({ t: 'do', k: 'grab', n: [0], to: 0 })
  await until(() => did(b, 'lost').length)
  assert.equal(did(a, 'grab').length, 0, 'the second pair of hands gets nothing')
  await wait(120)
  a.send({ t: 'do', k: 'throw', n: [x, 95, z, 5, 3, 0], to: 0 })
  await until(() => did(b, 'throw').length)
  await wait(120)
  // Only whoever threw it says where it stopped.
  b.send({ t: 'do', k: 'rest', n: [0, x + 90, 94, z], to: 0 })
  a.send({ t: 'do', k: 'rest', n: [0, x + 9, 94, z], to: 0 })
  await until(() => did(b, 'rest').length)
  assert.equal(did(a, 'rest').length, 0)
  const c = await player({ name: 'c' })
  const [rest] = await until(() => did(c, 'rest').length && did(c, 'rest'))
  assert.deepEqual(rest.n.slice(0, 4), [0, x + 9, 94, z])
  assert.ok(rest.n[4] < AWAY)
})

test('nobody can grab a thing from across campus, and leaving drops what you hold', async t => {
  const { player } = await serve(t),
    [a, b] = [await player({ name: 'a' }), await player({ name: 'b' })],
    [, x, z] = ITEMS[0]
  at(a, x + 40, z)
  await wait(150)
  a.send({ t: 'do', k: 'grab', n: [0], to: 0 })
  await until(() => did(a, 'lost').length)
  assert.equal(did(b, 'grab').length, 0)
  at(a, x, z)
  await wait(150)
  a.send({ t: 'do', k: 'grab', n: [0], to: 0 })
  await until(() => did(b, 'grab').length)
  a.ws.close()
  const [rest] = await until(() => did(b, 'rest').length && did(b, 'rest'))
  assert.equal(rest.n[0], 0)
})
