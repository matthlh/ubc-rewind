// Which lobby you are in, who runs it, and what the server says about it. The server makes every decision: this only
// asks, and shows the answer. Where there is no server, MEET is set and a player's own browser does the server's part.
import { pathsOf } from '../engine/paths.js'
import { ALONE, MEET, PASSED } from '../../api.js'
import { newKey } from './codes.js'
import { invited, kept, roomOf } from './invites.js'

export { roomOf }

const CLOSED = {
  gone: ['That invite does not work', 'Part of the link may be missing. Ask your friend to send it again.'],
  locked: ['That server is locked', 'Ask the host to unlock it, then open the invite again.'],
  full: ['That server is full', 'Try again when someone leaves.'],
  kicked: ['The host removed you', 'You can’t come back to that server.'],
  // Only when a player hosts.
  away: [
    'The host isn’t here',
    'The server is open while your friend has the game open. Ask them to open it, then try again.',
  ],
  busy: ['A lot of people are joining', 'Try again in a minute.'],
  ended: ['The server has closed', 'The host closed it, or lost their connection.'],
  blocked: [
    'Couldn’t connect to the host',
    'One of your networks may not allow it. Campus and work Wi-Fi often don’t. Try home Wi-Fi or phone data.',
  ],
  offline: ['Couldn’t open the server', 'Check your internet connection, then try again.'],
  taken: ['Your server is in another window', 'You opened it again, so your friends are in that one now.'],
}
const AGAIN = ['locked', 'full', 'away', 'busy', 'blocked', 'offline'] // worth another try
const PATIENCE = 120e3 // ms to keep trying after the line to a host drops. They may only be reloading
const TOLD = {
  again: 'You already reported them today.',
  slow: 'That’s a lot of reports. Try again in an hour.',
  self: 'That’s you, in another window.',
  gone: 'They left too long ago to report.',
  nobody: 'This server runs in the host’s browser, so there is nobody to send a report to.',
}

export default async function make(game) {
  if (ALONE) return {}
  // Only fetched where it is used.
  const direct = MEET && (await import('./direct.js'))
  const { $, el, id, others, store, toast, state } = game
  // What to ask for next time we connect: { room } or { make: true }.
  let want = { room: roomOf(location.hash) },
    link = want.room // the lobby an invite was opened for, until we know whether anyone is there
  const lobby = (game.lobby = {
    id: 0,
    room: '',
    open: true,
    seats: 0,
    host: 0,
    locked: false,
    year: 0, // the year campus is in here. 0 is today's, as in any public lobby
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
    // A new private one. Resolves to false if there is no room for it.
    async start() {
      // Starting one leaves the lobby you are in, so ask first: on a full server someone else could take your place.
      if (await game.queue?.full()) return false
      want = { make: true }
      others.again()
      return true
    },
    // From waiting for room on a full server: to the lobby you were in or invited to, or else a public one.
    back() {
      if (want.make) want = {}
      others.again()
    },
    // To walk alone, where players host, or to the start screen, which is quiet. For the host it closes the lobby.
    leave(quiet) {
      if (others.ws?.hosting) keep(null)
      clear()
      if (quiet !== true) toast('You’re walking by yourself now.')
    },
  })
  const change = () => {
    for (const f of lobby.changed) f()
  }
  others.hello = () =>
    direct ? { pass: others.ws.pass } : { pass: store.get('rewind-pass', ''), room: want.room, make: want.make }
  if (direct) others.line = connect

  /* ---------- When players host ---------- */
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
    if (!lost) toast(host ? 'Opening your server…' : 'Connecting to the host…')
    return line
  }
  let ways = null
  function paths() {
    if (ways === null) {
      ways = false
      Promise.all([pathsOf(id), import('../play/carry-logic.js')])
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
    Object.assign(lobby, {
      id: 0,
      room: '',
      open: true,
      host: 0,
      locked: false,
      year: 0,
      hushed: [],
      mutes: [],
      gone: [],
    })
    for (const mod of game.mods) mod.fresh?.()
    showRoom()
    change()
  }
  function closed({ why, until }, again) {
    if (others.ws?.hosting && why !== 'offline') keep(null)
    clear()
    const [title, text] = CLOSED[why] ?? [
      'You’re out of public servers for now',
      `You were removed because of reports about you. You can join again at ${new Date(until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}${until - Date.now() > 864e5 / 2 ? ` on ${new Date(until).toLocaleDateString([], { month: 'long', day: 'numeric' })}` : ''}. Until then you can walk by yourself, or on a private server.`,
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
              // clear() has taken the invite out of the address, so this comes back to the server.
              PASSED && go('Join a public server', () => location.reload(), 'people-button'),
              go('Host a server', lobby.start, 'people-button'),
              go('Walk by myself', () => {}, 'people-button'),
            ]
          : [
              why !== 'removed' && go('Join a public server', () => lobby.go(), 'primary'),
              go('Start a private server', lobby.start, why === 'removed' ? 'primary' : 'people-button'),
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

  others.ears.push(message => {
    if (message.pass && !direct) store.set('rewind-pass', message.pass)
    if (message.t === 'room') {
      const fresh = want.make
      want = { room: message.room }
      lost = 0
      if (others.ws.hosting) keep({ code: message.room, key: others.ws.key })
      const { t: _, name, pass: __, moved, ...rest } = message
      // now is the time where the server is. A game server older than the site sends none, so it stays 0.
      Object.assign(lobby, { year: 0, now: 0, mutes: [], blocks: [], gone: [], ...rest, mine: name })
      // Nothing carries over from the last lobby. The server says next what is different in this one.
      for (const mod of game.mods) mod.fresh?.()
      showRoom()
      if (moved) toast('That server is full or gone, so this is another one.')
      else if (fresh)
        toast(
          `${direct ? 'Your server is open. Keep this tab open too.' : 'This is your private server.'} ${$('menu').open || $('phone').open ? 'Copy the invite link to bring friends in.' : game.phone ? 'Open Private server on your phone to invite people.' : `Press ${game.keyName('Escape')}, then Private server, to invite people.`}`,
        )
    } else if (message.t === 'rules') {
      const was = lobby.host
      const { host, locked, year = 0, hushed } = message
      Object.assign(lobby, { host, locked, year, hushed })
      if (message.host !== was && message.host === lobby.id && was) toast('You’re the host now.')
      // The first rules come right after everyone who is here. Whoever sent the invite may have left long ago.
      if (link === lobby.room && !direct && !others.people.size)
        toast(
          `Nobody else is here right now. To join a public server, ${game.phone ? 'open Private server on your phone' : `press ${game.keyName('Escape')}, then Private server`}.`,
        )
      link = ''
    } else if (message.t === 'shut') Object.assign(lobby, { mutes: message.mutes, blocks: message.blocks })
    else if (message.t === 'no') return closed(message)
    else if (message.t === 'unsaid')
      return toast(
        message.why === 'hushed' ? 'The host has muted you.' : 'Not sent. Wait a moment before you say more.',
      )
    else if (message.t === 'told')
      return toast(message.ok ? 'Report saved. Thank you.' : (TOLD[message.no] ?? 'That report was not saved.'))
    else if (!['who', 'bye', 'voice', 'talk'].includes(message.t)) return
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
    link = room
    if (state.started) lobby.go(room)
    else want = { room }
  })
  const pitch = invited(want.room)
  if (pitch) $('pitch').textContent = pitch
  else
    $('go').after(
      el('button', {
        type: 'button',
        className: 'people-start',
        textContent: direct ? 'Host a server' : 'Start a private server',
        onclick: () => {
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
