import test from 'node:test'
import assert from 'node:assert/strict'
import { FULL, Ink, INKS, LASTS, long, MOST, pack, REFILL, refuse, unpack } from '../public/walk/play/marker-logic.js'
import { ITEMS } from '../public/walk/play/items-logic.js'
import { Props } from '../server/props.mjs'

test('a piece of line survives being sent as six numbers', () => {
  const spots = [
    [
      null,
      [
        { x: 130.12, y: 94.5, z: 370.4 },
        { x: 131.5, y: 94.5, z: 369.2 },
        { x: 129.6, y: 94.5, z: 371.9 },
      ],
    ],
    ...[0, 1, 2.5, -2.5, 3.14].map(w => {
      const p = (u, y) => ({ x: -400.25 + Math.cos(w) * u, y: 60 + y, z: 12.5 - Math.sin(w) * u })
      return [w, [p(0, 0), p(1.2, 0.8), p(-0.7, -1.4)]]
    }),
  ]
  for (const [wall, points] of spots)
    INKS.forEach((_, ink) => {
      const n = pack(ink, wall, points)
      assert.equal(n.length, 6)
      // rooms.js keeps three decimals of each.
      const got = unpack(n.map(v => Math.round(v * 1000) / 1000))
      assert.equal(got.ink, ink)
      assert.equal(got.wall === null, wall === null)
      points.forEach((p, i) => {
        const [x, y, z] = got.points[i]
        assert.ok(Math.hypot(x - p.x, y - p.y, z - p.z) < 0.01, `point ${i} on wall ${wall}`)
      })
    })
  for (const bad of [
    null,
    [],
    [1, 2, 3],
    [60, 0, 0, 0, 1, 1],
    [-1, 0, 0, 0, 1, 1],
    [7, 0, 0, 0, 1, 1],
    [9, 0, 0, 0, 1e6, 1],
    [NaN, 0, 0, 0, 1, 1],
  ])
    assert.equal(unpack(bad), null, String(bad))
})

test('a marker runs dry, and fills up again slowly', () => {
  const ink = new Ink(0)
  let drawn = 0
  while (ink.use(1, 0)) drawn++
  assert.equal(drawn, FULL)
  assert.ok(!ink.use(1, 1))
  assert.ok(ink.use(1, 1 / REFILL + 0.01))
  assert.equal(new Ink(0).have(1e6), FULL, 'and never holds more than it does new')
})

test('you can only draw near yourself', () => {
  const p = { x: 128, y: 95, z: 370 },
    piece = unpack(pack(0, null, [p, p, p]))
  assert.equal(refuse(piece, 130, 370), '')
  assert.equal(refuse(piece, 150, 370), 'far')
  assert.equal(refuse(null, 128, 370), 'broken')
})

// The server's side, with a clock of our own.
function drawing() {
  let now = 1000
  const props = new Props(() => now),
    i = ITEMS.findIndex(q => q[0] === 'marker'),
    me = { id: 1, x: ITEMS[i][1], z: ITEMS[i][2] },
    line = (metres = 2, ink = ITEMS[i][3], x = me.x, z = me.z) =>
      props.act(
        'ubcv',
        me,
        'draw',
        pack(ink, null, [
          { x, y: 95, z },
          { x: x + metres / 2, y: 95, z },
          { x: x + metres, y: 95, z },
        ]),
      )
  props.enter('ubcv', me)
  return { props, me, i, line, later: s => (now += s) }
}

test('the server passes on a drawing only from someone holding that marker', () => {
  const { props, me, i, line } = drawing()
  assert.ok(!line().pass, 'nothing in your hand')
  assert.ok(props.act('ubcv', me, 'grab', [i]).pass)
  assert.ok(line().pass)
  assert.ok(!line(2, (ITEMS[i][3] + 1) % INKS.length).pass, 'not in a colour you do not have')
  assert.ok(!line(2, ITEMS[i][3], me.x + 30).pass, 'not somewhere far away')
})

test('the server stops one person drawing too much, and refuses to draw by Indigenous works', () => {
  const { props, me, i, line, later } = drawing()
  props.act('ubcv', me, 'grab', [i])
  let drawn = 0
  for (let k = 0; k < 100; k++) if (line(2).pass) drawn += 2
  assert.ok(drawn <= FULL && drawn > FULL - 3, `${drawn} m`)
  later(60)
  assert.ok(line(2).pass)
  later(1000)
  Object.assign(me, { x: 100, z: 20 })
  assert.ok(!line().pass, 'beside a work')
})

test('someone new sees the drawings that are left, and old ones are gone', () => {
  const { props, me, i, line, later } = drawing()
  props.act('ubcv', me, 'grab', [i])
  line(1)
  later(100)
  line(1)
  later(LASTS - 50)
  const seen = props.enter('ubcv', { id: 2, x: 0, z: 0 }).find(m => m.k === 'lines')
  assert.equal(seen.n.length, 7, 'one of the two')
  assert.equal(seen.n[0], LASTS - 50)
  assert.ok(long(unpack(seen.n.slice(1))) > 0.9)
  later(LASTS)
  assert.ok(!props.enter('ubcv', { id: 3, x: 0, z: 0 }).some(m => m.k === 'lines'))
  assert.ok(!props.enter('ubco', { id: 4, x: 0, z: 0 }).length, 'and another group never hears of it')
  assert.ok(MOST > FULL)
})
