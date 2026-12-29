import test from 'node:test'
import assert from 'node:assert/strict'
import { keyName } from '../public/walk/screen/bindings.js'
import {
  bump,
  KINDS,
  LEFT_MOST,
  layRides,
  newRide,
  packLeft,
  pedalling,
  ride,
  scrape,
  unpackLeft,
  windLoud,
} from '../public/walk/travel/rides-logic.js'
import { Props } from '../server/props.mjs'
import { inside, readBuildings, Walls } from '../public/walk/buildings/campus.js'
import { RUN } from '../public/walk/people/pace.js'
import { read, unpack } from './helpers/campus.mjs'

const go = (k, input, seconds, fps = 60, s = newRide()) => {
  let x = 0,
    z = 0,
    most = 0
  for (let i = 0; i < seconds * fps; i++) {
    ride(s, input, k, 1 / fps)
    x += s.dx
    z += s.dz
    most = Math.max(most, s.v)
  }
  return { s, x, z, most }
}

test('each ride gets up to its top speed on the flat, and never past it', () => {
  for (const [name, k] of Object.entries(KINDS)) {
    const hard = go(k, { gas: 1, sprint: true }, 60),
      easy = go(k, { gas: 1 }, 60)
    assert.ok(hard.most <= k.top + 1e-6 && hard.most > k.top * 0.94, `${name} reached ${hard.most}`)
    assert.ok(easy.most <= k.easy + 1e-6 && easy.most > k.easy * 0.93, `${name} reached ${easy.most}`)
    assert.ok(hard.z < -100 && Math.abs(hard.x) < 1e-9, 'yaw 0 rides towards -z')
  }
})

const { bike, scooter, board } = KINDS
const at = (k, seconds, input) => go(k, { gas: 1, ...input }, seconds).s.v
const rolling = v => Object.assign(newRide(), { v, foot: false })

test('any ride is quicker than running, without holding Shift', () => {
  for (const k of Object.values(KINDS)) {
    assert.ok(k.easy > RUN * 1.05, k.name)
    assert.ok(at(k, 7) > RUN, `${k.name} is only at ${at(k, 7)} after 7 s`)
    assert.ok(-go(k, { gas: 1 }, 45).z > RUN * 45, `running wins over 45 s against the ${k.name}`)
  }
})

test('speed builds smoothly', () => {
  for (const k of Object.values(KINDS)) {
    const s = newRide()
    let was = 0,
      pull = 0
    for (let i = 0; i < 60 * 20; i++) {
      ride(s, { gas: 1, sprint: true }, k, 1 / 60)
      const a = (s.v - was) * 60
      assert.ok(a > -0.35 && a < 6, `${k.name} at ${a} m/s²`)
      assert.ok(Math.abs(a - pull) < 1.2, `${k.name} jerks from ${pull} to ${a}`)
      was = s.v
      pull = a
    }
  }
})

test('each one is good at something else', () => {
  const coast = k => -go(k, {}, 120, 60, rolling(k.easy)).z,
    down = k => go(k, { slope: -0.08 }, 40, 60, rolling(1)).s.v
  // The bike is fastest on the flat, the scooter is first away, and the longboard rolls furthest and is fastest downhill.
  assert.ok(bike.top > board.top && board.top > scooter.top)
  assert.ok(at(scooter, 2) > at(bike, 2) && at(bike, 2) > at(board, 2))
  assert.ok(coast(board) > coast(bike) && coast(bike) > 100 && coast(scooter) < 65)
  assert.ok(down(board) > down(bike) && down(bike) > down(scooter))
  assert.ok(scooter.tight < bike.tight && bike.tight < board.tight)
})

