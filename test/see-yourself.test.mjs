// V shows you yourself, from behind and then from the front. A phone has no V, so there it is a list in Settings.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Walls } from '../public/walk/buildings/campus.js'
import { layFloors } from '../public/walk/buildings/inside-logic.js'
import { RUN, WALK } from '../public/walk/people/pace.js'
import { bobStep, eyeBob, facing, gazeOf, makeView, wayRound } from '../public/walk/people/view-logic.js'
import { makeYou } from '../public/walk/people/you.js'
import { toWorld } from '../public/walk/play/volley-logic.js'
import { listen } from '../public/walk/screen/controls.js'
import { buildings as read, land as ground } from './helpers/campus.mjs'

function settingsOn(phone) {
  globalThis.addEventListener = () => {}
  globalThis.document = { addEventListener() {} }
  const me = { third: false },
    view = makeView(me, () => false),
    settings = []
  try {
    listen(
      {
        $: () => null,
        canvas: { addEventListener() {} },
        state: {},
        me,
        view,
        keys: new Set(),
        mods: [],
        phone,
        settings,
      },
      {},
    )
  } finally {
    delete globalThis.addEventListener
    delete globalThis.document
  }
  return { me, settings }
}

test('a phone can pick any of the three views from a list', () => {
  const { me, settings } = settingsOn(true)
  assert.deepEqual(
    settings.map(s => s.name),
    ['See yourself'],
  )
  const [list] = settings
  assert.equal(list.on(), 'first')
  const seen = {}
  for (const [name, text] of list.choices()) {
    list.set(name)
    assert.equal(list.on(), name)
    seen[text] = [me.third, me.front]
  }
  assert.deepEqual(seen, { Off: [false, false], 'From behind': [true, false], 'From the front': [true, true] })
})

test('a computer has V, so its Settings stay as they were', () => {
  assert.equal(settingsOn(false).settings.length, 0)
})

/* ---------- V ---------- */
test('V goes from your own eyes to behind you, to in front of you, and back', () => {
  const me = { third: false },
    view = makeView(me, () => false),
    seen = [view.now]
  for (let i = 0; i < 4; i++) {
    view.next()
    seen.push(view.now)
    assert.equal(me.third, view.now !== 'first')
    assert.equal(me.front, view.now === 'front')
  }
  assert.deepEqual(seen, ['first', 'behind', 'front', 'first', 'behind'])
})

test('after carrying something or a game you are back in the view you had', () => {
  for (const start of ['first', 'behind', 'front'])
    for (const presses of [0, 1, 2, 3]) {
      const me = { third: false }
      let held = false
      const view = makeView(me, () => held)
      view.set(start)
      // What carry.js and volley.js do: keep me.third, turn it on, and put it back.
      const before = me.third
      held = me.third = true
      view.settle()
      assert.equal(me.front, false, 'never from the front meanwhile')
      for (let i = 0; i < presses; i++) {
        view.next()
        assert.equal(me.front, false)
      }
      me.third = before
      held = false
      view.settle()
      assert.equal(view.now, start, `${start}, with V pressed ${presses} times`)
      assert.equal(me.front, start === 'front')
    }
})

test('while the front will not do, V still goes in and out of your own eyes', () => {
  const me = { third: false },
    view = makeView(me, () => true),
    seen = []
  for (let i = 0; i < 4; i++) {
    view.next()
    seen.push(me.third)
  }
  assert.deepEqual(seen, [true, false, true, false])
})

/* ---------- Where the camera goes ---------- */
const at = { x: 0, y: 1.5, z: 0 },
  open = { room: (dx, dz, most) => most, low: () => 0.3, high: () => Infinity, was: 0, ease: 1 }

test('with room it stands straight in front of you and looks back at you, wherever the mouse is', () => {
  let last = Infinity
  for (const pitch of [-1.35, -0.6, 0, 0.6, 1.35]) {
    const c = facing({ at, yaw: 0, pitch, ...open })
    assert.ok(c.z < -1 && Math.abs(c.x) < 1e-9, `you face -z, and it is at ${c.x}, ${c.z}`)
    assert.ok(c.y < last, 'mouse up: it goes down and looks up')
    last = c.y
    // The middle of the screen is on you.
    const d = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(c.pitch, c.yaw, 0, 'YXZ')),
      far = Math.hypot(c.x - at.x, c.y - at.y, c.z - at.z)
    assert.ok(Math.hypot(c.x + d.x * far, c.y + d.y * far - at.y, c.z + d.z * far) < 1e-6)
  }
})

test('nose to a wall it goes round to the side, stays there, and does not swing past your face', () => {
  // A wall across your way, this far off. The camera keeps 0.3 m from it.
  const wall = off => a => (Math.cos(a) > 0.01 ? Math.min(2.7, off / Math.cos(a) - 0.3) : 2.7)
  assert.equal(wayRound(wall(4), 0), 0)
  assert.ok(Math.abs(wayRound(wall(1.5), 0)) < 0.8)
  assert.ok(Math.abs(wayRound(wall(0.4), 0)) > 1.2)
  for (const was of [1.3, -1.3]) assert.equal(Math.sign(wayRound(wall(0.4), was)), Math.sign(was))
  // A room too small everywhere: wherever there is most of it.
  assert.ok(Math.abs(wayRound(a => 0.2 + Math.abs(a) / 10, 0)) > 2)
})

