import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { inside, readBuildings, Walls } from '../public/walk/buildings/campus.js'
import { Land } from '../public/walk/ground/land.js'
import { STOPS } from '../public/walk/screen/guide-logic.js'
import { makeStudent } from '../public/walk/screen/guide-student.js'
import { JOG, RUN, WALK } from '../public/walk/people/pace.js'
import { makePerson } from '../public/walk/people/people.js'
import make, {
  cleanPush,
  CONTACT,
  DOWN,
  Guard,
  held,
  lean,
  measure,
  pickTarget,
  pushPower,
  Rag,
  REACH,
  SEEK,
  startPoints,
  STUMBLE,
  takeShove,
  wear,
} from '../public/walk/people/shove.js'
import { read, unpack } from './helpers/campus.mjs'

const flat = { at: () => 10 },
  hill = { at: (x, z) => 100 - x * 0.45 + Math.sin(z) * 0.2 }
function person(place, x = 0, z = 0, yaw = 0) {
  const b = makePerson(7)
  b.position.set(x, place.at(x, z), z)
  b.rotation.y = yaw
  b.userData.walk(1.5, 0.1)
  return b
}
function drop(place, v, { dt = 1 / 60, time = 9, yaw = 0, wobble = 0.3, each } = {}) {
  const b = person(place, 0, 0, yaw),
    shape = measure(b),
    rag = new Rag(shape, startPoints(b, shape), place)
  rag.throw(...v, wobble)
  for (let t = 0; t < time; t += dt) {
    rag.run(dt)
    each?.(rag)
  }
  return rag
}
const throws = [
  [0, 1, -5],
  [4, 1.5, 0],
  [0, 1, 4],
  [-3, 0.5, -3],
  [0.5, 0, 0],
  [8, 3, 8],
  [0, -14, 1],
]

test('bones keep their length, and nobody sinks into the ground', () => {
  for (const place of [flat, hill])
    for (const v of throws)
      for (const yaw of [0, 2]) {
        let worst = 0,
          low = 0
        drop(place, v, {
          yaw,
          each: r => {
            for (const [i, j, want, kind] of r.shape.sticks)
              if (!kind)
                worst = Math.max(
                  worst,
                  Math.abs(Math.hypot(...[0, 1, 2].map(k => r.p[i * 3 + k] - r.p[j * 3 + k])) - want),
                )
            for (let i = 0; i < 42; i += 3) low = Math.min(low, r.p[i + 1] - place.at(r.p[i], r.p[i + 2]))
          },
        })
        assert.ok(worst < 0.07, `a bone changed by ${worst.toFixed(3)} m after ${v}`)
        assert.ok(low >= -1e-9, `${low} m under the ground after ${v}`)
      }
})

test('a fall ends, lying down, and stays put', () => {
  for (const place of [flat, hill])
    for (const v of throws) {
      const r = drop(place, v)
      assert.ok(r.calm, `still moving after ${v}`)
      const head = r.p[1] - place.at(r.p[0], r.p[2])
      if (Math.hypot(v[0], v[2]) > 2) assert.ok(head < 0.75, `head is ${head.toFixed(2)} m up after ${v}`)
      const before = [...r.p]
      r.run(0.5)
      assert.deepEqual([...r.p], before)
    }
})

test('the fall is the same at any frame rate', () => {
  for (const v of throws) {
    const [a, b, c] = [30, 60, 120].map(f => drop(hill, v, { dt: 1 / f }).p)
    assert.deepEqual([...a], [...b])
    assert.deepEqual([...a], [...c])
  }
})

test('knees and elbows do not fold the wrong way', () => {
  for (const v of throws) {
    let worst = 0
    drop(flat, v, {
      each: r => {
        const f = r.facing(),
          dot = (i, j, k) =>
            (r.p[j * 3] - r.p[i * 3]) * f[k] +
            (r.p[j * 3 + 1] - r.p[i * 3 + 1]) * f[k + 1] +
            (r.p[j * 3 + 2] - r.p[i * 3 + 2]) * f[k + 2]
        // Only while the thigh hangs roughly down, where "backwards" is plain to say.
        for (const [h, k, e] of [
          [3, 9, 11],
          [4, 10, 12],
        ])
          if (-dot(h, k, 3) > 0.36) worst = Math.max(worst, dot(k, e, 6) - Math.max(0, dot(h, k, 6)))
      },
    })
    assert.ok(worst < 0.16, `a knee went ${worst.toFixed(2)} m backwards after ${v}`)
  }
})

