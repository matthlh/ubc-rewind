// Playing volleyball: volley.js as it runs in the game, with one or two people at the court.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as V from '../public/walk/play/volley-logic.js'
import { lucky, page, player, together } from './helpers/volley.mjs'

const { COURT, fall } = V
// Someone behind the back line on side 0 with the ball in their hands.
function server(more) {
  const p = player({ at: [-COURT.long - 0.7, 0.7], ...more })
  p.run()
  p.pickUp()
  p.run()
  assert.equal(p.S.phase, 'held')
  assert.equal(p.body.userData.holding, 2, 'both hands on the ball')
  return p
}

test('your hands come down however the ball leaves them', () => {
  const ways = {
    'put down with Q': p => p.mod.key('KeyQ'),
    'walked off with it': p => p.put(-16, 0),
    'gone somewhere else at once': p => p.put(-400, 0),
    'a new game': p => p.volley.chooseGame(1),
    'a new lobby': p => p.mod.fresh(),
    served(p) {
      p.volley.down()
      p.volley.up()
      assert.ok(p.until(() => p.S.phase === 'live', 1) !== null)
    },
    'knocked over': p => (p.body.userData.limp = true),
  }
  for (const [how, go] of Object.entries(ways)) {
    const p = server()
    go(p)
    for (let i = 0; i < 3; i++) p.run()
    assert.equal(p.body.userData.holding, 0, how)
  }
})

test('your hands come down when the ball goes to somebody else, and theirs when it leaves them', () => {
  const a = server(),
    b = player({ id: 2, at: [-4, 2] }),
    go = together(a, b),
    seen = (p, id) => p.game.others.people.get(id).body.userData.holding
  go(2)
  assert.equal(b.S.by, 1)
  assert.equal(seen(b, 1), 2, 'they see who has it')
  // Nobody serves for a while, so it goes to the next one.
  go(25, () => b.S.by !== 1 || b.S.who)
  go(0.2)
  assert.equal(a.body.userData.holding, 0)
  assert.equal(seen(b, 1), 0)
  // And a friend who puts it down.
  const c = server(),
    d = player({ id: 2, at: [-4, 2] }),
    on = together(c, d)
  on(2)
  assert.equal(seen(d, 1), 2)
  c.mod.key('KeyQ')
  on(0.2)
  assert.deepEqual([c.body.userData.holding, seen(d, 1)], [0, 0])
})

test('what you carry stays in your hand', () => {
  const p = server()
  p.game.hands.item = { kind: 'cup' }
  p.body.userData.holding = 1 // as items.js does every frame
  p.run()
  assert.equal(p.S.phase, 'idle', 'the ball is put down')
  assert.equal(p.body.userData.holding, 1)
})

// Plays on by itself: whoever has to serve does, and nobody moves. Gives every serve as { side, role }, with who won it.
function points(all, go, most = 14, seconds = 240) {
  const list = [],
    [a] = all
  let was = ''
  go(seconds, () => {
    const { S } = a
    for (const p of all)
      if (p.S.phase === 'held' && !p.S.who && p.S.by === p.id && p.volley.clock - p.S.since > 0.3) {
        const s = Math.sign(p.at.u)
        p.put(s * (COURT.long + 0.7), 0.7, [-s, 0])
        p.volley.down()
        p.volley.up()
      }
    if (S.kind === 'serve' && was !== 'serve') {
      const who = S.who ? a.volley.bots[S.who - 1] : a.volley.folk.find(p => p.id === `p${S.by}`)
      list.push({ side: who.side, role: who.role, id: who.id })
    }
    if (S.phase === 'dead' && was !== 'dead' && S.counts && list.length) list.at(-1).to = S.first
    was = S.phase === 'live' ? S.kind : S.phase
    return list.length >= most && S.phase === 'dead'
  })
  return list
}
// The same one again while they win, and the next one on the team when they win the serve back. turns: whose turn it was on each
// side when the first of these was served. Gives how often it went on.
function inOrder(list, turns) {
  const last = [...turns]
  let gone = 0
  assert.equal(list[0].role, last[list[0].side], 'the first one')
  list.slice(1).forEach(({ side, role }, i) => {
    const before = list[i]
    assert.equal(side, before.to, 'whoever won the point serves')
    if (before.to !== before.side) {
      last[side] = (last[side] + 1) % 6
      gone++
    }
    assert.equal(role, last[side], `serve ${i + 2}`)
  })
  return gone
}

test('by yourself with bots you serve in turn with them, and not every time', () => {
  lucky(7)
  const p = server(),
    go = together(p),
    list = points([p], go, 24, 600)
  assert.ok(list.length >= 24, `${list.length}`)
  assert.equal(list[0].id, 'p1', 'whoever picks it up starts')
  assert.ok(inOrder(list, [1, -1]) > 2)
  const ours = list.filter(s => s.side === 0)
  assert.ok(
    ours.some(s => s.id !== 'p1'),
    JSON.stringify(ours),
  )
})

