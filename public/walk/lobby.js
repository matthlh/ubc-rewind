// Which lobby you are in, who runs it, and what the server says about it. The server makes every decision: this only
// asks, and shows the answer.
import { SOLO } from '../api.js'

// The lobby in a link such as #ubcv/@-123.25,49.26/~h-abc.
export const roomOf = hash => /\/~([ph]-[\w-]+)$/.exec(decodeURIComponent(hash))?.[1] ?? ''

const CLOSED = {
  gone: ['That invite does not work', 'Part of the link may be missing. Ask your friend to send it again.'],
  locked: ['That lobby is locked', 'Ask the host to unlock it, then open the invite again.'],
  full: ['That lobby is full', 'Try again when someone leaves.'],
  kicked: ['The host removed you', 'You can’t come back to that lobby.'],
}
const TOLD = {
  again: 'You already reported them today.',
  slow: 'That’s a lot of reports. Try again in an hour.',
  self: 'That’s you, in another window.',
  gone: 'They left too long ago to report.',
}

export default function make(game) {
  if (SOLO) return {}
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
  })
  const change = () => {
    for (const f of lobby.changed) f()
  }
  others.hello = () => ({ pass: store.get('rewind-pass', ''), ...want })

  function closed({ why, until }) {
    others.quit()
    Object.assign(lobby, { room: '', open: true, host: 0, locked: false, hushed: [], mutes: [], gone: [] })
    showRoom()
    change()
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
        why !== 'removed' && go('Join a public lobby', () => lobby.go(), 'primary'),
        go('Start a private lobby', lobby.start, why === 'removed' ? 'primary' : 'people-button'),
      ),
    )
  }
  // The address bar always leads back to the private lobby you are in, so a reload does too.
  function showRoom() {
    const old = roomOf(location.hash)
    if (!lobby.open) history.replaceState(null, '', `#${id}/~${lobby.room}`)
    else if (old.startsWith('h-')) history.replaceState(null, '', `#${id}`)
  }

  others.ears.push(m => {
    if (m.pass) store.set('rewind-pass', m.pass)
    if (m.t === 'room') {
      const fresh = want.make
      want = { room: m.room }
      const { t: _, name, pass: __, moved, ...rest } = m
      Object.assign(lobby, { mutes: [], blocks: [], gone: [], ...rest, mine: name })
      // Nothing carries over from the last lobby. The server says next what is different in this one.
      for (const mod of game.mods) mod.fresh?.()
      showRoom()
      if (moved) toast('That lobby is full or gone, so this is another one.')
      else if (fresh)
        toast(
          `This is your private lobby. ${game.phone ? 'Open People on your phone' : 'Press Tab'} to invite friends.`,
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
  if (want.room.startsWith('h-')) $('pitch').textContent = 'You’re invited to a private lobby on campus.'
  else
    $('go').after(
      el('button', {
        type: 'button',
        className: 'people-start',
        textContent: 'Start a private lobby',
        onclick: () => {
          if ($('go').disabled) return
          want = { make: true }
          $('enter').requestSubmit()
        },
      }),
    )
  return {}
}