test('legs keep a pace that legs can keep', () => {
  const rpm = v => (pedalling(v) * v * 60) / 6.283185
  assert.ok(rpm(3) > 40 && rpm(bike.easy) > 75 && rpm(bike.top) < 95)
  // Pushes on a longboard come faster while it gets going than once it is rolling.
  const pushes = (from, seconds) => {
    const s = rolling(from)
    let n = 0,
      was = 0
    for (let i = 0; i < seconds * 60; i++) {
      ride(s, { gas: 1 }, board, 1 / 60)
      if (s.stroke < was) n++
      was = s.stroke
    }
    return n / seconds
  }
  assert.ok(pushes(0.1, 4) > 0.7 && pushes(board.easy - 0.05, 20) < 0.65)
  const s = go(board, { gas: 1 }, 1.4).s
  assert.ok(s.stroke > 0, 'in the middle of a push')
  assert.equal(go(board, {}, 2, 60, s).s.stroke, 0, 'which ends with both feet on the board')
})

test('letting go coasts to a stop, and brakes stop you much sooner', () => {
  for (const [name, k] of Object.entries(KINDS)) {
    const start = () => Object.assign(newRide(), { v: k.top, foot: false }),
      coast = go(k, {}, 90, 60, start()),
      brake = go(k, { brake: 1 }, 4, 60, start()),
      calm = go(k, { brake: 1 }, 4, 60, rolling(k.easy))
    assert.equal(coast.s.v, 0, name)
    assert.ok(-coast.z > 15, `${name} rolled ${-coast.z} m`)
    assert.equal(brake.s.v, 0)
    assert.ok(-brake.z < -coast.z / 3, `${name} braked in ${-brake.z} m`)
    assert.ok(-calm.z < 10, `${name} needs ${-calm.z} m`)
  }
})

test('holding the brake stops you first, and only a second press walks backwards', () => {
  const s = Object.assign(newRide(), { v: 5, foot: false })
  go(KINDS.bike, { brake: 1 }, 5, 60, s)
  assert.equal(s.v, 0)
  go(KINDS.bike, {}, 0.2, 60, s)
  go(KINDS.bike, { brake: 1 }, 2, 60, s)
  assert.ok(s.v < -0.5 && s.v >= -0.9)
  go(KINDS.bike, {}, 1, 60, s)
  assert.equal(s.v, 0)
})

test('hills pull', () => {
  for (const [name, k] of Object.entries(KINDS)) {
    const roll = go(k, { slope: -0.08 }, 60, 60, Object.assign(newRide(), { foot: false }))
    assert.ok(roll.s.v > 2.5 && roll.most <= k.fast, `${name} rolled at ${roll.s.v}`)
    assert.equal(go(k, { slope: -0.08 }, 5).s.v, 0, 'a foot on the ground holds it')
    const up = go(k, { gas: 1, slope: 0.1 }, 40).s.v
    assert.ok(up > 4.5 && up < k.easy * 0.92, `${name} climbs at ${up}`)
    // The steepest there is, from a standstill.
    assert.ok(go(k, { gas: 1, slope: 0.3 }, 4).s.v > 1.8, `${name} is stuck on a hill`)
    assert.equal(
      go(k, { slope: 0.1 }, 20, 60, Object.assign(newRide(), { v: 4, foot: false })).s.v,
      0,
      'it does not roll back down',
    )
  }
  assert.ok(
    go(KINDS.board, { slope: -0.08 }, 60, 60, Object.assign(newRide(), { foot: false })).most > 11,
    'a longboard flies downhill',
  )
  assert.ok(go(KINDS.bike, { gas: 1, sprint: true, rough: true }, 30).most < RUN + 0.1, 'grass is slow')
})

test('the same ride at any frame rate', () => {
  for (const k of Object.values(KINDS)) {
    const trip = fps => {
      const s = newRide()
      let x = 0,
        z = 0
      for (const [input, t] of [
        [{ gas: 1, sprint: true }, 6],
        [{ gas: 1, turn: 0.6 }, 3],
        [{ turn: -1 }, 2],
        [{ brake: 1 }, 1],
      ]) {
        const r = go(k, input, t, fps, s)
        x += r.x
        z += r.z
      }
      return [x, z, s.v, s.yaw]
    }
    const best = trip(120)
    for (const fps of [20, 30, 60, 144])
      trip(fps).forEach((v, i) => assert.ok(Math.abs(v - best[i]) < 0.4, `${k.name} at ${fps}: ${v} not ${best[i]}`))
  }
})

