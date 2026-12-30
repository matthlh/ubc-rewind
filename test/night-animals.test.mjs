import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { KEEP, quiet, room, WORKS } from '../public/walk/art/quiet.js'
import { vancouver } from '../public/walk/crowd/crowd-plan.js'
import { JOG, RUN, WALK } from '../public/walk/people/pace.js'
import nightAnimals from '../public/walk/play/night-animals.js'
import { allowed, CLEAR, FAR, isNight, KINDS, NightAnimals, SPAWN } from '../public/walk/play/night-animals-logic.js'

const seeded = n => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646
// A flat field far from every quiet place, with one square building on it.
const HERE = { x: 2000, z: 2000 },
  hall = (x, z) => Math.abs(x - HERE.x - 60) < 12 && Math.abs(z - HERE.z) < 12,
  field = (x, z) => !hall(x, z)
const make = (seed, open = field, most = 2) => new NightAnimals({ open, random: seeded(seed), most })
const you = (speed = 0, at = HERE) => ({ x: at.x, z: at.z, speed })
const out = n => n.pool.filter(a => a.out)
const run = (n, secs, people, { night = true, indoors = false, each } = {}) => {
  for (let t = 0; t < secs; t += 1 / 30) {
    n.step(1 / 30, night, indoors, typeof people === 'function' ? people(t) : people)
    each?.(t)
  }
}
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

test('it is night when day and night says so, and otherwise when the sun is well down on the game clock', () => {
  assert.equal(isNight({ daylight: { night: true } }, Date.UTC(2027, 5, 21, 20)), true)
  assert.equal(isNight({ daylight: { night: false } }, Date.UTC(2027, 0, 5, 9)), false)
  // No day and night feature. Vancouver is 8 hours behind UTC in winter and 7 in summer.
  const at = (month, day, hour, shift) => Date.UTC(2027, month - 1, day, hour + shift)
  assert.equal(isNight({}, at(1, 5, 12, 8)), false, 'noon in January')
  assert.equal(isNight({}, at(1, 5, 23, 8)), true, '11 pm in January')
  assert.equal(isNight({}, at(1, 5, 3, 8)), true, '3 am in January')
  assert.equal(isNight({}, at(6, 21, 12, 7)), false, 'noon in June')
  assert.equal(isNight({}, at(6, 21, 20, 7)), false, '8 pm in June is still light')
  assert.equal(isNight({}, at(6, 21, 23, 7)), true, '11 pm in June')
  assert.equal(isNight(undefined, at(1, 5, 12, 8)), false)
  // The game clock, moved ahead: real noon, but the clock says 11 pm.
  const noon = at(1, 5, 12, 8)
  assert.equal(isNight({ clock: { t: vancouver(noon) } }, noon), false)
  assert.equal(isNight({ clock: { t: vancouver(noon) + 11 * 60 } }, noon), true)
  // And day and night wins over the clock.
  assert.equal(isNight({ daylight: { night: false }, clock: { t: vancouver(noon) + 11 * 60 } }, noon), false)
  assert.equal(
    isNight({ daylight: { night: false, real: true }, clock: { t: vancouver(noon) + 11 * 60 } }, noon),
    false,
  )
})

test('with Real daylight off the screen is always day, and night is still the real one, as it is for the car lights', () => {
  // What daylight.js fills in while Real daylight is off.
  const lit = { phase: 'day', night: false, light: 1, real: false },
    at = (hour, shift = 8) => Date.UTC(2027, 0, 5, hour + shift)
  assert.equal(isNight({ daylight: lit }, at(23)), true, '11 pm in January')
  assert.equal(isNight({ daylight: lit }, at(3)), true, '3 am in January')
  assert.equal(isNight({ daylight: lit }, at(12)), false, 'noon in January')
  assert.equal(isNight({ daylight: lit }, Date.UTC(2027, 5, 21, 20 + 7)), false, '8 pm in June is still light')
  // The time bar moves it, as it moves the car lights.
  assert.equal(isNight({ daylight: lit, clock: { t: vancouver(at(12)) + 11 * 60 } }, at(12)), true)
  assert.equal(isNight({ daylight: lit, clock: { t: vancouver(at(23)) + 13 * 60 } }, at(23)), false)
})

test('nothing turns up by day, or while you are indoors', () => {
  for (let seed = 1; seed < 8; seed++) {
    const day = make(seed)
    run(day, 900, [you()], { night: false, each: () => assert.equal(day.count, 0) })
    const inside = make(seed)
    run(inside, 900, [you()], { indoors: true, each: () => assert.equal(inside.count, 0) })
    assert.equal(make(seed).step(0, true, false, [you()]), undefined, 'a stopped game does nothing')
  }
})

