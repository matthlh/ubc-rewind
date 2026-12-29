// The one clock everyone in a server shares: where it comes from, who may set it, and when it jumps.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localTime, nextChange, vancouver } from '../public/walk/crowd/crowd-plan.js'
import { Clock, FURTHEST } from '../public/walk/crowd/clock-logic.js'
import { fair } from '../public/walk/online/fair.js'
import { keepLobby } from '../public/walk/online/keeper.js'
import { codeOf } from '../public/walk/online/codes.js'
import { serve, until } from './helpers/server.mjs'

const MIN = 60e3
// Wednesday in term, 2026-10-14, at an hour in Vancouver, as a computer's own clock has it.
const wed = (h, m = 0) => localTime(2026, 10, 14, h, m)
// What a server sends: the time in Vancouver, in ms.
const said = ms => Math.round(vancouver(ms) * MIN)
const START = Date.UTC(2026, 9, 14, 19, 0) // noon there
// A clock on a computer whose own time we can move. off: ms it is wrong by.
function start({ off = 0, may = () => true } = {}) {
  const real = { at: START },
    jumps = [],
    clock = new Clock({ now: () => real.at + off, may })
  clock.jumped.add(t => jumps.push(t))
  return {
    ...{ real, jumps, clock },
    run(ms, step = 50) {
      const seen = []
      for (let i = 0; i < ms; i += step) {
        real.at += step
        clock.tick()
        seen.push(clock.t)
      }
      return seen
    },
  }
}
const close = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-6, `${why ?? ''} ${a} is not ${b}`)

test('by itself it is the time in Vancouver, by this computer', () => {
  const { clock, run, jumps } = start()
  close(clock.t, wed(12))
  run(MIN)
  close(clock.t, wed(12, 1))
  assert.deepEqual([clock.day, clock.ahead, jumps.length], [3, 0, 0])
  close(clock.minutes, 721)
})

test('setting an hour keeps the day, runs on from there, and null comes back to now', () => {
  const { clock, run, jumps } = start()
  assert.equal(clock.set(20 * 60), true)
  close(clock.t, wed(20))
  close(clock.ahead, 480)
  run(MIN)
  close(clock.t, wed(20, 1))
  clock.set(6 * 60)
  close(clock.t, wed(6))
  clock.set(null)
  close(clock.t, wed(12, 1))
  assert.equal(clock.ahead, 0)
  assert.equal(jumps.length, 3)
  close(jumps[0], wed(20), 'it is told the new time')
  for (const bad of [NaN, Infinity, '600', undefined]) assert.equal(clock.set(bad), false)
  assert.equal(clock.ahead, 0)
})

test('the real time goes on by itself, whatever hour is set', () => {
  const { clock, run } = start()
  clock.set(20 * 60)
  close(clock.real, wed(12))
  run(MIN)
  close(clock.real, wed(12, 1))
  // So close to now that it is eased in, not jumped to.
  clock.set(12 * 60 + 1.3)
  close(clock.real, wed(12, 1))
  clock.joined({ now: said(START) + 2 * MIN, ahead: 90 })
  close(clock.real, vancouver(START) + 2)
})

test('the next class change is something you can set, also when it is on another day', () => {
  const { clock } = start()
  assert.equal(Math.floor(clock.next()), 12 * 60 + 50)
  clock.set(clock.next())
  assert.equal(Math.floor(clock.minutes), 12 * 60 + 50)
  assert.ok(clock.wave > 0, 'people are already coming out')
  clock.set(23 * 60)
  const { at } = nextChange(clock.t)
  assert.ok(at > wed(24))
  clock.set(clock.next())
  assert.equal(Math.floor(clock.t), at)
  // The slider moves the hour of the day you are on now, not of today.
  clock.set(9 * 60)
  close(clock.t, Math.floor(at / 1440) * 1440 + 540)
})

test('whoever may not set the time changes nothing', () => {
  let may = false
  const { clock, jumps } = start({ may: () => may })
  assert.equal(clock.mine, false)
  assert.equal(clock.set(600), false)
  assert.deepEqual([clock.ahead, jumps.length], [0, 0])
  may = true
  assert.equal(clock.mine, true)
})

test('two computers with wrong clocks agree once the server has told them its time', () => {
  const a = start({ off: 7 * MIN }),
    b = start({ off: -3 * MIN })
  for (const c of [a, b]) c.clock.joined({ now: said(c.real.at), ahead: 0 })
  close(a.clock.t, wed(12))
  close(b.clock.t, wed(12))
  assert.deepEqual([a.jumps.length, b.jumps.length], [1, 1])
})

test('a computer that has the hour in Vancouver wrong gets it from the server', () => {
  // Browsers go by lists of time zones of different ages, and BC stopped changing its clocks in 2026.
  const { clock, run, jumps, real } = start()
  clock.joined({ now: said(real.at) + 60 * MIN, ahead: 0 })
  close(clock.t, wed(13))
  run(5000)
  close(clock.t, wed(13) + 5 / 60)
  assert.equal(jumps.length, 1)
})