/* ---------- On the real campus ---------- */
const land = ground(),
  buildings = read()
layFloors(land, buildings)
const walls = new Walls(buildings, []),
  inn = buildings.find(b => b.id === 'VBL10163').indoors

function game(calm = false) {
  const camera = new THREE.PerspectiveCamera(66, 16 / 9, 0.2, 100),
    me = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, speed: 0, bob: 0, act: '', third: false },
    body = Object.assign(new THREE.Object3D(), { userData: { walk() {} } }),
    g = {
      ...{ me, body, camera, buildings, walls, land, calm, mods: [] },
      state: { year: 2026 },
      indoors: (x = me.pos.x, z = me.pos.z) => buildings.find(b => b.indoors?.open(x, z)) ?? null,
    }
  g.you = makeYou(g)
  g.view = g.you.view
  return g
}
let n = 5
const random = () => (n = (n * 16807) % 2147483647) / 2147483647
const head = me => new THREE.Vector3(me.pos.x, me.pos.y + 1.66, me.pos.z)

test('beside any wall outdoors the camera stays on your side of it and off the ground, and sees your face', () => {
  const g = game(),
    { me, camera } = g
  g.view.set('front')
  let close = 0
  for (const b of buildings.filter((b, i) => i % 7 === 0 && !b.indoors))
    for (const w of b.walls.filter((w, i) => i % 5 === 0 && w.len > 2)) {
      const off = 0.4 + random() * 2.5
      me.pos.set((w.a.x + w.b.x) / 2 + w.nx * off, 0, (w.a.y + w.b.y) / 2 + w.nz * off)
      walls.eject(me.pos, buildings, 2026)
      walls.step(me.pos, 0, 0, 0.38, buildings, 2026)
      me.pos.y = land.at(me.pos.x, me.pos.z)
      if (g.indoors()) continue
      // Turning on the spot, looking up and down.
      me.yaw = random() * 6.28
      for (let i = 0; i < 12; i++) {
        me.yaw += 0.15
        me.pitch = random() * 2.7 - 1.35
        g.you.frameCamera(1 / 60)
        const dx = camera.position.x - me.pos.x,
          dz = camera.position.z - me.pos.z,
          far = Math.hypot(dx, dz)
        assert.equal(walls.look(me.pos.x, me.pos.z, dx / far, dz / far, far + 0.15, 2026), null, `${b.id}: in a wall`)
        assert.ok(camera.position.y >= land.at(camera.position.x, camera.position.z) + 0.29, `${b.id}: in the ground`)
        if (camera.position.distanceTo(head(me)) < 0.6) close++
      }
    }
  assert.equal(close, 0, 'times it was in your face')
})

test('with reduced motion too, it goes round a wall smoothly instead of in steps', () => {
  const g = game(true),
    { me } = g,
    w = buildings.find(b => !b.indoors && b.walls.some(w => w.len > 20)).walls.find(w => w.len > 20)
  g.view.set('front')
  let jumps = 0,
    was = null
  for (let i = 0; i < 240; i++) {
    const off = 3 - i / 90
    me.pos.set((w.a.x + w.b.x) / 2 + w.nx * off, 0, (w.a.y + w.b.y) / 2 + w.nz * off)
    me.pos.y = land.at(me.pos.x, me.pos.z)
    me.yaw = Math.atan2(w.nx, w.nz) // nose first, straight at it
    g.you.frameCamera(1 / 60)
    if (was !== null && Math.abs(me.gaze - was) > 0.1) jumps++
    was = me.gaze
  }
  assert.ok(Math.abs(me.gaze - me.yaw - Math.PI) > 0.8, 'it never went round')
  assert.equal(jumps, 0)
})

test('indoors it stays in the room, under the ceiling', () => {
  const g = game(),
    { me, camera } = g
  g.view.set('front')
  let spots = 0
  for (let i = 0; i < 4000; i++) {
    const [x0, x1, z0, z1] = inn.box
    me.pos.set(x0 + (x1 - x0) * random(), 0, z0 + (z1 - z0) * random())
    if (!inn.open(me.pos.x, me.pos.z)) continue
    walls.step(me.pos, 0, 0, 0.38, buildings, 2026)
    if (!inn.open(me.pos.x, me.pos.z)) continue
    spots++
    me.pos.y = land.at(me.pos.x, me.pos.z)
    me.yaw = random() * 6.28
    me.pitch = random() * 2.7 - 1.35
    g.you.frameCamera(1 / 60)
    const { x, y, z } = camera.position,
      far = Math.hypot(x - me.pos.x, z - me.pos.z),
      way = [(x - me.pos.x) / far, (z - me.pos.z) / far]
    assert.ok(inn.sight(me.pos.x, me.pos.z, ...way, far + 0.15) >= far + 0.15, 'behind a wall of the room')
    assert.ok(y < inn.lid(x, z) && y > me.pos.y, 'between the floor and the ceiling')
    assert.ok(camera.position.distanceTo(head(me)) > 0.5, 'not in your face')
  }
  assert.ok(spots > 200, `${spots} spots`)
})

