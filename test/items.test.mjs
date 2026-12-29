import test from 'node:test'
import assert from 'node:assert/strict'
import { Walls } from '../public/walk/buildings/campus.js'
import {
  AHEAD,
  AWAY,
  couldBe,
  EARLY,
  FASTEST,
  Flight,
  fromHands,
  Hands,
  hits,
  ITEMS,
  KINDS,
  loose,
  meets,
  Misses,
  REACH,
  throwSpeed,
} from '../public/walk/play/items-logic.js'
import { Props } from '../server/props.mjs'
import { clear } from '../public/walk/play/spots.js'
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

/* ---------- Catching ---------- */
// Someone at z = -away facing whoever threw it, and what happens if they press `before` seconds ahead of it arriving.
const catcher = away => ({ x: 0, y: 10, z: -away, yaw: Math.PI })
function play(kind, power, away, before, pitch = 0) {
  const f = Object.assign(new Flight(kind, 0, 11.5, 0, ...throwSpeed(0, pitch, power)), { by: 2 }),
    who = catcher(away),
    hands = new Hands()
  let told = null,
    pressed = false,
    arrives = Infinity,
    struck = 0
  const test = Object.assign(Object.create(Flight.prototype), f)
  while (!test.still && arrives === Infinity) {
    test.step(flat)
    if (loose(test) && fromHands(test, who) <= REACH) arrives = test.t
  }
  while (!f.still && !struck) {
    if (told === null && meets(f, () => who, flat)) told = f.t
    if (!pressed && f.t >= arrives - before) pressed = hands.press(f.t)
    f.step(flat)
    if (hands.close(f, who, f.t)) return { got: true, told, arrives, off: fromHands(f, who), at: f.t }
    struck = hits(f, who.x, who.y, who.z)
  }
  return { got: false, told, arrives }
}

test('a press as it arrives catches it, and so does one a little early', () => {
  for (const [kind, power, away] of [
    ['disc', 0.5, 9],
    ['disc', 1, 15],
    ['basketball', 0.5, 6],
    ['basketball', 1, 9],
    ['soccer', 0.7, 7],
  ])
    for (const before of [0, 0.2, 0.4]) {
      const r = play(kind, power, away, before)
      assert.ok(r.got, `${kind} at ${away} m, ${before} s early`)
      assert.ok(r.off <= REACH && r.at >= r.arrives, 'only once it is there')
    }
})

test('it is not automatic: pressing much too early or not at all misses', () => {
  assert.ok(!play('basketball', 1, 9, -9).got, 'nobody pressed')
  assert.ok(!play('disc', 1, 18, EARLY + 0.2).got, 'too early')
  assert.ok(!play('basketball', 1, 9, -0.3).got, 'too late: it has hit them')
  // Hammering the key: a press that misses costs a moment.
  const hands = new Hands()
  assert.ok(hands.press(0))
  assert.ok(!hands.press(0.1) && !hands.press(EARLY + 0.1))
  assert.ok(hands.press(EARLY + 0.4))
})

test('a slow disc gives you longer than a hard ball', () => {
  // How long after it comes within reach a press still works.
  const late = (...throwing) => {
    let n = 0
    while (n < 2 && play(...throwing, -n).got) n += 0.02
    return n
  }
  const slow = late('disc', 0.2, 5),
    hard = late('basketball', 1, 9)
  assert.ok(slow > hard + 0.1, `${slow} s against ${hard} s`)
  assert.ok(hard > 0.03, `${hard} s, on top of the half second before`)
})

test('the prompt comes early enough to react to', () => {
  const r = play('disc', 1, 15, 0)
  assert.ok(r.arrives - r.told > AHEAD - 0.05 && r.arrives - r.told < AHEAD + 0.05, `${r.arrives - r.told} s`)
  assert.equal(play('disc', 1, 60, 0).told, null, 'nothing for one that lands far short')
})

test('what is in reach: in front is easier, jumping is higher, and by your feet is not a catch', () => {
  const who = { x: 0, y: 10, z: 0, yaw: 0 },
    can = (x, y, z, w = who) => fromHands({ x, y: 10 + y, z }, w) <= REACH
  assert.ok(can(0, 1.4, -1.1) && can(0.8, 1, -0.6))
  assert.ok(!can(0, 1.4, 1.1), 'behind your back')
  assert.ok(can(0, 1.4, 0.6), 'just behind you')
  assert.ok(!can(0, 1.4, -1.5))
  assert.ok(can(0, 2.4, -0.2) && !can(0, 3, 0))
  assert.ok(can(0, 3, 0, { ...who, y: 10.7 }), 'at the top of a jump')
  assert.ok(!can(0, 0.2, -0.3), 'rolling past')
})

