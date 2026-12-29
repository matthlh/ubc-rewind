import test from 'node:test'
import assert from 'node:assert/strict'
import { Walls } from '../public/walk/buildings/campus.js'
import { Ways } from '../public/walk/play/carry-logic.js'
import { fair } from '../public/walk/online/fair.js'
import { mix } from '../public/walk/engine/maths.js'
import { room } from '../public/walk/art/quiet.js'
import { clear } from '../public/walk/play/spots.js'
import * as V from '../public/walk/play/volley-logic.js'
import * as T from '../public/walk/play/volley-team.js'
import { buildings, land as campus, read } from './helpers/campus.mjs'
import { dump, rally } from './helpers/rally.mjs'

const { Ball, COURT, fall, NET, RADIUS } = V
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
  assert.deepEqual(fly(new Ball(-1, 2, 5.9, 10, 1, 0)).heard, ['ground'])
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
    const f = fall(V.loft(from, to, apex), to.y ?? RADIUS)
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

test('half power is a good serve for a bot, too little is short and too much is long', () => {
  const at = p => fly(new Ball().put(V.serve({ u: -9.4, y: 2.35, w: 1 }, [1, -0.05], p))).b
  for (const p of [0.42, 0.5, 0.58, 0.66]) assert.ok(at(p).u > 0 && V.inside(at(p).u, at(p).w), `${p}: ${at(p).u}`)
  assert.ok(at(0.05).u < 0.3)
  assert.ok(at(0.95).u > COURT.long)
})

test('an easy serve always goes in, wherever you look', () => {
  for (const s of [-1, 1])
    for (const w of [-5.5, 0, 5.5])
      for (const face of [
        [1, 0],
        [1, 0.4],
        [1, -0.4],
        [0.1, 1],
        [-1, 0],
      ]) {
        const { heard, b } = fly(new Ball().put(V.easyServe({ u: s * 9.5, y: 2.35, w }, [face[0] * -s, face[1]])))
        assert.ok(b.u * -s > 3 && V.inside(b.u, b.w) && !heard.includes('net'), `${s} ${w} ${face}: ${b.u}, ${b.w}`)
      }
})

test('you toss it up in front of you with time to jump, and timing decides where the swing goes', () => {
  const up = V.lift({ u: -9.2, y: 1.7, w: 1 }, [2, 0]),
    down = fall(up, 2.9)
  close(down.u, -9.2 + V.LIFT.ahead, 0.1)
  assert.ok(down.t > 1.1 && down.t < 1.7, `${down.t}`)
  const at = (jump, q, sharp, i = 0) => {
      const any = k => (mix(i, k) / 2 ** 32) * 2 - 1,
        from = { u: -8.4, y: jump ? 2.95 : 2.4, w: 1 },
        go = V.swing(from, [1, -0.05], jump, { q, sharp, wild: i ? [any(1), any(2)] : [0, 0] }),
        { heard, b } = fly(new Ball().put(go))
      return { go, in: !heard.includes('net') && b.u > 0 && V.inside(b.u, b.w) }
    },
    lost = (q, sharp) => Array.from({ length: 80 }, (_, i) => at(true, q, sharp, i + 1)).filter(x => !x.in).length / 80
  for (const sharp of [false, true]) for (const jump of [false, true]) assert.ok(at(jump, 1, sharp).in, `${jump}`)
  const speed = v => Math.hypot(v.vu, v.vy, v.vw)
  assert.ok(speed(at(true, 1).go) > speed(at(false, 1).go) + 4, 'the jump makes it hard')
  assert.equal(lost(1, true), 0)
  assert.ok(lost(0.4, true) > 0.25, `${lost(0.4, true)}`)
  assert.ok(lost(0.55, false) < lost(0.4, true))
})

test('on the beach serves fit the smaller court, and the jump serve is slower', () => {
  const hard = () => V.swing({ u: 0.6 - COURT.long, y: 2.95, w: 1 }, [1, 0], true),
    speed = v => Math.hypot(v.vu, v.vy, v.vw),
    six = speed(hard())
  T.playGame(1)
  try {
    const go = hard(),
      from = { u: -COURT.long - 0.4, y: 2.35, w: 1 }
    assert.ok(speed(go) < six - 4)
    for (const x of [go, V.swing({ ...from, y: 2.4 }, [1, 0], false), V.easyServe(from, [1, 0])]) {
      const { b } = fly(new Ball().put(x))
      assert.ok(b.u > 3 && b.u < COURT.long - 0.8, `${b.u}`)
    }
  } finally {
    T.playGame(0)
  }
})

