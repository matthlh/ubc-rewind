import test from 'node:test'
import assert from 'node:assert/strict'
import { Walls } from '../public/walk/buildings/campus.js'
import { Ways } from '../public/walk/play/carry-logic.js'
import { fair } from '../public/walk/online/fair.js'
import { room } from '../public/walk/art/quiet.js'
import { clear } from '../public/walk/play/spots.js'
import * as V from '../public/walk/play/volley-logic.js'
import { buildings, land as campus, read } from './helpers/campus.mjs'

const { Ball, COURT, fall, NET, R } = V
function fly(b, most = 5) {
  const heard = [],
    path = []
  for (let t = 0; t < most && !heard.includes('ground'); t += V.STEP) {
    b.step(what => heard.at(-1) !== what && heard.push(what))
    path.push([b.u, b.y, b.w])
  }
  return { heard, path, b }
}
const close = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? ''}: ${a} is not ${b}`)

test('it flies like a volleyball: the air takes speed off it, and topspin brings it down sooner', () => {
  const plain = fall(new Ball(-8, 2.5, 0, 18, 1, 0)),
    top = fall(new Ball(-8, 2.5, 0, 18, 1, 0, 1)),
    b = new Ball(-8, 2.5, 0, 18, 1, 0)
  close(plain.u + 8, 13.6, 1.2, 'metres it goes')
  assert.ok(top.u < plain.u - 2, `${top.u} with topspin, ${plain.u} without`)
  for (let i = 0; i < 60; i++) b.pull()
  close(b.vu, 15.4, 0.6, 'm/s left after half a second')
  // As fast as it ever falls: about 23 m/s.
  const drop = new Ball(0, 400, 20)
  for (let i = 0; i < 1500; i++) drop.pull()
  close(-drop.vy, 22.6, 1)
})

test('nothing goes through the net, however hard it is hit', () => {
  for (const v of [5, 12, 20, 30, 39])
    for (const y of v < 9 ? [2, 2.4] : [1.5, 1.8, 2.2, 2.4])
      for (const w of [-4.2, 0, 3])
        for (const s of [-1, 1]) {
          const { heard, path } = fly(new Ball(s * 1.3, y, w, -s * v, 0.5, 0), 1)
          assert.ok(heard.includes('net') || heard.includes('tape'), `${v} m/s at ${y}: ${heard}`)
          if (heard.includes('net')) assert.ok(path.at(-1)[0] * s > 0, `${v} m/s at ${y} came out the other side`)
        }
})

test('over it, under it, round it, and off the tape and the poles', () => {
  assert.deepEqual(fly(new Ball(-2, 3, 0, 10, 0.5, 0)).heard, ['ground'])
  assert.ok(fly(new Ball(-2, 1, 0, 10, 0.5, 0)).heard.includes('under'))
  assert.deepEqual(fly(new Ball(-1, 2, 5.4, 10, 1, 0)).heard, ['ground'])
  assert.ok(fly(new Ball(-1, 2, NET.pole, 12, 1, 0)).heard.includes('pole'))
  const ends = new Set()
  for (let y = 2.4; y < 2.6; y += 0.01) {
    const { heard, b } = fly(new Ball(-1.5, y, 0, 9, 0.8, 0))
    if (heard.includes('tape')) ends.add(V.sideOf(b.u))
  }
  assert.equal(ends.size, 2, 'off the tape it drops on either side')
})

test('it bounces low on grass and stops', () => {
  const b = new Ball(3, 3, 0, 2, 0, 0)
  let top = 0,
    down = 0
  for (let i = 0; i < 1500; i++) {
    b.step(w => w === 'ground' && down++)
    if (down === 1) top = Math.max(top, b.y)
  }
  assert.ok(top > 0.5 && top < 1.3, `${top}`)
  assert.ok(b.speed === 0 && b.down)
})

test('a lofted ball comes down where it was sent, as high as it was asked to go', () => {
  for (const [from, to, apex] of [
    [{ u: -6, y: 0.8, w: 1 }, { u: -1, w: -2, y: 2 }, 4.5],
    [{ u: -8.5, y: 2.3, w: 0 }, { u: 5, w: 3 }, 4],
    [{ u: 1, y: 2, w: 0 }, { u: 1.2, w: 2, y: 2.4 }, 5],
  ]) {
    const f = fall(V.loft(from, to, apex), to.y ?? R)
    close(f.u, to.u, 0.06)
    close(f.w, to.w, 0.06)
    close(f.top, apex, 0.06)
  }
})

test('a hit from above the tape goes down hard inside the court, and one from too low is a softer one that still goes over', () => {
  for (const u of [-0.6, -1.2, -2.2])
    for (const w of [-2, 0, 2]) {
      const v = V.play('spike', { u, y: 2.95, w }, [1, 0.1]),
        { heard, b } = fly(new Ball().put(v))
      assert.deepEqual(heard, ['ground'], `from ${u}`)
      assert.ok(V.inside(b.u, b.w) && b.u > 0, `${b.u}, ${b.w}`)
      if (u > -2) assert.ok(Math.hypot(v.vu, v.vy, v.vw) > 15, `${Math.hypot(v.vu, v.vy, v.vw)} m/s from ${u}`)
    }
  const low = fly(new Ball().put(V.play('spike', { u: -1.5, y: 2.3, w: 0 }, [1, 0])))
  assert.deepEqual(low.heard, ['ground'])
  assert.ok(low.b.u > 0)
})

test('a pass goes up near the net on your side, and goes over if you hold or it is the third touch', () => {
  for (const kind of ['bump', 'set'])
    for (const side of [-1, 1]) {
      const from = { u: side * 5, y: V.REACH[kind], w: 1 },
        own = fall(V.play(kind, from, [-side, 0]), 2),
        over = fly(new Ball().put(V.play(kind, from, [-side, 0], { held: true })))
      assert.ok(own.u * side > 0.8 && own.top > 4, `${kind}: ${own.u}`)
      assert.ok(own.over === null)
      assert.ok(over.b.u * side < -3 && V.inside(over.b.u, over.b.w))
      assert.ok(fall(V.play(kind, from, [-side, 0], { last: true })).u * side < 0)
    }
  // Even looking the wrong way, a last touch goes over.
  assert.ok(fall(V.play('bump', { u: -4, y: 0.8, w: 0 }, [-1, 0.2], { last: true })).u > 0)
})

test('half power is a good serve, too little is short and too much is long', () => {
  const at = (p, jump) => fly(new Ball().put(V.serve({ u: -8.4, y: jump ? 2.9 : 2.35, w: 1 }, [1, -0.05], p, jump))).b
  for (const jump of [false, true])
    for (const p of [0.42, 0.5, 0.58, 0.66]) {
      const b = at(p, jump)
      assert.ok(b.u > 0 && V.inside(b.u, b.w), `${p} ${jump}: ${b.u}`)
    }
  assert.ok(at(0.05).u < 0.3)
  assert.ok(at(0.95).u > COURT.long)
})

test('what a press means depends on where the ball is', () => {
  const high = new Ball(-3, 2.6, 0, 0, -3, 0)
  assert.equal(V.choose(high, 0), 'set')
  assert.equal(V.choose(new Ball(-3, 1.2, 0, 0, -4, 0), 0), 'bump')
  assert.equal(V.choose(new Ball(-3, 4.7, 0, 0, 0, 0), 0), 'bump', 'still a long way up')
  assert.equal(V.choose(new Ball(-3, 2.2, 0, -14, -3, 0), 0, true), 'bump', 'a hard one')
  assert.equal(V.choose(new Ball(-1, 3, 0, 0, -3, 0), 0.6), 'spike')
  assert.ok(V.quality(0.15) === 1 && V.quality(0) < 1 && V.quality(0.6) < 0.8 && V.quality(0.6) > 0.4)
})

test('a block sends it back, and only a ball that comes at the hands', () => {
  const b = { u: 0.5, w: 0, up: 0.6 },
    hit = (y, w, v = 18) => {
      const ball = new Ball(-0.4, y, w, v, -1, 0)
      for (let i = 0; i < 20; i++) {
        const was = { u: ball.u }
        ball.step()
        const out = V.blocked(ball, was, b)
        if (out) return out
      }
      return null
    }
  for (const v of [6, 18, 35]) assert.ok(hit(2.8, 0.1, v)?.vu < 0, `${v} m/s`)
  assert.equal(hit(2.8, 1.2), null, 'past them')
  assert.equal(hit(3.4, 0), null, 'over them')
  assert.equal(V.blocked(new Ball(0.1, 2.8, 0, -9, 0, 0), { u: 0.3 }, b), null, 'their own ball')
  assert.equal(V.blocked(new Ball(0.1, 2.8, 0, 9, 0, 0), { u: 0 }, { ...b, up: 0 }), null, 'on the ground')
})

test('touches: three a side, nobody twice in a row, and a block is free', () => {
  let r = V.touched(V.rally(), 0, 'a', 'serve')
  const go = (side, who, kind = 'bump') => (r = V.touched(r, side, who, kind)).why
  assert.equal(go(1, 'x'), 0)
  assert.equal(go(1, 'y', 'set'), 0)
  assert.equal(go(1, 'x', 'spike'), 0)
  assert.equal(go(0, 'a', 'block'), 0)
  assert.equal(go(0, 'a'), 0, 'you may play your own block')
  assert.equal(r.touches, 1)
  assert.equal(V.WHY[go(0, 'a')], 'Two in a row')
  r = { side: 0, touches: 3, last: 'a', kind: 'bump', netted: false }
  assert.equal(V.WHY[go(0, 'b')], 'Four touches')
})

test('in, out, on the line, and into the net', () => {
  const r = { side: 0, touches: 1, last: 'a', kind: 'bump', netted: false }
  assert.deepEqual(V.landed(r, 5, 1), { to: 0, why: 1 })
  assert.deepEqual(V.landed(r, 8.05, 1), { to: 0, why: 1 })
  assert.deepEqual(V.landed(r, 8.3, 1), { to: 1, why: 2 })
  assert.deepEqual(V.landed(r, 5, -4.2), { to: 1, why: 2 })
  assert.deepEqual(V.landed(r, -5, 0), { to: 1, why: 1 })
  assert.deepEqual(V.landed({ ...r, netted: true }, -0.3, 0), { to: 1, why: 3 })
  assert.ok(V.won([15, 13]) && !V.won([15, 14]) && V.won([17, 15]) && !V.won([14, 3]))
})

test('a state survives the trip in six numbers the server lets through, and nonsense does not', () => {
  for (let i = 0; i < 400; i++) {
    const r = (a, b) => a + Math.random() * (b - a),
      whole = n => Math.floor(Math.random() * n),
      m = {
        ball: new Ball(r(-14, 14), r(-0.3, 9), r(-9, 9), r(-22, 22), r(-22, 22), r(-15, 15), r(-1, 1)),
        ...{ phase: V.PHASES[whole(4)], kind: V.KINDS[whole(9)], who: whole(5), by: whole(10000), side: whole(2) },
        ...{ touches: whole(5), first: whole(2), counts: whole(2) === 1, why: whole(7), seq: whole(10000) },
        score: [whole(20), whole(20)],
      },
      n = JSON.parse(JSON.stringify(V.pack(m)))
    assert.ok(n.length === 6 && n.every(v => Number.isFinite(v) && Math.abs(v) < 5000))
    const back = V.unpack(n)
    for (const k of ['u', 'y', 'w', 'vu', 'vy', 'vw', 'spin']) close(back.ball[k], m.ball[k], 0.0051, k)
    delete back.ball
    delete m.ball
    assert.deepEqual(back, m)
  }
  for (const n of [
    [],
    [1, 2, 3],
    [0, 0, 0, 0, 0, NaN],
    [9e9, 0, 0, 0, 0, 0],
    Array(6).fill('1'),
    Array(6).fill(4998.9),
  ])
    assert.equal(V.unpack(n), null)
  const say = (k, n) => fair()(JSON.stringify({ t: 'do', id: 3, k, n })),
    good = V.pack({
      ...{ ball: new Ball(1, 2, 3), phase: 'live', kind: 'bump', who: 0, by: 3, side: 0, touches: 1, first: 0 },
      ...{ counts: true, why: 0, score: [2, 3], seq: 9 },
    })
  assert.ok(say('volley', good))
  assert.equal(say('volley', Array(6).fill(4000)), null)
  assert.equal(say('volley', good.slice(1)), null)
})

test('the newest touch wins, and two at once settle the same way for everyone', () => {
  assert.ok(V.newer(5, 9, 4, 1) && !V.newer(4, 9, 5, 1))
  assert.ok(V.newer(2, 9, 9998, 1), 'the count goes round')
  assert.ok(V.newer(5, 1, 5, 9) && !V.newer(5, 9, 5, 1))
})

test('a person is left what is near them, a bot takes the rest, and nobody goes twice', () => {
  const me = { id: 7, side: 0, u: -5, w: 2 },
    bot = { id: 'b1', side: 0, u: -5, w: -2, bot: true }
  assert.equal(V.taker([me, bot], 0, { u: -4, w: 0.3 }, null), me)
  assert.equal(V.taker([me, bot], 0, { u: -4, w: -2.4 }, null), bot)
  assert.equal(V.taker([me, bot], 0, { u: -4, w: 2 }, 7), bot)
  assert.equal(V.taker([me, bot], 1, { u: 4, w: 2 }, null), null)
})

test('bots can keep a rally going by themselves', () => {
  let over = 0
  const ball = new Ball().put(V.serve({ u: -8.4, y: 2.35, w: 0 }, [1, 0], 0.5))
  let r = V.touched(V.rally(), 0, 'a', 'serve')
  for (let i = 0; i < 40; i++) {
    const spot = fall(ball, 0.8),
      side = V.sideOf(spot.u),
      n = r.side === side && r.kind !== 'serve' ? r.touches : 0,
      c = V.chance(ball, side, n)
    assert.ok(c, `touch ${i}: nothing to do`)
    const kind = c.kind,
      go = V.play(kind, { u: c.u, y: c.y, w: c.w }, [-V.sign(side), Math.sin(i) * 0.3], { last: n === 2 })
    const f = fly(new Ball().put(go), 0.05)
    assert.ok(!f.heard.includes('net'))
    r = V.touched(r, side, `${side}${n % 2}`, kind)
    assert.equal(r.why, 0, `touch ${i}`)
    ball.put(go)
    if (n === 2) over++
  }
  assert.ok(over >= 12, `${over} times over the net`)
})

test('the court lies on open, level grass, and the E can still be carried past it', () => {
  const list = buildings(),
    land = campus(),
    walls = new Walls(list, land.trees),
    ways = new Ways(read('ubcv.paths')),
    heights = []
  for (let u = -COURT.long - 1; u <= COURT.long + 1; u += 1)
    for (let w = -COURT.wide - 1; w <= COURT.wide + 1; w += 1) {
      const [x, z] = V.toWorld(u, w)
      assert.ok(clear(x, z, 1, { buildings: list, walls }), `something stands at ${u}, ${w}`)
      assert.ok(ways.gap(x, z) > 0.9, `a path at ${u}, ${w}`)
      heights.push(land.at(x, z))
    }
  assert.ok(Math.max(...heights) - Math.min(...heights) < 0.35)
  assert.ok(room(COURT.x, COURT.z) > 30)
  const back = V.toCourt(...V.toWorld(3.2, -1.1))
  close(back.u, 3.2, 1e-9)
  close(back.w, -1.1, 1e-9)
})
