import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { backFor, clearing, FROM, GLIDE, glide } from '../public/walk/screen/start-view-logic.js'

test('the E goes beside the card on a wide screen, and above it on a tall one', () => {
  const wide = clearing({ left: 60, right: 460, top: 200, bottom: 840 }, 1400, 900)
  assert.ok(wide.x > 0 && wide.x < 0.9 && wide.y === 0)
  // Halfway between the card and the edge of the screen.
  assert.ok(Math.abs(((wide.x + 1) / 2) * 1400 - (460 + 1400) / 2) < 1e-6)
  const tall = clearing({ left: 16, right: 359, top: 300, bottom: 796 }, 375, 812)
  assert.ok(tall.y > 0 && tall.x === 0)
})

test('nothing in the frame loop hides whether someone asked for less motion', () => {
  const tick = readFileSync(new URL('../public/walk/main.js', import.meta.url), 'utf8').split('function tick(')[1]
  assert.doesNotMatch(tick, /(const|let) calm\b/)
})

test('the less room there is, the further back it stands, up to a point', () => {
  assert.equal(backFor(1, 66), FROM.near)
  assert.ok(backFor(0.26, 78) > FROM.near && backFor(0.26, 78) < FROM.far)
  assert.equal(backFor(0, 78), FROM.far)
})

test('the move into your eyes starts at the picture, ends exactly at you, and turns the short way', () => {
  const from = { x: 0, y: 2, z: 8, pitch: 0.1, yaw: 6.2, roll: 0 },
    to = { x: 1, y: 4, z: 0, pitch: -0.1, yaw: 0.5, roll: 0 },
    start = glide(from, to, 0),
    end = glide(from, to, GLIDE)
  for (const k of ['x', 'y', 'z', 'pitch', 'yaw', 'roll']) assert.ok(Math.abs(start[k] - from[k]) < 1e-9, k)
  for (const k of ['x', 'y', 'z', 'pitch', 'roll']) assert.ok(Math.abs(end[k] - to[k]) < 1e-9, k)
  assert.ok(Math.abs(end.yaw - (0.5 + Math.PI * 2)) < 1e-9)
  assert.ok(GLIDE <= 1000)
})
