import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { makePerson } from '../public/walk/people/people.js'
import { armSwing, elbowBend, lift, lookingDown } from '../public/walk/people/down-logic.js'
import { RUN, WALK } from '../public/walk/people/pace.js'

test('looking down starts below the horizon and is all the way before straight down', () => {
  assert.equal(lookingDown(0), 0)
  assert.equal(lookingDown(0.6), 0)
  assert.equal(lookingDown(-0.4), 0)
  assert.ok(lookingDown(-0.6) > 0.3 && lookingDown(-0.6) < 0.7)
  assert.equal(lookingDown(-0.8), 1)
  assert.equal(lookingDown(-1.35), 1)
})

test('the body is lifted by what a step drops it, only while moving and looking down, and never pushed down', () => {
  assert.equal(lift({ still: 0.9, now: 0.7, moving: 1, calm: 1 }), 0.9 - 0.7)
  assert.equal(lift({ still: 0.9, now: 0.7, moving: 1, calm: 0 }), 0)
  assert.equal(lift({ still: 0.9, now: 0.7, moving: 0, calm: 1 }), 0)
  assert.equal(lift({ still: 0.9, now: 0.95, moving: 1, calm: 1 }), 0)
})

test('arms swing less and elbows stay nearly straight the further down you look', () => {
  assert.equal(armSwing(0), 1)
  assert.ok(armSwing(1) < 0.4 && armSwing(1) > 0)
  assert.equal(elbowBend(1.45, 0), 1.45)
  assert.ok(elbowBend(1.45, 1) < 0.4)
  assert.equal(elbowBend(0.17, 1), 0.17)
})

// A body walked on the spot for a few strides. Gives how far the neck and the hands move.
function walked(speed, calm) {
  const p = makePerson(7),
    v = new THREE.Vector3(),
    at = name => p.userData.bones[name].getWorldPosition(v).clone()
  p.userData.first = 1
  p.userData.hands = 0
  p.userData.calm = calm
  for (let i = 0; i < 90; i++) p.userData.walk(speed, 1 / 60)
  const neck = [],
    hand = []
  for (let i = 0; i < 120; i++) {
    p.userData.walk(speed, 1 / 60)
    p.updateMatrixWorld(true)
    neck.push(at('head').y)
    hand.push(at('handL'))
  }
  const range = list => Math.max(...list) - Math.min(...list)
  return {
    neck: range(neck),
    reach: Math.min(...hand.map(h => h.z)),
    top: Math.max(...hand.map(h => h.y)),
    mid: neck[0],
  }
}

test('looking down, your shoulders stay put under your eyes at a walk and a run', () => {
  for (const speed of [WALK, RUN]) {
    const before = walked(speed, 0),
      after = walked(speed, 1),
      stood = walked(0, 1)
    assert.ok(before.neck > 0.03, `the neck moved ${before.neck} m at ${speed} m/s without it`)
    assert.ok(after.neck < 0.02, `the neck still moves ${after.neck} m at ${speed} m/s`)
    assert.ok(Math.abs(after.mid - stood.mid) < 0.03, `neck at ${after.mid}, standing ${stood.mid}`)
  }
})

test('looking down, your hands stay low and close instead of swinging up in front of you', () => {
  for (const speed of [WALK, RUN]) {
    const before = walked(speed, 0),
      after = walked(speed, 1)
    assert.ok(after.top < before.top - 0.1, `hands reach ${after.top} m up, ${before.top} before`)
    assert.ok(after.reach > before.reach + 0.08, `hands reach ${-after.reach} m ahead, ${-before.reach} before`)
  }
})

test('someone else walking by is not changed', () => {
  const a = makePerson(7),
    b = makePerson(7)
  b.userData.calm = 0
  for (let i = 0; i < 100; i++) {
    a.userData.walk(RUN, 1 / 60)
    b.userData.walk(RUN, 1 / 60)
  }
  assert.equal(a.userData.calm, 0)
  assert.deepEqual(a.userData.bones.armL.rotation.toArray(), b.userData.bones.armL.rotation.toArray())
  assert.equal(a.userData.bones.all.position.y, 0)
})