test('the body follows the points', () => {
  const place = hill,
    b = person(place, 0, 0, 1),
    shape = measure(b),
    rag = new Rag(shape, startPoints(b, shape), place)
  rag.throw(3, 1, -3, 0.5)
  for (let i = 0; i < 500; i++) {
    rag.run(1 / 60)
    wear(b, rag, place.at)
    b.updateWorldMatrix(true, true)
    if (i % 20) continue
    const bones = b.userData.bones,
      v = new THREE.Vector3()
    for (const [bone, k] of [
      ['foreL', 5],
      ['foreR', 6],
      ['shinL', 9],
      ['shinR', 10],
    ]) {
      bones[bone].getWorldPosition(v)
      assert.ok(v.distanceTo(new THREE.Vector3(...rag.show.slice(k * 3, k * 3 + 3))) < 0.09, `${bone} is off at ${i}`)
    }
    bones.shinL.localToWorld(v.set(0, shape.rest[11].y - shape.rest[9].y, 0))
    assert.ok(v.distanceTo(new THREE.Vector3(...rag.show.slice(33, 36))) < 0.09, `foot is off at ${i}`)
  }
})

test('pushes from other people are cut down to size', () => {
  for (const n of [
    null,
    'x',
    [],
    [NaN, Infinity, NaN],
    ['a', {}, []],
    [1e9, -1e9, 1e9],
    [-4000, 4000, -5],
    [undefined, null],
  ]) {
    const { vx, vz, power } = cleanPush(n)
    assert.ok(
      [vx, vz, power].every(Number.isFinite) && Math.hypot(vx, vz) <= 5.51 && power >= 0 && power <= 1,
      JSON.stringify(n),
    )
  }
  assert.ok(
    Math.hypot(...Object.values(cleanPush([100, 0, 0])).slice(0, 2)) <= 1.21,
    'a weak push is slow whatever it claims',
  )
  const wild = drop(
    flat,
    [NaN, 0, 0].map(v => v || 0),
  )
  assert.ok(wild.p.every(Number.isFinite))
})

test('you push whoever is in front of you', () => {
  const me = { x: 0, z: 0, yaw: 0 },
    at = (x, z) => ({ x, z })
  const near = at(0.1, -1),
    far = at(0, -1.5),
    behind = at(0, 1),
    beside = at(1, -0.2),
    away = at(0, -2)
  assert.equal(pickTarget(me, [far, near, behind, beside, away]), near)
  assert.equal(pickTarget(me, [behind, beside, away]), null)
  assert.equal(pickTarget(me, [far]), null, 'further than your arms and a step')
  assert.equal(pickTarget({ ...me, yaw: Math.PI }, [near, behind]), behind)
  assert.equal(
    pickTarget({ ...me, yaw: -Math.PI / 2 }, [near, beside]),
    beside,
    'yaw turns left, so -90 degrees faces east',
  )
  assert.ok(pushPower(WALK) < 0.6 && pushPower(JOG) > 0.6 && pushPower(NaN) < 0.6 && pushPower(1e9) === 1)
})

test('a push reaches no further than it did before walking got quicker', () => {
  // How near someone has to be when you press the key, if you keep going: 2.3 m at a walk and 3.6 m at a run, until 2026-12-27.
  const from = speed => REACH + speed * SEEK
  assert.ok(from(WALK) > 1.8 && from(WALK) <= 2.33, `${from(WALK)} m at a walk`)
  assert.ok(from(RUN) > 3 && from(RUN) <= 3.62, `${from(RUN)} m at a run`)
  assert.ok(SEEK - CONTACT >= 0.05, 'time enough for a few tries, even at 30 frames a second')
})

