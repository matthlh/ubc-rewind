// Many materials change three.js's own shaders by swapping a line for more lines. If three renames that line, .replace() does
// nothing and says nothing. So check that every line the game looks for is really there.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'

const walk = new URL('../public/walk/', import.meta.url),
  files = readdirSync(walk, { recursive: true }).filter(f => f.endsWith('.js')),
  read = f => readFileSync(new URL(f, walk), 'utf8'),
  { standard, basic, depth } = THREE.ShaderLib
// The first thing given to .replace( where that is a line of three's.
const targets = code => [...code.matchAll(/\.replace\(\s*(['"`])(#include <\w+>)\1/g)].map(m => m[2])
const has = (shader, line) => shader.vertexShader.includes(line) || shader.fragmentShader.includes(line)

test('every line of a three.js shader that the walk swaps is in one', () => {
  let count = 0
  for (const f of files)
    for (const line of targets(read(f))) {
      count++
      assert.ok(
        [standard, basic, depth].some(s => has(s, line)),
        `${f}: ${line}`,
      )
    }
  assert.ok(count > 40, `only ${count} found: is this test still looking for the right thing?`)
})

test('the ground, the trees and the weather find their lines in the very shader they change', () => {
  // land.js draws the ground and the sea as a standard material, and the mountains as a basic one.
  const land = read('ground/land.js')
  for (const line of targets(land)) assert.ok(has(line.includes('project_vertex') ? basic : standard, line), line)
  for (const line of targets(read('ground/trees.js'))) assert.ok(has(standard, line), line)
  for (const line of targets(read('ground/weather.js'))) assert.ok(basic.vertexShader.includes(line), line)
  // The far trees' shadow goes through the same changes, in the depth shader. The one line that has no normals has nothing to swap.
  for (const line of ['#include <common>', '#include <begin_vertex>'])
    assert.ok(depth.vertexShader.includes(line), line)
  for (const line of ['#include <common>', '#include <map_fragment>'])
    assert.ok(depth.fragmentShader.includes(line), line)
})

test('the far shadows still find the line of the lights that they change', () => {
  const [, line] = /lights_fragment_begin\.replace\(\s*'([^']+)'/.exec(read('engine/sunlight.js'))
  assert.ok(THREE.ShaderChunk.lights_fragment_begin.includes(line), line)
})

test('what the ground needs is worked out before it is used', () => {
  // The wet ground is worked out where the colour is, and used where the shine is.
  const f = standard.fragmentShader,
    order = [
      'map_fragment',
      'roughnessmap_fragment',
      'normal_fragment_maps',
      'lights_physical_fragment',
      'aomap_fragment',
    ]
  const at = order.map(n => f.indexOf(`#include <${n}>`))
  assert.ok(
    at.every((v, i) => v > 0 && (i === 0 || v > at[i - 1])),
    `${at}`,
  )
  const land = read('ground/land.js')
  assert.match(land, /uWet: wetGround/)
  assert.match(land, /uniform float uWet;/)
  assert.match(land, /if \(uWet > 0\.\)/, 'dry ground skips it')
  assert.match(land, /material\.color = skyLook\.tint\.value/, 'the mountains follow the daylight')
  const trees = read('ground/trees.js')
  assert.match(trees, /uGlow: leafGlow/)
  assert.match(trees, /uniform float uGlow;/)
  assert.match(trees, /\* uGlow \*/)
})