test('turning left leans left, and going faster turns wider', () => {
  const at = v =>
    go(KINDS.bike, { gas: 1, sprint: v > 9, turn: 1 }, 5, 60, Object.assign(newRide(), { v, foot: false })).s
  const slow = go(KINDS.bike, { turn: 1 }, 0.6, 60, Object.assign(newRide(), { v: 2, foot: false })).s,
    fast = at(11.4)
  assert.ok(fast.yaw > 0 && fast.lean > 0.4 && fast.lean < 0.72)
  assert.ok(slow.v / slow.rate < fast.v / fast.rate)
})

test('a wall takes the speed you put into it', () => {
  // Riding -z into a wall that pushes back along +z, then at a glance.
  const s = Object.assign(newRide(), { v: 6 })
  assert.ok(Math.abs(bump(s, 0, -0.1, 0, 0) - 6) < 1e-9)
  scrape(s, 0, -0.1, 0, 0)
  assert.equal(s.v, 0)
  const g = Object.assign(newRide(1.4), { v: 6 }),
    dx = -Math.sin(1.4) * 0.1,
    dz = -Math.cos(1.4) * 0.1
  assert.ok(bump(g, dx, dz, dx, 0) < 1.2)
  scrape(g, dx, dz, dx, 0)
  assert.ok(g.v > 5 && g.yaw > 1.4)
  assert.equal(bump(s, 0.1, 0.1, 0.1, 0.1), 0)
})

test('parked rides are the same for everyone, and none is inside a building', () => {
  const world = read('ubcv.world'),
    street = read('ubcv.street'),
    buildings = readBuildings(read('ubcv'), world, read('ubcv.scan')),
    walls = new Walls(buildings, [])
  const open = (x, z) => !walls.within(x, z, buildings, 9999),
    lay = () => layRides({ ...street, doors: world.doors, buildings, open }),
    all = lay()
  assert.deepEqual(all, lay())
  const count = k => all.filter(p => p.kind === k).length
  assert.ok(count('bike') > 500 && count('bike') < 1200, `${count('bike')} bikes`)
  assert.ok(count('scooter') > 60 && count('board') > 30, `${count('scooter')} scooters, ${count('board')} boards`)
  for (const p of all) {
    assert.ok(
      !buildings.some(b => p.x > b.box[0] && p.x < b.box[1] && p.z > b.box[2] && p.z < b.box[3] && inside(b, p.x, p.z)),
      `${p.kind} at ${p.x}, ${p.z}`,
    )
    assert.ok([p.x, p.z, p.r].every(Number.isFinite))
  }
  assert.deepEqual(layRides({}), [], 'a campus with no street map has none')
})

