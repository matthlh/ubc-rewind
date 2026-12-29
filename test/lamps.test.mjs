import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { CELL, lampGrid, NEAREST, REACH } from '../public/walk/ground/lamps-logic.js'
import { lampShare, layLamps, setLamps } from '../public/walk/ground/lamps.js'

const { lamps } = JSON.parse(readFileSync(new URL('../public/campuses/ubcv.street.json', import.meta.url)))
const real = lamps.map(([x, z], i) => [x, i % 7, z])
// What the shader does with the picture: the lamps listed for the square a point is in.
function listed({ data, wide, rows, x0, z0 }, x, z) {
  const i = Math.floor((x - x0) / CELL),
    j = Math.floor((z - z0) / CELL)
  if (i < 0 || j < 0 || i >= wide || j >= rows) return []
  const at = (j * wide + i) * 4,
    out = []
  for (let k = 0; k < NEAREST && data[at + k] >= 0; k++) {
    const from = (rows * wide + data[at + k]) * 4
    out.push([...data.slice(from, from + 3)])
  }
  return out
}

test('every spot on campus knows the lamps that light it', () => {
  const grid = lampGrid(real)
  let lit = 0
  for (const [lx, , lz] of real)
    for (let a = 0; a < 12; a++) {
      const x = lx + Math.cos(a) * a * 1.6,
        z = lz + Math.sin(a) * a * 1.6,
        far = p => Math.hypot(p[0] - x, p[2] - z),
        near = real.filter(p => far(p) < REACH).sort((p, q) => far(p) - far(q)),
        got = listed(grid, x, z)
      if (near.length > NEAREST || !near.length) continue
      lit++
      for (const p of near)
        assert.ok(
          got.some(q => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 0.01) || got.length === NEAREST,
          `${x}, ${z}`,
        )
      assert.ok(
        got.some(q => Math.hypot(q[0] - near[0][0], q[2] - near[0][2]) < 0.01),
        'the nearest is always there',
      )
    }
  assert.ok(lit > 1000, `${lit}`)
  assert.deepEqual(listed(grid, real[0][0] + 9000, 0), [], 'nothing off campus')
  assert.ok(grid.data.byteLength < 6e6, `${grid.data.byteLength} bytes`)
})

test('a campus with no lamps is fine', () => {
  const grid = lampGrid([])
  assert.deepEqual(listed(grid, 0, 0), [])
})

test('every lit material shares the same lamps, and by day they cost nothing', () => {
  layLamps(real)
  setLamps(1)
  assert.equal(lampShare(), 1)
  const { uniforms, fragmentShader } = THREE.ShaderLib.physical,
    one = THREE.UniformsUtils.clone(uniforms),
    two = THREE.UniformsUtils.clone(uniforms)
  for (const k of ['uLampMap', 'uLampBox', 'uLampHow']) {
    assert.ok(one[k].value, k)
    assert.equal(one[k].value, two[k].value, `${k} is copied`)
  }
  assert.equal(one.uBeamAt.value[0], two.uBeamAt.value[0])
  // The lines go in chunks that three puts in every lit material.
  for (const chunk of ['lights_pars_begin', 'lights_fragment_maps']) assert.ok(fragmentShader.includes(`<${chunk}>`))
  assert.match(THREE.ShaderChunk.lights_fragment_maps, /if \(uLampBox\.w > 0\.\)/)
  setLamps(0)
  assert.equal(one.uLampBox.value.w, 0)
})