test('the arms are out when a push lands, and they get most of the way there', () => {
  for (const look of [0, 1, 2, 3])
    for (const speed of [0, WALK]) {
      const p = makePerson(look),
        far = []
      for (let t = 0; t < 1; t += 1 / 60) p.userData.walk(speed, 1 / 60)
      p.userData.pose('push')
      for (let t = 0; t < 0.5; t += 1 / 60) {
        p.userData.walk(speed, 1 / 60)
        p.updateMatrixWorld(true)
        far.push(-p.userData.bones.handR.localToWorld(new THREE.Vector3(0, -0.07, 0)).z)
      }
      const most = Math.max(...far)
      assert.ok(most > 0.75 && most < 1, `palms ${most} m ahead`)
      assert.ok(far[Math.round(CONTACT * 60)] > most - 0.05, `${far[Math.round(CONTACT * 60)]} of ${most} m at contact`)
    }
})

test('a push tips someone the way it went, whichever way they face', () => {
  for (const yaw of [0, 1.2, Math.PI, -2]) {
    const p = makePerson(3)
    p.rotation.y = yaw
    lean(p, { vx: 0, vz: -2 }, 0.5)
    p.updateMatrixWorld(true)
    const top = p.localToWorld(new THREE.Vector3(0, 1.5, 0))
    assert.ok(top.z < -0.3 && Math.abs(top.x) < 0.05, `the top went to ${top.x}, ${top.z}`)
  }
})

test('nobody can be kept on the ground, and the switch stops everything', () => {
  const g = new Guard()
  assert.ok(g.open(0))
  g.up(10)
  assert.ok(!g.open(13.9))
  g.stumbled(11)
  assert.ok(!g.open(13.9))
  assert.ok(g.open(14.01))
  g.off = true
  assert.ok(!g.open(999))
})

/* ---------- The whole thing, on the real campus ---------- */
const land = new Land(unpack('ground'), unpack('far'), unpack('trees')),
  buildings = readBuildings(read('ubcv'), read('ubcv.world'), read('ubcv.scan')),
  walls = new Walls(buildings, land.trees)
function world(saved = {}) {
  const scene = new THREE.Scene(),
    body = makePerson(3),
    sent = []
  scene.add(body)
  const game = {
    me: {
      pos: new THREE.Vector3(-135, 0, -205),
      vx: 0,
      vz: 0,
      vy: 0,
      up: 0,
      yaw: 0,
      pitch: 0,
      speed: 0,
      act: '',
      third: false,
    },
    body,
    land,
    walls,
    buildings,
    state: { year: 2026, started: true },
    others: { people: new Map(), send: m => sent.push(m) },
    phone: false,
    calm: true,
    camera: new THREE.PerspectiveCamera(),
    store: {
      get: (k, d) => saved[k] ?? d,
      set: (k, v) => {
        saved[k] = v
      },
    },
    crowd: new Set(),
    busy: () => false,
    button() {},
    el: (t, p, ...kids) => Object.assign({ setAttribute() {}, blur() {}, append() {} }, p),
    $: () => null,
    toast() {},
    glide() {},
  }
  game.me.pos.y = land.at(-135, -205)
  const mod = make(game),
    run = (s, dt = 1 / 60) => {
      for (let t = 0; t < s; t += dt) {
        mod.move(dt, { f: 0, s: 0 })
        if (!body.userData.limp) {
          body.position.copy(game.me.pos)
          body.rotation.y = game.me.yaw
        }
        mod.camera(dt)
        mod.update(dt)
      }
    }
  const friend = (id, x, z) => {
    const b = makePerson(id),
      y = land.at(x, z)
    b.position.set(x, y, z)
    scene.add(b)
    const o = { body: b, to: { x, y, z, r: 0 }, act: '' }
    game.others.people.set(id, o)
    return o
  }
  return { game, mod, run, sent, saved, scene, friend }
}

test('you watch a fall from one side of you, even if the view changes meanwhile', () => {
  const { game, run } = world(),
    { me, camera } = game
  // Seen from behind because of a throw, with the front waiting to come back.
  me.third = true
  me.front = false
  me.gaze = me.yaw + Math.PI
  run(0.1)
  game.ragdoll(game.body, { vx: 0, vy: 1, vz: 2 })
  run(0.5)
  const way = new THREE.Vector3(),
    before = camera.getWorldDirection(new THREE.Vector3())
  me.front = true
  run(0.1)
  assert.ok(game.body.userData.limp)
  assert.ok(camera.getWorldDirection(way).dot(before) > 0.95, 'the camera spun round you')
})