test('one going over your head asks you to jump', () => {
  const f = Object.assign(new Flight('disc', 0, 13.2, 0, 0, 0, -9), { by: 2 }),
    m = meets(f, () => catcher(4), { ground: () => 10 })
  assert.ok(m?.jump)
  // But one dropping toward you only asks for a catch.
  const down = Object.assign(new Flight('basketball', 0, 16, -4, 0, 0, 0.1), { by: 2 })
  down.flung = 9
  while (!down.down) {
    assert.ok(!meets(down, () => catcher(4), flat)?.jump, `at ${down.y - 10} m`)
    down.step(flat)
    if (down.y < 10.5) break
  }
})

test('you can catch your own, but not as it leaves your hand, and not something put down', () => {
  const up = Object.assign(new Flight('basketball', 0.18, 11.5, -0.45, ...throwSpeed(0, 1.35, 0.3)), { by: 'me' }),
    who = { x: 0, y: 10, z: 0, yaw: 0 },
    hands = new Hands()
  hands.press(0)
  for (let i = 0; i < 20; i++) {
    up.step(flat)
    assert.ok(!hands.close(up, who, up.t))
  }
  // Walking after it, a step behind.
  const later = new Hands()
  let got = false
  while (!up.down && !up.still && !got) {
    who.z = Math.max(-4, up.z + 0.4)
    if (up.vy < 0 && meets(up, () => who, flat)?.in < 0.2) later.press(up.t)
    up.step(flat)
    got = later.close(up, who, up.t)
  }
  assert.ok(got)
  assert.ok(!loose(new Flight('basketball', 0, 11.5, 0, 0.9, 0.4, 0)), 'put down')
})

test('a missed catch says why, twice at most, and only if you tried', () => {
  const pass = (m, t, tried) => {
    const coming = { flight: {}, in: AHEAD, jump: false, ...tried }
    m.follow(coming, false, t)
    if (tried) m.press(coming)
    assert.equal(m.follow(null, true, t + 0.3), null, 'not while your hands are up')
    return m.follow(null, false, t + 1)
  }
  assert.equal(pass(new Misses(), 0, { in: EARLY + 0.1 }), 'early')
  assert.equal(pass(new Misses(), 0, { in: 0.3, jump: true }), 'jump')
  assert.equal(pass(new Misses(), 0, { in: 0.3 }), null, 'in time, but it went elsewhere')

  const late = new Misses()
  assert.equal(late.late(0), null, 'nothing went by')
  assert.equal(pass(late, 0), null, 'never tried')
  assert.equal(late.late(1.2), 'late')
  assert.equal(late.late(1.3), null, 'once each')
  pass(late, 5)
  assert.equal(late.late(9), null, 'too long after')

  const caught = new Misses()
  caught.follow({ flight: {}, in: 0.3, jump: false }, false, 0)
  caught.forget()
  assert.equal(caught.follow(null, false, 1), null)
  assert.equal(caught.late(1.1), null)

  const often = new Misses(),
    said = [1, 2, 3, 4].map(n => pass(often, n * 10, { in: EARLY + 0.1 }))
  assert.deepEqual(said, ['early', 'early', null, null])
})

// The server's side, with a clock of our own. Ann throws the disc from where it lies toward Bo and Cy.
function game() {
  let now = 1000
  const props = new Props(() => now),
    i = ITEMS.findIndex(q => q[0] === 'disc'),
    [, x, z] = ITEMS[i],
    [ann, bo, cy] = [
      { id: 1, x, z },
      { id: 2, x: x + 12, z },
      { id: 3, x: x + 12, z: z + 1 },
    ],
    act = (who, k, ...n) => props.act('ubcv', who, k, n),
    toss = () => {
      act(ann, 'grab', i)
      return act(ann, 'throw', x, 95, z, 12, 2, 0)
    }
  for (const p of [ann, bo, cy]) props.enter('ubcv', p)
  return { props, act, toss, i, x, z, ann, bo, cy, later: s => (now += s) }
}
const lost = r => !r.pass && r.back.some(m => m.k === 'lost')

