// Your own timetable and the walk between classes. Every class here is made up: "Sample class A" and so on.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Network } from '../public/walk/crowd/crowd-plan.js'
import { WALK } from '../public/walk/people/pace.js'
import { placesOf, search } from '../public/walk/screen/map-places.js'
import { drawWay, wayAt } from '../public/walk/screen/map-marks.js'
import { toScreen } from '../public/walk/screen/map-tiles.js'
import { distance, reachable, THERE } from '../public/walk/screen/waypoint-logic.js'
import makeTimetable from '../public/walk/screen/phone-timetable.js'
import {
  boxTime,
  clashes,
  clear,
  gameSeconds,
  KEY,
  LABEL,
  legs,
  load,
  MOST,
  nextClass,
  onDay,
  outside,
  put,
  REACH,
  readTime,
  REAL_WALK,
  realMinutes,
  save,
  sayLeg,
  SPARE,
  stopsOf,
  tidy,
  tour,
  wayBetween,
  wayFrom,
  without,
} from '../public/walk/screen/timetable-logic.js'
import { buildings, read } from './helpers/campus.mjs'

const all = buildings(),
  places = placesOf({ buildings: all, landmarks: false }).filter(p => p.b),
  paths = read('ubcv.paths'),
  net = new Network(paths),
  byCode = code => search(places, code)[0],
  HEBB = byCode('HEBB'),
  BUCH = byCode('BUCH'),
  FSC = byCode('FSC'),
  MON = 1,
  TUE = 2,
  WED = 3,
  FRI = 5
// A made-up Monday: A at Hebb, B at Buchanan, C at Forest Sciences. Nobody's real timetable.
const sample = () => [
  { days: [MON, WED, FRI], start: 600, end: 650, place: HEBB.id, label: 'Sample class A' },
  { days: [MON, WED, FRI], start: 660, end: 710, place: BUCH.id, label: 'Sample class B' },
  { days: [MON], start: 840, end: 920, place: FSC.id, label: 'Sample class C' },
]
// What engine/store.js is to the game, kept in memory, and writing down everything it is asked to keep.
function fakeStore() {
  const kept = new Map(),
    writes = []
  return {
    kept,
    writes,
    get: (k, d) => (kept.has(k) ? (JSON.parse(kept.get(k)) ?? d) : d),
    set: (k, v) => {
      writes.push(k)
      kept.set(k, JSON.stringify(v))
    },
  }
}

test('the sample buildings are found by their codes in the game’s own list', () => {
  assert.equal(HEBB.name, 'Hebb Building')
  assert.equal(BUCH.name, 'Buchanan Building')
  assert.equal(FSC.name, 'Forest Sciences Centre')
})

test('times are read however they are typed, and bad ones are refused', () => {
  const good = { 9: 540, '9:30': 570, '09:30': 570, '0930': 570, '9.30': 570, '2:30 pm': 870, '2pm': 840, '14:30': 870 }
  for (const [text, minutes] of Object.entries(good)) assert.equal(readTime(text), minutes, text)
  assert.equal(readTime('12 am'), 0)
  assert.equal(readTime('12:15 PM'), 735)
  assert.equal(readTime(600), 600)
  for (const bad of ['', 'noon', '25:00', '9:75', '13 pm', '0 am', '-1', '9:3', null, undefined, 1440, 9.5])
    assert.equal(readTime(bad), null, String(bad))
  assert.equal(boxTime(570), '09:30')
  assert.equal(readTime(boxTime(1439)), 1439)
})

