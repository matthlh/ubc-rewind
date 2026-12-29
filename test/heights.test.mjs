import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { styleFor } from '../public/walk/buildings/facade.js'
import { buildings, read } from './helpers/campus.mjs'

const { corrections } = JSON.parse(readFileSync(new URL('../campuses/sources.json', import.meta.url))).ubcv,
  list = buildings({ extras: read('ubcv.extras') }),
  byId = new Map(list.map(b => [b.id, b])),
  fixed = Object.entries(corrections).filter(([, fix]) => fix.roof === 'record')

test('a building the scan got wrong because of trees has a flat roof at the height in the record', () => {
  assert.ok(fixed.length)
  for (const [id, fix] of fixed) {
    const b = byId.get(id)
    assert.ok(fix.why)
    assert.ok(Math.abs(b.height - b.record) < 0.02, `${b.name} is ${b.height}, record ${b.record}`)
    if (fix.height) assert.equal(b.record, fix.height)
    assert.ok(b.parts.every(p => p.tilt < 0.001))
  }
})
test('the kitchen of Green College is as high as its 3 floors, not as the trees over it', () => {
  assert.ok(Math.abs(byId.get('VBL10434').height - 10.8) < 0.02)
})
test('Orchard Commons keeps its real height', () => {
  assert.ok(Math.abs(byId.get('VBL10013').height - 59.7) < 0.1)
})
test('no home has floors over 4 m', () => {
  for (const b of list) if (b.home) assert.ok(styleFor(b).floor <= 4, `${b.name}: ${styleFor(b).floor}`)
})
