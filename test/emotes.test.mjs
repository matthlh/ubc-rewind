// The emote wheel: hold the key, point, let go. The page is a stand-in with just enough of one for emotes.js.
import test from 'node:test'
import assert from 'node:assert/strict'
import { setMaxListeners } from 'node:events'
import { aimed, letGo } from '../public/walk/people/emotes-logic.js'
import { ICONS } from '../public/walk/people/emotes-icons.js'
import { SIGNS } from '../public/walk/people/pairs-logic.js'

/* ---------- The rules ---------- */
test('the mouse points at a place on the circle, clockwise from the top', () => {
  assert.equal(aimed(0, -60, 15), 0)
  assert.equal(aimed(60, 0, 4), 1)
  assert.equal(aimed(0, 60, 4), 2)
  assert.equal(aimed(-60, 0, 4), 3)
  assert.equal(aimed(-2, -60, 15), 0, 'just left of the top is still the top')
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2
    assert.equal(aimed(Math.sin(a) * 50, -Math.cos(a) * 50, 15), i)
  }
})
test('a small movement chooses nothing, and coming back to the middle lets go of a choice', () => {
  assert.equal(aimed(0, -20, 15), -1)
  assert.equal(aimed(0, -20, 15, 6), 6, 'on the way back it is still chosen')
  assert.equal(aimed(0, -5, 15, 6), -1)
})
test('letting go picks what is chosen. With nothing chosen a tap leaves it open, and a hold closes it', () => {
  assert.equal(letGo(900, 3), 'pick')
  assert.equal(letGo(120, 0), 'pick', 'the first one counts too')
  assert.equal(letGo(120, -1), 'stay')
  assert.equal(letGo(900, -1), 'close')
})

/* ---------- The wheel ---------- */
const page = new EventTarget()
setMaxListeners(0, page) // each wheel below adds its own, and there is no taking one away
let now = 0
globalThis.addEventListener = page.addEventListener.bind(page)
performance.now = () => now
class Node {
  constructor(tag, about = {}) {
    Object.assign(this, { tag, style: { setProperty() {} }, kids: [] }, about)
    this.names = new Set(about.className?.split(' '))
    this.classList = {
      add: n => this.names.add(n),
      remove: n => this.names.delete(n),
      contains: n => this.names.has(n),
      toggle: (n, on) => this.names[on ? 'add' : 'delete'](n),
    }
  }
  append(...nodes) {
    this.kids.push(...nodes)
  }
  replaceChildren(...nodes) {
    this.kids = nodes
  }
  get text() {
    return this.kids.map(k => k.textContent ?? k).join(' | ')
  }
}
const el = (tag, about, ...kids) => {
  const node = new Node(tag, about)
  node.append(...kids)
  return node
}
globalThis.document = { pointerLockElement: {}, createElement: tag => new Node(tag), body: new Node('body') }

const { default: make } = await import('../public/walk/people/emotes.js')
function start(more = {}) {
  const did = [],
    hud = new Node('div'),
    game = {
      el,
      $: () => hud,
      phone: false,
      codeOf: e => e.code,
      keyName: () => 'T',
      toast: text => did.push(text),
      emote: name => did.push(name),
      pair: name => did.push(`${name} for two`),
      ...more,
    },
    mod = make(game),
    say = (type, about) => page.dispatchEvent(Object.assign(new Event(type), about))
  return {
    did,
    game,
    wheel: hud.kids[0],
    down: (code = 'KeyT') => mod.key(code),
    up: (code = 'KeyT') => say('keyup', { code }),
    // Towards a place on the wheel, from wherever the mouse is.
    point: (x, y) => say('mousemove', { movementX: x, movementY: y }),
    say,
  }
}
const middle = w => w.wheel.kids.find(k => k.names.has('says')).text

