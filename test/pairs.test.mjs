import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { hash } from '../public/walk/online/codes.js'
import { fair } from '../public/walk/online/fair.js'
import {
  beats,
  before,
  BUMP,
  DAP,
  fits,
  FIVE,
  hands,
  honest,
  KINDS,
  meeting,
  momentOf,
  outside,
  Pair,
  room,
  RPS,
  SAYS,
  seal,
  shoulder,
  stand,
  verdict,
  WINDOW,
} from '../public/walk/people/pairs-logic.js'
import { makePerson } from '../public/walk/people/people.js'

const STEP = 1 / 60
// Two real bodies, stood where the game would stand them and moved with the pose the game uses.
function duo(yaw, tallA, tallB) {
  const a = makePerson(3),
    b = makePerson(12),
    spot = { x: 40, z: -25, yaw },
    all = new THREE.Group()
  a.scale.setScalar(tallA)
  b.scale.setScalar(tallB)
  all.add(a, b)
  const set = (now, one, two) => {
      const r = room(now)
      ;[a, b].forEach((body, i) => {
        const s = stand(spot, 'ab'[i], r)
        body.position.set(s.x, 3, s.z)
        body.rotation.y = s.yaw
      })
      const mid = { x: spot.x, y: (shoulder(a) + shoulder(b)) / 2, z: spot.z }
      a.userData.pair = outside(hands(now, one, two), yaw, mid)
      b.userData.pair = outside(hands(now, two, one), yaw + Math.PI, mid)
      for (const body of [a, b]) {
        body.userData.pose('pair')
        body.userData.walk(0, STEP)
      }
    },
    play = (kind, stage, until, one = 0, two = 0) => {
      for (let t = 0; t < 0.8; t += STEP) set({ kind, stage: 'near', t }, one, two)
      for (let t = 0; t <= until + 1e-6; t += STEP) set({ kind, stage, t }, one, two)
      all.updateMatrixWorld(true)
    },
    bone = (body, name, x = 0, y = 0, z = 0) => body.userData.bones[name].localToWorld(new THREE.Vector3(x, y, z)),
    // The skin in the middle of the right palm, and the way it faces.
    palm = body => bone(body, 'handR', -0.019, -0.07, 0),
    facing = body => bone(body, 'handR', -1, 0, 0).sub(bone(body, 'handR')).normalize()
  return { a, b, play, bone, palm, facing }
}
const HEIGHTS = [
    [1, 1],
    [0.925, 1.055],
    [1.055, 0.925],
  ],
  TURNS = [0, 1.1, -2.7]

