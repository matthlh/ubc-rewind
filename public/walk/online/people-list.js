// The Private server page, in the menu and on the phone. Inviting people is at the top, and who is here below it, with what to do about
// someone you would rather not hear.
// Holding Tab shows who is here: see tab-list.js.
import { ALONE, api, MEET } from '../../api.js'
import { avatar } from '../people/avatar.js'
import { length } from '../engine/maths.js'
import { goPublic, offers } from './leaving.js'
import { tabList } from './tab-list.js'
import { put } from '../engine/page.js'

export const REASONS = [
  ['harassment', 'Bothering or threatening someone'],
  ['hate', 'Hate or slurs'],
  ['sexual', 'Sexual messages'],
  ['voice', 'Something they said out loud'],
  ['spam', 'Spam'],
  ['other', 'Something else'],
]

// For whoever runs a lobby in their own browser. On a phone, sending the link means going to another app.
export const hostNote = phone =>
  `It runs in this tab, and closes when you close the tab. Mutes and blocks last until then.${phone ? ' Your phone may pause it while you use another app, so come straight back after sending the link.' : ''}`

const ICON =
  'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11zM3 19.5c0-3.4 2.6-5.5 6-5.5s6 2.1 6 5.5M15.5 5a3 3 0 0 1 0 5.6M17.5 14.4c2.2.7 3.5 2.6 3.5 5.1'