test('the server gives a catch to the first of two, and tells the second who has it', () => {
  const { props, act, toss, i, x, z, ann, bo, cy, later } = game()
  assert.ok(toss().pass)
  later(1.1)
  assert.ok(act(bo, 'catch', i, x + 11, 95, z, x, z).pass)
  const second = act(cy, 'catch', i, x + 11, 95, z, x, z)
  assert.ok(lost(second))
  assert.deepEqual([second.back[0].k, second.back[0].id], ['grab', bo.id])
  assert.ok(!act(ann, 'rest', i, x + 20, 94, z).pass, 'and it never lands')
  assert.equal(props.enter('ubcv', { id: 9, x, z }).filter(m => m.k === 'grab' && m.id === bo.id).length, 1)
  // Straight back.
  assert.ok(act(bo, 'throw', x + 12, 95, z, -12, 2, 0).pass)
  later(1.1)
  assert.ok(act(ann, 'catch', i, x + 0.8, 95, z, x + 12, z).pass)
})

test('the server refuses a catch from far off, too soon, of an older throw, or with full hands', () => {
  const { act, toss, i, x, z, ann, bo, cy, later } = game()
  assert.ok(lost(act(bo, 'catch', i, x + 11, 95, z, x, z)), 'nobody has thrown it')
  toss()
  assert.ok(lost(act(bo, 'catch', i, x + 11, 95, z, x, z)), 'it cannot be there yet')
  later(1.1)
  assert.ok(lost(act(bo, 'catch', i, x + 3, 95, z, x, z)), 'out of their reach')
  assert.ok(lost(act(bo, 'catch', i, x + 11, 140, z, x, z)), 'up in the sky')
  assert.ok(lost(act(bo, 'catch', i, x + 11, 95, z, x + 4, z)), 'not the throw that is in the air')
  const ball = ITEMS.findIndex(q => q[0] === 'basketball'),
    { x: cx, z: cz } = cy
  Object.assign(cy, { x: ITEMS[ball][1], z: ITEMS[ball][2] })
  assert.ok(act(cy, 'grab', ball).pass)
  Object.assign(cy, { x: cx, z: cz })
  assert.ok(lost(act(cy, 'catch', i, x + 11, 95, z, x, z)), 'both hands full')
  assert.ok(act(bo, 'catch', i, x + 11, 95, z, x, z).pass)
  assert.ok(!act(ann, 'throw', x, 95, z, 5, 0, 0).pass, 'and Ann has nothing left to throw')
})

test('someone on a slow line can still catch what the thrower just saw land, but not a stale throw', () => {
  for (const [wait, ok] of [
    [0.4, true],
    [3, false],
  ]) {
    const { act, toss, i, x, z, ann, bo, later } = game()
    toss()
    later(1.6)
    assert.ok(act(ann, 'rest', i, x + 13, 94, z).pass)
    later(wait)
    assert.equal(Boolean(act(bo, 'catch', i, x + 12, 94.6, z, x, z).pass), ok, `${wait} s after`)
  }
  const old = { x: 0, y: 11, z: 0, v: [10, 2, 0], at: 0, over: 0 }
  assert.ok(couldBe(old, [9, 11, 0], [0, 0], 1) && !couldBe(old, [9, 11, 0], [0, 0], 60))
})

test('two people play catch over the line, and both know who has it', async t => {
  const { player } = await serve(t),
    [a, b] = [await player({ name: 'a' }), await player({ name: 'b' })],
    [, x, z] = ITEMS[0]
  at(a, x, z)
  at(b, x + 6, z)
  await wait(150)
  a.send({ t: 'do', k: 'grab', n: [0], to: 0 })
  await until(() => did(b, 'grab').length)
  await wait(120)
  a.send({ t: 'do', k: 'throw', n: [x, 95, z, 9, 3, 0], to: 0 })
  await until(() => did(b, 'throw').length)
  await wait(500)
  b.send({ t: 'do', k: 'catch', n: [0, x + 5, 95, z, x, z], to: 0 })
  const [caught] = await until(() => did(a, 'catch').length && did(a, 'catch'))
  assert.equal(caught.n[0], 0)
  assert.equal(did(b, 'lost').length, 0)
})