// The whole feature, driven without a browser: real ground, real walls, and just enough of a page.
let ubc = null
async function campus() {
  const THREE = await import('three'),
    { Land } = await import('../public/walk/ground/land.js'),
    { default: make } = await import('../public/walk/travel/rides.js')
  if (!ubc) {
    const world = read('ubcv.world'),
      buildings = readBuildings(read('ubcv'), world, read('ubcv.scan')),
      land = new Land(unpack('ground'), null, unpack('trees'))
    ubc = { world, buildings, land, street: read('ubcv.street'), walls: new Walls(buildings, land.trees) }
  }
  const { world, street, buildings, land, walls } = ubc
  const thing = () => ({ hidden: false, textContent: '', append() {} })
  globalThis.document ??= { body: { classList: { toggle() {}, remove() {} } } }
  globalThis.innerWidth ??= 1600
  globalThis.innerHeight ??= 900
  const me = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, vx: 0, vz: 0, vy: 0, up: 0, speed: 0, act: '', third: true },
    body = new THREE.Group(),
    sent = [],
    state = { year: 2026 }
  body.userData = {
    bones: {},
    pose(name) {
      this.act = name
    },
    walk() {},
  }
  const others = { people: new Map(), send: m => sent.push(m) }
  // The same steps main.js takes.
  const glide = dt => {
    const before = me.pos.clone(),
      steps = Math.ceil((Math.hypot(me.vx, me.vz) * dt) / 0.2) || 1
    for (let i = 0; i < steps; i++)
      walls.step(me.pos, (me.vx * dt) / steps, (me.vz * dt) / steps, 0.38, buildings, state.year)
    const rise = land.at(me.pos.x, me.pos.z) - land.at(before.x, before.z),
      went = Math.hypot(me.pos.x - before.x, me.pos.z - before.z)
    if (went > 0.001 && (Math.abs(rise) / went > 1.5 || land.at(me.pos.x, me.pos.z) < 1)) {
      me.pos.x = before.x
      me.pos.z = before.z
      me.vx *= 0.3
      me.vz *= 0.3
    }
    if (me.vy || me.up > 0) {
      me.vy -= 12 * dt
      me.up = Math.max(0, me.up + me.vy * dt)
      if (!me.up) me.vy = 0
    }
    me.pos.y = land.at(me.pos.x, me.pos.z) + me.up
  }
  const game = {
    keyName,
    THREE,
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    land,
    walls,
    buildings,
    me,
    body,
    state,
    street,
    world,
    others,
    crowd: new Set(),
    phone: false,
    calm: false,
    el: thing,
    $: thing,
    busy: () => false,
    glide,
    button: thing,
    ragdoll: null,
  }
  const mod = make(game),
    frame = (input = {}, dt = 1 / 60) => {
      const i = { f: 0, s: 0, run: false, jump: false, ...input }
      const took = mod.move(dt, i)
      mod.camera(dt)
      mod.update(dt, 0)
      return took
    }
  return { game, mod, me, land, walls, buildings, sent, frame, state }
}

test('get on, ride, and get off beside it', async () => {
  const { mod, me, frame, sent } = await campus(),
    bike = mod.peek.park.find(p => p.kind === 'bike' && Math.hypot(p.x + 100, p.z) < 400)
  me.pos.set(bike.x + 0.5, 0, bike.z)
  frame()
  assert.equal(frame(), false, 'walking is left alone')
  const offer = mod.offer()
  assert.equal(offer.text, 'Ride this bike')
  offer.act()
  assert.equal(me.act, 'bike')
  assert.ok(bike.gone)
  assert.equal(mod.key('KeyE'), true)
  assert.equal(me.act, '')
  assert.equal(mod.peek.loose.length, 1)
  frame()
  assert.ok(Math.hypot(mod.peek.loose[0].x - me.pos.x, mod.peek.loose[0].z - me.pos.z) > 0.3)
  assert.equal(mod.key('KeyQ'), false, 'no bell on foot')
  mod.offer().act()
  assert.equal(me.act, 'bike')
  assert.equal(mod.key('KeyQ'), true)
  assert.equal(sent.at(-1).k, 'bell')
  // Knocked over by someone else, then handed the old pose back while standing up.
  me.act = 'down'
  frame()
  assert.equal(mod.peek.riding, null)
  me.act = 'bike'
  frame()
  assert.equal(me.act, '')
})

