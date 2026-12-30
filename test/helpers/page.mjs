// Just enough of a page for the real controls, Esc menu and suggestions box: elements that take children and events, dialogs,
// a browser that hands over the mouse, and a clock that only moves when told to.
class Node extends EventTarget {
  constructor(tag, page) {
    super()
    Object.assign(this, { tag, page, kids: [], dataset: {}, attrs: {}, hidden: false, open: false, textContent: '' })
    const has = new Set()
    this.classList = {
      add: c => has.add(c),
      remove: c => has.delete(c),
      contains: c => has.has(c),
      toggle: (c, on) => (on ? has.add(c) : has.delete(c)),
    }
  }
  append(...kids) {
    this.kids.push(...kids.filter(Boolean))
  }
  before() {}
  replaceChildren(...kids) {
    this.kids = kids.filter(Boolean)
  }
  replaceWith(node) {
    this.became = node
  }
  setAttribute(name, value) {
    this.attrs[name] = value
  }
  querySelector() {
    return null
  }
  matches(what) {
    return what.split(', ').includes(this.tag)
  }
  focus() {
    this.page.doc.activeElement = this
  }
  showModal() {
    this.open = true
  }
  close() {
    if (!this.open) return
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
  // Everything inside it, itself included.
  all() {
    return [this, ...this.kids.flatMap(k => k.all?.() ?? [])]
  }
}

function fakePage(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let now = 1000
  t.mock.method(performance, 'now', () => now)
  const page = { asked: 0, opened: 0, gives: true },
    win = new EventTarget(),
    doc = new EventTarget(),
    ids = {},
    $ = id => (ids[id] ??= new Node(id, page)),
    canvas = new Node('canvas', page),
    lock = on => {
      doc.pointerLockElement = on ? canvas : null
      doc.dispatchEvent(new Event('pointerlockchange'))
    }
  Object.assign(doc, {
    body: new Node('body', page),
    activeElement: null,
    pointerLockElement: null,
    hasFocus: () => true,
    querySelectorAll: () => [],
    querySelector: () => null,
    createElement: tag => new Node(tag, page),
    createElementNS: (_, tag) => new Node(tag, page),
    exitPointerLock: () => doc.pointerLockElement && lock(false),
  })
  canvas.requestPointerLock = () => {
    page.asked++
    if (page.gives) return (lock(true), Promise.resolve())
    doc.dispatchEvent(new Event('pointerlockerror'))
  }
  $('talk').hidden = true
  const saved = {}
  const put = (name, value) => {
    saved[name] = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
  }
  put('document', doc)
  put('window', { open: () => void page.opened++ })
  // Listeners that ask to hear a key first are kept apart, so an open dialog can come between them and the rest.
  const name = (type, first) => (first === true ? `first ${type}` : type)
  put('addEventListener', (type, f, first) => win.addEventListener(name(type, first), f))
  put('removeEventListener', (type, f, first) => win.removeEventListener(name(type, first), f))
  t.after(() => {
    for (const [name, was] of Object.entries(saved))
      if (was) Object.defineProperty(globalThis, name, was)
      else delete globalThis[name]
  })
  function key(type, k, code = k, more = {}) {
    let kept = false
    const make = type => {
      const e = Object.assign(new Event(type, { cancelable: true }), { key: k, code, ...more })
      e.stopPropagation = () => (kept = true)
      return e
    }
    win.dispatchEvent(make(`first ${type}`))
    const front = ['menu', 'card'].map($).find(n => n.open)
    if (!kept) front?.dispatchEvent(make(type))
    if (!kept) win.dispatchEvent(make(type))
  }
  const el = (tag, props = {}, ...kids) => {
    const node = Object.assign(new Node(tag, page), props)
    node.append(...kids)
    return node
  }
  return Object.assign(page, {
    ...{ $, doc, canvas, el },
    down: (k, code, more) => key('keydown', k, code, more),
    up: (k, code) => key('keyup', k, code),
    // The browser takes the mouse back, as it does for Esc.
    lose: () => lock(false),
    // You switch to another window.
    blur: () => win.dispatchEvent(new Event('blur')),
    loose: () => doc.body.classList.contains('loose'),
    wait(ms) {
      now += ms
      t.mock.timers.tick(ms)
    },
  })
}

// The real controls, cards and Esc menu on that page, started and holding the mouse.
export async function playing(t) {
  const page = fakePage(t),
    { $, el, canvas } = page,
    [{ listen }, { makePanels }, { default: menu }] = await Promise.all([
      import('../../public/walk/screen/controls.js'),
      import('../../public/walk/screen/panels.js'),
      import('../../public/walk/screen/menu.js'),
    ]),
    kept = {},
    game = {
      ...{ $, el, canvas, phone: false, mods: [], keys: new Set(), hotkeys: [], settings: [], cheat: {}, apps: [] },
      state: { started: true },
      me: { pos: { x: 12.4, z: -80.6 } },
      store: { get: (k, or) => kept[k] ?? or, set: (k, v) => (kept[k] = v) },
      busy: () => $('card').open || $('phone').open || $('menu').open,
      nearestBuilding: () => ({ name: 'Allard Hall' }),
      codeOf: e => e.code,
      campus: { name: 'UBC' },
      others: {},
    }
  game.card = makePanels(game).card
  const controls = listen(game, { KeyB: () => game.report() })
  game.resume = () => game.busy() || controls.resume()
  menu(game)
  controls.resume()
  page.wait(2000)
  return { ...page, page, game }
}