test('a tossed ball is only for whoever serves, and a serve only for the other side', () => {
  const up = V.touched(V.rally(), 0, 'a', 'lift'),
    away = V.touched(up, 0, 'a', 'serve')
  assert.deepEqual([up.why, away.why, away.touches], [0, 0, 0])
  assert.deepEqual([V.mayTouch(up, 0, 'a'), V.mayTouch(up, 0, 'b'), V.mayTouch(up, 1, 'x')], [true, false, false])
  assert.deepEqual([V.mayTouch(away, 0, 'a'), V.mayTouch(away, 0, 'b'), V.mayTouch(away, 1, 'x')], [false, false, true])
  const folk = T.lineup([], T.makeBots(), true),
    think = (rally, go) => T.think({ ball: new Ball().put(go), rally, seq: 3 }, folk, 0, () => 0.5)
  assert.equal(think(up, V.lift({ u: -9.2, y: 1.7, w: 1 }, [1, 0])), null, 'the others leave it')
  assert.equal(think(away, V.loft({ u: -9, y: 2.4, w: 1 }, { u: -4, w: 1 }, 4)), null, 'too short: it is lost')
  assert.equal(think(away, V.easyServe({ u: -9, y: 2.4, w: 1 }, [1, 0])).side, 1)
})

test('what a press means depends on where the ball is', () => {
  const high = new Ball(-3, 2.6, 0, 0, -3, 0)
  assert.equal(V.choose(high, 0), 'set')
  assert.equal(V.choose(new Ball(-3, 1.2, 0, 0, -4, 0), 0), 'bump')
  assert.equal(V.choose(new Ball(-3, 4.7, 0, 0, 0, 0), 0), 'bump', 'still a long way up')
  assert.equal(V.choose(new Ball(-3, 2.2, 0, -14, -3, 0), 0, true), 'bump', 'a hard one')
  assert.equal(V.choose(new Ball(-1, 3, 0, 0, -3, 0), 0.6), 'spike')
  assert.equal(V.choose(new Ball(-1, 3, 0, 0, -3, 0), 0.6, false, true), 'set', 'the second touch is a jump set')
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

test('a well timed block goes down, a badly timed one up on your own side, and off the side of the hands it can go out', () => {
  const hit = (up, off, b = 0) => {
    const at = { u: 0.55, w: b, up },
      ball = new Ball(-0.4, 2.42 + up - 0.25, b + off, 16, -1, 0)
    for (let i = 0; i < 20; i++) {
      const was = { u: ball.u }
      ball.step()
      const out = V.blocked(ball, was, at)
      if (!out) continue
      const after = new Ball().put(out)
      for (let k = 0; k < 20; k++) {
        const from = { u: after.u }
        after.step()
        assert.equal(V.blocked(after, from, at), null, `${out.how}: the same hands touch it once`)
      }
      return { how: out.how, ...fall(new Ball().put(out)) }
    }
  }
  const good = hit(0.75, 0.05),
    late = hit(0.35, 0.05),
    wide = hit(0.75, 0.38, 3.6)
  assert.ok(good.how === 'down' && good.u < 0 && good.t < 0.45, 'down on their side')
  assert.ok(late.how === 'up' && late.u > 0 && late.top > 3 && late.t > 1, 'up, with time to play it')
  assert.ok(wide.how === 'out' && !V.inside(wide.u, wide.w), `${wide.u}, ${wide.w}`)
  const r = V.touched({ side: 0, touches: 3, last: 'a', kind: 'spike', netted: false }, 1, 'b', 'block')
  assert.deepEqual(V.landed(r, wide.u, wide.w), { to: 0, why: 7 })
  assert.deepEqual(V.landed(r, -1, 0), { to: 1, why: 8 })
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
  assert.deepEqual(V.landed(r, 9.05, 1), { to: 0, why: 1 })
  assert.deepEqual(V.landed(r, 9.3, 1), { to: 1, why: 2 })
  assert.deepEqual(V.landed(r, 5, -4.7), { to: 1, why: 2 })
  assert.deepEqual(V.landed(r, -5, 0), { to: 1, why: 1 })
  assert.deepEqual(V.landed({ ...r, netted: true }, -0.3, 0), { to: 1, why: 3 })
  assert.ok(V.won([15, 13]) && !V.won([15, 14]) && V.won([17, 15]) && !V.won([14, 3]))
})

test('a state survives the trip in seven numbers the server lets through, and nonsense does not', () => {
  for (let i = 0; i < 400; i++) {
    const r = (a, b) => a + Math.random() * (b - a),
      whole = n => Math.floor(Math.random() * n),
      m = {
        ball: new Ball(r(-14, 14), r(-0.3, 9), r(-9, 9), r(-22, 22), r(-22, 22), r(-15, 15), r(-1, 1)),
        ...{
          phase: V.PHASES[whole(4)],
          kind: V.KINDS[whole(9)],
          who: whole(V.BOTS + 1),
          by: whole(10000),
          side: whole(2),
        },
        ...{ touches: whole(5), first: whole(2), counts: whole(2) === 1, why: whole(7), seq: whole(10000) },
        score: [whole(20), whole(20)],
        turns: [whole(7) - 1, whole(7) - 1],
      },
      n = JSON.parse(JSON.stringify(V.pack(m)))
    assert.ok(n.length === 7 && n.every(v => Number.isFinite(v) && Math.abs(v) < 5000))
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
      ...{ counts: true, why: 0, score: [2, 3], seq: 9, turns: [0, -1] },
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

test('the first ball goes to the setter, and the second to whoever is called, whichever way you look', () => {
  for (const side of [0, 1]) {
    const s = V.sign(side),
      from = { ...V.spot(side, V.SETTER.d, V.SETTER.l), y: V.REACH.set }
    for (const face of [
      [-s, 0],
      [s, 0],
      [0, 1],
      [0.3, -1],
    ]) {
      const pass = fall(V.play('bump', { ...V.spot(side, 6, 2), y: 0.8 }, face, { n: 0 }), 2.2)
      close(Math.abs(pass.u), V.SETTER.d, 0.1)
      close(V.left(side, pass.w), V.SETTER.l, 0.1)
      for (const set of V.SETS.slice(1)) {
        const f = fall(V.play('set', from, face, { n: 1, ...set }), 2.7),
          at = V.hitAt(side, set.zone, from, null, set.gap)
        close(f.u, at.u, 0.1, set.name)
        close(f.w, at.w, 0.1, set.name)
      }
    }
    // Where they go, as the team sees it: 31 is further in front of the setter than 51, and 61 is behind them.
    const l = name => V.left(side, V.hitAt(side, 'middle', from, null, V.SETS.find(x => x?.name === name).gap).w)
    assert.ok(l('31') > l('51') && l('51') > V.SETTER.l && V.SETTER.l > l('61'))
    assert.ok(Math.abs(V.hitAt(side, 'pipe', from).u) > COURT.front, 'the pipe is behind the 3 m line')
  }
})

test('a key calls a set, and the same key again the next one it has', () => {
  const press = (now, ...keys) => V.SETS[keys.reduce(V.nextSet, now)].name
  assert.equal(press(0, 0), 'Left')
  assert.equal(press(0, 0, 0), 'High left')
  assert.equal(press(0, 0, 0, 0), 'Left')
  assert.deepEqual([press(1, 1), press(1, 1, 1), press(1, 1, 1, 1)], ['51', '31', '61'])
  assert.equal(press(4, 3), 'Pipe')
  assert.equal(V.SETS[V.setFor('right')].name, 'Right')
  assert.ok(V.setFor(undefined) > 0)
})

test('Advanced asks for better timing, and a bad hit can miss', () => {
  for (const lead of [0.05, 0.15]) assert.ok(V.quality(lead, 0, 0, 0, true) === 1 && V.quality(lead) === 1)
  assert.ok(V.quality(0.3) === 1 && V.quality(0.3, 0, 0, 0, true) < 0.8)
  assert.ok(V.quality(0.5, 0, 0, 0, true) < V.quality(0.5) - 0.2)
  assert.deepEqual([V.timing(0.01), V.timing(0.2), V.timing(0.6), V.timing(0.35, true)], ['Late', '', 'Early', 'Early'])
  const lost = (q, sharp) => {
    let n = 0
    for (let i = 0; i < 60; i++) {
      const any = k => (mix(i, k) / 2 ** 32) * 2 - 1,
        o = { q, sharp, n: 2, last: true, pitch: -0.2, wild: [any(1), any(2)] },
        { heard, b } = fly(new Ball().put(V.play('spike', { u: -1, y: 2.9, w: 1 }, [1, 0.1], o)))
      if (heard.includes('net') || b.u < 0 || !V.inside(b.u, b.w)) n++
    }
    return n / 60
  }
  assert.equal(lost(1, true), 0)
  assert.ok(lost(0.35, true) > 0.2, `${lost(0.35, true)}`)
  assert.ok(lost(0.5, false) < 0.1, `${lost(0.5, false)}`)
})

test('a quick set gives the least time and a high one the most, and from far off the net there is no quick one', () => {
  const near = { u: -1.3, y: 2.05, w: 0.9 },
    time = (tempo, from = near) => fall(V.play('set', from, [1, 0], { n: 1, tempo }), 2.85).t
  for (const t of [1, 2, 3]) close(time(t), V.TEMPO[t].takes, 0.12, V.TEMPO[t].name)
  close(time(1, { ...near, u: -5 }), time(2, { ...near, u: -5 }), 0.05)
  assert.ok(fall(V.play('bump', { ...near, y: 0.8 }, [1, 0], { n: 1, tempo: 1 }), 2.85).t > 1.4, 'off the arms')
})

test('a jump set gives the hitter as much time, and a dump drops just over the net while there is time to get there', () => {
  for (const y of [2.05, 2.4, 2.8]) {
    const from = { ...V.spot(0, 1.3, -0.9), y },
      quick = fall(new Ball().put(V.play('set', from, [1, 0], { n: 1, tempo: 1, zone: 'middle', gap: 0.9 })), 2.85)
    assert.ok(quick.t > 0.45, `set at ${y}: ${quick.t} s`)
    for (const d of [0.3, 1.3, 3]) {
      const down = fall(new Ball().put(V.play('tip', { ...from, u: -d }, [1, 0.3], { n: 1, dump: true })))
      close(down.u, 2.6, 0.2, 'how far past the net')
      assert.ok(down.over > NET.top + RADIUS && down.t > 0.8 && down.t < 1.3, `from ${d} m, ${y} up: ${down.t} s`)
    }
  }
})
test('the other side gets up a fair share of the dumps, and more of them the better they are', () => {
  for (const game of [0, 1])
    try {
      T.playGame(game)
      const [weak, even, good] = [0.2, 0.45, 0.85].map(
        skill => Array.from({ length: 300 }, (_, i) => dump(i + 1, skill)).filter(Boolean).length / 300,
      )
      assert.ok(even > 0.5 && even < 0.85, `even: ${even}`)
      assert.ok(weak + 0.05 < even && even + 0.05 < good, `${weak}, ${even}, ${good}`)
    } finally {
      T.playGame(0)
    }
})

test('six a side: people have the spot they say, two never share one, and bots have the rest', () => {
  const bots = T.makeBots(),
    people = [
      { id: 'p1', n: 1, side: 0, role: 1 },
      { id: 'p2', n: 2, side: 0, role: 1 },
      { id: 'p3', n: 3, side: 1, role: 0 },
    ],
    folk = T.lineup(people, bots, true)
  assert.equal(folk.length, 12)
  for (const side of [0, 1])
    assert.deepEqual([...folk.filter(p => p.side === side).map(p => p.role)].sort(), [0, 1, 2, 3, 4, 5])
  assert.deepEqual([people[0].role, people[1].role], [1, 2])
  assert.equal(T.lineup([], bots, false).length, 0)
  // The setter is in the back row, with three hitters at the net and a fourth who hits the pipe.
  const at = r => Math.abs(r.wait[0])
  assert.equal(T.ROLES[0].name, 'Setter')
  assert.ok(T.ROLES.every(r => !!r.back === at(r) > COURT.front))
  assert.deepEqual([...T.ROLES.map(r => r.zone).filter(Boolean)].sort(), [...V.ZONES].sort())
})

test('the ring on the ground sends you to your spot, and to the net to block if you are a hitter there', () => {
  const at = (role, S, plan) => {
      const me = { id: 'p1', n: 1, me: true, side: 0, role, u: -5, w: 0 },
        folk = T.lineup([me], T.makeBots(), true)
      const p = T.post(folk.find(q => q.me), S, plan, 1, () => 0.5) // prettier-ignore
      return p && { d: Math.abs(p.u), l: V.left(0, p.w) }
    },
    held = side => ({ phase: 'held', who: 0, rally: { side, kind: '' } }),
    live = { phase: 'live', rally: { side: 1, kind: 'set' } },
    hit = { side: 1, n: 2, u: 1, ...{ w: V.spot(1, 1, 3).w }, block: [] }
  assert.deepEqual([at(1, held(1)).d, at(1, held(0)).d], [5.8, 1], 'to pass, and to block')
  assert.deepEqual([at(5, held(1)).l, at(5, held(0)).l], [0, 3.1])
  assert.ok(at(3, live, hit).d <= 1 && at(5, live, hit).d > 4)
  assert.equal(at(1, live, { ...hit, side: 0, who: { id: 'p1' } }), null, 'the ball is yours')
})

test('who goes for it: the setter has the second ball, a person what is near them, and nobody goes twice', () => {
  const folk = T.lineup([{ id: 'p7', n: 7, side: 0, role: 4, ...V.spot(0, 6, 0) }], T.makeBots(), true)
  for (const p of folk) if (p.bot) Object.assign(p, V.spot(p.side, ...T.ROLES[p.role].take))
  const at = (d, l, n, last = null) => T.taker(folk, 0, { ...V.spot(0, d, l), t: 1.5 }, last, n)
  assert.equal(at(5.5, 1, 0).id, 'p7')
  assert.equal(at(5.5, 1, 0, 'p7').bot, true)
  assert.equal(at(2.5, 0.5, 1).role, 0)
  assert.notEqual(at(2.5, 0.5, 1, at(2.5, 0.5, 1).id).role, 0)
  // By the third one the hitters have come back to run in.
  for (const p of folk) if (p.bot) Object.assign(p, V.spot(p.side, ...T.ROLES[p.role].ready))
  assert.equal(at(1, 3.4, 2).role, 1)
})

test('what someone says about their spot is checked', () => {
  assert.deepEqual(V.unpackPlace(V.packPlace(5, 9)), { role: 5, call: 9 })
  for (const n of [[6, 1], [0, -1], [0, 10], [1.5, 1], [1], 'x', null]) assert.equal(V.unpackPlace(n), null)
  const say = n => fair()(JSON.stringify({ t: 'do', id: 3, k: 'court', n }))
  assert.ok(say([2, 3]) && !say([9, 3]))
})

test('six bots a side pass, set and hit, and rallies end, mostly with the ball on the ground inside', () => {
  const all = Array.from({ length: 150 }, (_, i) => rally(i + 1, 0.55)),
    mean = f => all.reduce((n, r) => n + f(r), 0) / all.length
  assert.ok(all.every(r => r.end && r.clock < 120))
  const secs = mean(r => r.clock)
  assert.ok(secs > 6 && secs < 20, `${secs} s`)
  assert.ok(mean(r => r.hits.filter(h => ['spike', 'tip'].includes(h.kind)).length) > 1.8)
  assert.ok(mean(r => ([1, 8].includes(r.end.why) ? 1 : 0)) > 0.7)
  assert.ok(mean(r => ([4, 5, 6].includes(r.end.why) ? 1 : 0)) < 0.06, 'few faults')
  // Every hitter and tempo is used, and the block gets to a high one more than to a quick one.
  const hits = { 1: [0, 0], 2: [0, 0], 3: [0, 0] },
    zones = new Set()
  for (const { hits: h } of all)
    h.forEach((x, i) => {
      const set = h[i - 1]
      if (!set?.tempo || !['spike', 'tip'].includes(x.kind)) return
      zones.add(set.zone)
      hits[set.tempo][0]++
      if (h[i + 1]?.kind === 'block') hits[set.tempo][1]++
    })
  assert.equal(zones.size, 4, 'the pipe too')
  const share = t => hits[t][1] / hits[t][0]
  assert.ok(hits[1][0] > 40 && share(1) < share(3), `${JSON.stringify(hits)}`)
})

test('a set to you is the one you called, and only a good pass allows a quick one', () => {
  const person = { id: 'p7', n: 7, side: 0, role: 2, call: 4, ...V.spot(0, 2.7, 0.8) },
    folk = T.lineup([person], T.makeBots(), true),
    setter = folk.find(p => p.side === 0 && p.role === 0),
    ask = d => {
      const all = Array.from({ length: 60 }, (_, seq) =>
        T.giving({ side: 0, kind: 'set', who: setter, ...V.spot(0, d, -0.9) }, folk, seq),
      )
      return all.filter(g => g.to === person)
    }
  assert.ok(ask(1.3).length > 25)
  assert.ok(ask(1.3).every(g => g.tempo === 1 && g.gap === V.SETS[4].gap))
  assert.ok(ask(5).every(g => g.tempo === 2))
})
test('when you set, it goes to who you called, and in Beginner to somebody the game picks, at one height', () => {
  const setter = { id: 'p7', n: 7, side: 0, role: 0, call: 0, ...V.spot(0, 1.3, -0.9) },
    folk = T.lineup([setter], T.makeBots(), true),
    plan = { side: 0, kind: 'set', who: setter, ...V.spot(0, 1.3, -0.9) }
  for (const [i, set] of V.SETS.entries()) {
    if (!set) continue
    setter.call = i
    const g = T.given(plan, folk, 5)
    assert.equal(T.ROLES[g.to.role].zone, set.zone)
    assert.deepEqual([g.tempo, g.gap], [set.tempo, set.gap])
  }
  setter.call = 0
  const all = Array.from({ length: 80 }, (_, seq) => T.given(plan, folk, seq))
  assert.ok(all.every(g => g.tempo === 2 && g.to !== setter))
  assert.equal(new Set(all.map(g => g.zone)).size, 4)
})

test('the court lies on open, level grass, and the E can still be carried past it', () => {
  const list = buildings(),
    land = campus(),
    walls = new Walls(list, land.trees),
    ways = new Ways(read('ubcv.paths')),
    heights = []
  for (let u = -COURT.long - 1; u <= COURT.long + 1; u += 1)
    for (let w = -COURT.wide - 0.5; w <= COURT.wide + 0.5; w += 1) {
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

test('two a side on the beach: a smaller court, two spots, and rallies that are played out', () => {
  T.playGame(1)
  try {
    assert.ok(V.inside(7.9, 3.9) && !V.inside(8.3, 0) && !V.inside(0, 4.3))
    const bots = T.makeBots(),
      folk = T.lineup([{ id: 'p1', n: 1, side: 0, role: 4 }], bots, true)
    assert.equal(folk.length, 4, 'you, one with you and two over there')
    assert.equal(new Set(folk.filter(p => p.side === 0).map(p => p.role)).size, 2)
    for (const kind of ['left', 'right']) assert.ok(Math.abs(V.hitAt(0, kind, { u: -1, w: 0 }).w) < COURT.wide)
  } finally {
    T.playGame(0)
  }
  assert.equal(COURT.long, 9, 'and back to six')
  assert.equal(T.ROLES.length, 6)
})
test('on the beach one blocks and one stays back, and they are at the net before the set', () => {
  T.playGame(1)
  try {
    const bots = T.makeBots(),
      folk = T.lineup([], bots, true)
    assert.equal(T.guard(folk, 0).role, 1)
    // With you there: near the net it is you, and further back they go up for you.
    const me = { id: 'p1', n: 1, side: 0, role: 0, ...V.spot(0, 1, 0) },
      us = T.lineup([me], bots, true)
    assert.equal(T.guard(us, 0).id, 'p1')
    Object.assign(me, V.spot(0, 6, 0))
    assert.equal(T.guard(us, 0).bot, true)
    assert.equal(T.guard([me], 0), null, 'alone')
    let early = 0,
      sets = 0
    for (let i = 1; i <= 60; i++)
      rally(i, 0.55, [], ({ kind, side }, all) => {
        if (kind !== 'set' || all[1 - side].length < 2) return
        sets++
        const d = all[1 - side].map(b => Math.abs(b.u))
        if (Math.min(...d) < 1.3 && Math.max(...d) > 3.5) early++
      })
    assert.ok(sets > 30 && early / sets > 0.7, `${early} of ${sets}`)
    // Too far off the net, and nobody goes up.
    const far = { side: 1, n: 2, u: 3, w: 0, t: 1.4, guard: T.guard(folk, 0) }
    assert.deepEqual(T.blockers(far, folk, 1, () => 0.5), []) // prettier-ignore
    assert.equal(T.blockers({ ...far, u: 1 }, folk, 1, () => 0.5).length, 1)
  } finally {
    T.playGame(0)
  }
})
test('they go up for most sets, two for a high one, and get their hands to the ball', () => {
  // For every hit in many rallies, by tempo: how often one goes up, how often two, and how often the nearest hands are in its way.
  const count = good => {
    const all = Array.from({ length: 250 }, (_, i) => rally(i + 1, good).nets).flat()
    return [1, 2, 3].map(tempo => {
      const nets = all.filter(n => n.tempo === tempo),
        up = nets.filter(n => n.up.length)
      return {
        one: up.length / nets.length,
        two: nets.filter(n => n.up.length > 1).length / nets.length,
        near: up.filter(n => Math.min(...n.up.map(b => b.off)) <= 0.35).length / up.length,
      }
    })
  }
  const [quick, medium, high] = count(0.5),
    weak = count(0.2),
    say = JSON.stringify({ quick, medium, high, weak })
  assert.ok(quick.one > 0.38 && quick.one < 0.62 && !quick.two, say)
  assert.ok(medium.one > 0.8 && high.one > 0.85 && high.two > 0.5, say)
  for (const { near } of [quick, medium, high]) assert.ok(near > 0.5, say)
  assert.ok(weak[1].one < medium.one - 0.1 && weak[2].two < high.two - 0.1, `they ease off: ${say}`)
})
test('the better they are the more they block, and it never takes over', () => {
  const share = good => {
    let hits = 0,
      touched = 0,
      stuffed = 0
    for (let i = 1; i <= 150; i++) {
      const { hits: h, end } = rally(i, good)
      h.forEach((x, k) => {
        if (x.kind !== 'spike') return
        hits++
        if (h[k + 1]?.kind !== 'block') return
        touched++
        if (!h[k + 2] && end.why === 8) stuffed++
      })
    }
    return [touched / hits, stuffed / hits]
  }
  const [low, high] = [share(0.42), share(0.85)]
  assert.ok(low[0] + 0.08 < high[0] && high[0] < 0.75, `touched: ${low[0]}, ${high[0]}`)
  for (const [, down] of [low, high]) assert.ok(down > 0.02 && down < 0.2, `straight down for a point: ${down}`)
})
test('bots come and go one at a time, and never push a person off', () => {
  const count = (sizes, people = []) => {
    const folk = T.lineup(people, T.makeBots(), true, sizes)
    return [0, 1].map(s => folk.filter(p => p.side === s).length)
  }
  assert.deepEqual(count([6, 6]), [6, 6])
  assert.deepEqual(count([3, 0]), [3, 0])
  assert.deepEqual(count([1, 6], [{ id: 'p1', n: 1, side: 0 }, { id: 'p2', n: 2, side: 0 }]), [2, 6]) // prettier-ignore
  assert.deepEqual(V.resize([6, 6], 0, -1, 1, 6), [5, 6])
  assert.deepEqual(V.resize([6, 6], 1, 1, 0, 6), [6, 6], 'no more than a full team')
  assert.deepEqual(V.resize([1, 6], 0, -1, 1, 6), [1, 6], 'a person is not a bot')
  assert.deepEqual(V.resize([1, 6], 0, 1, 3, 6), [4, 6], 'one more than the people who are there')
  // A small team spreads out, so nobody stands in the same place.
  const four = T.lineup([], T.makeBots(), true, [4, 6]).filter(p => p.side === 0)
  assert.equal(new Set(four.map(p => String(p.base))).size, 4)
})
test('the choice of game and teams reaches friends, and nonsense does not', () => {
  const teams = { game: 1, sizes: [2, 1], n: 7 }
  assert.deepEqual(V.unpackTeams(V.packTeams(teams)), teams)
  const send = n => fair()(JSON.stringify({ t: 'do', id: 3, k: 'teams', n }))
  assert.ok(send([1, 2, 1, 7]))
  for (const bad of [
    [2, 2, 2, 1],
    [1, 6, 2, 1],
    [0, -1, 6, 1],
    [0, 6, 6, 0],
    [0, 6.5, 6, 1],
    [0, 6, 6],
    ['__proto__', 1, 1, 1],
  ])
    // prettier-ignore
    assert.ok(!send(bad), JSON.stringify(bad))
})

test('while nobody plays, two pepper, four sit, and the rest are not there', () => {
  const bots = T.makeBots(),
    count = what => bots.filter(b => b.rest?.[what]).length
  const wait = (people, sizes, busy = false) => {
    T.lineup(people, bots, busy, sizes)
    T.relax(bots, busy)
    return [count('pepper'), count('sit')]
  }
  assert.deepEqual(wait([], [6, 6]), [2, 4])
  const before = bots.map(b => b.rest)
  wait([], [6, 6])
  assert.deepEqual(
    bots.map(b => b.rest),
    before,
    'they keep their places',
  )
  assert.equal(new Set(before.filter(Boolean)).size, 6)
  assert.deepEqual(wait([], [2, 1]), [2, 1])
  assert.deepEqual(wait([], [1, 0]), [0, 1], 'nobody peppers alone')
  assert.deepEqual(wait([], [0, 0]), [0, 0])
  assert.deepEqual(wait([{ id: 'p1', n: 1, side: 0, role: 4 }], [6, 6], true), [0, 0], 'everybody plays')
})

test('a ball that is peppered goes from hand to hand and never jumps', () => {
  const kinds = new Set()
  let was = T.pepper(0)
  for (let t = 0.01; t < 12; t += 0.01) {
    const now = T.pepper(t)
    assert.ok(Math.hypot(now.w - was.w, now.y - was.y) < 0.15, `it jumps at ${t}`)
    assert.ok(now.y > 0.7 && now.y < 4)
    if (now.left < 0.02) {
      kinds.add(`${now.who} ${now.kind}`)
      assert.ok(Math.abs(now.w - T.REST[now.who].w) < 0.5, 'it comes to whoever plays it')
    }
    was = now
  }
  assert.equal(kinds.size, 6, 'both of them pass, set and hit')
})

test('a bot jumps as high whatever the frame rate of whoever moves it', () => {
  for (const fps of [144, 60, 30, 20]) {
    const [b] = T.makeBots(),
      plan = { kind: 'spike', at: 0.3, n: 2 },
      to = { u: b.u, w: b.w, go: true }
    let top = 0
    for (let i = 0; i < fps; i++) {
      T.move(b, to, { phase: 'live' }, plan, i / fps, 1 / fps, () => {})
      top = Math.max(top, b.up)
    }
    assert.ok(Math.abs(top - 0.735) < 0.01, `${top} m at ${fps} frames a second`)
  }
})

test('when whoever looks after the ball goes quiet, somebody else takes over soon, and not before', () => {
  const says = (m, clock, me = 2, ids = [1, 2, 3]) =>
      V.looksAfter({ owner: 1, since: 0, score: [3, 2], down: null, phase: 'live', ...m }, ids, me, clock),
    down = { at: 4 }
  // The ball lies on the ground, and they have not called the point.
  assert.ok(!says({ down }, 4.5) && says({ down }, 4.5, 1))
  assert.ok(says({ down }, 6) && !says({ down }, 6, 3) && !says({ down }, 6, 1))
  // The pause after a point is not quiet, and it is longer after a won game.
  const dead = { phase: 'dead' }
  assert.ok(!says(dead, 2.5) && says(dead, 4))
  assert.ok(!says({ ...dead, score: [15, 3] }, 5) && says({ ...dead, score: [15, 3] }, 6))
  // In the air, or while a bot walks to the serve, there may be nothing to say for longer.
  assert.ok(!says({}, 5) && !says({ phase: 'held' }, 5) && says({}, 10))
  // Someone who left is replaced at once, and someone who only watches never takes over.
  assert.ok(says({}, 0.1, 2, [2, 3]) && !says({}, 10, 9))
})

test('whoever only watches is not on a team, and whoever steps onto the court is until they walk away', () => {
  for (const seat of T.BENCHES) assert.ok(!T.plays(seat, false), 'on a bench')
  assert.ok(!T.plays({ u: -12.5, w: 0 }, false) && !T.plays({ u: 0, w: 5.5 }, false))
  assert.ok(T.plays({ u: -4, w: 2 }, false))
  // Back to serve, or off the side after a ball, and still playing.
  assert.ok(T.plays({ u: -12.5, w: 0 }, true) && T.plays({ u: 3, w: 5.5 }, true))
  assert.ok(!T.plays({ u: -13.5, w: 0 }, true) && !T.plays({ u: 0, w: 7 }, true))
})

test('the serve goes round the whole team, people and bots alike, in one order', () => {
  const people = [
      { id: 'p8', n: 8, side: 0, role: 1 },
      { id: 'p3', n: 3, side: 0, role: 4 },
    ],
    folk = T.lineup(people, T.makeBots(), true),
    next = (side, turn, all = folk) => T.server(all, side, turn, true)
  // Before the first serve it is the first of them. After that whoever has it keeps it until it goes on.
  assert.equal(T.server(folk, 1, -1).role, 0)
  assert.equal(next(1, -1).role, 0, 'a side that wins the serve for the first time')
  assert.equal(T.server(folk, 0, 1).id, 'p8')
  const round = []
  for (let i = 0, turn = 1; i < 7; i++) round.push((turn = next(0, turn).role))
  assert.deepEqual(round, [2, 3, 4, 5, 0, 1, 2])
  assert.deepEqual([next(0, 3).id, next(0, 0).id, next(0, 1).bot], ['p3', 'p8', true])
  // With fewer on the team it skips the spots nobody has, also when the one whose turn it was has gone.
  const few = T.lineup([{ id: 'p8', n: 8, side: 0, role: 5 }], T.makeBots(), true, [3, 0])
  assert.deepEqual(few.map(p => p.role).sort(), [0, 1, 5])
  assert.deepEqual([next(0, 1, few).role, next(0, 5, few).role, T.server(few, 0, 3).role], [5, 0, 5])
  assert.equal(T.server(few, 1, 2), undefined, 'nobody there')
  const alone = T.lineup([{ id: 'p8', n: 8, side: 0, role: 2 }], T.makeBots(), true, [1, 0])
  assert.equal(next(0, 2, alone).id, 'p8')
  T.playGame(1)
  try {
    const two = T.lineup([{ id: 'p8', n: 8, side: 0, role: 1 }], T.makeBots(), true)
    assert.deepEqual([next(0, 1, two).bot, next(0, 0, two).id], [true, 'p8'], 'on the beach the two take turns')
  } finally {
    T.playGame(0)
  }
})
test('whose turn it is to serve goes with the state, and without it the rest still counts', () => {
  const state = turns =>
    V.pack({
      ...{ ball: new Ball(1, 2, 3), phase: 'held', kind: '', who: 3, by: 3, side: 0, touches: 0, first: 0 },
      ...{ counts: true, why: 0, score: [2, 3], seq: 9, turns },
    })
  for (const a of [-1, 0, 3, 5]) for (const b of [-1, 0, 5]) assert.deepEqual(V.unpack(state([a, b])).turns, [a, b])
  // A server that has not been updated yet cuts the last number off.
  const old = V.unpack(state([2, 4]).slice(0, 6))
  assert.ok(old.score[1] === 3 && !('turns' in old))
  const say = n => fair()(JSON.stringify({ t: 'do', id: 3, k: 'volley', n }))
  assert.deepEqual(say(state([2, 4])).n, state([2, 4]))
  for (const bad of [-1, 7, 70, 100, 12.5, 4000]) assert.equal(say([...state([2, 4]).slice(0, 6), bad]), null, `${bad}`)
})
