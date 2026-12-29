import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CAMPUSES } from '../public/lib.js'
import { FIRST_YEAR, mayRewind, pastYear, thisYear, wayFrom, yearIn } from '../public/walk/online/rewind-logic.js'

test('the first year is when the oldest building opened', () => {
  const years = CAMPUSES.flatMap(({ id }) => {
    const file = new URL(`../public/campuses/${id}.json`, import.meta.url)
    return JSON.parse(readFileSync(file)).buildings.features.map(f => f.properties.year)
  })
  assert.equal(Math.min(...years.filter(Boolean)), FIRST_YEAR)
})
test('you may rewind by yourself or as a host, and nowhere else', () => {
  assert.ok(mayRewind(undefined), 'no way to play together')
  assert.ok(mayRewind({ id: 0, open: true }), 'in no lobby')
  assert.ok(mayRewind({ id: 5, hosting: true }))
  assert.ok(!mayRewind({ id: 5, hosting: false }))
})
test('a year is whole, and the year turns at midnight at UBC', () => {
  assert.deepEqual(
    [1950.6, 1, 3000].map(y => yearIn(y, 2026)),
    [1951, FIRST_YEAR, 2026],
  )
  // An hour apart from either side, as time zone lists differ on whether BC still changes its clocks.
  assert.equal(thisYear(Date.UTC(2027, 0, 1, 6, 59)), 2026)
  assert.equal(thisYear(Date.UTC(2027, 0, 1, 8, 1)), 2027)
})
test('R goes back, stops, and goes forward from the first year', () => {
  assert.equal(wayFrom(0, 2026), -1)
  assert.equal(wayFrom(-1, 1980), 0)
  assert.equal(wayFrom(0, 1980), -1)
  assert.equal(wayFrom(0, FIRST_YEAR), 1)
})
test('the year is only shown when it is not this one', () => {
  assert.equal(pastYear({ year: 2026, latest: 2026 }), 0)
  assert.equal(pastYear({ year: 1950.3, latest: 2026 }), 1950)
})