test('a class is tidied, and what is wrong is said in words', () => {
  const ok = tidy(
    { days: ['5', 1, 1, 3], start: '10:00', end: '10:50', place: HEBB.id, label: '  Sample   class A\n' },
    places,
  )
  assert.deepEqual(ok, {
    ok: true,
    entry: { days: [MON, WED, FRI], start: 600, end: 650, place: HEBB.id, label: 'Sample class A' },
  })
  const typed = { days: [MON], start: '10:00', end: '10:50', place: HEBB.id, label: '' }
  assert.match(tidy({ ...typed, place: 'nowhere' }, places).why, /building/)
  assert.match(tidy({ ...typed, place: undefined }, places).why, /building/)
  assert.match(tidy({ ...typed, days: [] }, places).why, /day/)
  assert.match(tidy({ ...typed, days: [7, -1, 'x'] }, places).why, /day/)
  assert.match(tidy({ ...typed, start: 'soon' }, places).why, /start time/)
  assert.match(tidy({ ...typed, end: '' }, places).why, /end time/)
  assert.match(tidy({ ...typed, start: '11:00' }, places).why, /ends before it starts/)
  assert.match(tidy({ ...typed, end: '10:00' }, places).why, /ends before it starts/)
  assert.equal(tidy(null, places).ok, false)
  assert.equal(tidy({ ...typed, label: 'x'.repeat(200) }, places).entry.label.length, LABEL)
})

test('classes that overlap on a shared day are refused, and others are not', () => {
  const list = sample(),
    typed = { days: [MON], start: '10:30', end: '11:30', place: FSC.id, label: 'Sample class D' }
  assert.deepEqual(clashes(list, tidy(typed, places).entry).map(c => c.label), ['Sample class A', 'Sample class B']) // prettier-ignore
  const no = put(list, typed, places)
  assert.equal(no.ok, false)
  assert.match(no.why, /same time as Sample class A, 10:00 am to 10:50 am/)
  // The same hours on a day with nothing on are fine, and so is starting the minute another ends.
  assert.equal(put(list, { ...typed, days: [TUE] }, places).ok, true)
  assert.equal(put(list, { ...typed, start: '10:50', end: '11:00' }, places).ok, true)
  // Changing a class does not run into itself, but still runs into the others.
  assert.equal(put(list, { ...list[0], end: 655 }, places, 0).ok, true)
  assert.equal(put(list, { ...list[0], end: 700 }, places, 0).ok, false)
  // Nothing given is changed.
  assert.deepEqual(list, sample())
  const added = put(list, { ...typed, days: [TUE] }, places).list
  assert.equal(added.length, 4)
  assert.deepEqual(without(added, 3), sample())
  let full = []
  for (let i = 0; i < MOST; i++) full = put(full, { days: [i % 7], start: 480 + Math.floor(i / 7) * 60, end: 530 + Math.floor(i / 7) * 60, place: HEBB.id }, places).list // prettier-ignore
  assert.equal(full.length, MOST)
  assert.match(put(full, { days: [MON], start: 1300, end: 1310, place: HEBB.id }, places).why, /most classes/)
})

test('a day comes out in order, with the next class', () => {
  const list = [sample()[2], sample()[1], sample()[0]]
  assert.deepEqual(onDay(list, MON).map(c => c.label), ['Sample class A', 'Sample class B', 'Sample class C']) // prettier-ignore
  assert.deepEqual(onDay(list, MON).map(c => c.at), [2, 1, 0]) // prettier-ignore
  assert.deepEqual(onDay(list, WED).map(c => c.label), ['Sample class A', 'Sample class B']) // prettier-ignore
  assert.deepEqual(onDay(list, TUE), [])
  assert.deepEqual(
    [nextClass(list, MON, 500).label, nextClass(list, MON, 500).on, nextClass(list, MON, 500).in],
    ['Sample class A', false, 100],
  )
  assert.equal(nextClass(list, MON, 620).on, true)
  assert.equal(nextClass(list, MON, 650).label, 'Sample class B')
  assert.equal(nextClass(list, MON, 920), null)
  assert.equal(nextClass(list, TUE, 0), null)
})

