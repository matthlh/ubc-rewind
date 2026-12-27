// Which lobby you are in, who runs it, and what the server says about it. The server makes every decision: this only
// asks, and shows the answer. Where there is no server, MEET is set and a player's own browser does the server's part.
import { ALONE, MEET } from '../api.js'
import { newKey } from './codes.js'

// The lobby in a link such as #ubcv/@-123.25,49.26/~h-abc.
export const roomOf = hash => /\/~([phb]-[\w-]+)$/.exec(decodeURIComponent(hash))?.[1] ?? ''

const CLOSED = {
  gone: ['That invite does not work', 'Part of the link may be missing. Ask your friend to send it again.'],
  locked: ['That lobby is locked', 'Ask the host to unlock it, then open the invite again.'],
  full: ['That lobby is full', 'Try again when someone leaves.'],
  kicked: ['The host removed you', 'You can’t come back to that lobby.'],
  // Only when a player hosts.
  away: [
    'The host isn’t here',
    'The lobby is open while your friend has the game open. Ask them to open it, then try again.',
  ],
  busy: ['A lot of people are joining', 'Try again in a minute.'],
  ended: ['The lobby has closed', 'The host closed it, or lost their connection.'],
  blocked: [
    'Couldn’t connect to the host',
    'One of your networks may not allow it. Campus and work Wi-Fi often don’t. Try home Wi-Fi or phone data.',
  ],
  offline: ['Couldn’t open the lobby', 'Check your internet connection, then try again.'],
  taken: ['Your lobby is in another window', 'You opened it again, so your friends are in that one now.'],
}
const AGAIN = ['locked', 'full', 'away', 'busy', 'blocked', 'offline'] // worth another try
const PATIENCE = 120e3 // ms to keep trying after the line to a host drops. They may only be reloading
const TOLD = {
  again: 'You already reported them today.',
  slow: 'That’s a lot of reports. Try again in an hour.',
  self: 'That’s you, in another window.',
  gone: 'They left too long ago to report.',
  nobody: 'This lobby runs in the host’s browser, so there is nobody to send a report to.',
}