test('palms touch in a high five, whoever is taller and whichever way they face', () => {
  for (const yaw of TURNS)
    for (const [ta, tb] of HEIGHTS) {
      const { a, b, play, palm, facing } = duo(yaw, ta, tb)
      play(FIVE, 'act', momentOf(FIVE))
      assert.ok(palm(a).distanceTo(palm(b)) < 0.015, `${palm(a).distanceTo(palm(b))} m apart`)
      assert.ok(facing(a).dot(facing(b)) < -0.95, 'palm to palm')
      assert.ok(palm(a).y > Math.max(shoulder(a), shoulder(b)), 'up high')
    }
})
test('a high five winds up, springs back a little after the slap, and takes its time coming down', () => {
  const { a, b, play, palm } = duo(0.4, 0.955, 1.03),
    apart = t => (play(FIVE, 'act', t), palm(a).distanceTo(palm(b)))
  const start = apart(0),
    back = apart(0.08)
  assert.ok(back > start + 0.05, `${start} m, then ${back} m`)
  const after = apart(momentOf(FIVE) + 0.1)
  assert.ok(after > 0.05 && after < 0.11, `both spring back, ${after} m between them`)
  assert.ok(hands({ kind: FIVE, stage: 'act', t: 0.75 }, 0, 0).right.k > 0.05, 'still coming down')
})
test('a pulled hand is nowhere near the other one', () => {
  for (const [one, two] of [
    [1, 0],
    [0, 1],
    [1, 1],
  ]) {
    const { a, b, play, palm } = duo(0.4, 1, 0.95)
    let least = 9
    for (let t = 0.16; t < 0.6; t += 0.04) {
      play(FIVE, 'act', t, one, two)
      least = Math.min(least, palm(a).distanceTo(palm(b)))
    }
    assert.ok(least > 0.15, `${least} m apart`)
  }
})
test('a dap is a clasp, held all the way into a shoulder bump', () => {
  for (const yaw of TURNS)
    for (const [ta, tb] of HEIGHTS) {
      const { a, b, play, palm, facing, bone } = duo(yaw, ta, tb)
      for (const t of [momentOf(DAP), 0.45, 0.6, BUMP]) {
        play(DAP, 'act', t)
        // Each is a little further along its own fingers, so the hands cross.
        assert.ok(palm(a).distanceTo(palm(b)) < 0.07, `${palm(a).distanceTo(palm(b))} m apart at ${t} s`)
        const across = Math.abs(palm(a).sub(palm(b)).dot(facing(a)))
        assert.ok(across < 0.015, `${across} m between the palms at ${t} s`)
      }
      // Seen from above, since a tall shoulder meets a short one a little lower down.
      const shoulders = bone(a, 'armR').sub(bone(b, 'armR')).setY(0).length()
      assert.ok(shoulders > 0.08 && shoulders < 0.15, `shoulders ${shoulders} m apart`)
      const heads = bone(a, 'head', 0, 0.1).distanceTo(bone(b, 'head', 0, 0.1))
      assert.ok(heads > 0.3, `heads ${heads} m apart`)
    }
})
test('hands in rock paper scissors stay on their own side, and only show a sign on the third count', () => {
  const { a, b, play, palm } = duo(0.4, 0.95, 1.05)
  for (const one of [0, 1, 2]) {
    play(RPS, 'act', momentOf(RPS) + 0.3, one, 0)
    const apart = palm(a).distanceTo(palm(b))
    assert.ok(apart > 0.2 && apart < 0.6, `${apart}`)
  }
  for (const pick of [0, 1, 2]) {
    const before = hands({ kind: RPS, stage: 'act', t: 1.5 }, pick, 0)
    assert.deepEqual(before, hands({ kind: RPS, stage: 'act', t: 1.5 }, 0, 0), 'nothing to see early')
    assert.equal(hands({ kind: RPS, stage: 'act', t: 2.2 }, pick, 0).sign, pick)
  }
})
test('every pose is a real number from start to finish, and ends with the hands down', () => {
  const good = v => v === null || (typeof v === 'object' ? Object.values(v).every(good) : Number.isFinite(v))
  for (const kind of [FIVE, DAP, RPS])
    for (const mine of [0, 1, 2])
      for (const stage of ['near', 'ready', 'pick', 'act'])
        for (let t = 0; t < 5; t += 0.09) assert.ok(good(hands({ kind, stage, t }, mine, 1)), `${kind} ${stage} ${t}`)
  for (const kind of [FIVE, DAP, RPS]) assert.ok(hands({ kind, stage: 'act', t: 4.4 }, 0, 0).right.k < 0.01)
})
test('they meet halfway, face each other and have time to walk there', () => {
  const a = { x: 3, z: 1 },
    b = { x: 1, z: 2.5 }
  for (const kind of [FIVE, DAP, RPS]) {
    const { spot, near } = meeting(a, b, kind),
      [p, q] = ['a', 'b'].map(s => stand(spot, s, room({ kind })))
    assert.ok(Math.hypot(p.x - a.x, p.z - a.z) < Math.hypot(p.x - b.x, p.z - b.z), 'each keeps their own side')
    assert.ok(Math.abs(Math.cos(p.yaw - q.yaw) + 1) < 1e-9)
    assert.ok(near >= 0.5 && near <= 4)
  }
})
test('rock paper scissors keeps its slower walk up', () => {
  const near = apart => meeting({ x: 0, z: apart / 2 }, { x: 0, z: -apart / 2 }, RPS).near
  assert.equal(near(1.12), 0.7)
  assert.ok(Math.abs(near(3.8) - 1.24) < 0.01, `${near(3.8)} s`)
})

