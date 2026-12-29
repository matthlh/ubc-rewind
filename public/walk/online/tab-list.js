// Hold Tab: who is here, where they are, and how good their connection is. It only shows. Inviting, muting and the rest are
// in people-list.js, in the menu and on the phone.
import { ALONE } from '../../api.js'
import { avatar } from '../people/avatar.js'
import { length } from '../engine/maths.js'
import { picture } from '../screen/phone.js'
import { put } from '../engine/page.js'

const REDRAW = 500, // ms
  ASK = 2000, // ms between asking for everyone's ping
  MOVED = 6, // metres someone goes before we look again what they are near
  BUDGET = 1.2, // ms a frame for that
  SLOW = 200 // ms. From here on you notice
const MUTED = 'M4 9.5v5h3.5L12 18.5V5.5L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5',
  TALKING = 'M4 9.5v5h3.5L12 18.5V5.5L7.5 9.5zM15.5 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8.5 8.5 0 0 1 0 11',
  WARNING = 'M12 4 21.5 20H2.5zM12 10v4.5M12 17v.5'

// How many columns and rows fit on the screen, and how many people that shows.
export function fit(n, wide, high) {
  const most = wide >= 1180 ? 3 : wide >= 800 ? 2 : 1,
    rows = Math.max(4, Math.floor((high * 0.78 - 130) / 30)),
    // One short column reads best. More people go beside it before it gets long.
    columns = n <= Math.min(rows, 12) ? 1 : Math.min(most, Math.max(2, Math.ceil(n / rows)))
  return { columns, rows: Math.min(rows, Math.ceil(n / columns)), shown: Math.min(n, columns * rows) }
}
// What the lobby is called. They have no names of their own, so a private one goes by its host.
export function titleOf(lobby, on, people, name) {
  if (!on || people === 1) return 'Just you'
  if (lobby.open) return 'Public server'
  if (lobby.host === lobby.id) return 'Your server'
  return name ? `${name}’s server` : 'Private server'
}
// Which kind of lobby this is and how many are in it, for under the name of the place. people counts you too.
export function lobbyLine(lobby, people) {
  if (!lobby?.id) return ''
  return `${lobby.open ? 'Public' : 'Private'} server, ${people > 1 ? `${people} people` : 'just you'}`
}
// You, whoever hosts, then nearest first. all: [{ id, d }]
export const inOrder = (all, me, host) => {
  const rank = p => (p.id === me ? 0 : p.id === host ? 1 : 2)
  return all.toSorted((a, b) => rank(a) - rank(b) || a.d - b.d || a.id - b.id).map(p => p.id)
}