test('hitting a wall or a person hard throws you off, and gently does not', async () => {
  const { game, mod, me, land, walls, buildings, frame } = await campus()
  const start = (x, z, yaw, v) => {
    if (mod.peek.riding) mod.peek.getOff()
    mod.peek.getOn(mod.peek.park.find(p => p.kind === 'bike' && !p.gone))
    const r = mod.peek.riding
    me.pos.set(x, land.at(x, z), z)
    r.x = x
    r.z = z
    r.s.yaw = r.cam = r.shown = me.yaw = yaw
    r.off = 0
    Object.assign(r.s, { v, foot: false })
  }
  let hard = 0,
    soft = 0
  for (const b of buildings) {
    const w = b.walls.find(w => w.len > 20),
      x = w && (w.a.x + w.b.x) / 2 + w.nx * 4,
      z = w && (w.a.y + w.b.y) / 2 + w.nz * 4
    if (
      !w ||
      walls.look(x, z, -w.nx, -w.nz, 9, 2026)?.w !== w ||
      [0, 1, 2, 3].some(d => {
        const p = { x: x - w.nx * d, z: z - w.nz * d }
        walls.push(p, 0.6, 2026)
        return Math.hypot(p.x - x + w.nx * d, p.z - z + w.nz * d) > 0.01
      }) ||
      Math.abs(land.at(x, z) - land.at(x - w.nx * 3, z - w.nz * 3)) > 0.4
    )
      continue
    let thrown = null
    game.ragdoll = (who, v, up) => {
      thrown = v
      up(me.pos.x, me.pos.z)
    }
    start(x, z, Math.atan2(w.nx, w.nz), 7.5)
    for (let i = 0; i < 60; i++) frame({ f: 1, run: true })
    if (thrown) hard++
    assert.ok(thrown, `sailed into ${b.name}`)
    assert.equal(me.act, '')
    assert.equal(mod.peek.riding, null)
    thrown = null
    start(x, z, Math.atan2(w.nx, w.nz), 1.5)
    for (let i = 0; i < 90; i++) frame()
    assert.equal(thrown, null)
    soft++
    if (hard > 12) break
  }
  assert.ok(hard > 5, `${hard} walls`)
  let hit = null,
    thrown = null
  game.ragdoll = (who, v, up) => {
    thrown = v
    up()
  }
  const x = -308,
    z = -165,
    yaw = 2.09,
    who = {
      pos: { x: x - Math.sin(yaw) * 3, y: land.at(x, z), z: z - Math.cos(yaw) * 3 },
      shove: (vx, vz, power) => {
        hit = { vx, vz, power }
      },
    }
  game.crowd.add(who)
  start(x, z, yaw, 14.5)
  for (let i = 0; i < 40; i++) frame()
  assert.ok(hit && thrown && hit.power > 0.8 && hit.vx < 0)
})

test('wild riding never ends inside a building or in the sea, and you can always back out', async () => {
  const { mod, me, land, walls, buildings, frame, state } = await campus(),
    turn = (
      s => () =>
        (s = (s * 16807) % 2147483647) / 2147483647
    )(7)
  let far = 0
  for (const p of mod.peek.park.filter((p, i) => i % 14 === 0)) {
    if (p.gone) continue
    mod.peek.getOn(p)
    let x = me.pos.x,
      z = me.pos.z
    for (let i = 0; i < 40 && mod.peek.riding; i++) {
      const input = { f: turn() < 0.85 ? 1 : -1, s: (turn() - 0.5) * 1.6, run: turn() < 0.5 }
      for (let j = 0; j < 12; j++) {
        frame(input, 1 / 30)
        assert.ok(!walls.within(me.pos.x, me.pos.z, buildings, state.year))
        assert.ok(land.at(me.pos.x, me.pos.z) >= 1)
      }
    }
    if (!mod.peek.riding) continue
    // Jammed against whatever it is: stop, back up while turning, and see if that frees you.
    x = me.pos.x
    z = me.pos.z
    for (let i = 0; i < 30; i++) frame({}, 1 / 30)
    let best = 0
    for (const s of [0, 1, -1]) {
      for (let i = 0; i < 60; i++) {
        frame({ f: i < 5 ? 0 : -1, s }, 1 / 30)
        best = Math.max(best, Math.hypot(me.pos.x - x, me.pos.z - z))
      }
      for (let i = 0; i < 40; i++) {
        frame({ f: 1, s }, 1 / 30)
        best = Math.max(best, Math.hypot(me.pos.x - x, me.pos.z - z))
      }
    }
    assert.ok(best > 0.5, `${p.kind} stuck at ${me.pos.x}, ${me.pos.z}`)
    far++
    if (mod.peek.riding) mod.peek.getOff()
  }
  assert.ok(far > 25, `${far} rides`)
})