/* ---------- The order of things ---------- */
const run = (pair, seconds) => {
  for (let t = 0; t < seconds && !pair.over; t += STEP) pair.step(STEP)
}
test('a high five waits for both hands, and there is no pulling away after the window', () => {
  const p = new Pair(FIVE, {}, 0.8)
  run(p, 1)
  assert.equal(p.stage, 'ready')
  assert.ok(p.choose('a', 1))
  assert.equal(p.choose('a', 0), false, 'no changing your mind')
  run(p, WINDOW + 1)
  assert.equal(p.stage, 'ready', 'still waiting for the other')
  assert.ok(p.shut)
  p.choose('b', 0)
  run(p, 0.1)
  assert.equal(p.stage, 'act')
  run(p, 9)
  assert.equal(p.why, 'done')
})
test('a high five and a dap are over quickly, with time left to pull away', () => {
  // Two people already as close as they need to be.
  const long = kind => {
    const a = { x: 0, z: 0.42 },
      b = { x: 0, z: -0.42 },
      { spot, near } = meeting(a, b, kind),
      p = new Pair(kind, spot, near)
    p.choose('a', 0)
    p.choose('b', 0)
    let t = 0
    for (; !p.over; t += STEP) p.step(STEP)
    return t
  }
  assert.ok(Math.abs(long(FIVE) - 2.4) < 0.1, `a high five takes ${long(FIVE)} s`)
  assert.ok(Math.abs(long(DAP) - 2) < 0.1, `a dap takes ${long(DAP)} s`)
  assert.ok(WINDOW >= 0.8)
})
test('hands are back down before it ends, and nobody jumps when it does', () => {
  for (const kind of [FIVE, DAP])
    for (const [one, two] of [
      [0, 0],
      [0, 1],
      [1, 0],
    ]) {
      const p = new Pair(kind, {}, 0)
      let last
      p.to('act')
      while (!p.over) {
        last = hands(p, one, two)
        p.step(STEP)
      }
      assert.ok(last.right.k < 0.01, `kind ${kind}, ${one} ${two}: ${last.right.k}`)
      for (const bend of ['twist', 'lean', 'nod']) assert.ok(Math.abs(last[bend]) < 0.01, `${kind} ${bend}`)
    }
})
test('a hand that is already up stays up when someone comes to meet it', () => {
  for (const kind of [FIVE, DAP]) {
    const up = t => hands({ kind, stage: 'near', t }, 0, 0, { already: 1 }).right.k
    assert.ok(up(0) > 0.99 && up(0.2) > 0.99, `kind ${kind}`)
    assert.ok(hands({ kind, stage: 'near', t: 0 }, 0, 0).right.k < 0.01, 'and theirs still has to come up')
  }
  // Where the hand waits is where it would be if they were both in place.
  const yaw = 1.1,
    spot = { x: 4, z: 7, yaw },
    r = room({ kind: FIVE }),
    mid = before(stand(spot, 'a', r), 1.4, yaw, { kind: FIVE })
  assert.ok(Math.hypot(mid.x - spot.x, mid.z - spot.z) < 1e-9 && mid.y === 1.4)
})
test('when a high five is over the hand only comes down', () => {
  const { a, play, palm } = duo(0, 1, 1)
  play(FIVE, 'act', 0.45)
  let last = palm(a).y
  a.userData.pair = null
  for (let t = 0; t < 1; t += STEP) {
    a.userData.pose(t < 0.05 ? 'pair' : '')
    a.userData.walk(0, STEP)
    a.updateMatrixWorld(true)
    const y = palm(a).y
    assert.ok(y < last + 0.01 && y > last - 0.15, `from ${last} to ${y} at ${t}`)
    last = y
  }
  assert.ok(last < a.position.y + 1, 'and ends by your side')
})
test('nobody waits for ever', () => {
  for (const kind of [FIVE, RPS]) {
    const p = new Pair(kind, {}, 0.8)
    p.choose('a', 0)
    run(p, 60)
    assert.equal(p.why, 'slow')
  }
})
test('rock paper scissors is fair', () => {
  assert.deepEqual(
    [0, 1, 2].map(a => [0, 1, 2].map(b => beats(a, b))),
    [
      [0, -1, 1],
      [1, 0, -1],
      [-1, 1, 0],
    ],
  )
  assert.equal(verdict(0, 2), 'Rock beats scissors')
  assert.equal(verdict(0, 1), 'Paper beats rock')
  assert.equal(verdict(2, 2), 'Both scissors')
})
test('a sealed pick says nothing, and cannot be changed or passed off as someone else’s', async () => {
  const salt = [1, 2, 3, 4],
    lock = await seal(7, 1, salt, hash)
  assert.ok(fits('pair-lock', lock))
  assert.ok(await honest(lock, 7, 1, salt, hash))
  assert.equal(await honest(lock, 7, 2, salt, hash), false)
  assert.equal(await honest(lock, 7, 1, [1, 2, 3, 5], hash), false)
  assert.equal(await honest(lock, 8, 1, salt, hash), false)
  assert.notDeepEqual(await seal(7, 1, [9, 2, 3, 4], hash), lock, 'the same pick looks different every time')
})

/* ---------- Messages ---------- */
test('only sensible messages about pairs get through from a host', () => {
  const GOOD = {
    'pair-ask': [2],
    'pair-yes': [0],
    'pair-on': [1, 12.5, -80.25, -3.1, 1.2],
    'pair-lock': [0, 4095, 12, 7, 99],
    'pair-show': [2, 0, 4095, 12, 7],
    'pair-go': [1],
    'pair-off': [],
  }
  assert.deepEqual(Object.keys(GOOD), Object.keys(SAYS))
  const hear = fair(3),
    through = (k, n) => hear(JSON.stringify({ t: 'do', id: 1, k, n, to: 2 }))
  for (const [k, n] of Object.entries(GOOD)) {
    assert.deepEqual(through(k, n)?.n, n, k)
    assert.equal(through(k, [...n, 0]), null, `${k} with too many`)
    n.forEach((_, i) => {
      for (const bad of [-9999, 99999]) assert.equal(through(k, n.with(i, bad)), null, `${k} ${i} ${bad}`)
      if (k !== 'pair-on' || !i) assert.equal(through(k, n.with(i, 0.5)), null, `${k} ${i} is whole`)
    })
  }
  assert.equal(through('pair-nonsense', []), null)
  assert.ok(through('push', [1, 2, 3]), 'other messages are left alone')
  assert.equal(KINDS.length, 3)
})
