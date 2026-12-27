// Boards around campus where real r/UBC posts are pinned, and a few toys. The list is campuses/<id>.spots.json.
// A post is only ever its address. Reddit's own embed shows it, so the words, the credit and any deletion stay theirs.
import * as THREE from 'three'
import { closest, inside } from './campus.js'
import { board, boardFace, TOYS } from './toys.js'

const REACH = 4,
  SEE = 40,
  FOUND = 'rewind-spots',
  PINS = 'rewind-pins'

/* ---------- Posts ---------- */
// The one form we keep an address in, or null when it isn't an r/UBC post. Tracking bits after ? are dropped.
export function postOf(text) {
  let url
  try {
    url = new URL(text.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || !/^((www|old|new|np|sh)\.)?reddit\.com$/.test(url.hostname)) return null
  const m = /^\/r\/ubc\/comments\/([a-z0-9]{4,10})(?:\/([^/]*)(?:\/([a-z0-9]{4,10}))?)?\/?$/i.exec(url.pathname)
  if (!m) return null
  const slug = /^[\w%-]+$/.test(m[2] ?? '') ? m[2] : '_'
  return `https://www.reddit.com/r/UBC/comments/${m[1]}/${slug}/${m[3] ? `${m[3]}/` : ''}`
}
export const embedOf = post => `${post.replace('//www.', '//embed.')}?embed=true&ref_source=embed&ref=share`
export const searchFor = words =>
  `https://www.reddit.com/r/UBC/search/?${new URLSearchParams({ q: words, restrict_sr: '1', sort: 'top' })}`

/* ---------- Where each one goes ---------- */
// Which door a place means: the one nearest its hint, else the main one.
export function doorOf(p, b, project) {
  if (!b?.doors.length) return null
  if (!p.near) return b.doors.find(d => d.main) ?? b.doors[0]
  const [x, z] = project(...p.near)
  return b.doors.reduce((a, d) => (Math.hypot(d.x - x, d.z - z) < Math.hypot(a.x - x, a.z - z) ? d : a))
}
// Room to stand something here: no wall, trunk, post or doorway in the way.
export function clear(x, z, r, { buildings, walls }) {
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4,
      px = x + Math.cos(a) * r,
      pz = z + Math.sin(a) * r
    if (buildings.some(b => px > b.box[0] && px < b.box[1] && pz > b.box[2] && pz < b.box[3] && inside(b, px, pz)))
      return false
  }
  for (const c of walls.near(x, z, r + 1))
    if (
      c.trunks.some(([a, b, t]) => Math.hypot(a - x, b - z) < r + t) ||
      c.walls.some(({ w }) => closest(w, x, z).d < r)
    )
      return false
  return !buildings.some(b => b.doors.some(d => Math.hypot(d.x + d.nx - x, d.z + d.nz - z) < r + 1.1))
}
export function standAt(p, door, project, game, r = 0.8) {
  // Nothing in front of it either (a tree, or the building's own sign), if there is a choice.
  const open = (x, z, turn) => [1.6, 2.8].every(d => clear(x + Math.sin(turn) * d, z + Math.cos(turn) * d, 0.7, game))
  if (door) {
    const tx = door.nz,
      tz = -door.nx,
      turn = Math.atan2(door.nx, door.nz)
    const tries = [
      [1.5, 2.9],
      [1.5, -2.9],
      [1.5, 4],
      [1.5, -4],
      [1.5, 5.5],
      [1.5, -5.5],
      [1.5, 7.5],
      [1.5, -7.5],
      [2.6, 9],
      [2.6, -9],
      [2.6, 3.4],
      [2.6, -3.4],
      [3.6, 5],
      [3.6, -5],
      [4.5, 3],
      [4.5, -3],
      [5.5, 6],
      [5.5, -6],
      [7, 4],
      [7, -4],
    ]
      .map(([out, side]) => [door.x + door.nx * out + tx * side, door.z + door.nz * out + tz * side])
      .filter(([x, z]) => clear(x, z, r, game))
    const [x, z] = tries.find(([x, z]) => open(x, z, turn)) ?? tries[0] ?? []
    if (tries.length) return { x, z, turn }
    return { x: door.x + door.nx * 4 + tx * 3, z: door.z + door.nz * 4 + tz * 3, turn }
  }
  const [x0, z0] = project(...p.at),
    turn = p.face ?? 0
  let spare
  for (let d = 0; d < 26; d += 0.8)
    for (let k = 0; k < (d ? 16 : 1); k++) {
      const x = x0 + Math.cos(k * 0.3927) * d,
        z = z0 + Math.sin(k * 0.3927) * d
      if (!clear(x, z, r, game)) continue
      if (open(x, z, turn)) return { x, z, turn }
      spare ??= { x, z, turn }
    }
  return spare ?? { x: x0, z: z0, turn }
}
export const compass = (dx, dz) =>
  ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][
    Math.round(Math.atan2(dx, -dz) / (Math.PI / 4) + 8) % 8
  ]

