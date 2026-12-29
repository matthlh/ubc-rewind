// The volleyball court without a browser: volley.js as it is, with a page, a body and other players that only do what it needs.
import * as THREE from 'three'
import { fair } from '../../public/walk/online/fair.js'
import { makePerson } from '../../public/walk/people/person.js'
import make from '../../public/walk/play/volley.js'
import { toCourt, toWorld } from '../../public/walk/play/volley-logic.js'
import { playGame } from '../../public/walk/play/volley-team.js'

const pen = new Proxy(
  {},
  { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {}, width: 1, data: { set() {} } })) },
)
class Part {
  constructor(tag) {
    Object.assign(this, { tag, dataset: {}, style: {}, kids: [], hears: {}, hidden: false, isConnected: true })
    this.classList = { toggle() {}, contains: () => false, add() {}, remove() {} }
  }
  append(...kids) {
    this.kids.push(...kids)
  }
  replaceChildren(...kids) {
    this.kids = kids
  }
  addEventListener(type, f) {
    ;(this.hears[type] ??= []).push(f)
  }
  fire(type, e = {}) {
    for (const f of this.hears[type] ?? []) f(e)
  }
  setAttribute() {}
  setPointerCapture() {}
  querySelector() {}
  getContext() {
    return pen
  }
  // Everything that can be read in it.
  get says() {
    return this.textContent ?? this.kids.map(k => k?.says ?? k).join('')
  }
}
const page = Object.assign(new Part('document'), {
  createElement: tag => new Part(tag),
  querySelectorAll: () => [],
  pointerLockElement: null,
})
globalThis.document ??= page
globalThis.addEventListener ??= () => {}
export { page }
// The same luck every time, so that a test that passes keeps passing.
let luck = 1
Math.random = () => (luck = (luck * 16807) % 2147483647) / 2147483647
export const lucky = n => (luck = n)

// Which game is played is kept once for everyone here, where each browser has its own: so everyone in a test plays the same one,
// and a new player starts at six a side.
// Someone at the court. id: who they are. at: [u, w]. known: how often they have done things, for the hints.
export function player({ id = 1, at = [-5, 0], phone = false, known = { seen: 1 } } = {}) {
  playGame(0)
  const [x, z] = toWorld(...at),
    canvas = new Part('canvas'),
    hud = new Part('hud'),
    buttons = {},
    cards = [],
    me = {
      ...{ pos: new THREE.Vector3(x, 0, z), yaw: 0, pitch: 0, up: 0, vy: 0, on: 0, act: '', speed: 0 },
      ...{ vx: 0, vz: 0, third: false },
    },
    body = makePerson(1),
    game = {
      ...{ id: 'ubcv', me, body, canvas, phone, scene: new THREE.Group(), camera: new THREE.PerspectiveCamera() },
      ...{ land: { at: () => 0 }, buildings: [], state: { started: true, year: 2026 }, hotkeys: [], cheat: {} },
      walls: {
        ...{ block() {}, tops: { add() {} }, look: () => null },
        step(p, dx, dz) {
          p.x += dx
          p.z += dz
        },
      },
      others: { id, people: new Map(), ears: [], ghosts: [] },
      store: { get: (_, or) => ({ ...or, ...known }), set() {} },
      hands: { item: null },
      busy: () => false,
      keyName: code => code,
      $: () => hud,
      el: (tag, what, ...kids) => {
        const p = Object.assign(new Part(tag), what)
        p.append(...kids.filter(Boolean))
        return p
      },
      button: name => (buttons[name] = new Part(name)),
      card: (name, ...kids) => cards.push({ name, kids }),
      wire: [], // who hears what this one says
      said: [],
      tell(k, n, to = 0) {
        const m = JSON.parse(JSON.stringify({ t: 'do', id, k, n, to }))
        game.said.push(m)
        for (const p of game.wire) if (!to || to === p.id) p.inbox.push(m)
      },
    },
    mod = make(game),
    fairly = fair(),
    self = { id, game, me, body, mod, hud, canvas, buttons, cards, inbox: [], volley: game.volley }
  return Object.assign(self, {
    get S() {
      return game.volley.S
    },
    get at() {
      return toCourt(me.pos.x, me.pos.z)
    },
    // Where they stand, and which way they look: [du, dw].
    put(u, w, face) {
      const [x, z] = toWorld(u, w)
      me.pos.set(x, me.up, z)
      if (!face) return
      const [x1, z1] = toWorld(u + face[0], w + face[1])
      me.yaw = Math.atan2(-(x1 - x), -(z1 - z))
    },
    jump() {
      if (!me.up) me.vy = 4.2
    },
    pickUp() {
      mod.offer().act()
    },
    run(dt = 1 / 60) {
      for (const m of self.inbox.splice(0)) {
        // As when a player hosts the lobby.
        const good = fairly(JSON.stringify(m))
        if (good) mod.hear(m.id, good)
      }
      // As you.js does it.
      if (me.vy || me.up) {
        me.up = Math.max(0, me.up + (me.vy - 6 * dt) * dt)
        me.vy -= 12 * dt
        if (!me.up) me.vy = 0
      }
      me.pos.y = me.up
      mod.move(dt)
      // As limbs.js does it.
      body.position.copy(me.pos)
      body.rotation.y = me.yaw
      body.userData.up = me.up
      body.userData.pose(me.act)
      body.userData.walk(me.speed, dt)
      for (const [n, p] of game.others.people) {
        const o = game.wire.find(q => q.id === n)
        if (!o) continue
        p.body.position.copy(o.me.pos)
        p.body.rotation.y = o.me.yaw
        p.body.userData.up = o.me.up
      }
      mod.update(dt)
    },
    // Frames until something is so, or null after so many seconds.
    until(so, most = 30, each) {
      for (let t = 0; t < most; t += 1 / 60) {
        if (so()) return t
        each?.(t)
        self.run()
      }
      return so() ? most : null
    },
  })
}
// They can see and hear each other.
export function together(...all) {
  for (const a of all)
    for (const b of all) {
      if (a === b || a.game.others.people.has(b.id)) continue
      a.game.others.people.set(b.id, { body: makePerson(b.id), to: true })
      a.game.wire.push(b)
    }
  for (const a of all) for (const b of all) if (a !== b) for (const f of a.game.others.ears) f({ t: 'who', id: b.id })
  return (seconds, each) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      for (const p of all) p.run()
      if (each?.(t)) return t
    }
    return null
  }
}