test('the way between two buildings follows the real campus paths, door to door', () => {
  const way = wayBetween(net, HEBB.id, BUCH.id),
    doorsOf = id => net.doors.filter(d => d.building === id),
    straight = Math.hypot(way.from.x - way.door.x, way.from.z - way.door.z)
  assert.ok(doorsOf(HEBB.id).includes(way.from) && doorsOf(BUCH.id).includes(way.door))
  // Along paths it is longer than a straight line, but not absurdly so.
  assert.ok(way.metres >= straight - 0.5, `${way.metres} m is under the straight ${straight} m`)
  assert.ok(way.metres < straight * 2.5, `${way.metres} m against ${straight} m straight`)
  // The line is that walk: it starts and ends on the paths by the two doors, and adds up to the same length.
  assert.equal(way.line.length % 2, 0)
  let sum = 0
  for (let i = 2; i < way.line.length; i += 2)
    sum += Math.hypot(way.line[i] - way.line[i - 2], way.line[i + 1] - way.line[i - 1])
  assert.ok(Math.abs(sum - way.metres) < 1, `${sum} is not ${way.metres}`)
  assert.equal(way.line[0], net.x[way.from.node])
  assert.equal(way.line.at(-1), net.z[way.door.node])
  // No other pair of doors is shorter.
  for (const a of doorsOf(HEBB.id))
    for (const b of doorsOf(BUCH.id)) assert.ok(!(net.walk(a.node, b.node)?.metres < way.metres - 1e-3))
  // Much the same going back, nothing for staying put, and no way to a building that is not on the paths.
  const back = wayBetween(net, BUCH.id, HEBB.id)
  assert.ok(Math.abs(back.metres - way.metres) < way.metres * 0.25, `${back.metres} back, ${way.metres} there`)
  assert.equal(wayBetween(net, HEBB.id, HEBB.id).metres, 0)
  assert.equal(wayBetween(net, HEBB.id, 'nowhere'), null)
  assert.equal(wayBetween(net, 'nowhere', HEBB.id), null)
})

test('there is a way from where you stand to your first class, if you are near a path', () => {
  // Standing a few steps from a door of Hebb, heading for Buchanan.
  const from = net.doors.find(d => d.building === HEBB.id),
    way = wayFrom(net, from.x + 3, from.z + 2, BUCH.id),
    between = wayBetween(net, HEBB.id, BUCH.id)
  assert.deepEqual(way.line.slice(0, 2), [from.x + 3, from.z + 2])
  assert.equal(way.door.building, BUCH.id)
  assert.deepEqual(way.line.slice(-2), [net.x[way.door.node], net.z[way.door.node]])
  let sum = 0
  for (let i = 2; i < way.line.length; i += 2) sum += Math.hypot(way.line[i] - way.line[i - 2], way.line[i + 1] - way.line[i - 1]) // prettier-ignore
  assert.ok(Math.abs(sum - way.metres) < 1, `${sum} is not ${way.metres}`)
  // About as far as from the building itself: it may leave by another door, so allow for the building's own size.
  assert.ok(Math.abs(way.metres - between.metres) < 150, `${way.metres} m from the door, ${between.metres} m between`)
  // Far out at sea there is no path near, and a building with no door has no way to it.
  assert.equal(wayFrom(net, 90000, 90000, BUCH.id), null)
  assert.equal(wayFrom(net, from.x, from.z, 'nowhere'), null)
})

