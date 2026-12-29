import test from 'node:test'
import assert from 'node:assert/strict'
import {
  below,
  LEVELS,
  levelOf,
  meaning,
  Pace,
  retry,
  steps,
  Struggle,
  suits,
  waits,
} from '../public/walk/engine/graphics-logic.js'
import { Sharpness } from '../public/walk/engine/sharpness.js'

// How many frames are drawn in ten seconds on a screen this fast, give or take what screens are off by.
function drawn(hz, fps) {
  const pace = new Pace()
  let n = 0
  for (let i = 0; i < hz * 10; i++) if (pace.draw(5000 + (i * 1000) / hz + Math.sin(i * 7) * 0.6, 1000 / fps)) n++
  return n / 10
}

test('no screen gets much more than 60 frames a second, and a 60 Hz one gets them all', () => {
  for (const hz of [59.94, 60, 60.1]) assert.ok(drawn(hz, 60) > 59.5, `${hz} Hz: ${drawn(hz, 60)}`)
  for (const hz of [75, 90, 100, 120, 144, 165, 240]) {
    const n = drawn(hz, 60)
    assert.ok(n > 54 && n < 62, `${hz} Hz: ${n}`)
  }
  for (const hz of [60, 90, 120, 144]) assert.ok(Math.abs(drawn(hz, 30) - 30) < 2, `${hz} Hz: ${drawn(hz, 30)}`)
})

test('a computer slower than the limit draws every frame it can', () => assert.equal(drawn(40, 60), 40))

test('a limit of 30 does not look like a slow computer', () => {
  const s = new Sharpness(1.25)
  for (let t = 0; t < 20000; t += 33.3) s.frame(33.3, t, 1000 / 30)
  assert.equal(s.ratio, 1.25)
  // Without being told about the limit it would.
  for (let t = 20000; t < 21500; t += 33.3) s.frame(33.3, t)
  assert.ok(s.ratio < 1.25)
})

test('a very slow computer draws fewer pixels, and one long frame changes nothing', () => {
  // Part of each frame's time goes with the number of pixels. 160, 200 and 310 ms at full sharpness.
  for (const pixels of [150, 190, 300]) {
    const s = new Sharpness(1)
    for (let t = 0; t < 30000;) {
      const ms = 10 + pixels * s.ratio ** 2
      s.frame(ms, (t += ms), 1000 / 30)
    }
    assert.equal(s.ratio, 0.7, `${pixels + 10} ms`)
  }
  for (const gap of [1000 / 60, 1000 / 30])
    for (const long of [160, 900, 60000]) {
      const s = new Sharpness(1)
      for (let i = 1; i < 600; i++) assert.equal(s.frame(i % 100 ? gap : long, i * gap, gap), false, `${long} ms`)
    }
})

test('picking another level starts from its own sharpness', () => {
  const s = new Sharpness(1.75)
  s.limit(1)
  assert.equal(s.ratio, 1)
  s.limit(1.25)
  assert.equal(s.ratio, 1.25)
})

