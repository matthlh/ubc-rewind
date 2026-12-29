// Nobody's browser may connect to a stranger's before they said yes. This runs the real voice.js with a pretend page.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const stored = new Map()
class Node {
  constructor(props = {}, nodes = []) {
    Object.assign(this, { classList: { add() {}, toggle() {} }, style: { setProperty() {} }, setAttribute() {} }, props)
    this.nodes = nodes
  }
  append(...nodes) {
    this.nodes.push(...nodes.map(n => Object.assign(n, { parent: this })))
  }
  replaceChildren(...nodes) {
    this.nodes = nodes
  }
  remove() {
    this.parent.nodes = this.parent.nodes.filter(n => n !== this)
  }
  // Everything in here that says this.
  all(text) {
    return [this.textContent === text ? this : null, ...this.nodes.flatMap(n => n.all(text))].filter(Boolean)
  }
}
const track = { stop() {} }
globalThis.addEventListener = () => {}
globalThis.RTCPeerConnection = class {}
globalThis.MediaStream = class {}
globalThis.ResizeObserver = class {
  observe() {}
}
globalThis.AudioContext = class {
  state = 'running'
  resume = async () => {}
  suspend = async () => {}
  createAnalyser = () => ({ getFloatTimeDomainData() {} })
  createMediaStreamSource = () => ({ connect() {}, disconnect() {} })
}
globalThis.document = { body: new Node(), addEventListener() {}, querySelector() {}, pointerLockElement: null }
Object.defineProperty(globalThis, 'navigator', {
  value: { mediaDevices: { getUserMedia: async () => ({ getAudioTracks: () => [track] }) } },
})
const { default: make } = await import('../public/walk/online/voice.js')

// Someone in a lobby. how: how voice connects there.
function player(how, before) {
  stored.clear()
  if (before !== undefined) stored.set('rewind-hear', before)
  const sent = [],
    hud = new Node(),
    settings = [],
    game = {
      $: () => hud,
      el: (tag, props, ...nodes) => new Node(props, nodes),
      me: { pos: { x: 0, y: 0, z: 0 }, yaw: 0 },
      others: { ws: {}, people: new Map(), ears: [], send: m => sent.push(m) },
      lobby: { id: 1, voice: how, hushed: [], mutes: [], changed: new Set() },
      store: { get: (k, d) => stored.get(k) ?? d, set: (k, v) => stored.set(k, v) },
      ...{ settings, state: {}, phone: false, toast() {}, keyName: () => 'Y', busy: () => false },
    },
    voice = make(game)
  let now = 0
  return {
    ...{ game, hud },
    wait(seconds) {
      for (const end = now + seconds * 1000; now < end;) voice.update(0.1, (now += 100))
    },
    on: () => sent.filter(m => m.t === 'voice' && m.on).length > 0,
    asked: () => hud.all('Hear people').length > 0,
    press: text => hud.all(text)[0].onclick(),
    setting: () => settings[0].on(),
  }
}

test('in a lobby where browsers connect directly, nothing connects until you say yes', () => {
  const p = player('direct')
  p.wait(120)
  assert.equal(p.on(), false, 'waiting is not a yes')
  assert.ok(p.asked(), 'and the question stays')
  assert.equal(p.setting(), false)
  p.press('Hear people')
  p.wait(1)
  assert.ok(p.on())
  assert.ok(!p.asked())
  assert.ok(p.setting())
})

test('a new player is asked after their first day, and nothing connects before that', () => {
  const p = player('direct')
  p.game.guide = { newcomer: true }
  p.wait(60)
  assert.ok(!p.asked() && !p.on())
  p.game.guide.newcomer = false
  p.wait(1)
  assert.ok(p.asked() && !p.on())
  p.press('Hear people')
  p.wait(1)
  assert.ok(p.on())
})

test('no is kept, and so is a yes from before', () => {
  const p = player('direct')
  p.wait(1)
  p.press('No thanks')
  p.wait(60)
  assert.ok(!p.on() && !p.asked())
  assert.equal(stored.get('rewind-hear'), false)
  const again = player('direct', true)
  again.wait(1)
  assert.ok(again.on() && !again.asked())
})

test('turning on your microphone is a yes too, as the question says', async t => {
  const p = player('direct')
  t.after(() => p.game.voice.live && p.game.voice.speak())
  p.wait(1)
  const speaking = p.game.voice.speak()
  p.wait(1)
  await speaking
  assert.ok(p.game.voice.live)
  p.wait(1)
  assert.ok(p.on() && !p.asked())
})

test('through a relay nobody can find you, so you hear people at once unless you said no', () => {
  const p = player('relay')
  p.wait(1)
  assert.ok(p.on() && !p.asked())
  const no = player('relay', false)
  no.wait(60)
  assert.ok(!no.on())
})