test('each change of class has its length, its time at a real walk, and whether it is tight', () => {
  const list = sample(),
    [ab, bc] = legs(net, list, MON),
    way = wayBetween(net, HEBB.id, BUCH.id)
  assert.equal(legs(net, list, MON).length, 2)
  assert.deepEqual([ab.from.label, ab.to.label, ab.gap], ['Sample class A', 'Sample class B', 10])
  assert.deepEqual([bc.from.label, bc.to.label, bc.gap], ['Sample class B', 'Sample class C', 130])
  assert.equal(ab.metres, way.metres)
  assert.equal(ab.walk, way.metres / REAL_WALK / 60)
  assert.equal(realMinutes(REAL_WALK * 600), 10)
  assert.equal(gameSeconds(WALK * 30), 30)
  assert.ok(gameSeconds(way.metres) < realMinutes(way.metres) * 60, 'the game’s walk is quicker than a real one')
  assert.equal(ab.spare, ab.gap - ab.walk)
  assert.equal(bc.state, 'ok')
  // The same walk with less and less time for it.
  const need = Math.ceil(ab.walk),
    withGap = gap => legs(net, [list[0], { ...list[1], start: 650 + gap, end: 760 }], MON)[0]
  assert.equal(withGap(need + SPARE + 1).state, 'ok')
  assert.equal(withGap(need).state, 'tight')
  assert.equal(withGap(need - 1).state, 'late')
  assert.match(sayLeg(withGap(need + SPARE + 1)), /^\d+0 m, about \d+ min at a real walk\. \d+ min between classes\.$/)
  assert.match(sayLeg(withGap(need)), /^Tight: /)
  assert.match(sayLeg(withGap(need - 1)), /^Not enough time: /)
  // Two classes in one building, and one in a building the paths do not reach.
  const same = legs(net, [list[0], { ...list[1], place: HEBB.id }], MON)[0]
  assert.deepEqual([same.metres, same.state, sayLeg(same)], [0, 'ok', 'Same building. 10 min between classes.'])
  const doorless = places.find(p => !net.doors.some(d => d.building === p.id))
  assert.ok(doorless, 'every building has a door on the paths now, so this part of the test needs another example')
  const lost = legs(net, [list[0], { ...list[1], place: doorless.id }], MON)[0]
  assert.deepEqual([lost.metres, lost.state], [null, 'lost'])
  assert.match(sayLeg(lost), /^No path found/)
  assert.deepEqual(legs(net, list, TUE), [])
})

test('it is saved through the store, loaded back checked, and cleared', () => {
  const store = fakeStore()
  assert.deepEqual(load(store, places), [])
  save(store, sample())
  assert.deepEqual(load(store, places), sample())
  assert.deepEqual(JSON.parse(store.kept.get(KEY)), sample())
  // What is there may be old or changed by hand: only classes that still make sense come back.
  store.kept.set(
    KEY,
    JSON.stringify([
      sample()[0],
      { days: [MON], start: 610, end: 640, place: BUCH.id, label: 'Overlaps A' },
      { days: [MON], start: 700, end: 650, place: BUCH.id },
      { days: [MON], start: 700, end: 750, place: 'a building that is gone' },
      'rubbish',
      null,
      sample()[2],
    ]),
  )
  assert.deepEqual(load(store, places), [sample()[0], sample()[2]])
  store.kept.set(KEY, '{"not":"a list"}')
  assert.deepEqual(load(store, places), [])
  save(store, sample())
  clear(store)
  assert.equal(store.kept.get(KEY), 'null')
  assert.ok(!store.kept.get(KEY).includes('Sample'))
  assert.deepEqual(load(store, places), [])
  assert.deepEqual([...new Set(store.writes)], [KEY])
})

test('a walk goes from stop to stop as you reach each door', () => {
  const stops = stopsOf(net, sample(), MON, places)
  assert.deepEqual(stops.map(s => [s.label, s.name]), [['Sample class A', 'Hebb Building'], ['Sample class B', 'Buchanan Building'], ['Sample class C', 'Forest Sciences Centre']]) // prettier-ignore
  assert.equal(stops[0].line, null)
  assert.deepEqual(stops[1].line, wayBetween(net, HEBB.id, BUCH.id).line)
  // The mark sits on the door the way ends at.
  const there = wayBetween(net, HEBB.id, BUCH.id).door
  assert.deepEqual([stops[1].x, stops[1].z], [there.x, there.z])
  assert.ok(Math.hypot(stops[1].line.at(-2) - there.x, stops[1].line.at(-1) - there.z) < REACH)
  const walk = tour(stops)
  assert.equal(walk.next, stops[0])
  assert.equal(walk.step(stops[0].x + REACH + 5, stops[0].z), null)
  assert.equal(walk.step(stops[2].x, stops[2].z), null, 'a later stop does not count yet')
  assert.equal(walk.step(stops[0].x + REACH - 1, stops[0].z), stops[0])
  assert.equal(walk.next, stops[1])
  // Any door of the building will do.
  const other = stops[1].doors.at(-1)
  assert.equal(walk.step(other.x, other.z), stops[1])
  assert.equal(walk.left, 1)
  assert.equal(walk.step(stops[2].x, stops[2].z), stops[2])
  assert.deepEqual([walk.next, walk.done, walk.step(0, 0)], [null, true, null])
  // Starting at the first class heads for the second.
  assert.equal(tour(stops, 1).next, stops[1])
  assert.equal(tour(stops.slice(0, 1), 1).done, true)
  assert.deepEqual(stopsOf(net, sample(), TUE, places), [])
})