test('a push from a friend puts you down once, then you are left alone for a while', () => {
  const { game, mod, run, sent, friend } = world(),
    { me, body } = game
  friend(5, me.pos.x, me.pos.z + 1)
  run(0.1)
  const shove = () => mod.hear(5, { k: 'push', n: [0, -99999, 99], to: 9 })
  shove()
  assert.ok(body.userData.limp)
  assert.equal(me.act, 'down')
  const from = me.pos.clone()
  let downs = 0,
    was = true,
    t = 0,
    longest = 0,
    spell = 0
  for (; t < 20; t += 0.1) {
    run(0.1)
    shove()
    const now = Boolean(body.userData.limp)
    if (now && !was) downs++
    was = now
    spell = now ? spell + 0.1 : 0
    longest = Math.max(longest, spell)
    game.others.people.get(5).to.x = me.pos.x
    game.others.people.get(5).to.z = me.pos.z + 1
  }
  assert.ok(longest < 9 && downs >= 1 && downs <= 3, `down ${downs} more times, up to ${longest.toFixed(1)} s`)
  assert.ok(me.pos.distanceTo(from) < 25)
  assert.ok(sent.some(m => m.k === 'steady'))
})

test('the switch, distance and strangers are all respected', () => {
  const off = world({ 'rewind-no-push': true })
  off.friend(5, off.game.me.pos.x, off.game.me.pos.z + 1)
  off.run(0.1)
  off.mod.hear(5, { k: 'push', n: [0, -5, 1], to: 9 })
  assert.ok(!off.game.body.userData.limp)
  assert.equal(off.sent.at(-1).k, 'steady')
  const { game, mod, friend, run } = world()
  friend(5, game.me.pos.x + 40, game.me.pos.z)
  run(0.1)
  mod.hear(5, { k: 'push', n: [0, -5, 1], to: 9 })
  mod.hear(77, { k: 'push', n: [0, -5, 1], to: 9 })
  mod.hear(5, { k: 'push', n: [0, -5, 1], to: 0 })
  mod.hear(5, { k: 'push', to: 9 })
  assert.ok(!game.body.userData.limp)
})

test('falling next to any building never leaves you inside it or in the sea', () => {
  const { game, run, scene } = world()
  const some = buildings.filter((b, i) => i % 13 === 0),
    spots = []
  for (const b of some) {
    const w = b.walls[0],
      x = (w.a.x + w.b.x) / 2 + w.nx * 0.8,
      z = (w.a.y + w.b.y) / 2 + w.nz * 0.8
    if (land.at(x, z) >= 1 && !walls.within(x, z, buildings, 2026)) spots.push([x, z, -w.nx, -w.nz])
  }
  let up = 0
  for (let i = 0; i < spots.length; i += 25) {
    const lot = spots.slice(i, i + 25)
    for (const [x, z, dx, dz] of lot) {
      const b = makePerson(1)
      b.position.set(x, land.at(x, z), z)
      scene.add(b)
      game.ragdoll(b, { vx: dx * 9, vy: 2, vz: dz * 9 }, (ex, ez) => {
        up++
        assert.ok(!buildings.some(o => o.year <= 2026 && inside(o, ex, ez)), `inside near ${x}, ${z}`)
        assert.ok(land.at(ex, ez) >= 1)
      })
    }
    run(16)
  }
  assert.equal(up, spots.length)
  assert.ok(up > 25, `only ${up}`)
})

test('forty falling at once all get up, and a light shove is only a stumble', () => {
  const { game, run, scene } = world(),
    done = new Set(),
    bodies = Array.from({ length: 40 }, (_, i) => {
      const b = makePerson(i)
      b.position.set(-135 + (i % 8) * 1.2, 0, -205 + (i >> 3) * 1.2)
      b.position.y = land.at(b.position.x, b.position.z)
      scene.add(b)
      return b
    })
  for (const b of bodies) game.ragdoll(b, { vx: 3, vy: 1, vz: 2 }, () => done.add(b))
  run(16)
  assert.equal(done.size, 40)
  assert.ok(bodies.every(b => b.userData.limp === false))
  let at = null
  assert.equal(
    takeShove(game, bodies[0], 1, 0, 0.3, {
      up: (x, z) => {
        at = [x, z]
      },
    }),
    'stumble',
  )
  const x = bodies[0].position.x
  assert.ok(bodies[0].userData.startled > 0, 'and looks surprised')
  run(1)
  assert.ok(at && bodies[0].position.x - x > 0.2 && bodies[0].position.x - x < 1.2 && !bodies[0].userData.limp)
  assert.equal(takeShove(game, bodies[0], 5, 0, 1), 'down')
})