export default async function make(game) {
  if (ALONE) return {}
  // Only fetched where it is used.
  const direct = MEET && (await import('./direct.js'))
  const { $, el, id, others, store, toast, state } = game
  // What to ask for next time we connect: { room } or { make: true }.
  let want = { room: roomOf(location.hash) }
  const lobby = (game.lobby = {
    id: 0,
    room: '',
    open: true,
    seats: 0,
    host: 0,
    locked: false,
    hushed: [],
    mutes: [],
    blocks: [],
    gone: [], // people who left in the last few minutes: { id, name, at }
    voice: false, // 'relay', 'direct', or false if this server has none
    changed: new Set(),
    get hosting() {
      return !lobby.open && lobby.host === lobby.id
    },
    name: id => (id === lobby.id ? lobby.mine : others.people.get(id)?.name) || 'Someone',
    tail: () => (lobby.room ? `/~${lobby.room}` : ''),
    // Another lobby. With no code, any public one.
    go(room = '') {
      want = { room }
      others.again()
    },
    start() {
      want = { make: true }
      others.again()
    },
    // To walk alone, where players host. For the host it closes the lobby.
    leave() {
      if (others.ws?.hosting) keep(null)
      clear()
      toast('You’re walking by yourself now.')
    },
  })
  const change = () => {
    for (const f of lobby.changed) f()
  }
  others.hello = () =>
    direct ? { pass: others.ws.pass } : { pass: store.get('rewind-pass', ''), room: want.room, make: want.make }
  if (direct) others.line = connect

  /* ---------- When players host ---------- */
  // The key to the lobby this window hosts, kept through a reload so friends find it again.
  const kept = () => {
    try {
      return JSON.parse(sessionStorage.getItem('rewind-host')) ?? {}
    } catch {
      return {}
    }
  }
  const keep = v => {
    try {
      v ? sessionStorage.setItem('rewind-host', JSON.stringify(v)) : sessionStorage.removeItem('rewind-host')
    } catch {}
  }
  let lost = 0 // when the line to a lobby we were in went
  function connect() {
    let secret = store.get('rewind-secret', '')
    if (!secret) store.set('rewind-secret', (secret = newKey()))
    const { room, make } = want,
      mine = kept(),
      host = make || (room && mine.code === room)
    if (!host && !room?.startsWith('b-')) return null
    const line = host
      ? direct.host({ url: MEET, campus: id, key: make ? newKey() : mine.key, secret, paths })
      : direct.join({ url: MEET, code: room, secret })
    line.onfail = why => {
      if (others.ws !== line) return
      // Someone who was in keeps trying for a while. Anyone else hears what went wrong.
      const waiting = lobby.room === room && ['away', 'lost', 'offline', 'blocked'].includes(why)
      if (waiting && !host) {
        if (!lost) toast('Lost the host. Trying to reach them again.')
        lost ||= Date.now()
        if (Date.now() - lost < PATIENCE) return
      }
      closed({ why: waiting && !host ? 'ended' : why === 'lost' ? 'ended' : why }, make ? { make: true } : { room })
    }
    if (!lost) toast(host ? 'Opening your lobby…' : 'Connecting to the host…')
    return line
  }
  let ways = null
  function paths() {
    if (ways === null) {
      ways = false
      Promise.all([fetch(`/campuses/${id}.paths.json`).then(r => r.json()), import('./carry-logic.js')])
        .then(([p, { Ways }]) => (ways = new Ways(p)))
        .catch(() => {})
    }
    return ways || null
  }
  // Closing the page closes the lobby for everyone, so ask first.
  addEventListener('beforeunload', e => others.ws?.hosting && others.people.size && e.preventDefault())

  function clear() {
    others.quit()
    lost = 0
    want = {}
    Object.assign(lobby, { id: 0, room: '', open: true, host: 0, locked: false, hushed: [], mutes: [], gone: [] })
    for (const mod of game.mods) mod.fresh?.()
    showRoom()
    change()
  }
  function closed({ why, until }, again) {
    if (others.ws?.hosting && why !== 'offline') keep(null)
    clear()
    const [title, text] = CLOSED[why] ?? [
      'You’re out of public lobbies for now',
      `You were removed because of reports about you. You can join again at ${new Date(until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}${until - Date.now() > 864e5 / 2 ? ` on ${new Date(until).toLocaleDateString([], { month: 'long', day: 'numeric' })}` : ''}. Until then you can walk by yourself, or in a private lobby.`,
    ]
    const go = (text, act, className) =>
      el('button', {
        type: 'button',
        textContent: text,
        className,
        onclick: () => {
          $('card').close()
          act()
        },
      })
    game.card(
      title,
      el('p', { textContent: text }),
      el(
        'div',
        { className: 'people-do' },
        ...(direct
          ? [
              again && AGAIN.includes(why) && go('Try again', () => retry(again), 'primary'),
              go('Host a lobby', lobby.start, 'people-button'),
              go('Walk by myself', () => {}, 'people-button'),
            ]
          : [
              why !== 'removed' && go('Join a public lobby', () => lobby.go(), 'primary'),
              go('Start a private lobby', lobby.start, why === 'removed' ? 'primary' : 'people-button'),
            ]
        ).filter(Boolean),
      ),
    )
  }
  const retry = again => {
    want = again
    others.again()
  }
  // The address bar always leads back to the private lobby you are in, so a reload does too.
  function showRoom() {
    const old = roomOf(location.hash)
    if (!lobby.open) history.replaceState(null, '', `#${id}/~${lobby.room}`)
    else if (/^[hb]-/.test(old)) history.replaceState(null, '', `#${id}`)
  }

  others.ears.push(m => {
    if (m.pass && !direct) store.set('rewind-pass', m.pass)
    if (m.t === 'room') {
      const fresh = want.make
      want = { room: m.room }
      lost = 0
      if (others.ws.hosting) keep({ code: m.room, key: others.ws.key })
      const { t: _, name, pass: __, moved, ...rest } = m
      Object.assign(lobby, { mutes: [], blocks: [], gone: [], ...rest, mine: name })
      // Nothing carries over from the last lobby. The server says next what is different in this one.
      for (const mod of game.mods) mod.fresh?.()
      showRoom()
      if (moved) toast('That lobby is full or gone, so this is another one.')
      else if (fresh)
        toast(
          `${direct ? 'Your lobby is open. Keep this tab open too.' : 'This is your private lobby.'} ${game.phone ? 'Open People on your phone' : 'Press Tab'} to invite friends.`,
        )
    } else if (m.t === 'rules') {
      const was = lobby.host
      Object.assign(lobby, { host: m.host, locked: m.locked, hushed: m.hushed })
      if (m.host !== was && m.host === lobby.id && was) toast('You’re the host now.')
    } else if (m.t === 'shut') Object.assign(lobby, { mutes: m.mutes, blocks: m.blocks })
    else if (m.t === 'no') return closed(m)
    else if (m.t === 'unsaid')
      return toast(m.why === 'hushed' ? 'The host has muted you.' : 'Not sent. Wait a moment before you say more.')
    else if (m.t === 'told')
      return toast(m.ok ? 'Report saved. Thank you.' : (TOLD[m.no] ?? 'That report was not saved.'))
    else if (!['who', 'bye', 'voice', 'talk'].includes(m.t)) return
    if (lobby.hosting && others.people.size) game.award?.('hosted-lobby')
    change()
  })
  // Someone who leaves can still be reported for a while.
  const leave = others.leave.bind(others)
  others.leave = id => {
    const p = others.people.get(id)
    if (p && others.ws) {
      lobby.gone = lobby.gone.filter(g => g.id !== id && Date.now() - g.at < 9 * 60e3).slice(-9)
      lobby.gone.push({ id, name: p.name, at: Date.now() })
    }
    leave(id)
  }

  // An invite opened in this same tab.
  addEventListener('hashchange', () => {
    const room = roomOf(location.hash)
    if (!room || room === lobby.room) return
    if (state.started) lobby.go(room)
    else want = { room }
  })
  if (direct && kept().code === want.room && want.room)
    $('pitch').textContent = 'Your lobby is waiting. Start walking to open it again.'
  else if (want.room.startsWith('b-'))
    $('pitch').textContent =
      'A friend invited you to their lobby. You connect straight to them, so you could each find the other’s network address (IP).'
  else if (want.room.startsWith('h-') && !direct)
    $('pitch').textContent = 'You’re invited to a private lobby on campus.'
  else
    $('go').after(
      el('button', {
        type: 'button',
        className: 'people-start',
        textContent: direct ? 'Host a lobby' : 'Start a private lobby',
        onclick: () => {
          if ($('go').disabled) return
          want = { make: true }
          $('enter').requestSubmit()
        },
      }),
      ...(direct
        ? [
            el('p', {
              className: 'hint',
              textContent:
                'Up to 9 friends can join by link. They connect straight to you, so you could each find the other’s network address (IP).',
            }),
          ]
        : []),
    )
  return {}
}