test('the way leads to the very door, and never ends by itself before the walk has moved on', () => {
  for (const d of net.doors) {
    const b = all.find(b => b.id === d.building),
      spot = outside(b, d)
    assert.deepEqual(reachable(spot, all), spot, `${b.name}: the spot outside a door is inside a building`)
    assert.ok(distance(spot, d) + THERE < REACH, b.name)
  }
})

/* ---------- The app itself, on a page made of plain objects ---------- */
// Just enough of a page for the app to build its buttons and boxes on. Nothing is drawn. Like a browser, append and
// replaceChildren turn anything that is not a node into words, so null shows up as "null".
const nodes = kids => kids.map(k => (k?.tag ? k : String(k)))
function fakeEl(tag, props = {}, ...kids) {
  const node = {
    tag,
    kids: [],
    attrs: {},
    isConnected: true,
    classList: { add: c => (node.className = `${node.className ?? ''} ${c}`.trim()) },
    setAttribute: (k, v) => (node.attrs[k] = String(v)),
    focus() {},
    click: () => node.onclick?.(),
    append: (...more) => node.kids.push(...nodes(more)),
    replaceChildren: (...more) => (node.kids = nodes(more)),
    get everything() {
      return node.kids.flatMap(k => (typeof k === 'string' ? [] : [k, ...k.everything]))
    },
    querySelector: what =>
      node.everything.find(n =>
        what[0] === '.' ? ` ${n.className} `.includes(` ${what.slice(1)} `) : n.tag === what,
      ) ?? null,
    get text() {
      return (node.textContent ?? '') + node.kids.map(k => (typeof k === 'string' ? k : k.text)).join(' ')
    },
  }
  Object.assign(node, props)
  node.append(...kids.filter(Boolean))
  return node
}
// A game where everything that could tell anyone anything throws if it is so much as looked at.
// Like waypoint.js: it moves a spot inside a building to its doorstep.
const fakeWaypoint = () => ({
  at: null,
  set({ x, z, name }) {
    this.at = { ...reachable({ x, z }, all), name }
  },
  clear() {
    this.at = null
  },
})
const TELLS = ['tell', 'others', 'memories', 'invite', 'report', 'lobby', 'voice', 'hear', 'share']
function fakeGame() {
  const said = [],
    went = [],
    base = {
      id: 'ubcv',
      el: fakeEl,
      me: { pos: { x: 0, z: 0 } },
      store: fakeStore(),
      buildings: all,
      landmarks: false,
      mods: [],
      waypoint: fakeWaypoint(),
      state: { latest: 2026 },
      clock: { day: MON, minutes: 500 },
      toast: text => said.push(text),
      closePhone() {},
      setYear() {},
      unproject: () => [0, 0],
      arrive: spot => went.push(spot),
    }
  return {
    said,
    went,
    base,
    game: new Proxy(base, {
      get(target, k) {
        if (TELLS.includes(k)) throw new Error(`The timetable touched game.${k}`)
        return target[k]
      },
    }),
  }
}
const STRAY = /null|false|undefined/ // what a browser makes of something that should have been left out
const settle = () => new Promise(done => setTimeout(done, 20))