// The guide of the first day at one of their stops, with you three metres off.
function guided(stop) {
  const { game, mod, scene } = world()
  Object.assign(game, { THREE, scene })
  game.me.pos.set(stop.x + 3, land.at(stop.x + 3, stop.z), stop.z)
  const student = makeStudent(game),
    frame = () => {
      student.update(1 / 60, stop, false)
      mod.update(1 / 60)
    }
  frame()
  frame()
  const [guide] = game.crowd
  return { guide, frame, body: guide.body }
}
test('a light push makes the guide lean and stumble a little way, with no jump, and then they walk back', () => {
  const { guide, frame, body } = guided(STOPS.e),
    { pos } = guide,
    from = { ...pos }
  let most = 0,
    tip = 0,
    far = 0
  guide.shove(0, 3.5, DOWN - 0.05)
  for (let t = 0; t < STUMBLE + 0.1; t += 1 / 60) {
    const was = { ...pos }
    frame()
    most = Math.max(most, Math.hypot(pos.x - was.x, pos.z - was.z))
    tip = Math.max(tip, Math.abs(body.rotation.x) + Math.abs(body.rotation.z))
    far = Math.max(far, Math.hypot(pos.x - from.x, pos.z - from.z))
  }
  assert.ok(most < 0.08, `${most} m in one frame`)
  assert.ok(tip > 0.2, `leans ${tip}`)
  assert.ok(far > 0.3 && far < 1.2, `${far} m`)
  assert.ok(!body.userData.limp)
  for (let t = 0; t < 3; t += 1 / 60) frame()
  assert.ok(Math.hypot(pos.x - from.x, pos.z - from.z) < 0.35)
})
test('on the bench a light push only startles the guide, and a hard one has them off it', () => {
  const { guide, frame, body } = guided(STOPS.bench),
    { x, z } = guide.pos
  assert.equal(body.userData.act, 'sit')
  guide.shove(3, 0, DOWN - 0.05)
  assert.ok(body.userData.startled > 0)
  for (let i = 0; i < 40; i++) {
    frame()
    assert.deepEqual([guide.pos.x, guide.pos.z], [x, z])
    assert.equal(body.userData.act, 'sit')
  }
  guide.shove(3, 0, DOWN)
  assert.ok(body.userData.limp)
})

test('a long drop knocks you over, a jump does not', () => {
  const { game, run } = world(),
    { me, body } = game,
    fall = h => {
      me.up = h
      me.pos.y = land.at(me.pos.x, me.pos.z) + h
      run(0.02)
      me.up = 0
      me.pos.y -= h
      run(0.02)
    }
  run(0.1)
  fall(0.8)
  assert.ok(!body.userData.limp)
  fall(6)
  assert.ok(body.userData.limp)
})

test('F pushes the student in front of you, harder when you run', () => {
  const { game, mod, run, scene } = world(),
    { me } = game,
    hits = []
  const add = (x, z) => {
    const b = makePerson(9)
    b.position.set(x, land.at(x, z), z)
    scene.add(b)
    const e = {
      body: b,
      name: 'Sam',
      get pos() {
        return b.position
      },
      shove(...a) {
        hits.push(a)
      },
    }
    game.crowd.add(e)
    return e
  }
  const sam = add(me.pos.x, me.pos.z - 1)
  add(me.pos.x, me.pos.z + 1)
  assert.equal(mod.key('KeyF'), true)
  assert.equal(me.act, 'push')
  mod.key('KeyF')
  run(CONTACT - 0.05)
  assert.equal(hits.length, 0, 'your arms are not out yet')
  run(0.1)
  assert.equal(hits.length, 1, 'one push at a time')
  me.vz = -RUN
  run(1 / 60)
  assert.ok(Math.abs(me.vz) < 1, 'and it holds you back')
  assert.ok(hits[0][1] < -1 && Math.abs(hits[0][0]) < 0.1 && hits[0][2] < 0.6)
  run(1)
  assert.equal(me.act, '')
  me.speed = RUN
  mod.key('KeyF')
  run(CONTACT + 0.05)
  assert.ok(hits[1][2] > 0.9 && hits[1][1] < hits[0][1])
  run(1)
  sam.body.userData.limp = true
  mod.key('KeyF')
  run(0.5)
  assert.equal(hits.length, 2, 'nobody pushes someone who is already down')
  assert.equal(mod.key('KeyX'), true)
  assert.ok(game.body.userData.limp)
})

