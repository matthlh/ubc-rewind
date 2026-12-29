// Achievements: what you have done, kept in this browser. The list is achievements-data.js.
// Other files call game.award?.(id) when something happens, and game.count?.(id, n) for anything that adds up. See mods.js.
import { ALONE } from '../../api.js'
import { ACHIEVEMENTS, BEACH, BUS_STOP, FACULTIES, PLACES } from './achievements-data.js'
import { HINTS } from './achievements-hints.js'
import { ITEMS } from './items-logic.js'
import { closest } from '../buildings/campus.js'
import { COSTUMES } from '../people/costumes.js'
import { LANDMARKS } from '../art/landmarks-data.js'
import { compass } from '../engine/maths.js'

const KEEP = 'rewind-progress'
const plain = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})

// store is { get(key, fallback), set(key, value) }. earned(a) hears about each achievement once, the moment it is done.
export class Progress {
  constructor(store, { list = ACHIEVEMENTS, earned = () => {} } = {}) {
    Object.assign(this, { store, list, earned })
    this.byId = new Map(list.map(a => [a.id, a]))
    this.counters = new Set(list.map(a => a.of ?? a.id))
    this.done = new Set()
    this.n = new Map()
    this.things = new Map()
    // Costumes that were everyone's from the start when you first played. See first-visit-logic.js.
    const kept = store.get('rewind-kept', [])
    this.kept = new Set(Array.isArray(kept) ? kept : [])
    this.read()
  }
  // Adds what is saved to what is known here, so two tabs never undo each other.
  read() {
    const saved = plain(this.store.get(KEEP, {}))
    for (const id of Array.isArray(saved.done) ? saved.done : []) if (this.byId.has(id)) this.done.add(id)
    for (const [id, n] of Object.entries(plain(saved.n)))
      if (this.counters.has(id) && Number.isFinite(n) && n > this.value(id)) this.n.set(id, n)
    for (const [id, list] of Object.entries(plain(saved.things)))
      if (this.counters.has(id) && Array.isArray(list))
        this.things.set(id, new Set([...(this.things.get(id) ?? []), ...list.filter(t => typeof t === 'string')]))
  }
  save() {
    this.read()
    this.store.set(KEEP, {
      done: [...this.done],
      n: Object.fromEntries(this.n),
      things: Object.fromEntries([...this.things].map(([id, set]) => [id, [...set]])),
    })
  }
  value(id) {
    return this.things.get(id)?.size || this.n.get(id) || 0
  }
  // How far along one is, never past its goal.
  of(a) {
    const goal = a.goal ?? 1
    return this.done.has(a.id) ? goal : Math.min(goal, this.value(a.of ?? a.id))
  }
  // Done, whatever the count says. True only the first time.
  award(id) {
    const a = this.byId.get(id)
    if (!a || this.done.has(id)) return false
    this.done.add(id)
    this.save()
    this.earned(a)
    return true
  }
  // n more of something. With a thing (a name or id), each different one counts once and n doesn't matter.
  count(id, n = 1, thing) {
    if (!this.counters.has(id)) return
    if (thing !== undefined) {
      const set = this.things.get(id) ?? new Set()
      if (set.has(String(thing))) return
      this.things.set(id, set.add(String(thing)))
      this.save()
    } else {
      if (!Number.isFinite(n) || n <= 0) return
      this.n.set(id, this.value(id) + n)
    }
    this.check(id)
  }
  // At least this many, for things another file already counts.
  reach(id, n) {
    if (!this.counters.has(id) || !Number.isFinite(n) || n <= this.value(id)) return
    this.n.set(id, n)
    this.check(id)
    this.save()
  }
  check(id) {
    for (const a of this.list) if ((a.of ?? a.id) === id && this.value(id) >= (a.goal ?? 1)) this.award(a.id)
  }
  has(id, thing) {
    return this.things.get(id)?.has(thing) ?? false
  }
}

const givers = c => ACHIEVEMENTS.filter(a => a.gives === c.id)
export const owns = (progress, c) =>
  Boolean(
    c.free ||
    progress?.kept.has(c.id) ||
    (c.at ? progress?.has('finds', c.id) : givers(c).some(a => progress?.done.has(a.id))),
  )
// What to do to get a costume, as the start of a sentence.
export const howTo = c =>
  c.at ? `Look ${c.area}` : c.free ? 'Yours from the start' : givers(c).find(a => !a.retired).how

const far = (a, n) => (a.unit === 'km' ? (n / 1000).toFixed(1).replace(/\.0$/, '') : Math.floor(n))

const RIDES = [
  ['bike', 'bike'],
  ['scooter', 'scooter'],
  ['board', 'longboard'],
]