export default function make(game) {
  const tab = tabList(game)
  const { $, el, id, me, others, lobby } = game
  const app = open => (game.apps ??= []).push({ id: 'people', name: 'Private server', icon: ICON, open })

  const onPublic = () => Boolean(!MEET && lobby?.room && lobby.open)
  // One link does it all: it opens the game right where you are standing, in your lobby if you are in one.
  function inviting() {
    const about = el('p'),
      say = el('p', { className: 'hint', role: 'status' }),
      copy = el('button', {
        type: 'button',
        textContent: 'Copy invite link',
        onclick: async () => {
          say.textContent = ''
          const copied = await game.invite()
          link.hidden = copied
          say.textContent = copied
            ? 'Copied. Paste it to a friend.'
            : 'This browser didn’t allow copying. Copy the link below yourself.'
          if (copied) return
          // invite() put it in the address, but a browser inside another app may not show that.
          link.value = location.href
          link.focus()
          link.select()
        },
      }),
      // On a public server this is what the page is for, so it comes first. Everywhere else it is further down.
      own = el('button', {
        type: 'button',
        className: 'primary',
        textContent: 'Start a private server',
        onclick: () => lobby.start(),
      }),
      link = el('input', { readOnly: true, hidden: true, ariaLabel: 'Invite link' }),
      node = el(
        'section',
        { className: 'people-invite' },
        el('h3', { textContent: 'Invite friends' }),
        about,
        el('div', { className: 'people-do' }, own, copy),
        say,
        link,
      )
    let was = ''
    const refresh = () => {
      const now = [lobby?.room, lobby?.locked, lobby?.open].join()
      if (now === was) return
      was = now
      say.textContent = ''
      link.hidden = true
      own.hidden = !onPublic()
      copy.className = own.hidden ? 'primary' : 'people-button'
      about.textContent = !lobby?.room
        ? 'The link opens the game right where you’re standing.'
        : lobby.locked
          ? 'This server is locked, so nobody new can join.'
          : lobby.open
            ? 'Start a private server, or copy an invite link to this server.'
            : 'The link brings friends into this private server, right where you’re standing.'
    }
    refresh()
    return { node, refresh }
  }
  if (ALONE) {
    app(root => {
      root.classList.add('people')
      root.replaceChildren(inviting().node, game.rewind.control())
    })
    return { update: tab.update }
  }

  const button = (text, act, className = 'people-button') =>
    el('button', { type: 'button', textContent: text, className, onclick: act })
  const send = (t, more) => others.send({ t, ...more })

  function report(who) {
    const words = el('textarea', { rows: 3, maxLength: 300, id: 'people-words' }),
      form = el(
        'form',
        { className: 'people-report' },
        el(
          'fieldset',
          {},
          el('legend', { textContent: 'What happened?' }),
          ...REASONS.map(([value, text]) => {
            const pick = el('input', { type: 'radio', name: 'why', value, required: true })
            return el('label', {}, pick, text)
          }),
        ),
        el('label', { htmlFor: 'people-words', textContent: 'Anything else we should know? (optional)' }),
        words,
        el('p', {
          className: 'hint',
          textContent:
            'We save your report, both names, and the last few minutes of chat on this server. They are not told who reported them.',
        }),
        el('button', { className: 'primary', textContent: 'Send report' }),
      )
    form.onsubmit = e => {
      e.preventDefault()
      send('report', { to: who.id, why: new FormData(form).get('why'), words: words.value })
      $('card').close()
    }
    game.card(`Report ${who.name || 'someone'}`, form)
  }

  // Draws the page into any element, and keeps it up to date for as long as that element is there. Gives a way to stop sooner.
  function draw(root) {
    const rows = new Map(), // id: { li, about, act }
      invite = inviting(),
      top = el('div', { className: 'people-top' }),
      host = el('div', { className: 'people-do' }),
      list = el('ul', { className: 'people-list' }),
      rest = el('div', { className: 'people-rest' }),
      more = el('div', { className: 'people-rest' })
    root.classList.add('people')
    root.replaceChildren(invite.node, game.rewind.control(), top, host, list, rest, more)

    const far = p => (p.to ? length(p.to.x - me.pos.x, p.to.z - me.pos.z) : Infinity)
    function row(id) {
      const about = el('span', { className: 'hint' }),
        name = el('strong', { textContent: others.people.get(id)?.name || 'No name' }),
        acts = {
          mute: button('Mute', () => send('mute', { to: id, on: !lobby.mutes.includes(id) })),
          report: button('Report', () => report({ id, name: others.people.get(id)?.name })),
          kick: button('Kick', () => confirm(`Remove ${lobby.name(id)} from this server?`) && send('kick', { to: id })),
          block: button(
            'Block',
            () =>
              confirm(`Block ${lobby.name(id)}? Neither of you will see or hear the other.`) &&
              send('block', { to: id }),
          ),
          hush: button('', () => send('hush', { to: id, on: !lobby.hushed.includes(id) })),
          host: button('Make host', () => confirm(`Make ${lobby.name(id)} the host?`) && send('host', { to: id })),
        }
      const extra = el('div', { className: 'people-do', hidden: true }, acts.block, acts.report, acts.hush, acts.host),
        open = button('More', () => {
          extra.hidden = !extra.hidden
          open.setAttribute('aria-expanded', !extra.hidden)
        })
      open.setAttribute('aria-expanded', false)
      const face = el('img', { className: 'face', alt: '', width: 34, height: 34 }),
        li = el(
          'li',
          {},
          el('div', { className: 'people-who' }, face, name, about),
          el('div', { className: 'people-do' }, acts.mute, acts.kick, open),
          extra,
        )
      return { li, face, about, acts }
    }
    // Only what changed is touched, so a button does not vanish from under a finger or lose the keyboard.
    let drawn = '',
      listed // What the list of other lobbies was made for. Nothing yet
    function refresh() {
      const { hosting } = lobby,
        joined = Boolean(others.ws && lobby.id),
        n = others.people.size + 1,
        near = game.voice?.near().length
      const key = JSON.stringify([
        joined, lobby.room, n, hosting, lobby.locked, lobby.blocks, lobby.gone.map(g => g.id), game.voice?.on, near,
        lobby.voice, game.queue?.state,
      ]) // prettier-ignore
      if (key !== drawn) {
        drawn = key
        if (MEET) {
          hosted()
          // Where players host, there is nothing to invite anyone to until a lobby is open, so opening one comes first.
          invite.node.hidden = !joined
          joined ? rest.after(more) : root.prepend(more)
        }
        invite.refresh()
        // Starting a lobby leaves this page open, so what it offers has to follow you into the new one.
        if (!MEET && listed !== `${lobby.room} ${hosting}`) {
          listed = `${lobby.room} ${hosting}`
          lobbies()
        }
        top.replaceChildren(
          el('h3', { textContent: 'Who is here' }),
          game.queue?.text
            ? el('div', { className: 'queue' }, ...game.queue.notice())
            : el('p', {
                textContent: !joined
                  ? 'You’re walking by yourself.'
                  : `${lobby.open ? 'Public' : lobby.locked ? 'Locked private' : 'Private'} server. ${n === 1 ? 'Just you so far' : `${n} people`}, room for ${lobby.seats}.`,
              }),
        )
        host.replaceChildren(
          ...[
            hosting && button(lobby.locked ? 'Unlock' : 'Lock', () => send('lock', { on: !lobby.locked })),
            game.voice &&
              lobby.voice &&
              joined &&
              button(game.voice.on ? 'Stop hearing people' : 'Hear people nearby', game.voice.toggle),
            hosting && el('span', { className: 'hint', textContent: 'You’re the host.' }),
            game.voice?.on &&
              el('span', {
                className: 'hint',
                textContent: `Connected to ${near} ${near === 1 ? 'person' : 'people'} nearby.`,
              }),
          ].filter(Boolean),
        )
        rest.replaceChildren(
          ...(lobby.gone.length && !MEET
            ? [
                el('h3', { textContent: 'Just left' }),
                el(
                  'ul',
                  { className: 'people-list' },
                  ...lobby.gone.map(g =>
                    el(
                      'li',
                      {},
                      el('div', {}, el('strong', { textContent: g.name || 'No name' })),
                      button('Report', () => report(g)),
                    ),
                  ),
                ),
              ]
            : []),
          ...(lobby.blocks.length
            ? [
                el('h3', { textContent: 'Blocked' }),
                el(
                  'ul',
                  { className: 'people-list' },
                  ...lobby.blocks.map(b =>
                    el(
                      'li',
                      {},
                      el('div', {}, el('strong', { textContent: b.name || 'No name' })),
                      button('Unblock', () => send('unblock', { ref: b.ref })),
                    ),
                  ),
                ),
              ]
            : []),
        )
      }
      for (const [id, r] of rows)
        if (!others.people.has(id)) {
          r.li.remove()
          rows.delete(id)
        }
      for (const [id, p] of others.people) {
        let r = rows.get(id)
        if (!r) {
          r = row(id)
          rows.set(id, r)
          // Nearest first when the list opens. After that people stay where they are, so you can aim.
          const d = far(p),
            next = [...rows].find(([o, q]) => q !== r && q.li.isConnected && far(others.people.get(o)) > d)
          list.insertBefore(r.li, next?.[1].li ?? null)
        }
        const d = far(p),
          src = avatar(p.look, p.wear)
        if (r.src !== src) r.face.src = r.src = src
        put(
          r.about,
          [
            Number.isFinite(d) && (d < 1000 ? `${Math.round(d / 5) * 5} m away` : `${(d / 1000).toFixed(1)} km away`),
            id === lobby.host && 'host',
            p.talking ? 'talking' : p.mic && 'microphone on',
            lobby.hushed.includes(id) && 'muted by the host',
          ]
            .filter(Boolean)
            .join(', '),
        )
        put(r.acts.mute, lobby.mutes.includes(id) ? 'Unmute' : 'Mute')
        put(r.acts.hush, lobby.hushed.includes(id) ? 'Unmute for all' : 'Mute for all')
        for (const k of ['kick', 'hush', 'host']) r.acts[k].hidden = !hosting
        // Nobody else can run a lobby that is in the host's browser, and there is nobody to report to.
        if (MEET) r.acts.host.hidden = r.acts.report.hidden = true
      }
    }
    const leave = act => () => {
      for (const d of document.querySelectorAll('dialog[open]')) d.close()
      act()
    }
    // Where players host, there is no list of lobbies to show: people get in with a link.
    function hosted() {
      const inside = Boolean(others.ws && lobby.id),
        mine = Boolean(others.ws?.hosting)
      more.replaceChildren(
        el('h3', { textContent: inside ? 'This server' : 'Play with friends' }),
        el('p', {
          className: 'hint',
          textContent: mine
            ? hostNote(game.phone)
            : inside
              ? 'It runs in the host’s browser, and closes when they leave.'
              : 'You host from this tab, for up to 9 friends. They connect straight to you, so you could each find the other’s network address (IP).',
        }),
        el(
          'div',
          { className: 'people-do' },
          inside
            ? button(
                mine ? 'Close the server' : 'Leave the server',
                () =>
                  (!mine || !others.people.size || confirm('Close the server? Everyone in it will be disconnected.')) &&
                  leave(lobby.leave)(),
              )
            : button('Host a server', lobby.start, 'primary'),
        ),
      )
    }
    async function lobbies() {
      const all = await api(`/api/lobbies?campus=${id}`)
        .then(r => r.json())
        .catch(() => [])
      const other = all.filter(l => l.room !== lobby.room),
        can = offers(lobby, other.length)
      more.hidden = onPublic() && !other.length
      more.replaceChildren(
        el('h3', { textContent: 'Other servers' }),
        el(
          'ul',
          { className: 'people-list' },
          ...other.map(l =>
            el(
              'li',
              {},
              el(
                'div',
                {},
                el('strong', { textContent: `Public, ${l.people} ${l.people === 1 ? 'person' : 'people'}` }),
              ),
              l.people < l.seats
                ? button('Go there', () => goPublic(game, l.room))
                : el('span', { className: 'hint', textContent: 'Full' }),
            ),
          ),
        ),
        el(
          'div',
          { className: 'people-do' },
          can.join && button('Join a public server', () => goPublic(game)),
          can.start && button('Start a private server', lobby.start),
        ),
      )
    }
    refresh()
    lobby.changed.add(refresh)
    const timer = setInterval(() => (root.isConnected ? refresh() : done()), 1000)
    const done = () => {
      clearInterval(timer)
      lobby.changed.delete(refresh)
    }
    return done
  }
  app(draw)
  game.hotkeys?.push(['People', 'Tab', 'Hold to see who is here'])
  return { update: tab.update }
}