test('your arms always go out with a push, or there is no push', () => {
  const { game, mod, run } = world(),
    { me, body } = game,
    hits = [],
    pos = { x: me.pos.x, y: me.pos.y, z: me.pos.z - 1 }
  game.crowd.add({ name: 'Sam', pos, shove: (...a) => hits.push(a) })
  for (const act of ['wave', 'dance', 'cheer', 'throw']) {
    hits.length = 0
    me.act = act
    assert.equal(mod.key('KeyF'), true)
    assert.equal(me.act, 'push', act)
    assert.equal(body.userData.act, 'push', act)
    run(1)
    assert.equal(hits.length, 1, act)
  }
  for (const act of ['bike', 'sit', 'lift', 'pair']) {
    me.act = act
    mod.key('KeyF')
    run(1)
    assert.equal(me.act, act)
    assert.equal(hits.length, 1, `${act} needs your hands`)
  }
})

test('someone who walks into your arms just after you put them out is pushed, and later is too late', () => {
  for (const [late, pushed] of [
    [CONTACT + 0.03, 1],
    [SEEK + 0.05, 0],
  ]) {
    const { game, mod, run } = world(),
      { me } = game,
      hits = [],
      pos = { x: me.pos.x, y: me.pos.y, z: me.pos.z - 2 }
    game.crowd.add({ name: 'Sam', pos, shove: (...a) => hits.push(a) })
    mod.key('KeyF')
    run(late)
    pos.z = me.pos.z - 1.2
    run(0.5)
    assert.equal(hits.length, pushed)
  }
})

test('landing a push slows you down, so you do not run through them', () => {
  const me = { pos: { x: 0, z: 0 }, vx: 0, vz: -RUN }
  assert.ok(Math.hypot(...held(me, { x: 0, z: -1.2 })) < 1)
  assert.ok(Math.abs(held(me, { x: 0, z: -0.8 })[1]) < 1e-9, 'no closer than an arm')
  assert.ok(held({ ...me, vz: 2 }, { x: 0, z: -0.5 })[1] > 0, 'but you can back off')
})
test('a phone in the hand does not change how long an arm is', () => {
  const plain = makePerson(7),
    texting = makePerson(7)
  texting.userData.pose('phone')
  texting.userData.walk(0, 0.1)
  const arms = body => {
    const { rest } = measure(body)
    return [rest[5].distanceTo(rest[7]), rest[6].distanceTo(rest[8])].map(m => m.toFixed(4))
  }
  assert.deepEqual(arms(texting), arms(plain))
})

test('nobody falls or pushes from the air, and taking off picks you up', () => {
  const { game, mod, run, scene } = world(),
    { me, body } = game,
    hits = [],
    b = makePerson(9)
  b.position.set(me.pos.x, me.pos.y, me.pos.z - 1)
  scene.add(b)
  game.crowd.add({ body: b, name: 'Sam', pos: b.position, shove: (...a) => hits.push(a) })
  run(0.1)
  b.position.y -= 12
  mod.key('KeyF')
  run(0.5)
  assert.equal(hits.length, 0, 'they are far below')
  mod.key('KeyX')
  run(0.3)
  assert.ok(body.userData.limp)
  game.cheat = { fly: true, speed: 1, jump: 1, time: 1 }
  run(0.1)
  assert.ok(!body.userData.limp)
  assert.equal(me.act, '')
  mod.key('KeyX')
  assert.ok(!body.userData.limp)
})