test('the first guess fits the computer', () => {
  const on = (gpu, more) => suits({ gpu, memory: 8, cores: 8, ...more })
  assert.equal(on('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'low')
  assert.equal(on('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)'), 'low')
  assert.equal(on('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'high')
  assert.equal(on('ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)'), 'medium')
  assert.equal(on('Apple GPU', { memory: undefined }), 'medium')
  assert.equal(on('Apple GPU', { memory: 4 }), 'low')
  assert.equal(suits(), 'medium')
  assert.equal(suits({ phone: true, memory: 8, cores: 8 }), 'medium')
  assert.equal(suits({ phone: true, memory: 2 }), 'low')
})

test('graphics built into an AMD processor do not start on High, and AMD cards do', () => {
  // Written by hand in the shape browsers use. Not collected from real computers.
  const on = name => suits({ gpu: `ANGLE (AMD, ${name} Direct3D11 vs_5_0 ps_5_0, D3D11)`, memory: 8, cores: 8 })
  for (const name of ['AMD Radeon(TM) RX Vega 10 Graphics', 'Radeon RX Vega 11 Graphics', 'AMD Radeon(TM) Graphics'])
    assert.equal(on(name), 'medium', name)
  for (const name of [
    'AMD Radeon RX 6600',
    'AMD Radeon RX 580 Series',
    'AMD Radeon(TM) RX 6500M',
    'AMD Radeon RX 7900 XT',
  ])
    assert.equal(on(name), 'high', name)
})

test('the game knows when a lower level needs a reload to take full effect', () => {
  const at = (id, phone) => levelOf(id, phone)
  assert.equal(waits(at('low'), at('medium')), true)
  assert.equal(waits(at('low', true), at('medium', true)), true)
  assert.equal(waits(at('medium'), at('high')), false)
  assert.equal(waits(at('low'), at('low')), false)
})

test('one slow spell does not leave a computer on Low for good', () => {
  const day = 24 * 60 * 60 * 1000,
    now = 1e12
  assert.equal(retry('low', 'medium', { at: now - day / 2, times: 1 }, now), 'low')
  assert.equal(retry('low', 'medium', { at: now - day, times: 1 }, now), 'medium')
  assert.equal(retry('low', 'high', { at: now - day, times: 1 }, now), 'medium') // one step at a time
  assert.equal(retry('medium', 'medium', null, now), 'medium')
  assert.equal(retry('low', 'low', null, now), 'low')
  // Too much again: it waits longer.
  assert.equal(retry('low', 'medium', { at: now - day * 3, times: 3 }, now), 'low')
  assert.equal(retry('low', 'medium', { at: now - day * 4, times: 3 }, now), 'medium')
  // Dropped before this was written down, or a broken save.
  assert.equal(retry('low', 'medium', null, now), 'medium')
  assert.equal(retry('low', 'medium', { at: 'x', times: -4 }, now), 'medium')
})

test('only a computer that stays slow steps down', () => {
  const s = new Struggle(),
    run = (ms, seconds) => {
      for (let t = 0; t < seconds * 1000; t += ms) if (s.frame(ms, 1000 / 60)) return true
      return false
    }
  assert.equal(run(16.7, 120), false)
  assert.equal(run(40, 8), false, 'a slow patch')
  assert.equal(run(16.7, 20), false)
  assert.equal(run(40, 15), true)
  // So slow that every frame takes a third of a second.
  assert.equal(run(330, 15), true)
})

test('a computer has fewer students on the lower levels, and a phone always has 80', () => {
  assert.deepEqual(
    Object.keys(LEVELS).map(id => levelOf(id, false).crowd),
    [120, 200, 300],
  )
  for (const id of Object.keys(LEVELS)) assert.equal(levelOf(id, true).crowd, 80)
})

test('each level draws no more than the one above it', () => {
  const ids = Object.keys(LEVELS)
  assert.equal(below('low'), undefined)
  for (const phone of [false, true])
    for (const id of ids.slice(1)) {
      const a = levelOf(below(id), phone),
        b = levelOf(id, phone)
      for (const [x, y] of [
        [a.fps, b.fps],
        [a.sharp, b.sharp],
        [a.shadow.size, b.shadow.size],
        [a.shadow.reach, b.shadow.reach],
        [a.trees.room, b.trees.room],
        [a.trees.reach, b.trees.reach],
        [a.trees.full, b.trees.full],
        [a.crowd, b.crowd],
      ])
        assert.ok(x <= y, `${id}${phone ? ' on a phone' : ''}`)
      // The trees are planted with room for this many, and looked up in squares this wide.
      assert.ok(b.trees.room <= LEVELS.high.trees.room && b.trees.reach <= LEVELS.high.trees.reach)
    }
})

test('what a level means is said for each one, with its real limit', () => {
  for (const phone of [true, false]) {
    for (const id of Object.keys(LEVELS)) assert.match(meaning(id, phone), new RegExp(`Up to ${LEVELS[id].fps} frames`))
    assert.ok(meaning('auto', phone).length > 20)
  }
  // On a phone High draws no further than Medium, so it must not say so.
  assert.equal(levelOf('high', true).trees.full, levelOf('medium', true).trees.full)
  assert.doesNotMatch(meaning('high', true), /furthest/)
})

test('a slow computer plays at full speed down to 10 frames a second, and never in a bigger step than 0.05 s', () => {
  for (const fps of [60, 30, 20, 15, 10]) {
    const { times, dt } = steps(1000 / fps)
    assert.ok(Math.abs(times * dt - 1 / fps) < 1e-9, `${fps} frames a second`)
    assert.ok(dt <= 0.05 && times === (fps < 20 ? 2 : 1))
  }
  // Back from another tab.
  assert.ok(steps(60000).times * steps(60000).dt <= 0.1)
  assert.deepEqual(steps(0), { times: 1, dt: 0 })
})