export default async function make(game) {
  const { scene, land, walls, buildings, me, state, store, project, el, $, calm } = game
  const data = await fetch(`/campuses/${game.id}.spots.json`)
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null)
  if (!data?.places?.length) return {}
  const found = store.get(FOUND, {}).found ?? {},
    pins = store.get(PINS, {})
  const byId = new Map(buildings.map(b => [b.id, b])),
    spots = []
  const cap = t => t[0].toUpperCase() + t.slice(1)
  const posts = p => [...new Set([...p.posts, ...(pins[p.id] ?? [])])]

  for (const p of data.places) {
    const b = byId.get(p.building)
    if (p.building && !b) continue
    const door = p.building ? doorOf(p, b, project) : null
    if (p.building && !door) continue
    const s = { p, year: b?.year ?? 0 }
    if (p.kind === 'door') {
      // The marker hangs beside the doorframe, out from under the canopy's shadow.
      s.mark = door
        ? { x: door.x + door.nx * 0.5 + door.nz * 1.75, z: door.z + door.nz * 0.5 - door.nx * 1.75 }
        : standAt(p, null, project, game, 0.5)
      s.top = 2.05
    } else stand(s, standAt(p, door, project, game, 1.1), b)
    s.y = land.at(s.mark.x, s.mark.z)
    spots.push(s)
  }
  // Something solid: a board, or a toy.
  function stand(s, at, building) {
    const y = land.at(at.x, at.z),
      group = new THREE.Group()
    group.position.set(at.x, y, at.z)
    group.rotation.y = at.turn
    group.visible = false
    scene.add(group)
    const toy = s.p.kind === 'toy' ? TOYS[s.p.toy]({ ...game, at: { ...at, y }, group, building }) : null
    Object.assign(s, { mark: at, group, toy, top: toy?.top ?? 2.15 })
    for (const [dx, r, dz = 0] of toy?.solid ?? [
      [-0.6, 0.12],
      [0, 0.12],
      [0.6, 0.12],
    ])
      walls.block(
        at.x + Math.cos(at.turn) * dx + Math.sin(at.turn) * dz,
        at.z - Math.sin(at.turn) * dx + Math.cos(at.turn) * dz,
        r,
      )
  }

  /* ---- Markers ---- */
  const icon = draw => {
    const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 })
    draw(c.getContext('2d'))
    const map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace
    return new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })
  }
  const note = fill =>
    icon(g => {
      g.fillStyle = fill
      g.beginPath()
      g.roundRect(10, 14, 108, 76, 30)
      g.fill()
      g.beginPath()
      g.moveTo(38, 82)
      g.lineTo(34, 116)
      g.lineTo(68, 86)
      g.fill()
      g.fillStyle = '#182329'
      for (const x of [40, 64, 88]) {
        g.beginPath()
        g.arc(x, 52, 7.5, 0, 7)
        g.fill()
      }
    })
  const dot = icon(g => {
      g.fillStyle = '#ff7a1a'
      g.beginPath()
      g.arc(64, 64, 30, 0, 7)
      g.fill()
      g.lineWidth = 9
      g.strokeStyle = '#fff'
      g.stroke()
    }),
    fresh = note('#ff9a4d'),
    seen = note('#ffffffcc')
  for (const s of spots) {
    s.sprite = new THREE.Sprite(s.p.kind === 'door' ? fresh : dot)
    s.sprite.visible = false
    s.sprite.position.set(s.mark.x, s.y + s.top + (s.p.kind === 'door' ? 0 : 0.28), s.mark.z)
    scene.add(s.sprite)
  }

  /* ---- Cards ---- */
  const link = (text, href) => el('a', { textContent: text, href, target: '_blank', rel: 'noopener noreferrer' })
  function pinned(s, post) {
    const own = pins[s.p.id]?.includes(post)
    const frame = el('iframe', {
      src: embedOf(post),
      title: 'A post from r/UBC',
      loading: 'lazy',
      referrerPolicy: 'no-referrer',
    })
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox')
    return el(
      'li',
      {},
      frame,
      el(
        'p',
        { className: 'hint' },
        link('Open on Reddit', post),
        own &&
          el('button', {
            className: 'quiet',
            type: 'button',
            textContent: 'Unpin',
            onclick: () => {
              pin(
                s,
                posts(s.p).filter(q => q !== post && !s.p.posts.includes(q)),
              )
              open(s)
            },
          }),
      ),
    )
  }
  function pin(s, list) {
    if (list.length) pins[s.p.id] = list
    else delete pins[s.p.id]
    store.set(PINS, pins)
    s.face?.redraw()
  }
  function open(s) {
    const { p } = s,
      list = posts(p),
      problem = el('p', { className: 'error', role: 'alert' }),
      field = el('input', {
        type: 'url',
        required: true,
        placeholder: 'https://www.reddit.com/r/UBC/comments/…',
        ariaLabel: 'Address of an r/UBC post',
      })
    const add = e => {
      e.preventDefault()
      const post = postOf(field.value)
      if (!post)
        problem.textContent = /\/s\//.test(field.value)
          ? 'That’s a share link. Open it, then copy the address from the top of your browser.'
          : 'That isn’t an r/UBC post. Open the post and copy its address.'
      else if (list.includes(post)) problem.textContent = 'That one is already up.'
      else {
        pin(s, [...(pins[p.id] ?? []), post])
        open(s)
      }
    }
    game.card(
      cap(p.name),
      list.length
        ? el('ul', { className: 'spots-posts' }, ...list.map(q => pinned(s, q)))
        : el('p', { textContent: 'Nothing is pinned here yet. Know a good r/UBC post about this place?' }),
      el(
        'form',
        { className: 'spots-pin', onsubmit: add },
        field,
        el('button', { className: 'primary', textContent: 'Pin it' }),
        problem,
      ),
      el(
        'footer',
        {},
        el('p', {}, link(`Search r/UBC for “${p.search}”`, searchFor(p.search))),
        p.read && el('p', {}, 'About this place: ', link(p.read.label, p.read.url)),
      ),
    )
    $('card').setAttribute('aria-label', cap(p.name))
    $('card').addEventListener('close', () => $('card').removeAttribute('aria-label'), { once: true })
  }
  const total = () => spots.filter(s => found[s.p.id]).length
  function find(s) {
    if (found[s.p.id]) return
    found[s.p.id] = 1
    store.set(FOUND, { found })
    count()
    game.toast(`Found ${s.p.name}. ${total()} of ${spots.length} spots`)
  }
  function list() {
    const got = spots.filter(s => found[s.p.id]),
      nearest = spots
        .filter(s => !found[s.p.id])
        .map(s => ({ dx: s.mark.x - me.pos.x, dz: s.mark.z - me.pos.z }))
        .sort((a, b) => Math.hypot(a.dx, a.dz) - Math.hypot(b.dx, b.dz))[0]
    const mine = Object.entries(pins)
    game.card(
      `${got.length} of ${spots.length} spots found`,
      el('progress', { max: spots.length, value: got.length, ariaLabel: 'Spots found' }),
      nearest &&
        el('p', {
          textContent: `The nearest one you haven’t found is ${Math.max(5, Math.round(Math.hypot(nearest.dx, nearest.dz) / 5) * 5)} m ${compass(nearest.dx, nearest.dz)} of you. Look for an orange marker.`,
        }),
      el(
        'ul',
        { className: 'spots-list' },
        ...got.map(s =>
          el(
            'li',
            {},
            s.toy
              ? el('span', { textContent: cap(s.p.name) })
              : el('button', { type: 'button', textContent: cap(s.p.name), onclick: () => open(s) }),
          ),
        ),
      ),
      mine.length > 0 &&
        el(
          'footer',
          {},
          el('button', {
            className: 'quiet',
            type: 'button',
            textContent: 'Copy the posts I pinned',
            onclick: () =>
              navigator.clipboard
                .writeText(mine.map(([id, urls]) => `${id}\n${urls.join('\n')}`).join('\n\n'))
                .then(() => game.toast('Copied'))
                .catch(() => game.toast('Your browser didn’t allow copying')),
          }),
        ),
    )
  }

  /* ---- Your count, tucked under the place name ---- */
  const chip = el('button', { className: 'spots-count', type: 'button', hidden: true, onclick: list }),
    tap = game.button('', list)
  $('place').parentElement.append(chip)
  function count() {
    const n = total()
    chip.replaceChildren(`${n} of ${spots.length} spots `, el('kbd', { textContent: 'L' }))
    chip.hidden = !n
    tap.textContent = `Spots ${n}/${spots.length}`
    tap.hidden = !n
  }
  count()

  /* ---- E ---- */
  let near = null,
    dist = 0,
    look = 0
  const offered = { text: '', d: 0, act }
  function act() {
    const s = near
    if (!s) return
    find(s)
    if (!s.toy) return open(s)
    s.uses = (s.uses ?? 0) + 1
    if (s.toy.act(s.uses) === false) s.uses--
  }
  function choose() {
    near = null
    let best = Infinity
    const fx = -Math.sin(me.yaw),
      fz = -Math.cos(me.yaw)
    for (const s of spots) {
      const dx = s.mark.x - me.pos.x,
        dz = s.mark.z - me.pos.z,
        d = Math.hypot(dx, dz)
      s.far = d
      if (s.group) {
        s.group.visible = s.year <= state.year && d < (s.toy ? (s.toy.far ?? 150) : 90)
        if (s.group.visible && !s.toy && !s.face)
          s.group.add(board(), (s.face = boardFace(cap(s.p.name), () => posts(s.p).length)))
      }
      if (s.year > state.year || d > (s.toy?.reach ?? REACH)) continue
      // What you are facing wins over what is merely closest.
      const score = d - ((dx * fx + dz * fz) / (d || 1)) * 1.5
      if (score < best) {
        best = score
        near = s
        dist = d
      }
    }
  }

  // The nearest place you have not found yet, for people to tell you about. Not one you can already see from here.
  function unfound() {
    const s = spots
      .filter(s => !s.toy && !found[s.p.id] && s.year <= state.year)
      .map(s => ({ name: s.p.name, dx: s.mark.x - me.pos.x, dz: s.mark.z - me.pos.z }))
      .map(s => ({ ...s, d: Math.hypot(s.dx, s.dz) }))
      .filter(s => s.d > 60)
      .sort((a, b) => a.d - b.d)[0]
    return s ? { name: s.name, far: Math.round(s.d / 10) * 10, way: compass(s.dx, s.dz) } : null
  }

  game.hotkeys?.push(['Get around', 'L', 'Spots you have found'])
  return {
    spots,
    unfound,
    list,
    open,
    key(code) {
      if (code !== 'KeyL') return
      list()
      return true
    },
    offer() {
      if (!near) return null
      offered.text = near.toy ? near.toy.label() : `Read the posts at ${near.p.name}`
      offered.d = dist
      return offered
    },
    update(dt, now) {
      if ((look -= dt) <= 0) {
        look = 0.12
        choose()
      }
      for (const s of spots) {
        const door = s.p.kind === 'door',
          got = found[s.p.id],
          range = got ? 14 : SEE
        s.sprite.visible = s.far < range && s.year <= state.year && (!got || door)
        if (s.sprite.visible) {
          const k = Math.min(1, (range - s.far) / 8) * (door ? (got ? 0.24 : 0.34) : 0.2)
          s.sprite.scale.set(k, k, 1)
          s.sprite.material = door ? (got ? seen : fresh) : dot
          if (!calm) s.sprite.position.y = s.y + s.top + (door ? 0 : 0.28) + Math.sin(now / 700 + s.mark.x) * 0.035
        }
        if (s.toy?.update && s.far < (s.toy.far ?? 80)) s.toy.update(dt, now, s.far)
      }
    },
  }
}