test('after dark one turns up near you, out of your way, on open ground, and never more than two', () => {
  const kinds = new Set()
  for (let seed = 1; seed < 30; seed++) {
    const n = make(seed)
    let first = null
    run(n, 400, [you()], {
      each: () => {
        assert.ok(n.count <= 2)
        assert.ok(out(n).filter(a => a.kind === 'coyote').length <= 1, 'two coyotes')
        for (const a of out(n)) {
          kinds.add(a.kind)
          assert.ok(field(a.x, a.z), 'in a building')
          assert.ok(apart(a, HERE) <= FAR + 1)
        }
        if (!first && n.count) {
          first = { ...out(n)[0] }
          assert.ok(apart(first, HERE) >= SPAWN.near - 0.01 && apart(first, HERE) <= SPAWN.far + 0.01)
        }
      },
    })
    assert.ok(first, `nothing turned up in 400 s of night with seed ${seed}`)
  }
  assert.deepEqual([...kinds].sort(), ['coyote', 'raccoon'])
})

test('with room for one, as on a phone, there is only ever one', () => {
  const n = make(5, field, 1)
  run(n, 900, [you()], { each: () => assert.ok(n.count <= 1) })
})

test('none turns up where there is no ground for it, or beside a second player', () => {
  const sea = make(3, () => false)
  run(sea, 600, [you()], { each: () => assert.equal(sea.count, 0) })
  const n = make(4)
  const friend = { x: HERE.x + 30, z: HERE.z, speed: 0 }
  for (let i = 0; i < 200; i++) {
    const a = n.arrive([you(), friend])
    if (!a) continue
    assert.ok(apart(a, friend) >= SPAWN.near - 0.01, 'turned up on top of a friend')
    a.out = false
  }
})

test('none turns up in a quiet place, or walks into one, however long it is about', () => {
  // Standing beside a work, then beside the widest quiet place, and then right at the edge of one.
  const [wx, wz] = WORKS[2]
  for (const at of [
    { x: wx + KEEP + 12, z: wz },
    { x: -516.8 + 103 + KEEP + 15, z: -437.2 },
    { x: wx, z: wz + KEEP + 1 },
  ])
    for (let seed = 1; seed < 10; seed++) {
      const n = make(seed, () => true)
      let seen = 0
      run(n, 500, [you(0, at)], {
        each: () => {
          for (const a of out(n)) {
            seen++
            assert.ok(!quiet(a.x, a.z), `in a quiet place at ${a.x}, ${a.z}`)
            assert.ok(room(a.x, a.z) > CLEAR - 0.01, `${room(a.x, a.z)} m from a quiet place`)
          }
        },
      })
      assert.ok(seen, 'none came at all, so this checked nothing')
    }
  // Inside one, nothing is allowed at all.
  assert.equal(allowed(wx, wz), false)
  assert.equal(allowed(wx + KEEP + CLEAR - 1, wz), false)
  const n = make(2, () => true)
  for (let i = 0; i < 300; i++) {
    const a = n.arrive([you(0, { x: wx, z: wz })])
    if (a) {
      assert.ok(room(a.x, a.z) > CLEAR)
      a.out = false
    }
  }
})

// Walks or runs after whichever animal is nearest, and checks every step it takes.
function follow(seed, kind, pace, secs = 60) {
  const n = make(seed),
    me = you(pace)
  const a = n.arrive([me], kind)
  assert.ok(a, 'no spot for it')
  a.seen = 1
  let closest = Infinity,
    left = false
  for (let t = 0; t < secs && a.out; t += 1 / 30) {
    const d = apart(a, me)
    if (d > 0.05) {
      me.x += (((a.x - me.x) / d) * pace) / 30
      me.z += (((a.z - me.z) / d) * pace) / 30
    }
    const before = { x: a.x, z: a.z },
      was = apart(before, me)
    n.step(1 / 30, true, false, [me])
    if (was < KINDS[kind].shy) assert.ok(apart(a, me) >= was - 1e-9, `${kind} came ${was - apart(a, me)} m nearer`)
    assert.ok(field(a.x, a.z), 'ran through a building')
    if (a.out) closest = Math.min(closest, apart(a, me))
    left ||= a.mode === 'leave' || !a.out
  }
  return { n, a, closest, left }
}

test('an animal never takes a step towards a player who is close, walking or running after it', () => {
  for (const kind of ['raccoon', 'coyote'])
    for (const pace of [WALK, JOG, RUN])
      for (let seed = 1; seed < 12; seed++) {
        const { a, left } = follow(seed, kind, pace)
        assert.ok(left, `${kind} stayed put with someone coming at it at ${pace} m/s`)
        assert.ok(!a.out, `${kind} was still about after a minute of being followed`)
      }
})

test('a coyote keeps its distance from a walker, and is gone before a runner reaches it', () => {
  for (let seed = 1; seed < 12; seed++) {
    assert.ok(follow(seed, 'coyote', WALK).closest > KINDS.coyote.bolt - 1, 'a walker got right up to it')
    assert.ok(follow(seed, 'coyote', RUN).closest > 4, 'a runner caught it')
  }
})

test('with two players close on either side it stays where it is, and goes from sight', () => {
  const n = make(7),
    a = n.arrive([you()], 'raccoon'),
    pair = [
      { x: a.x + 2, z: a.z, speed: 0 },
      { x: a.x - 2, z: a.z, speed: 0 },
      { x: a.x, z: a.z + 2, speed: 0 },
      { x: a.x, z: a.z - 2, speed: 0 },
    ]
  const { x, z } = a
  run(n, 6, pair, {
    each: () => {
      if (!a.out) return
      for (const p of pair) assert.ok(apart(a, p) >= 2 - 1e-9)
    },
  })
  assert.ok(!a.out)
  assert.ok(Math.hypot(a.x - x, a.z - z) < 2)
})