export default function make(game) {
  const { el, $, me, body, land, store, state, project, buildings } = game
  const list = ACHIEVEMENTS.filter(a => !(ALONE && a.online))
  const queue = []
  const progress = new Progress(store, { list, earned: a => queue.push(a) })
  game.progress = progress
  game.award = id => progress.award(id)
  game.count = (id, n, thing) => progress.count(id, n, thing)

  /* ---------- The notice ---------- */
  const title = el('strong'),
    more = el('span'),
    notice = el('div', { className: 'earned', role: 'status' }, title, more)
  $('hud').append(notice)
  let shown = 0
  function announce(now) {
    if (shown && now > shown) {
      shown = 0
      notice.classList.remove('on')
    }
    if (shown || !queue.length || !state.started || game.busy()) return
    // Someone who has played for a while earns a lot at once the first time.
    const many = queue.length > 3 ? queue.splice(0) : null,
      a = many ? null : queue.shift(),
      gift = a && COSTUMES.find(c => c.id === a.gives)
    title.textContent = many ? `${many.length} achievements` : a.name
    more.textContent = many
      ? 'For what you had already done'
      : gift
        ? `Unlocked: ${gift.name}. ${game.phone ? 'It’s in your wardrobe' : 'It’s in the Esc menu, under Character'}`
        : a.how
    notice.classList.add('on')
    shown = now + 4800
  }

  /* ---------- Where to go for one ---------- */
  const nearest = list =>
    list.reduce((best, p) => {
      const d = Math.hypot(p.x - me.pos.x, p.z - me.pos.z)
      return best && best.d <= d ? best : { ...p, d }
    }, null)
  // In front of the building's door, or the middle of it.
  function front(b, name = b.name, say = name) {
    const d = b.doors.find(d => d.main) ?? b.doors[0],
      [x0, x1, z0, z1] = b.box
    return d ? { name, say, x: d.x + d.nx * 2, z: d.z + d.nz * 2 } : { name, say, x: (x0 + x1) / 2, z: (z0 + z1) / 2 }
  }
  const ride = (kind, name) => {
    const p = game.ride?.nearest(kind)
    return p && { ...p, name, say: `The nearest ${name.toLowerCase()}` }
  }
  // Where they lie at first. Someone may have carried one off since.
  const pickUp = (name, wanted) =>
    nearest(
      ITEMS.filter(([kind]) => wanted(kind)).map(([, x, z]) => ({ x, z, name, say: 'The nearest place to look' })),
    )
  // Three works are called Untitled, which says nothing as a place to go.
  const unread = (id, works) => nearest(works.filter(l => l.name !== 'Untitled' && !progress.has(id, l.name)))
  const faculty = () =>
    nearest(
      faculties
        .filter(b => !progress.has('faculties', b.id))
        .map(b => front(b, b.name, `${b.name}, for ${FACULTIES[b.id]},`)),
    )
  const cairn = () => game.cairn && { x: game.cairn.x, z: game.cairn.z, name: 'Engineers’ Cairn', say: 'The cairn' }
  const works = LANDMARKS.filter(l => l.about)
  const WHERE = {
    'ride-bike': () => ride('bike', 'Bike'),
    'ride-scooter': () => ride('scooter', 'Scooter'),
    'ride-board': () => ride('board', 'Longboard'),
    'ride-99': () => ({ ...BUS_STOP, say: 'The stop at UBC Exchange' }),
    'clock-tower': () => front(byId.get('VBL10376'), 'Ladner Clock Tower', 'The clock tower'),
    'found-wreck-beach': () => BEACH,
    farm: () => front(byId.get('VBL10245'), 'UBC Farm'),
    faculties: faculty,
    art: () => unread('art', works),
    'indigenous-art': () =>
      unread(
        'indigenous-art',
        works.filter(l => l.nation),
      ),
    cairn,
    'carried-e': cairn,
    'first-throw': () => pickUp('Something to throw', kind => kind !== 'marker'),
    'first-drawing': () => pickUp('Marker', kind => kind === 'marker'),
  }
  function tipFor(a) {
    const rides = RIDES.filter(([kind]) => !progress.has('rides', kind)).map(([, name]) => name)
    const hint = HINTS[a.id]?.({
      phone: game.phone,
      key: game.keyName,
      rides,
      guided: game.guide?.on && !game.guide.ready,
    })
    if (!hint) return null
    const place = here && WHERE[a.of ?? a.id]?.()
    if (!place) return { text: hint }
    const dx = place.x - me.pos.x,
      dz = place.z - me.pos.z,
      d = Math.max(10, Math.round(Math.hypot(dx, dz) / 10) * 10)
    return { text: `${hint} ${place.say ?? place.name} is ${d} m ${compass(dx, dz)} of you.`, place }
  }
  const wayButton = ({ x, z, name }) =>
    el('button', {
      type: 'button',
      textContent: 'Show the way',
      ariaLabel: `Show the way to ${name}`,
      onclick: () => {
        game.waypoint.set({ x, z, name })
        // This page can be in a card, on the phone or in the menu.
        game.closePhone?.()
        if ($('card').open) $('card').close()
        game.closeMenu?.()
      },
    })

  /* ---------- The page ---------- */
  function page(into) {
    const shown = list.filter(a => !a.retired || progress.done.has(a.id)),
      got = shown.filter(a => progress.done.has(a.id)).length
    // Several can share a hint. Only the first of them says it.
    const said = new Set()
    const row = a => {
      const done = progress.done.has(a.id),
        goal = a.goal ?? 1,
        n = progress.of(a),
        gift = COSTUMES.find(c => c.id === a.gives),
        hidden = a.secret && !done,
        tip = !done && !hidden ? tipFor(a) : null,
        fresh = tip && !said.has(tip.text)
      if (fresh) said.add(tip.text)
      return el(
        'li',
        { className: done ? 'done' : '' },
        el('strong', { textContent: hidden ? 'Secret' : a.name }),
        el('span', { textContent: hidden ? 'It’s somewhere on campus' : a.how }),
        gift && el('span', { className: 'gives', textContent: `${done ? 'Unlocked' : 'Unlocks'}: ${gift.name}` }),
        done
          ? el('em', { textContent: 'Done' })
          : goal > 1 &&
              !hidden &&
              el('em', { textContent: `${far(a, n)} of ${far(a, goal)}${a.unit ? ` ${a.unit}` : ''}` }),
        !done && goal > 1 && !hidden && el('progress', { max: goal, value: n, ariaLabel: a.name }),
        fresh && el('span', { className: 'tip', textContent: tip.text }),
        fresh && tip.place && game.waypoint && wayButton(tip.place),
      )
    }
    into.replaceChildren(
      el('p', { textContent: `${got} of ${shown.length} done` }),
      el('progress', { max: shown.length, value: got, ariaLabel: 'Achievements done' }),
      el('ul', { className: 'earned-list' }, ...shown.map(row)),
    )
  }
  ;(game.apps ??= []).push({
    id: 'achievements',
    name: 'Achievements',
    icon: 'M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0zM7.5 5.5H4.5c0 3 1 4.8 3.3 5M16.5 5.5h3c0 3-1 4.8-3.3 5M12 14v5M8.5 19.5h7',
    open: page,
  })
  game.achievements = page

  /* ---------- Watching the walk ---------- */
  const here = game.id === 'ubcv',
    byId = new Map(buildings.map(b => [b.id, b]))
  const places = here
    ? PLACES.map(p => {
        const spot = LANDMARKS.find(l => l.name === p.landmark),
          [x, z] = p.at ? project(...p.at) : [spot?.x, spot?.z]
        return { ...p, b: byId.get(p.building), x, z }
      })
    : []
  const towers = here ? LANDMARKS.filter(p => p.name === 'Searchlight tower') : []
  const faculties = here
    ? Object.keys(FACULTIES)
        .map(id => byId.get(id))
        .filter(Boolean)
    : []
  // How far you are from a building's walls, or Infinity if that is more than most.
  function toWalls(b, most) {
    const { x, z } = me.pos,
      [x0, x1, z0, z1] = b.box
    if (x < x0 - most || x > x1 + most || z < z0 - most || z > z1 + most) return Infinity
    return Math.min(...b.walls.map(w => closest(w, x, z).d))
  }
  const last = { x: me.pos.x, z: me.pos.z }
  let wait = 0,
    slow = 0,
    unsaved = 0
  function walked() {
    const d = Math.hypot(me.pos.x - last.x, me.pos.z - last.z)
    last.x = me.pos.x
    last.z = me.pos.z
    // Only on your own feet. A jump on the map or a cheat is no walk.
    if (d < 0.05 || d > 3 || game.ride?.kind || me.act === 'sit' || body.userData.limp || game.cheat?.fly) return
    progress.count('walk', d)
    if ((unsaved += d) < 25) return
    unsaved = 0
    progress.save()
  }
  function look() {
    const { x, z } = me.pos
    for (const p of places) {
      if (progress.done.has(p.id)) continue
      const d = p.b ? toWalls(p.b, p.near) : Math.hypot(p.x - x, p.z - z)
      if (d <= p.near && !(p.below && land.at(x, z) > p.below)) progress.award(p.id)
    }
    towers.forEach((p, i) => {
      if (Math.hypot(p.x - x, p.z - z) < 14) progress.count('searchlights', 1, `${i}`)
    })
    for (const b of faculties)
      if (!progress.has('faculties', b.id) && toWalls(b, 8) < 8) progress.count('faculties', 1, b.id)
    const { kind } = game.ride ?? {}
    if (kind) {
      progress.award(`ride-${kind}`)
      progress.count('rides', 1, kind)
    }
    if (['wave', 'dance', 'cheer'].includes(me.act)) progress.award('emote')
  }
  // These already save themselves, so what you did before achievements existed counts too.
  function saved() {
    if (store.get('rewind-race99', null) !== null) progress.award('beat-99')
    if (store.get('rewind-race-mall', null) !== null) progress.award('race-mall')
    if (store.get('rewind-cairn', 0) > 0) progress.award('cairn')
    if (Object.keys(plain(store.get('rewind-tokens', {}))).length) progress.award('left-something')
    progress.reach('spots', Object.keys(plain(plain(store.get('rewind-spots', {})).found)).length)
  }
  saved()
  globalThis.addEventListener?.('pagehide', () => progress.save())
  return {
    update(dt, now) {
      announce(now)
      if (!state.started || (wait -= dt) > 0) return
      wait = 0.25
      walked()
      if (!game.cheat?.fly) look()
      if (slow++ % 8 === 0) saved()
    },
  }
}