test('an older server says nothing, and this computer’s own clock is used', () => {
  const { clock, jumps } = start({ off: 7 * MIN })
  clock.joined({})
  close(clock.t, wed(12, 7))
  clock.follow({})
  assert.deepEqual([clock.ahead, jumps.length], [0, 0])
})

test('a small correction is eased in, never backwards, and nobody is told', () => {
  for (const off of [-20e3, -2e3, 2e3, 20e3]) {
    const { clock, run, jumps, real } = start({ off }),
      before = clock.t
    clock.joined({ now: said(real.at), ahead: 0 })
    close(clock.t, before, 'nothing moves at first')
    let last = before
    for (const t of run(Math.max(4000, off + 100))) {
      assert.ok(t > last - 1e-6 && t - last < 1 / 60, `${off}: ${(t - last) * 60} s in one step`)
      last = t
    }
    close(clock.t, vancouver(real.at), off)
    assert.equal(jumps.length, 0)
  }
})

test('of all the times the server says, the one that came fastest counts', () => {
  const { clock, run, real } = start()
  clock.joined({ now: said(real.at - 3000), ahead: 0 }) // read three seconds late, while campus was loading
  run(5000)
  clock.follow({ now: said(real.at - 40), ahead: 0 })
  run(5000)
  close(clock.t, vancouver(real.at - 40))
  clock.follow({ now: said(real.at - 900), ahead: 0 })
  run(5000)
  close(clock.t, vancouver(real.at - 40))
})

test('following a host jumps once, and hearing the same again does nothing', () => {
  const { clock, jumps, real } = start({ may: () => false })
  clock.joined({ now: said(real.at), ahead: 90 })
  close(clock.t, wed(13, 30))
  assert.equal(clock.follow({ now: said(real.at), ahead: 90 }), false)
  assert.equal(clock.follow({ now: said(real.at), ahead: 0 }), true)
  close(clock.t, wed(12))
  assert.equal(jumps.length, 2)
})

/* ---------- Between players ---------- */
const types = (p, t) => p.got.filter(m => m.t === t)

test('everyone hears the server’s time as they come in', async t => {
  const { player } = await serve(t),
    before = said(Date.now()),
    { now, ahead } = await (await player()).heard('room')
  assert.ok(now >= before && now <= said(Date.now()))
  assert.equal(ahead, undefined, 'a public server has no other time')
})

test('everyone in a private server hears the time its host set, also whoever comes later', async t => {
  const { player } = await serve(t),
    a = await player({ make: true }),
    { room, ahead } = await a.heard('room'),
    b = await player({ room }),
    out = await player()
  assert.equal(ahead, 0)
  await b.heard('room')
  await out.heard('room')
  out.send({ t: 'time', ahead: 30 })
  b.send({ t: 'time', ahead: 40 })
  for (const bad of ['50', null, NaN, FURTHEST + 1, [60]]) a.send({ t: 'time', ahead: bad })
  a.send({ t: 'time', ahead: -90.5 })
  await until(() => types(b, 'rules').at(-1)?.ahead === -90.5, 'the time')
  assert.ok(Math.abs(types(b, 'rules').at(-1).now - said(Date.now())) < 2000)
  const late = await player({ room })
  assert.equal((await late.heard('room')).ahead, -90.5)
  a.send({ t: 'time', ahead: 0 })
  await until(() => types(b, 'rules').at(-1).ahead === 0, 'the time to be now again')
  const heard = new Set([a, b, out].flatMap(p => types(p, 'rules').map(m => m.ahead)))
  assert.deepEqual([...heard].sort(), [-90.5, 0])
})

test('a server in a browser says its time too, and a friend’s browser lets only sensible ones through', async () => {
  const rooms = keepLobby({ campus: 'ubcv', code: await codeOf('k'.repeat(32)) }),
    enter = name => {
      const got = [],
        ws = { readyState: 1, bufferedAmount: 0, send: m => got.push(m), close() {}, terminate() {} },
        line = rooms.connect(ws, name)
      line.hear(JSON.stringify({ t: 'hi', campus: 'ubcv', name, look: 1, pass: name.repeat(24) }))
      return { got, line }
    },
    hear = fair(),
    a = enter('a'),
    b = enter('b'),
    last = t => b.got.map(m => hear(m)).findLast(m => m?.t === t)
  assert.ok(Math.abs(last('room').now - said(Date.now())) < 2000)
  a.line.hear(JSON.stringify({ t: 'time', ahead: 125 }))
  assert.equal(last('rules').ahead, 125)
  assert.ok(Math.abs(last('rules').now - said(Date.now())) < 2000)
  for (const bad of ['5', null, FURTHEST + 1, undefined]) {
    const m = hear(JSON.stringify({ t: 'rules', host: 1, ahead: bad, now: bad === null ? 'noon' : -5 }))
    assert.deepEqual([m.ahead, m.now], [0, 0], String(bad))
  }
  for (const p of [a, b]) p.line.gone()
})