test('everyone works out the same server, also someone who joined halfway when the others leave', () => {
  lucky(7)
  const a = server({ id: 1 }),
    b = player({ id: 2, at: [-4, 2] }),
    go = together(a, b)
  go(2)
  const list = points([a, b], go, 6)
  inOrder(list, [1, -1])
  assert.deepEqual(a.S.turns, b.S.turns)
  // A third one arrives, and the other two are gone before the next serve, which is a bot's.
  const c = player({ id: 3, at: [5, 2] }),
    all = together(a, b, c)
  all(2)
  assert.deepEqual(c.S.turns, a.S.turns, 'they hear whose turn it was')
  points([a, b, c], all, 1)
  all(60, () => a.S.phase === 'held' && a.S.who && c.S.seq === a.S.seq)
  const { turns } = a.S
  c.game.others.people.clear()
  assert.ok(inOrder(points([c], together(c), 8), turns) > 0)
})

test('you keep the serve while you win, also when you carried the ball to the other side first', () => {
  for (const s of [-1, 1]) {
    const p = server()
    p.put(s * (COURT.long + 0.7), 0.7, [-s, 0])
    p.run()
    p.volley.down()
    p.volley.up()
    assert.ok(p.until(() => p.S.kind === 'serve', 2) !== null)
    // Nobody gets to it, and it comes down on their side.
    const side = s < 0 ? 0 : 1
    p.S.ball.put({ u: -s * 6, y: 0.3, w: 4, vu: 0, vy: -4, vw: 0, spin: 0 })
    p.until(() => p.S.phase === 'held', 10)
    assert.deepEqual([p.S.first, p.S.score[side], p.S.who, p.S.by], [side, 1, 0, 1], `side ${side}`)
  }
})

test('when everyone has gone, the next game starts from nothing', () => {
  lucky(7)
  const p = server(),
    list = points([p], together(p), 6)
  assert.ok(list.length === 6 && !p.S.turns.includes(-1), 'both sides have served')
  p.put(-40, 0)
  p.until(() => p.S.phase === 'idle', 20)
  assert.deepEqual([p.S.phase, p.S.score, p.S.turns], ['idle', [0, 0], [-1, -1]])
})

test('whoever has the ball and does not serve loses the turn to the next one on the team', () => {
  const a = server(),
    b = player({ id: 2, at: [-4, 2] }),
    go = together(a, b)
  go(2)
  assert.equal(b.S.by, 1)
  const { role } = b.volley.folk.find(p => p.id === 'p1')
  go(25, () => b.S.by !== 1 || b.S.who)
  assert.equal(b.S.phase, 'held')
  const now = b.S.who ? b.volley.bots[b.S.who - 1].role : b.volley.folk.find(p => p.n === b.S.by).role
  assert.equal(now, (role + 1) % 6)
  go(0.5)
  assert.deepEqual([a.S.who, a.S.by, a.S.turns], [b.S.who, b.S.by, b.S.turns])
})

// You are the setter on side 0, and a bot has passed the ball up to you. touches: how many your side has had. Then you go up for it
// and press: before that with early, with late once it is at your hands, and with gold so long after the ring turns gold. Gives what you played, with where the ball comes
// down and who it was set to.
function second({
  touches = 1,
  jump = true,
  hold = false,
  early = false,
  late = false,
  gold = null,
  button = 0,
  sizes,
  face = [1, 0],
  phone,
  call,
  known,
} = {}) {
  const at = V.spot(0, 1.3, -0.9),
    feet = [at.u - 0.35 * face[0], at.w - 0.35 * face[1]],
    p = player({
      at: feet,
      phone,
      known: { seen: 1, spots: [0, 0], sharp: !!call, ...known },
    })
  p.run()
  if (sizes) for (const [s, n] of sizes.entries()) for (let i = 0; i < 6; i++) p.volley.moreBots(s, i < n ? 1 : -1)
  p.put(...feet, face)
  const ball = new V.Ball().put(V.loft({ ...V.spot(0, 5, 1), y: 0.8 }, { ...at, y: 2 }, 4.9)),
    from = {
      by: 9,
      who: 6,
      kind: 'bump',
      side: 0,
      touches,
      first: 0,
      counts: true,
      why: 0,
      score: [0, 0],
    }
  if (touches === 0) Object.assign(from, { side: 1, kind: 'set', who: 7, touches: 2 })
  // The rally is on already, so everyone is there when the pass goes up.
  for (const seq of [49, 50]) {
    p.mod.hear(9, { k: 'volley', n: V.pack({ ...from, ball, phase: 'live', seq }) })
    p.run()
  }
  if (call) p.mod.key(call)
  const { S } = p,
    press = type => {
      if (phone) p.buttons.Hit.fire(type, { pointerId: 1 })
      else page.fire(type, { button, pointerType: 'mouse' })
    }
  page.pointerLockElement = p.canvas
  let pressed = 0,
    golden = null, // when the ring turned gold
    set = null,
    y = 0 // how far above your feet the ball was
  const lines = new Set(), // what the game told you
    chip = p.hud.kids[0],
    // Is it time to press? up: where the ball comes down to hands in the air.
    now = up => {
      if (early) return up?.t < (jump ? 0.45 : 0.25)
      if (gold !== null) return p.me.up > V.LEAP && isGold(p) && (golden ??= p.volley.clock) + gold <= p.volley.clock
      if (late) return S.ball.vy < 0 && S.ball.y - p.me.up < 2.4
      return jump ? p.me.up > 0.15 : fall(S.ball, 2.05)?.t < 0.25
    }
  p.until(
    () => S.seq !== 50,
    3,
    () => {
      const up = fall(S.ball, 2.55)
      if (jump && up && up.t < 0.33) p.jump()
      if (!pressed && now(up)) {
        pressed = p.volley.clock
        press('pointerdown')
      } else if (pressed && !hold && p.volley.clock - pressed > 0.08) press('pointerup')
      set = p.volley.plan?.give ?? set
      y = S.ball.y - p.me.up
      lines.add(chip.kids.at(-1).textContent)
    },
  )
  press('pointerup')
  page.pointerLockElement = null
  return {
    p,
    y,
    lines: [...lines].join('\n'),
    set,
    kind: S.kind,
    by: S.kind && (S.who || S.by),
    down: fall(S.ball),
  }
}