test('the app adds, shows, walks and clears a made-up timetable, and tells nobody', async t => {
  const asked = [],
    real = globalThis.fetch
  globalThis.fetch = async (...args) => {
    asked.push(args)
    return { ok: true, json: async () => read('ubcv.paths') }
  }
  t.after(() => (globalThis.fetch = real))
  const { game, base, said, went } = fakeGame(),
    mod = makeTimetable(game),
    app = base.apps.find(a => a.id === 'timetable'),
    page = fakeEl('div'),
    press = text => page.everything.find(n => n.tag === 'button' && n.textContent === text).click(),
    boxes = () => page.everything.filter(n => n.tag === 'input')
  base.mods.push(mod)
  const led = () => base.waypoint.at,
    bay = (id, door) => outside(places.find(p => p.id === id).b, door)
  assert.equal(app.name, 'Timetable')
  assert.equal(asked.length, 0, 'nothing is asked for before the app is opened')
  assert.deepEqual([wayAt(game), base.waypoint.at], [null, null])
  app.open(page)
  await settle()
  assert.match(page.text, /Saved only on this device/)
  assert.match(page.text, /No classes on Monday yet/)
  assert.doesNotMatch(page.text, STRAY)

  async function add({ label, find, start, end }) {
    press('Add a class')
    const [building, ...rest] = boxes(),
      times = rest.filter(n => n.type === 'time'),
      name = rest.find(n => n.type === 'text')
    building.value = find
    building.oninput()
    page.querySelector('.map-found').querySelector('button').click()
    times[0].value = start
    times[1].value = end
    name.value = label
    page.querySelector('form').onsubmit({ preventDefault() {} })
    await settle()
  }
  // A class with no building is refused, in words, and nothing is saved.
  press('Add a class')
  assert.doesNotMatch(page.text, STRAY)
  page.querySelector('form').onsubmit({ preventDefault() {} })
  assert.match(page.querySelector('.timetable-wrong').textContent, /Pick a building/)
  assert.equal(base.store.kept.has(KEY), false)
  press('Cancel')

  await add({ label: 'Sample class B', find: 'BUCH', start: '11:00', end: '11:50' })
  await add({ label: 'Sample class A', find: 'hebb', start: '10:00', end: '10:50' })
  assert.deepEqual(JSON.parse(base.store.kept.get(KEY)), [
    { days: [MON], start: 660, end: 710, place: BUCH.id, label: 'Sample class B' },
    { days: [MON], start: 600, end: 650, place: HEBB.id, label: 'Sample class A' },
  ])
  const shown = page.text
  assert.doesNotMatch(shown, STRAY)
  assert.ok(shown.indexOf('Sample class A') < shown.indexOf('Sample class B'), 'the day is in order')
  assert.match(shown, /Next class: Sample class A, 10:00 am, Hebb Building/)
  assert.match(shown, /\d+0 m, about \d+ min at a real walk\. 10 min between classes\./)

  // Walking it: the first class is marked, then the second with the way to it, then nothing.
  press('Walk this route')
  await settle()
  const stops = stopsOf(net, load(base.store, places), MON, places)
  // You stand at 0, 0, by the paths in the middle of campus, so there is a way to the first class too.
  const first = wayFrom(net, 0, 0, HEBB.id)
  assert.ok(first, 'this test needs a path within reach of 0, 0')
  assert.deepEqual(led(), { ...bay(HEBB.id, first.door), name: 'Hebb Building' })
  assert.deepEqual(wayAt(game), first.line)
  assert.deepEqual(first.line.slice(0, 2), [0, 0])
  assert.match(said.at(-1), /^Next: Sample class A, 10:00 am at Hebb Building/)
  assert.deepEqual(went, [], 'walking it does not move you')
  mod.update(0.016, 1000)
  assert.equal(led().name, 'Hebb Building')
  Object.assign(base.me.pos, { x: first.door.x, z: first.door.z })
  mod.update(0.016, 2000)
  assert.equal(led().name, 'Buchanan Building')
  assert.deepEqual(wayAt(game), stops[1].line)
  assert.match(said.at(-1), /^You are at Hebb Building\. Next: Sample class B, 11:00 am at Buchanan Building/)
  Object.assign(base.me.pos, { x: stops[1].x, z: stops[1].z })
  mod.update(0.016, 3000)
  assert.deepEqual([wayAt(game), base.waypoint.at], [null, null])
  assert.match(said.at(-1), /last class of the day/)

  assert.doesNotMatch(page.text, STRAY)

  // Starting at the first class puts you at that building, and heads for the second.
  app.open(page)
  press('Start at my first class')
  await settle()
  assert.deepEqual(went, [HEBB.id])
  assert.equal(led().name, 'Buchanan Building')

  // Clearing asks first, then leaves nothing behind and stops the walk.
  app.open(page)
  press('Clear my timetable')
  assert.ok(base.store.kept.get(KEY).includes('Sample class A'), 'not until you say yes')
  press('Yes, clear it')
  assert.equal(base.store.kept.get(KEY), 'null')
  assert.deepEqual([wayAt(game), base.waypoint.at], [null, null])
  assert.match(page.text, /No classes on Monday yet/)
  assert.doesNotMatch(page.text, /Sample class/)

  // All it ever asked the web for is the campus's file of paths, with nothing sent along. It kept one thing, in the store.
  assert.deepEqual(asked, [['/campuses/ubcv.paths.json']])
  assert.deepEqual([...new Set(base.store.writes)], [KEY])
})

