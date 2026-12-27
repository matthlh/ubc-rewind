// Everything that opens over the walk: what people left, leaving something yourself, the map, invites and talking.
import { api, mediaUrl, SOLO } from '../api.js'
import { photoClues, shrink } from '/upload.js'

export function makePanels(game) {
  const { $, el, id, campus, me, state, keys, walls, posters, others, store, unproject, toast } = game
  const THIS_YEAR = state.latest
  // Proof that something is yours, so you can take it down. The map keeps its own here too, so look again before writing.
  let tokens = store.get('rewind-tokens', {})
  function setToken(id, token) {
    tokens = store.get('rewind-tokens', tokens)
    if (token) tokens[id] = token
    else delete tokens[id]
    store.set('rewind-tokens', tokens)
  }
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
      tokens[m.id] && el('button', { className: 'quiet', textContent: 'Take it down', onclick: () => takeDown(m) }),
    )
  }
  async function takeDown(m) {
    if (!confirm('Take this down? This cannot be undone.')) return
    const r = await api(`/api/memories/${m.id}`, {
      method: 'DELETE',
      headers: { 'x-memory-token': tokens[m.id] },
    }).catch(() => null)
    if (!r?.ok) return toast('It is still up. Try again.')
    posters.remove(m.id)
    setToken(m.id, null)
    $('card').close()
    toast('Taken down')
  }
  let draft = null
  function openPost() {
    document.exitPointerLock?.()
    const dx = -Math.sin(me.yaw),
      dz = -Math.cos(me.yaw),
      wall = walls.look(me.pos.x, me.pos.z, dx, dz, 9, state.year)
    if (wall?.b.home) return toast('People live here. Pick another spot.')
    $('post-form').reset()
    setFile(null)
    draft = wall
      ? { place: wall.b, x: wall.x, z: wall.z, facing: Math.atan2(wall.w.nx, wall.w.nz) }
      : { place: null, x: me.pos.x + dx * 2.4, z: me.pos.z + dz * 2.4, facing: me.yaw }
    $('spot').textContent = wall
      ? `It will hang on ${wall.b.name}, right where you’re looking.`
      : 'It will stand on the spot in front of you.'
    $('when').value = Math.round(state.year)
    $('author').value = store.get('rewind-name', '')
    $('error').textContent = ''
    $('post').showModal()
  }
  function setFile(file) {
    if (draft?.url) URL.revokeObjectURL(draft.url)
    if (draft) {
      draft.file = file
      draft.url = file ? URL.createObjectURL(file) : null
    }
    $('preview').hidden = !file
    $('drop-text').hidden = Boolean(file)
    if (file) $('preview').src = draft.url
  }
  $('file').onchange = async e => {
    const f = e.target.files[0]
    if (!f) return
    if (!f.type.startsWith('image/')) {
      $('error').textContent = 'Use a photo. Clips can be added from the map.'
      return
    }
    setFile(f)
    const { year } = await photoClues(f)
    if (year && draft.file === f) $('when').value = year
  }
  $('post-form').onsubmit = async e => {
    e.preventDefault()
    const fail = t => {
        $('error').textContent = t
      },
      year = Number($('when').value),
      text = $('body').value.trim()
    if (!draft.file && !text) return fail('Add a photo or write something first.')
    if (!Number.isInteger(year) || year < 1900 || year > THIS_YEAR)
      return fail(`Enter a year from 1900 to ${THIS_YEAR}.`)
    if (!$('ok').checked) return fail('Confirm that you can share this.')
    fail('')
    $('submit').disabled = true
    try {
      const [lng, lat] = unproject(draft.x, draft.z),
        data = new FormData()
      const fields = {
        campus: id,
        kind: draft.file ? 'outside' : 'words',
        year,
        body: text,
        author: $('author').value,
        permission: 'yes',
        lng: lng.toFixed(7),
        lat: lat.toFixed(7),
        facing: draft.facing.toFixed(3),
        ...(draft.place
          ? { placeId: draft.place.id }
          : { placeName: `Near ${game.nearestBuilding()?.name ?? campus.name}`.slice(0, 80) }),
      }
      for (const k in fields) data.set(k, fields[k])
      if (draft.file) data.set('file', await shrink(draft.file), 'photo')
      const r = await api('/api/memories', { method: 'POST', body: data }).catch(() => {
          throw new Error('Could not reach the server. Your words are still here, so try again.')
        }),
        out = await r.json()
      if (!r.ok) throw new Error(out.error)
      setToken(out.memory.id, out.token)
      posters.add(out.memory)
      $('post').close()
      toast(
        SOLO
          ? 'It’s here now. Only you can see it, because this version saves to your browser.'
          : 'It’s here now. Anyone who walks by can find it.',
      )
    } catch (err) {
      fail(err.message)
    } finally {
      $('submit').disabled = false
    }
  }
  document.querySelectorAll('[data-close]').forEach(b => {
    b.onclick = () => b.closest('dialog').close()
  })
  for (const d of ['card', 'post']) {
    $(d).addEventListener('close', () => {
      $('card').querySelector('video')?.pause()
      keys.clear()
      game.resume()
    })
  }
  /* ---------- Map, invites, talking ---------- */
  function openMap() {
    document.exitPointerLock?.()
    keys.clear()
    $('map').append(el('iframe', { src: `/map.html#${id}`, title: 'Campus map' }))
    $('map').hidden = false
  }
  function closeMap() {
    $('map').querySelector('iframe')?.remove()
    $('map').hidden = true
    game.resume()
    api(`/api/memories?campus=${id}`)
      .then(r => r.json())
      .then(list => posters.set(list))
      .catch(() => {})
  }
  addEventListener('message', e => {
    if (e.origin === location.origin && typeof e.data?.walkTo === 'string') {
      if (e.data.campus !== id) {
        location.hash = `${e.data.campus}/${e.data.walkTo}`
        return
      }
      closeMap()
      if (e.data.walkTo) {
        game.setYear(THIS_YEAR)
        game.arrive(e.data.walkTo)
      }
    }
  })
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
  $('leave').onclick = openPost
  $('map-button').onclick = openMap
  return { card, openNear, openPost, openMap, openTalk }
}
