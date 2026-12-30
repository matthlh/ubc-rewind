import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { SHAPES } from '../public/walk/ground/street.js'

const sizeOf = part => new THREE.Box3().setFromBufferAttribute(part.attributes.position),
  whole = parts => parts.reduce((all, p) => all.union(sizeOf(p)), new THREE.Box3())
// Every triangle of a part, with the way it faces.
function faces(part) {
  const p = part.attributes.position,
    out = []
  for (let i = 0; i < p.count; i += 3) {
    const t = new THREE.Triangle(...[0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(p, i + k)))
    out.push({ plane: t.getPlane(new THREE.Plane()), box: new THREE.Box3().setFromPoints([t.a, t.b, t.c]) })
  }
  return out
}

test('benches are where people sit and where you bump into them: the seat 0.47 m up, no wider or deeper than before', () => {
  for (const name of ['bench', 'stool']) {
    const { min, max } = whole(SHAPES[name]())
    assert.ok(max.x <= 0.95 && min.x >= -0.95, name)
    assert.ok(max.z <= 0.231 && min.z >= -0.345, `${name}: ${min.z} to ${max.z}`)
    assert.ok(Math.abs(min.y) < 0.01, `${name} stands on the ground`)
  }
  // The planks are the wide parts, and the ones you sit on are the low ones.
  const seat = SHAPES.bench()
    .map(sizeOf)
    .filter(b => b.max.x - b.min.x > 1 && b.max.y < 0.5)
  assert.equal(seat.length, 5)
  for (const b of seat) assert.ok(Math.abs(b.max.y - 0.4725) < 1e-6)
  seat.sort((a, b) => a.min.z - b.min.z)
  for (let i = 1; i < seat.length; i++) {
    const gap = seat[i].min.z - seat[i - 1].max.z
    assert.ok(gap > 0.008 && gap < 0.03, `a small gap between planks: ${gap}`)
  }
})

test('no two parts of a bench have faces so close together that they flicker', () => {
  for (const name of ['bench', 'stool']) {
    const parts = SHAPES[name]().map(faces)
    for (let i = 0; i < parts.length; i++)
      for (let j = i + 1; j < parts.length; j++)
        for (const a of parts[i])
          for (const b of parts[j]) {
            const same = a.plane.normal.dot(b.plane.normal) > 0.999,
              apart = Math.abs(a.plane.constant - b.plane.constant)
            if (!same || apart > 0.004) continue
            const { x, y, z } = a.box.clone().intersect(b.box).getSize(new THREE.Vector3())
            const shared = [x, y, z].filter(v => v > 0.005).length
            assert.ok(shared < 2, `${name}: parts ${i} and ${j} are ${apart} apart`)
          }
  }
})