test('stopping the way, or being shown another, ends the walk, and only its own way is ever cleared', async t => {
  const real = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => read('ubcv.paths') })
  t.after(() => (globalThis.fetch = real))
  const { game, base, said } = fakeGame(),
    way = base.waypoint
  save(base.store, sample())
  const mod = makeTimetable(game),
    page = fakeEl('div'),
    app = base.apps.find(a => a.id === 'timetable'),
    press = text => page.everything.find(n => n.tag === 'button' && n.textContent === text)?.click()
  base.mods.push(mod)
  async function start() {
    Object.assign(base.me.pos, { x: 0, z: 0 })
    app.open(page)
    press('Walk this route')
    await settle()
    assert.equal(way.at.name, 'Hebb Building')
  }
  // Stop showing the way, in the Map app.
  await start()
  way.clear()
  const before = said.length
  mod.update(0.016, 1)
  assert.deepEqual([wayAt(game), way.at, said.length], [null, null, before])
  app.open(page)
  assert.doesNotMatch(page.text, /Walking: next/)
  // Show the way to somewhere else: that one is left alone.
  await start()
  way.set({ x: 500, z: 500, name: 'Elsewhere' })
  mod.update(0.016, 2)
  assert.deepEqual([wayAt(game), way.at.name], [null, 'Elsewhere'])
  app.open(page)
  press('Clear my timetable')
  press('Yes, clear it')
  assert.equal(way.at.name, 'Elsewhere')
  // Its own ends with the walk.
  save(base.store, sample())
  makeTimetable(game)
  const second = base.apps.at(-1)
  second.open(page)
  press('Walk this route')
  await settle()
  assert.equal(way.at.name, 'Hebb Building')
  second.open(page)
  press('Stop the walk')
  assert.equal(way.at, null)
})

test('when the campus paths do not load it says so, and marks nothing', async t => {
  const real = globalThis.fetch
  globalThis.fetch = async () => {
    throw new Error('offline')
  }
  t.after(() => (globalThis.fetch = real))
  const { game, base, said, went } = fakeGame()
  save(base.store, sample())
  const mod = makeTimetable(game),
    page = fakeEl('div')
  base.mods.push(mod)
  base.apps.find(a => a.id === 'timetable').open(page)
  await settle()
  assert.match(page.text, /Sample class A/)
  assert.match(page.text, /The campus paths did not load, so there is no route\./)
  page.everything.find(n => n.textContent === 'Walk this route').click()
  await settle()
  assert.match(said.at(-1), /paths did not load/)
  assert.deepEqual([wayAt(game), base.waypoint.at], [null, null])
  assert.deepEqual(went, [])
  mod.update(0.016, 1000)
})

