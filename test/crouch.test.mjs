import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { makePerson } from '../public/walk/people/people.js'
import make, { canCrouch, shown } from '../public/walk/people/crouch.js'

const settle = (p, speed = 0) => {
  for (let i = 0; i < 90; i++) p.userData.walk(speed, 1 / 60)
  p.updateMatrixWorld(true)
}

test('someone crouching is lower, with their feet still on the ground, and stands back up', () => {
  for (const speed of [0, 1.5]) {
    const p = makePerson(7),
      head = () => p.userData.bones.head.getWorldPosition(new THREE.Vector3()).y
    settle(p, speed)
    const tall = head()
    p.userData.pose('crouch')
    settle(p, speed)
    assert.ok(tall - head() > 0.4 && head() > 0.7, `head from ${tall} to ${head()}`)
    const { min } = new THREE.Box3().setFromObject(p, true)
    assert.ok(Math.abs(min.y) < 0.05, `soles at ${min.y}`)
    p.userData.pose('')
    settle(p, speed)
    assert.ok(Math.abs(head() - tall) < 0.05)
  }
})

test('you go down while the key is held, and not while riding, sitting, flying or in the air', () => {
  const me = { act: '', up: 0, on: 0 },
    game = { me, body: { userData: {} }, keys: new Set(['KeyC']), state: { started: true }, cheat: {} },
    mod = make(game),
    go = () => {
      for (let i = 0; i < 60; i++) mod.camera(1 / 60)
      return Math.round(me.low)
    }
  assert.equal(go(), 1)
  assert.equal(shown(me), 'crouch')
  me.act = 'wave'
  assert.equal(go(), 1)
  assert.equal(shown(me), 'wave')
  me.act = 'sit'
  assert.equal(go(), 0)
  me.act = ''
  game.ride = { kind: 'bike' }
  assert.equal(go(), 0)
  game.ride = null
  game.cheat.fly = true
  assert.equal(go(), 0)
  game.cheat.fly = false
  me.up = 1
  assert.equal(go(), 0)
  assert.equal(canCrouch({ act: '', up: 0.5, on: 0.5 }), true) // on a bench
  me.up = 0
  assert.equal(go(), 1)
  game.keys.clear()
  assert.equal(go(), 0)
  assert.equal(shown(me), '')
})
