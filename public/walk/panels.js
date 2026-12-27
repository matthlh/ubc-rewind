// What opens over the walk: cards, what people left, invites and talking. The phone has its own file, phone.js.
import { mediaUrl } from '../api.js'
import { makeMemories } from './memories.js'

export function makePanels(game) {
  const { $, el, id, me, state, keys, others, unproject, toast } = game,
    THIS_YEAR = state.latest,
    memories = (game.memories = makeMemories(game))
  // Shows a card with your own content in it. Closing it puts you back in the walk.
  function card(title, ...content) {
    document.exitPointerLock?.()
    $('card').replaceChildren(
      el(
        'div',
        {},
        el(
          'header',
          {},
          el('h2', { textContent: title }),
          el('button', { className: 'quiet', textContent: 'Close', onclick: () => $('card').close() }),
        ),
        ...content,
      ),
    )
    if (!$('card').open) $('card').showModal()
  }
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
    const [c, spot] = decodeURIComponent(location.hash.slice(1)).split('/')
    if (c !== id) location.reload()
    else if (spot) {
      game.setYear(THIS_YEAR)
      game.arrive(spot)
    }
  })
  $('invite').onclick = async () => {
    const [lng, lat] = unproject(me.pos.x, me.pos.z),
      link = `${location.origin}${location.pathname}#${id}/@${lng.toFixed(6)},${lat.toFixed(6)},${me.yaw.toFixed(2)}${game.lobby?.tail() ?? ''}`
    history.replaceState(null, '', link)
    try {
      await navigator.clipboard.writeText(link)
      toast('Link copied. It opens right where you’re standing.')
    } catch {
      toast('The link to this spot is in the address bar.')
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
    if (e.key === 'Escape') {
      $('talk').hidden = true
      game.resume()
    }
  }

  $('prompt').onclick = openNear
  return { card, openNear, openTalk }
}