test('paths that did not load are asked for again the next time the app opens, and only then', async t => {
  const real = globalThis.fetch,
    answers = [async () => ({ ok: false }), async () => ({ ok: true, json: async () => read('ubcv.paths') })]
  let asked = 0
  globalThis.fetch = () => answers[Math.min(asked++, 1)]()
  t.after(() => (globalThis.fetch = real))
  const { game, base } = fakeGame()
  save(base.store, sample())
  makeTimetable(game)
  const app = base.apps.find(a => a.id === 'timetable'),
    page = fakeEl('div')
  app.open(page)
  await settle()
  assert.match(page.text, /did not load/)
  assert.equal(asked, 1)
  app.open(page)
  assert.match(page.text, /Finding the way/, 'it is trying, so it does not say it failed')
  await settle()
  assert.match(page.text, /at a real walk/)
  assert.doesNotMatch(page.text, /did not load/)
  app.open(page)
  await settle()
  assert.equal(asked, 2, 'once they are here they are kept')
})

// A canvas that only does the sums: where each point of a line ends up on the screen.
function fakeCanvas() {
  let m = [1, 0, 0, 1, 0, 0]
  const kept = [],
    points = [],
    by = ([a, b, c, d, e, f]) => (m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]), // prettier-ignore
    at = (x, y) => points.push([m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]])
  return {
    points,
    save: () => kept.push(m),
    restore: () => (m = kept.pop()),
    translate: (x, y) => by([1, 0, 0, 1, x, y]),
    scale: (x, y) => by([x, 0, 0, y, 0, 0]),
    rotate: r => by([Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]),
    beginPath() {},
    stroke() {},
    moveTo: at,
    lineTo: at,
  }
}
test('the way is drawn where the maps put everything else', () => {
  const line = wayBetween(net, HEBB.id, BUCH.id).line
  // The corner map, turned to face the way you look, and the big map, which is not turned.
  for (const v of [
    { x: -120, z: -260, scale: 1.09, turn: 2.2, w: 196, h: 196, cx: 98, cy: 117.6 },
    { x: -80, z: -300, scale: 3.4, turn: 0, w: 1800, h: 1200, cx: 900, cy: 600 },
  ]) {
    const g = fakeCanvas()
    drawWay(g, v, line, 4)
    assert.equal(g.points.length, line.length / 2)
    g.points.forEach(([x, y], i) => {
      const [sx, sy] = toScreen(v, line[i * 2], line[i * 2 + 1])
      assert.ok(Math.hypot(x - sx, y - sy) < 1e-6, `point ${i} is at ${x}, ${y}, not ${sx}, ${sy}`)
    })
    assert.equal(g.lineWidth, 4 / v.scale)
  }
  // Nothing to draw: no line, or a single point.
  const none = fakeCanvas()
  drawWay(none, { x: 0, z: 0, scale: 1, turn: 0, cx: 0, cy: 0 }, null)
  drawWay(none, { x: 0, z: 0, scale: 1, turn: 0, cx: 0, cy: 0 }, [1, 2])
  assert.deepEqual(none.points, [])
})

test('nothing in the timetable’s files can send it anywhere', () => {
  const code = name => readFileSync(new URL(`../public/walk/screen/${name}`, import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '') // prettier-ignore
  const app = code('phone-timetable.js'),
    logic = code('timetable-logic.js')
  for (const [name, text] of [
    ['phone-timetable.js', app],
    ['timetable-logic.js', logic],
  ]) {
    // prettier-ignore
    for (const banned of [
      /game\.tell|\btell\(/,
      /\bothers\b/,
      /\.send\(/,
      /memories/,
      /api\.js|online\//,
      /invite|report\(/,
      /XMLHttpRequest|WebSocket|sendBeacon|EventSource|postMessage|BroadcastChannel/,
      /localStorage|sessionStorage|indexedDB|document\.cookie/,
      /location\.|history\.|\bhref\b|window\.open/,
    ])
      assert.doesNotMatch(text, banned, `${name} has ${banned}`)
  }
  assert.doesNotMatch(logic, /fetch/)
  // One request, for the campus's own paths, with no second argument to carry anything.
  assert.deepEqual(app.match(/fetch\([^)]*\)/g), ['fetch(`/campuses/${game.id}.paths.json`)'])
  // And no message between players was added for it.
  assert.doesNotMatch(readFileSync(new URL('../public/walk/online/fair.js', import.meta.url), 'utf8'), /timetable/i)
})
