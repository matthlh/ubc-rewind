// What opens over the walk: cards, what people left, invites and talking. The phone has its own file, phone.js.
import { mediaUrl } from '../../api.js'
import { makeMemories } from './memories.js'
import { address } from '../online/invites.js'

export function makePanels(game) {
  const { $, el, id, me, state, keys, others, unproject, toast } = game,
    memories = (game.memories = makeMemories(game))
  // Shows a card with your own content in it. Closing it puts you back in the walk.
  // about is the title, or { title, corner: false } for a question whose own buttons are the only answers.
  let closer = '' // the key that opened this card, which also closes it
  function card(about, ...content) {
    const { title, corner = true } = typeof about === 'string' ? { title: about } : about
    closer = ''
    document.exitPointerLock?.()
    $('card').replaceChildren(
      el(
        'div',
        {},
        el(
          'header',
          {},
          el('h2', { textContent: title }),
          corner && el('button', { className: 'quiet', textContent: 'Close', onclick: () => $('card').close() }),
        ),
        ...content,
      ),
    )
    if (!$('card').open) $('card').showModal()
  }
  const closesOn = code => {
    closer = code
  }
  // Heard before the walk hears it, or the walk would open the card again.
  addEventListener(
    'keydown',
    e => {
      if (!closer || !$('card').open || game.codeOf(e) !== closer || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target.matches?.('input, textarea, select')) return
      e.preventDefault()
      e.stopPropagation()
      if (!e.repeat) $('card').close()
    },
    true,
  )
  function openNear() {
    if (state.offer) return state.offer.act()
    const m = state.near?.m
    if (!m) return
    const src = mediaUrl(m)
    card(
      m.placeName,
      m.mediaType === 'image' && el('img', { src, alt: m.body || `${m.placeName}, ${m.year}` }),
      m.mediaType === 'video' && el('video', { src, controls: true, playsInline: true }),
      m.body && el('blockquote', { textContent: `“${m.body}”` }),
      el('p', { className: 'hint', textContent: `${m.author || 'Anonymous'}, ${m.year}` }),
      memories.mine(m) && el('button', { className: 'quiet', textContent: 'Take it down', onclick: () => takeDown(m) }),
    )
  }
  async function takeDown(m) {
    if (!(await memories.takeDown(m))) return
    $('card').close()
    toast('Taken down')
  }
  $('card').addEventListener('close', () => {
    $('card').querySelector('video')?.pause()
    keys.clear()
    game.resume()
  })
  /* ---------- Invites, talking ---------- */
  // An invite opened in this same tab.
  addEventListener('hashchange', () => {
    const [c, spot] = address().split('/')
    if (c !== id) location.reload()
    else if (spot) game.arrive(spot)
  })
  // Copies a link to this exact spot, and your lobby if you are in one. False if it is only in the address bar.
  async function invite() {
    const [lng, lat] = unproject(me.pos.x, me.pos.z),
      link = `${location.origin}${location.pathname}#${id}/@${lng.toFixed(6)},${lat.toFixed(6)},${me.yaw.toFixed(2)}${game.lobby?.tail() ?? ''}`
    history.replaceState(null, '', link)
    try {
      await navigator.clipboard.writeText(link)
      return true
    } catch {
      return false
    }
  }
  function openTalk() {
    $('talk').hidden = false
    $('say').focus()
  }
  $('talk').onsubmit = e => {
    e.preventDefault()
    const t = $('say').value.trim()
    if (t) {
      others.send({ t: 'say', text: t })
      toast(`You: ${t}`)
    }
    $('say').value = ''
    $('talk').hidden = true
    game.resume()
  }
  $('say').onkeydown = e => {
    // Enter held a little long would send the empty box straight away, and close it.
    if (e.key === 'Enter' && e.repeat) e.preventDefault()
    if (e.key === 'Escape') {
      // Only the chat closes. The menu would open on the same press.
      e.stopPropagation()
      e.preventDefault()
      $('talk').hidden = true
      game.resume()
    }
  }

  $('prompt').onclick = openNear
  return { card, closesOn, invite, openNear, openTalk }
}