test('other features can put you on a ride and take you off it', async () => {
  const { game, mod, me, land, sent, frame } = await campus()
  me.pos.set(-308, land.at(-308, -165), -165)
  assert.equal(game.ride.kind, null)
  assert.equal(game.ride.mount('tank', 0), false)
  assert.equal(game.ride.mount('scooter', 2.09), true)
  assert.equal(game.ride.kind, 'scooter')
  assert.equal(me.act, 'scooter')
  assert.ok(Math.hypot(mod.peek.riding.x + 308, mod.peek.riding.z + 165) < 0.01, 'right under you')
  assert.equal(mod.peek.riding.s.v, 0)
  assert.equal(mod.peek.riding.s.yaw, 2.09)
  frame()
  assert.equal(game.ride.mount('bike', 1), true)
  assert.equal(game.ride.kind, 'bike')
  assert.equal(mod.peek.loose.length, 1, 'the scooter stays behind')
  game.ragdoll = () => assert.fail('getting off is not a fall')
  game.ride.leave()
  game.ride.leave()
  assert.equal(game.ride.kind, null)
  assert.equal(me.act, '')
  assert.ok(!sent.some(m => m.k === 'flop'))
})

test('you cannot get on anything while falling or flying, and taking off gets you off', async () => {
  const { game, mod, me, land, frame } = await campus()
  me.pos.set(-308, land.at(-308, -165), -165)
  game.ride.mount('bike', 2.09)
  game.ride.leave()
  frame()
  assert.ok(mod.offer(), 'the bike is right there')
  game.body.userData.limp = true
  assert.equal(mod.offer(), null)
  assert.equal(game.ride.mount('bike', 0), false)
  game.body.userData.limp = false
  game.cheat = { fly: true, speed: 1, jump: 1, time: 1 }
  assert.equal(mod.offer(), null)
  assert.equal(game.ride.mount('bike', 0), false)
  game.cheat.fly = false
  assert.equal(game.ride.mount('bike', 0), true)
  game.cheat.fly = true
  frame()
  assert.equal(game.ride.kind, null)
})

/* ---------- Left for everyone ---------- */
test('what the server knows of a ride someone left: where, for late arrivals too, and never more than so many', () => {
  const props = new Props(() => 0),
    a = { id: 1, x: 0, z: 0 },
    b = { id: 2, x: 5, z: 0 },
    left = (x, from = 0) => packLeft({ kind: 'bike', from, fall: 0, x, z: 0, yaw: 1 }),
    late = () => props.enter('l', { id: 9 }).filter(m => m.k === 'rides')
  props.enter('l', a)
  props.enter('l', b)
  assert.deepEqual(late(), [])
  assert.equal(props.act('l', a, 'park', left(2, 7)).pass, true)
  assert.equal(props.act('l', a, 'park', left(-3)).pass, true)
  assert.deepEqual(late()[0].n, [...left(2, 7), ...left(-3)])
  // From across campus, or nonsense.
  assert.ok(!props.act('l', a, 'park', left(400)).pass)
  assert.ok(!props.act('l', a, 'park', [0, 99, 0, 0, 0]).pass)
  assert.ok(!props.act('l', { id: 3, x: 90, z: 0 }, 'unpark', [2, 0]).pass)
  // Someone rides off on it.
  assert.ok(props.act('l', b, 'unpark', [2, 0]).pass)
  assert.deepEqual(late()[0].n, left(-3))
  // The same one from a rack can't lie in two places.
  props.act('l', a, 'park', left(1, 7))
  props.act('l', a, 'park', left(4, 7))
  assert.deepEqual(late()[0].n, [...left(-3), ...left(4, 7)])
  // One too many: the oldest goes back, and everyone hears which.
  let gone = []
  for (let i = 0; i < LEFT_MOST; i++) gone.push(...(props.act('l', a, 'park', left(6 + i / 2)).all ?? []))
  assert.equal(late()[0].n.length, LEFT_MOST * 5)
  assert.deepEqual(
    gone.map(m => [m.k, m.id, ...m.n]),
    [
      ['unpark', 0, -3, 0],
      ['unpark', 0, 4, 0],
    ],
  )
})