test('left alone it potters about and rests, then goes of its own accord', () => {
  for (const kind of ['raccoon', 'coyote'])
    for (let seed = 1; seed < 8; seed++) {
      const n = make(seed),
        a = n.arrive([you()], kind),
        modes = new Set()
      let moved = 0,
        last = { x: a.x, z: a.z },
        gone = 0
      run(n, 240, [you()], {
        each: t => {
          if (!a.out) return (gone ||= t)
          modes.add(a.mode)
          moved += apart(a, last)
          last = { x: a.x, z: a.z }
          assert.ok(a.seen >= 0 && a.seen <= 1)
        },
      })
      assert.ok(modes.has('rest') && modes.has('leave'), `${kind} only ever did ${[...modes]}`)
      assert.ok(moved > 3, `${kind} never went anywhere`)
      assert.ok(gone > 0, `${kind} never left`)
    }
})

test('when day comes, or you go far away, they leave', () => {
  for (let seed = 1; seed < 8; seed++) {
    const n = make(seed)
    n.arrive([you()], 'coyote')
    n.arrive([you()], 'raccoon')
    assert.equal(n.count, 2)
    run(n, 12, [you()], { night: false })
    assert.equal(n.count, 0, 'still about in daylight')
    run(n, 600, [you()], { night: false, each: () => assert.equal(n.count, 0) })
    const m = make(seed)
    m.arrive([you()], 'raccoon')
    m.step(1 / 30, true, false, [you(0, { x: HERE.x + SPAWN.far + FAR + 5, z: HERE.z })])
    assert.equal(m.count, 0)
  }
})

test('it fades in when it comes and out when it goes, and going indoors does not send it away', () => {
  const n = make(3),
    a = n.arrive([you()], 'raccoon')
  assert.equal(a.seen, 0)
  run(n, 2, [you()], { indoors: true })
  assert.ok(a.out)
  assert.equal(a.seen, 1)
  let least = 1
  run(n, 8, [you()], { night: false, each: () => a.out && (least = Math.min(least, a.seen)) })
  assert.ok(least < 0.2)
  assert.ok(!a.out)
})

// The drawing file, run with a made-up flat game. Nothing is drawn here: this only shows that the models can be built and
// that the right ones are switched on and off. How they look has to be checked in a browser.
test('the file that draws them builds both models, shows at most two, and hides them by day', t => {
  // Chance is fixed here, so the same animals turn up on every run, and this run brings both kinds. Left to real chance,
  // about one run in 160 saw only raccoons and failed. three.js draws on the same chance, so a change to the models or
  // the rules can turn this into an unlucky run: if it then fails with only one kind, pick another number.
  t.mock.method(Math, 'random', seeded(1))
  const scene = new THREE.Scene(),
    student = { pos: { x: 150, z: 365 } },
    game = {
      ...{ id: 'ubcv', scene, buildings: [], phone: false, crowd: new Set([student]) },
      me: { pos: { x: 132, z: 365 }, speed: 0 }, // on the lawn by the E, which is on the map
      state: { started: true, year: 2026 },
      land: { flat: true, at: () => 0 },
      walls: { near: () => [], within: () => false },
      others: { people: new Map([[1, { to: {}, body: { position: { x: 160, z: 365 } }, speed: 0 }]]) },
      indoors: () => null,
      daylight: { night: false },
    },
    mod = nightAnimals(game),
    shown = () => scene.children.filter(c => c.visible)
  assert.deepEqual(nightAnimals({ id: 'somewhere-else' }), {})
  for (let t = 0; t < 600; t += 1 / 30) mod.update(1 / 30)
  assert.equal(scene.children.length, 0, 'something was made by day')
  game.daylight.night = true
  const kinds = new Set()
  for (let t = 0; t < 1800; t += 1 / 30) {
    mod.update(1 / 30)
    assert.ok(shown().length <= 2)
    for (const c of shown()) {
      kinds.add(c.children[0].geometry.attributes.position.count)
      assert.ok(Math.hypot(c.position.x - student.pos.x, c.position.z - student.pos.z) > 2, 'on top of a student')
      for (const part of c.children) assert.ok(part.material.opacity >= 0 && part.material.opacity <= 1)
    }
  }
  assert.equal(kinds.size, 2, 'only one kind of animal was ever shown')
  for (const c of scene.children) {
    let triangles = 0
    for (const part of c.children) {
      triangles += part.geometry.attributes.position.count / 3
      for (const name of ['position', 'normal', 'color']) assert.ok(part.geometry.attributes[name], name)
    }
    assert.ok(triangles < 900, `${triangles} triangles in one animal`)
  }
  game.daylight.night = false
  for (let t = 0; t < 20; t += 1 / 30) mod.update(1 / 30)
  assert.equal(shown().length, 0, 'still there in daylight')
})