test('in the air on the second touch a click is a jump set, whichever way you look', () => {
  for (const face of [
    [1, 0],
    [-1, 0],
    [0, 1],
  ])
    for (const phone of [false, true]) {
      const { p, kind, by, down, set } = second({ face, phone })
      assert.deepEqual([kind, by], ['set', 1], `${face}`)
      assert.ok(down.u < 0, 'it stays on your side')
      assert.ok(set.to.bot && p.volley.plan.who === set.to, 'and goes to whoever was picked')
    }
  // A click that comes late might be the start of holding it. Waiting to see does not let the ball drop to your chin.
  const late = second({ late: true })
  assert.deepEqual([late.kind, late.y > 1.75], ['set', true], `${late.y}`)
  // In Advanced, whoever you call.
  const { set, p } = second({ call: 'Digit3' })
  assert.equal(set.zone, 'right')
  assert.equal(p.volley.plan.who.role, 3)
})

// The ring where the ball comes down says it is time to press.
function isGold(p) {
  let yes = false
  p.game.scene.traverseVisible(
    o => (yes ||= o.geometry?.type === 'RingGeometry' && o.material.color.getHex() === 0xffc42e),
  )
  return yes
}
test('in the air the ring turns gold early enough to hold for a dump, also in Advanced and on a phone', () => {
  for (const sharp of [false, true])
    for (const phone of [false, true])
      for (const gold of sharp ? [0, 0.04] : [0, 0.04, 0.08]) {
        const how = { gold, phone, known: { sharp } }
        assert.equal(second({ ...how, hold: true }).kind, 'tip', JSON.stringify(how))
        assert.equal(second(how).kind, 'set', JSON.stringify(how))
      }
})

test('in the air on the second touch the right button, or holding, drops it just over the net', () => {
  for (const how of [
    { button: 2 },
    { button: 2, early: true },
    { button: 2, hold: true },
    { hold: true },
    { hold: true, early: true },
    { hold: true, phone: true },
  ]) {
    const { kind, by, down } = second(how)
    assert.deepEqual([kind, by], ['tip', 1], JSON.stringify(how))
    assert.ok(down.u > 1.6 && down.u < 3.6 && down.t > 0.8, `${down.u} m past the net, in ${down.t} s`)
  }
  // The side you face.
  const [left, right] = [-0.6, 0.6].map(w => second({ button: 2, face: [1, w] }).down.w)
  assert.ok(left < right - 1, `${left}, ${right}`)
})

test('the first and third touch are hits as before, and so is everything when you are alone', () => {
  for (const how of [{ touches: 0 }, { touches: 2 }, { sizes: [0, 6] }]) {
    const says = JSON.stringify(how)
    assert.equal(second(how).kind, 'spike', says)
    assert.equal(second({ ...how, hold: true, early: true }).kind, 'tip', says)
    assert.equal(second({ ...how, button: 2 }).kind, 'body', `the right button does nothing: ${says}`)
  }
  // From the ground: a set, and holding it sends it over.
  assert.ok(second({ jump: false }).down.u < 0)
  const over = second({ jump: false, hold: true, early: true })
  assert.deepEqual([over.kind, over.down.u > 4], ['set', true])
  assert.notEqual(second({ jump: false, button: 2 }).kind, 'tip', 'a dump is only in the air')
})

test('the right button opens no menu while you play, and does anywhere else', () => {
  const menu = p => {
    let open = true
    p.canvas.fire('contextmenu', { preventDefault: () => (open = false) })
    return open
  }
  const p = player({ at: [-5, 0] })
  p.run()
  assert.equal(menu(p), false)
  p.put(-400, 0)
  p.run()
  assert.equal(menu(p), true)
})

test('the second touch says you can jump for it, three times at most', () => {
  const says = known => second({ known }).lines
  assert.match(says({}), /overhead to set/, 'how to set comes first')
  assert.match(says({ set: 3, air: 2 }), /Jump: click to set, or right-click to drop it over/)
  assert.doesNotMatch(says({ set: 3, air: 3 }), /jump/)
})
