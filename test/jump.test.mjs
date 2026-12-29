import test from 'node:test'
import assert from 'node:assert/strict'
import make, { padJumps } from '../public/walk/people/jump.js'
import { JUMP } from '../public/walk/people/pace.js'
import { listen } from '../public/walk/screen/controls.js'

// A pretend button: it keeps its listeners, so a test can press it.
const fakeButton = text => {
  const on = {}
  return {
    text,
    hidden: false,
    addEventListener: (type, f) => (on[type] ??= []).push(f),
    fire: (type, e = { preventDefault() {} }) => on[type]?.forEach(f => f(e)),
  }
}
const fakeGame = ({ phone = true, pad = null } = {}) => {
  const made = []
  const game = {
    phone,
    me: { up: 0, on: 0, vy: 0 },
    cheat: {},
    keys: new Set(),
    mods: [],
    state: { started: true },
    busy: () => false,
    $: id => (id === 'hud' ? { querySelector: q => (q === '.volley-pad' ? pad : null) } : null),
    button(text) {
      const b = fakeButton(text)
      made.push(b)
      return b
    },
  }
  return { game, made }
}
const fakePad = ({ hidden = false, idle = false } = {}) => ({
  hidden,
  classList: { contains: c => c === 'idle' && idle },
})

test('a phone gets one Jump button, and a computer gets none', () => {
  const phone = fakeGame()
  make(phone.game)
  assert.deepEqual(
    phone.made.map(b => b.text),
    ['Jump'],
  )
  const computer = fakeGame({ phone: false })
  assert.deepEqual(make(computer.game), {})
  assert.equal(computer.made.length, 0)
})

test('a tap jumps you only from the ground, as Space does', () => {
  const { game, made } = fakeGame()
  make(game)
  const [button] = made
  button.fire('pointerdown')
  assert.equal(game.me.vy, JUMP)
  assert.ok(game.keys.has('Space'), 'Space is held while the thumb is down')
  button.fire('pointerup')
  assert.ok(!game.keys.has('Space'))
  // In the air, or standing on a bench: nothing.
  for (const me of [
    { up: 1.2, on: 0, vy: -2 },
    { up: 0.45, on: 0.45, vy: 0 },
  ]) {
    game.me = me
    const before = me.vy
    button.fire('pointerdown')
    button.fire('pointerup')
    assert.equal(me.vy, before)
  }
  // With the developer tools' super jump, the same multiplier as Space.
  game.me = { up: 0, on: 0, vy: 0 }
  game.cheat.jump = 3.2
  button.fire('pointerdown')
  assert.equal(game.me.vy, JUMP * 3.2)
})

test('the button and the Space key go through the same steps', () => {
  // The Space key, through the real keyboard listener in controls.js.
  const listeners = {}
  globalThis.addEventListener = (type, f) => ((listeners[type] ??= []).push(f), undefined)
  globalThis.document = { addEventListener() {}, activeElement: null }
  try {
    const order = []
    const viaKey = fakeGame().game
    Object.assign(viaKey, { canvas: { addEventListener() {} } })
    viaKey.mods.push({ key: code => (order.push(['key', code, viaKey.me.vy]), false) })
    listen(viaKey, {})
    const body = {}
    globalThis.document.body = body
    listeners.keydown.forEach(f => f({ code: 'Space', key: ' ', target: body, preventDefault() {} }))
    const keyDid = { vy: viaKey.me.vy, held: viaKey.keys.has('Space'), order: [...order] }

    order.length = 0
    const { game: viaTap, made } = fakeGame()
    viaTap.mods.push({ key: code => (order.push(['key', code, viaTap.me.vy]), false) })
    make(viaTap)
    made[0].fire('pointerdown')
    assert.deepEqual({ vy: viaTap.me.vy, held: viaTap.keys.has('Space'), order: [...order] }, keyDid)
    assert.deepEqual(keyDid, { vy: JUMP, held: true, order: [['key', 'Space', JUMP]] })
  } finally {
    delete globalThis.addEventListener
    delete globalThis.document
  }
})

test('a feature that uses Space first still gets the tap, as the E does for climbing', () => {
  const { game, made } = fakeGame()
  let climbed = 0
  game.mods.push({ key: code => code === 'Space' && ++climbed > 0 })
  make(game)
  made[0].fire('pointerdown')
  assert.equal(climbed, 1)
})

test('nothing happens before the start, or with a card, the phone or the menu open', () => {
  const { game, made } = fakeGame()
  make(game)
  game.state.started = false
  made[0].fire('pointerdown')
  assert.equal(game.me.vy, 0)
  game.state.started = true
  game.busy = () => true
  made[0].fire('pointerdown')
  assert.equal(game.me.vy, 0)
  assert.ok(!game.keys.has('Space'))
})

test('it steps aside while the volleyball pad shows its own Jump', () => {
  assert.equal(padJumps(null), false)
  assert.equal(padJumps(fakePad({ hidden: true })), false)
  assert.equal(padJumps(fakePad({ idle: true })), false) // before a game the pad has only Setup
  assert.equal(padJumps(fakePad()), true)

  const pad = fakePad({ hidden: true }),
    { game, made } = fakeGame({ pad }),
    mod = make(game),
    [button] = made
  mod.update()
  assert.equal(button.hidden, false)
  button.fire('pointerdown')
  pad.hidden = false
  mod.update()
  assert.equal(button.hidden, true)
  assert.ok(!game.keys.has('Space'), 'put away while held, Space is let go')
  pad.hidden = true
  mod.update()
  assert.equal(button.hidden, false)
})