test('hold, point and let go plays it, with no click', () => {
  const w = start()
  now = 0
  assert.equal(w.down(), true)
  assert.ok(w.game.wheel.open)
  assert.match(middle(w), /Hold T/)
  w.point(0, -60)
  assert.equal(middle(w), 'Wave')
  now = 600
  w.up()
  assert.deepEqual(w.did, ['wave'])
  assert.equal(w.game.wheel.open, false)
  w.up()
  assert.deepEqual(w.did, ['wave'], 'only once')
})
test('it stays shut while your hands are busy with someone', () => {
  const w = start()
  document.body.classList.add('pairing')
  assert.equal(w.down(), true)
  assert.equal(w.game.wheel.open, false)
  document.body.classList.remove('pairing')
  w.down()
  assert.ok(w.game.wheel.open)
})
test('one for two people says so, and goes to pairs.js', () => {
  const w = start()
  now = 0
  w.down()
  // The fourth of fifteen.
  w.point(60 * Math.sin((3 / 15) * 2 * Math.PI), -60 * Math.cos((3 / 15) * 2 * Math.PI))
  assert.equal(middle(w), 'High five | with someone close by')
  now = 600
  w.up()
  assert.deepEqual(w.did, ['five for two'])
})
test('a tap leaves it open, and then the key or a click picks', () => {
  for (const pick of [w => w.down(), w => w.say('click', { movementX: 0, movementY: 0 })]) {
    const w = start()
    now = 0
    w.down()
    now = 100
    w.up()
    assert.ok(w.game.wheel.open)
    assert.match(middle(w), /Point at one, then click/)
    now = 3000
    w.point(0, -60)
    assert.deepEqual(w.did, [])
    pick(w)
    w.up()
    assert.deepEqual(w.did, ['wave'])
    assert.equal(w.game.wheel.open, false)
  }
})
test('a hold with nothing chosen, or taken back, closes it quietly', () => {
  for (const back of [false, true]) {
    const w = start()
    now = 0
    w.down()
    if (back) {
      w.point(0, -60)
      w.point(0, 58)
      assert.match(middle(w), /Hold T/)
    }
    now = 900
    w.up()
    assert.equal(w.game.wheel.open, false)
    assert.deepEqual(w.did, [])
  }
})
test('Esc, looking away and any other key put it away, and letting go after that does nothing', () => {
  const ways = [
    w => w.say('keydown', { code: 'Escape' }),
    w => w.say('blur'),
    w => assert.equal(w.down('KeyW'), false, 'and the key still does its own job'),
  ]
  for (const away of ways) {
    const w = start()
    now = 0
    w.down()
    w.point(0, -60)
    away(w)
    assert.equal(w.game.wheel.open, false)
    now = 900
    w.up()
    assert.deepEqual(w.did, [])
  }
  const w = start()
  w.down()
  w.down('ShiftLeft')
  w.up('ShiftLeft')
  assert.ok(w.game.wheel.open, 'running does not count')
  w.game.wheel.close()
})
test('it goes by the key that was meant, so a changed key works', () => {
  const w = start({ codeOf: e => (e.code === 'KeyZ' ? 'KeyT' : ''), keyName: () => 'Z' })
  now = 0
  w.down()
  assert.match(middle(w), /Hold Z/)
  w.point(0, -60)
  now = 600
  w.up('KeyT')
  assert.ok(w.game.wheel.open)
  w.up('KeyZ')
  assert.deepEqual(w.did, ['wave'])
})
test('on a phone every one has a name under it, and a tap picks', () => {
  let open = null
  const w = start({ phone: true, button: (_, act) => (open = act) }),
    spokes = w.wheel.kids.filter(k => k.tag === 'button')
  assert.equal(spokes.length, 15)
  for (const b of spokes) assert.ok(b.kids.some(k => k.textContent?.length > 2))
  open()
  assert.equal(middle(w), 'Close')
  spokes[1].onclick()
  assert.deepEqual(w.did, ['clap'])
})
test('every emote and every sign has a drawing, and says what it is without one', () => {
  const w = start(),
    spokes = w.wheel.kids.filter(k => k.tag === 'button')
  assert.equal(spokes.length, 15)
  for (const b of spokes) {
    assert.ok(b.ariaLabel.length > 2)
    assert.doesNotMatch(b.kids[0].innerHTML, /undefined/, b.ariaLabel)
  }
  for (const name of SIGNS) assert.ok(ICONS[name], name)
  for (const [name, drawing] of Object.entries(ICONS)) assert.match(drawing, /^(<(path|circle|rect) [^<>]+\/>)+$/, name)
})