test('a ride somebody left reads the same after a message, and nonsense is nothing', () => {
  for (const kind of Object.keys(KINDS))
    for (const fall of [-1, 0, 1]) {
      const o = { kind, from: 12, fall, x: 3.25, z: -800.5, yaw: 2.5 }
      assert.deepEqual(unpackLeft(packLeft(o)), o)
    }
  for (const n of [[], [0, 0, 0, 0], [-1, 0, 0, 0, 0], [0, 9, 0, 0, 0], [0, 0.5, 0, 0, 0], [0, 0, NaN, 0, 0]])
    assert.equal(unpackLeft(n), null)
})

test('a bike left by someone stays where they left it, for a friend and for someone who comes later', async () => {
  const a = await campus(),
    b = await campus(),
    c = await campus(),
    props = new Props(() => 0),
    bodyOfA = new a.game.THREE.Group(),
    p = { act: '', body: bodyOfA, to: {} }
  bodyOfA.userData = {}
  b.game.others.people.set(1, p)
  props.enter('l', { id: 1 })
  // What the server passes on, and where A is on B's screen: always a moment behind.
  a.game.others.send = m => {
    if (m.t !== 'do') return
    const who = { id: 1, x: a.me.pos.x, z: a.me.pos.z },
      { pass, all = [] } = props.act('l', who, m.k, m.n ?? [])
    if (pass) b.mod.hear(1, { k: m.k, n: m.n ?? [] })
    for (const s of all) b.mod.hear(0, s)
  }
  const run = (seconds, input) => {
    for (let i = 0; i < seconds * 60; i++) {
      a.frame(input)
      if (i % 6 === 0) {
        bodyOfA.position.copy(a.me.pos)
        bodyOfA.rotation.y = a.me.yaw
        p.act = a.me.act
      }
      b.frame()
    }
  }
  a.me.pos.set(-308, a.land.at(-308, -165), -165)
  b.me.pos.copy(a.me.pos)
  const bike = a.mod.peek.park
    .filter(o => o.kind === 'bike')
    .sort((q, w) => Math.hypot(q.x + 308, q.z + 165) - Math.hypot(w.x + 308, w.z + 165))[0]
  a.mod.peek.getOn(bike)
  run(4, { f: 1 })
  assert.equal(b.mod.peek.theirs.size, 1)
  a.mod.peek.getOff()
  run(6)
  const [mine] = a.mod.peek.loose,
    [seen, ...more] = b.mod.peek.loose
  assert.equal(more.length, 0, 'one bike, not two')
  assert.ok(Math.hypot(mine.x - seen.x, mine.z - seen.z) < 0.02, `${mine.x}, ${mine.z} and ${seen.x}, ${seen.z}`)
  assert.ok(b.mod.peek.park[bike.id].gone, 'and the rack is empty')
  // A new arrival.
  for (const m of props.enter('l', { id: 3 })) c.mod.hear(m.id, m)
  c.frame()
  const [old] = c.mod.peek.loose
  assert.ok(old.kind === 'bike' && Math.hypot(mine.x - old.x, mine.z - old.z) < 0.02)
  assert.ok(c.mod.peek.park[bike.id].gone)
  // A rides off on it again: it is gone from where it was, and under them.
  a.me.pos.set(mine.x, a.land.at(mine.x, mine.z), mine.z)
  a.mod.peek.getOn(mine)
  run(1)
  assert.equal(b.mod.peek.loose.length, 0)
  assert.equal(b.mod.peek.theirs.size, 1)
  assert.equal(b.mod.peek.theirs.get(1).from.id, bike.id)
  assert.deepEqual(props.enter('l', { id: 4 }), [])
  // Another lobby: nothing here was left there.
  c.mod.fresh()
  assert.equal(c.mod.peek.loose.length, 0)
  assert.ok(!c.mod.peek.park[bike.id].gone)
})

test('the wind on a ride stays quiet, even flat out', () => {
  assert.equal(windLoud(0), 0)
  assert.ok(windLoud(6) > 0 && windLoud(6) < windLoud(12))
  for (const k of Object.values(KINDS)) assert.ok(windLoud(k.top) <= 0.08, `${windLoud(k.top)} at ${k.top} m/s`)
  assert.equal(windLoud(40), windLoud(12))
})
