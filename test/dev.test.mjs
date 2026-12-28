import test from 'node:test'
import assert from 'node:assert/strict'
import * as dev from '../public/walk/screen/dev.js'

test('flying goes where you look, and up and down on their own', () => {
  const at = dev.flyStep({ x: 0, y: 10, z: 0 }, { yaw: 0, pitch: 0 }, { f: 1, s: 0, lift: 0 }, 10, 0.5)
  assert.ok(Math.abs(at.z + 5) < 1e-9 && Math.abs(at.y - 10) < 1e-9)
  assert.ok(dev.flyStep({ x: 0, y: 10, z: 0 }, { yaw: 0, pitch: 1 }, { f: 1, s: 0, lift: 0 }, 10, 0.5).y > 14)
  assert.equal(dev.flyStep({ x: 0, y: 10, z: 0 }, { yaw: 2, pitch: 0 }, { f: 0, s: 0, lift: -1 }, 10, 0.5).y, 5)
})
test('places are found by any words, and spots in either order', () => {
  const list = [
    { name: 'Walter C. Koerner Library', area: 5 },
    { name: 'Koerner Pavilion', area: 9 },
  ]
  assert.equal(dev.findPlaces(list, 'library koer')[0].name, 'Walter C. Koerner Library')
  assert.equal(dev.findPlaces(list, 'koerner')[0].name, 'Koerner Pavilion')
  assert.deepEqual(dev.findPlaces(list, ' '), [])
  assert.deepEqual(dev.readSpot('49.2606, -123.2460'), [-123.246, 49.2606])
  assert.deepEqual(dev.readSpot('http://x/#ubcv/@-123.246000,49.260600,1.2'), [-123.246, 49.2606])
  assert.equal(dev.readSpot('Koerner'), null)
})