export function tabList(game) {
  const { $, el, me, state, others, lobby, canvas, campus } = game
  const title = el('strong'),
    count = el('span'),
    heads = el('div', { className: 'tab-rows' }),
    rest = el('p'),
    box = el('div', { className: 'tab-list', hidden: true }, el('header', {}, title, count), heads, rest)
  $('hud').append(box)

  const rows = new Map(), // id: what is on the page for them
    spots = new WeakMap() // person: { x, z, name }, what they are near
  const ME = 0 // your own row, whatever your id is
  let held = '', // the key that is down, as the keyboard calls it
    order = [],
    shown = [],
    columns = 0,
    turn = 0,
    next = 0,
    ask = 0

  const personOf = id => (id === ME ? me : others.people.get(id))
  const spotOf = id => (id === ME ? { x: me.pos.x, z: me.pos.z, r: me.yaw } : others.people.get(id)?.to)
  // The same answer they see in the corner of their own screen.
  const nameAt = at =>
    game.landmarks?.near(at.x, at.z)?.name || game.nearestBuilding(at, at.r)?.name || game.region?.(at) || campus.name
  // Looking through every building takes a moment, so only for people who moved, and a few in each frame.
  function look() {
    const from = performance.now()
    for (let i = 0; i < shown.length && performance.now() - from < BUDGET; i++) {
      const id = shown[turn++ % shown.length],
        p = personOf(id),
        at = spotOf(id)
      if (!p || !at) continue
      const was = spots.get(p)
      if (was && length(was.x - at.x, was.z - at.z) < MOVED) continue
      const name = nameAt(at)
      spots.set(p, { x: at.x, z: at.z, name })
      const row = rows.get(id)
      if (row) put(row.place, name)
    }
  }

  function row(id) {
    const face = el('img', { className: 'face', alt: '', width: 24, height: 24 }),
      name = el('b'),
      tag = el('em'),
      muted = picture(MUTED),
      talking = picture(TALKING),
      slow = picture(WARNING),
      place = el('span', { className: 'tab-place' }),
      ms = el('span'),
      ping = el('span', { className: 'tab-ping' }, slow, ms)
    talking.classList.add('tab-talking')
    const li = el('div', { className: 'tab-row' }, face, el('span', { className: 'tab-name' }, name, tag, talking, muted), place, ping) // prettier-ignore
    if (id === ME) li.classList.add('tab-me')
    return { li, face, name, tag, muted, talking, slow, place, ms, ping }
  }
  const show = (node, on) => node.toggleAttribute('hidden', !on)

  function draw() {
    const on = Boolean(others.ws?.readyState === 1 && lobby?.id),
      n = others.people.size + 1,
      voice = game.voice,
      // A lobby that runs in someone's browser has no line to its host: that is where everything is.
      direct = on && lobby.room.startsWith('b-')
    put(title, others.lost ? 'Reconnecting' : titleOf(lobby, on, n, lobby && others.people.get(lobby.host)?.name))
    put(
      count,
      n > 1
        ? `${n} people`
        : ALONE || others.lost || game.queue?.text
          ? ''
          : `Press ${game.keyName('Escape')}, then Private server, to invite people.`,
    )

    // People stay where they are while you look. Whoever comes in goes last.
    order = [ME, ...order.filter(id => others.people.has(id))]
    const had = new Set(order)
    for (const id of others.people.keys()) if (!had.has(id)) order.push(id)
    const room = fit(order.length, innerWidth, innerHeight)
    if (room.columns !== columns) {
      columns = room.columns
      box.style.setProperty('--columns', columns)
      box.classList.toggle('wide', columns > 2)
      heads.querySelectorAll('.tab-head').forEach(h => h.remove())
      for (let i = 1; i <= columns; i++) {
        const h = el('div', { className: 'tab-head tab-row' }, el('span'), ...['Player', 'Where', 'Ping'].map(t => el('span', { textContent: t }))) // prettier-ignore
        h.style.gridColumn = i
        heads.prepend(h)
      }
    }
    heads.style.setProperty('--rows', room.rows)
    shown = order.slice(0, room.shown)
    put(rest, order.length > shown.length ? `and ${order.length - shown.length} more` : (game.queue?.text ?? ''))

    const stay = new Set(shown)
    for (const [id, r] of rows)
      if (!stay.has(id)) {
        r.li.remove()
        rows.delete(id)
      }
    shown.forEach((id, i) => {
      let r = rows.get(id)
      if (!r) rows.set(id, (r = row(id)))
      const mine = id === ME,
        p = personOf(id),
        real = mine ? lobby?.id : id,
        host = on && !lobby.open && lobby.host === real,
        src = mine ? avatar(others.look ?? 0, others.wear) : avatar(p.look, p.wear),
        ping = mine ? others.ping : p.ping
      if (r.src !== src) r.face.src = r.src = src
      put(r.name, (mine ? (on && lobby.mine) || others.name || 'You' : p.name) || 'No name')
      put(r.tag, [mine && r.name.textContent !== 'You' && 'you', host && 'host'].filter(Boolean).join(', '))
      show(r.muted, !mine && lobby?.mutes.includes(id))
      show(
        r.talking,
        on && (typeof voice?.talking === 'function' ? voice.talking(real) : mine ? voice?.talking : p.talking),
      )
      put(r.place, spots.get(p)?.name ?? '')
      const slow = on && !(direct && host) && ping >= SLOW
      put(r.ms, !on ? '' : direct && host ? 'host' : ping ? `${ping} ms` : '–')
      show(r.slow, slow)
      r.ping.classList.toggle('slow', slow)
      const there = heads.children[columns + i]
      if (there !== r.li) heads.insertBefore(r.li, there ?? null)
    })
  }

  function open(key) {
    held = key
    const far = p => (p.to ? length(p.to.x - me.pos.x, p.to.z - me.pos.z) : Infinity)
    order = inOrder(
      [...others.people].map(([id, p]) => ({ id, d: far(p) })),
      ME,
      lobby?.host,
    )
    next = ask = 0
    show(box, true)
    update(performance.now())
  }
  function close() {
    if (!held) return
    held = ''
    show(box, false)
  }
  function update(now) {
    if (!held) return
    if (game.busy()) return close()
    if (now >= ask) {
      ask = now + ASK
      if (lobby) others.send({ t: 'pings' })
    }
    if (now >= next) {
      next = now + REDRAW
      draw()
    }
    look()
  }

  // Tab also moves between buttons and boxes. It keeps doing that on the start screen, in dialogs and while you type.
  const walking = () => {
    const at = document.activeElement
    if (!state.started || game.busy() || at?.matches?.('input, textarea')) return false
    return !at || at === document.body || at === canvas || $('hud').contains(at)
  }
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || !walking()) return
    // Also when Tab was given another job: that must not walk off through the buttons either.
    if (e.code === 'Tab') e.preventDefault()
    if (game.codeOf(e) !== 'Tab') return
    e.preventDefault()
    if (!e.repeat && !held) open(e.code)
  })
  addEventListener('keyup', e => e.code === held && close())
  addEventListener('blur', close)
  document.addEventListener('visibilitychange', close)
  others.ears.push(m => m.t === 'pings' && held && (next = 0))
  return { update, close }
}
