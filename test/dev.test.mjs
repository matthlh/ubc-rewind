import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { listen } from '../public/walk/screen/controls.js'
import { JUMP } from '../public/walk/people/pace.js'
import * as dev from '../public/walk/screen/dev.js'

// The real keyboard code and the real developer tools, on a page that is only pretended. press(code) is a key going down.
function play(t, search) {
  const kept = ['document', 'location', 'addEventListener'].map(k => [
      k,
      Object.getOwnPropertyDescriptor(globalThis, k),
    ]),
    fake = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true })
  t.after(() => kept.forEach(([k, was]) => (was ? Object.defineProperty(globalThis, k, was) : delete globalThis[k])))
  const heard = {},
    panels = [],
    used = [],
    node = () => ({ addEventListener() {}, setAttribute() {}, append() {}, focus() {} })
  const body = { ...node(), append: n => panels.push(n), classList: { contains: () => false } }
  fake('document', { ...node(), body })
  fake('location', { search })
  fake('addEventListener', (type, f) => (heard[type] = f))
  const game = {
    THREE: {},
    $: node,
    canvas: node(),
    el: (tag, props) => Object.assign(node(), props),
    camera: { fov: 60 },
    scene: { children: [{ isDirectionalLight: true, shadow: { intensity: 1 } }] },
    land: { at: () => 0 },
    walls: { eject() {} },
    buildings: [],
    crowd: new Set(),
    me: { pos: { x: 0, y: 0, z: 0 }, up: 0, vy: 0 },
    state: { started: true, year: 2026 },
    keys: new Set(),
    mods: [],
    cheat: {},
    busy: () => false,
    toast() {},
    keyName: k => k,
  }
  const mod = dev.default(game)
  game.mods.push(mod)
  listen(game, { KeyB: () => used.push('KeyB') })
  const press = code => heard.keydown({ code, key: code, target: body, preventDefault() {} })
  return { game, mod, panels, used, press }
}

test('without ?dev no key opens the developer tools or cheats', t => {
  for (const search of ['', '?fly&speed=5&clones=20', '?developer']) {
    const { game, mod, panels, used, press } = play(t, search)
    mod.update?.(0.02, 1000)
    press('Backquote')
    for (let c = 65; c <= 90; c++) press(`Key${String.fromCharCode(c)}`)
    assert.deepEqual(panels, [], search)
    assert.deepEqual(game.cheat, {}, search)
    assert.equal(game.crowd.size, 0, search)
    assert.deepEqual(used, ['KeyB'], 'B is still for suggestions')
    assert.ok(!mod.move?.(0.02, { f: 1, s: 0 }), 'you still walk')
  }
})
test('with ?dev it opens by itself, ` closes and opens it, and B flies', t => {
  const { game, mod, panels, used, press } = play(t, '?dev&speed=5')
  mod.update(0.02, 0)
  assert.equal(panels.length, 1)
  assert.equal(panels[0].hidden, false)
  assert.equal(game.cheat.speed, 5)
  press('Backquote')
  assert.equal(panels[0].hidden, true)
  press('Backquote')
  assert.equal(panels[0].hidden, false)
  press('KeyB')
  assert.equal(game.cheat.fly, true)
  assert.deepEqual(used, [])
})
test('everyone can jump, at the normal height without the developer tools', t => {
  const { game, press } = play(t, '')
  press('Space')
  assert.equal(game.me.vy, JUMP)
  // Volleyball's own jump button and the rest read the cheats too, and must manage when there are none.
  const dir = new URL('../public/walk/', import.meta.url)
  for (const f of readdirSync(dir, { recursive: true }).filter(n => n.endsWith('.js') && !n.endsWith('dev.js')))
    for (const [line] of readFileSync(new URL(f, dir), 'utf8').matchAll(/cheat\??\.(jump|speed|time)\b.*/g))
      assert.match(line, /^cheat\??\.\w+ \?\? 1\b/, f)
})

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