test('it goes down with you when you sit, lie down, do push-ups or pet the squirrel, and comes back up', () => {
  const g = game(),
    { me, camera } = g,
    // How high up on you the middle of the screen is, once the camera has settled.
    middle = act => {
      me.act = act
      for (let i = 0; i < 180; i++) g.you.frameCamera(1 / 60)
      const far = Math.hypot(camera.position.x - me.pos.x, camera.position.z - me.pos.z)
      return camera.position.y + Math.tan(camera.rotation.x) * far - me.pos.y
    }
  me.pos.set(150, land.at(150, 380), 380)
  g.view.set('front')
  const standing = middle('')
  assert.ok(standing > 1.3)
  assert.ok(middle('sit') < 1.1)
  assert.ok(middle('pet') < 0.9)
  assert.ok(middle('pushups') < 0.7)
  assert.ok(middle('lie') < 0.6)
  assert.ok(camera.position.y >= land.at(camera.position.x, camera.position.z) + 0.29)
  assert.ok(Math.abs(middle('dance') - standing) < 0.01)
})

test('gazeOf is the way the camera looks in every view, not the way you face', () => {
  const g = game(),
    { me, camera } = g,
    v = new THREE.Vector3()
  me.pos.set(150, land.at(150, 420), 420)
  me.yaw = 0.7
  for (const name of ['first', 'behind', 'front']) {
    g.view.set(name)
    g.you.frameCamera(1 / 60)
    camera.getWorldDirection(v)
    assert.ok(-Math.sin(gazeOf(me)) * v.x - Math.cos(gazeOf(me)) * v.z > 0.95, name)
  }
})

test('volleyball has its own view while you play, and the front comes back when you walk off', () => {
  const g = game(),
    { me } = g,
    put = (u, w) => {
      const [x, z] = toWorld(u, w)
      me.pos.set(x, land.at(x, z), z)
      g.you.frameCamera(1 / 60)
    }
  g.volley = { S: { phase: 'idle' }, folk: [] }
  g.view.set('front')
  put(-3, 0)
  assert.equal(me.front, true, 'nobody is playing')
  Object.assign(g.volley, { S: { phase: 'live' }, folk: [{ bot: true }, { me: true }] })
  put(-3, 0)
  assert.equal(me.front, false)
  // The map puts you across campus, and the court still has you down as playing.
  put(90, 40)
  assert.equal(me.front, true)
})

// Ten seconds of going along at one speed: how far the eyes moved at most, and how many times they came up.
function bobbing(speed, how = {}) {
  let walked = 0,
    most = 0,
    ups = 0,
    was = 0
  for (let i = 0; i < 600; i++) {
    walked += bobStep(speed, 1 / 60)
    const y = eyeBob({ walked, speed, seen: false, calm: false, ...how })
    most = Math.max(most, Math.abs(y))
    if (was <= 0 && y > 0) ups++
    was = y
  }
  return { most, ups }
}

test('your eyes bob less than a centimetre as you walk, and no quicker at a run', () => {
  const walk = bobbing(WALK),
    run = bobbing(RUN)
  assert.ok(walk.most > 0.004 && walk.most < 0.01, `${walk.most} m`)
  assert.ok(walk.ups / 10 < 2, `${walk.ups / 10} a second`)
  assert.equal(run.ups, walk.ups)
  assert.equal(run.most, walk.most)
  assert.ok(bobbing(WALK / 2).most < walk.most, 'a slow walk bobs less')
})

test('the camera does not bob while you stand still, see yourself, or ask for less motion', () => {
  assert.equal(bobbing(0).most, 0)
  assert.equal(bobbing(WALK, { seen: true }).most, 0)
  assert.equal(bobbing(RUN, { calm: true }).most, 0)
})

test('walking with your own eyes the real camera moves under two centimetres in all, and seeing yourself it holds still', () => {
  // How far the camera goes up and down over ten seconds on the spot, at this speed.
  const swing = (name, speed, calm) => {
    const g = game(calm),
      { me, camera } = g
    me.pos.set(0, land.at(0, 0), 0)
    g.view.set(name)
    me.speed = speed
    let low = Infinity,
      high = -Infinity
    for (let i = 0; i < 600; i++) {
      g.you.frameCamera(1 / 60)
      low = Math.min(low, camera.position.y)
      high = Math.max(high, camera.position.y)
    }
    return high - low
  }
  for (const speed of [WALK, RUN]) {
    const far = swing('first', speed)
    assert.ok(far > 0.008 && far < 0.02, `${far} m at ${speed} m/s`)
    for (const name of ['behind', 'front']) assert.ok(swing(name, speed) < 1e-9, name)
    assert.ok(swing('first', speed, true) < 1e-9, 'with less motion asked for')
  }
})
