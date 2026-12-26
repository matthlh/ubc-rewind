// Funny things to read and poke at around campus. The words are in campuses/<id>.spots.json, where their rules are written down too.
import * as THREE from 'three'
import { closest, inside } from './campus.js'
import { boardFace, GAGS, model, reviewFace } from './gags.js'

const HEAR = 5,
  READ = 3.6,
  SEE = 40,
  STORE = 'rewind-spots'
const VERB = { talk: 'Listen at', board: 'Read the board at', review: 'Read reviews of' }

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
// Everything a line says, in order, for bubbles, cards and tests alike.
export const said = l => (l.type === 'talk' ? l.say : [l.text])
export const compass = (dx, dz) =>
  ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][
    Math.round(Math.atan2(dx, -dz) / (Math.PI / 4) + 8) % 8
  ]

export default async function make(game) {
  const { scene, camera, land, walls, buildings, me, state, store, project, el, $, calm, phone } = game
  const data = await fetch(`/campuses/${game.id}.spots.json`)
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null)
  if (!data?.places?.length) return {}
  const mem = { found: {}, tally: {}, ...store.get(STORE, {}) },
    save = () => store.set(STORE, mem)
  const byId = new Map(buildings.map(b => [b.id, b])),
    claimed = new Set(),
    spots = []

  for (const p of data.places) {
    const b = byId.get(p.building)
    if (p.building && !b) continue
    const door = p.building ? doorOf(p, b, project) : null
    if (p.building && !door) continue
    if (p.near) claimed.add(door)
    spots.push({ p, b, door, year: b?.year ?? 0, next: 0 })
  }
  for (const s of spots) {
    const { p, door } = s
    if (p.kind === 'talk') {
      const at = door ? { x: door.x + door.nx * 0.7, z: door.z + door.nz * 0.7 } : standAt(p, null, project, game, 0.5)
      s.ears = door
        ? s.b.doors.filter(d => d === door || !claimed.has(d)).map(d => ({ x: d.x + d.nx * 0.7, z: d.z + d.nz * 0.7 }))
        : [at]
      // The little marker hangs beside the doorframe, out from under the canopy's shadow.
      s.mark = door ? { x: door.x + door.nx * 0.5 + door.nz * 1.75, z: door.z + door.nz * 0.5 - door.nx * 1.75 } : at
      s.top = 2.05
    } else {
      const at = standAt(p, door, project, game, p.kind === 'review' ? 0.85 : 1.1)
      s.ears = [at]
      s.mark = at
      s.turn = at.turn
      const y = land.at(at.x, at.z),
        group = new THREE.Group()
      group.position.set(at.x, y, at.z)
      group.rotation.y = at.turn
      group.visible = false
      const made =
        p.kind === 'gag'
          ? GAGS[p.gag]({
              ...game,
              at: { ...at, y },
              group,
              tell: (...say) => talk(s, { type: 'talk', say }),
              tally: (k, n) => {
                mem.tally[k] = Math.round(((mem.tally[k] ?? 0) + n) * 100) / 100
                save()
                return mem.tally[k]
              },
              building: s.b,
            })
          : null
      s.gag = made
      s.top = made?.top ?? (p.kind === 'board' ? 2.15 : 1.35)
      s.reach = made?.reach ?? READ
      for (const [dx, r, dz = 0] of made?.solid ??
        (p.kind === 'board'
          ? [
              [-0.6, 0.12],
              [0, 0.12],
              [0.6, 0.12],
            ]
          : [[0, 0.3]]))
        walls.block(
          at.x + Math.cos(at.turn) * dx + Math.sin(at.turn) * dz,
          at.z - Math.sin(at.turn) * dx + Math.cos(at.turn) * dz,
          r,
        )
      scene.add(group)
      s.group = group
    }
    s.y = land.at(s.mark.x, s.mark.z)
  }

  /* ---- Markers ---- */
  const icon = draw => {
    const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 })
    draw(c.getContext('2d'))
    const map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace
    return new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })
  }
  const bubble = fill =>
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
    fresh = bubble('#ff9a4d'),
    heard = bubble('#ffffffcc')
  for (const s of spots) {
    s.sprite = new THREE.Sprite(s.p.kind === 'talk' ? fresh : dot)
    s.sprite.visible = false
    s.sprite.position.set(s.mark.x, s.y + s.top + (s.p.kind === 'talk' ? 0 : 0.28), s.mark.z)
    scene.add(s.sprite)
  }

  /* ---- Speech bubbles. Real text over the picture, so it stays sharp and screen readers get it too. ---- */
  const box = el('div', { className: 'spots-say', role: 'status', hidden: true }),
    spot = new THREE.Vector3()
  $('hud').append(box)
  let play = null
  function talk(s, l, at = s.ears[0]) {
    const parts = said(l),
      sign = l.type !== 'talk'
    box.replaceChildren()
    box.hidden = false
    box.classList.toggle('sign', sign)
    if (l.title) box.append(el('strong', { textContent: l.title }))
    play = {
      s,
      parts,
      i: 0,
      wait: 0,
      left: 0,
      sign,
      by: l.type === 'quote' ? l.by : '',
      at,
      y: land.at(at.x, at.z) + (s.p.kind === 'talk' ? 2.5 : s.top + 0.5),
    }
    more()
  }
  function more() {
    const i = play.i++,
      text = play.parts[i]
    box.append(el('p', { className: i % 2 ? 'b' : 'a', textContent: text }))
    if (play.by) box.append(el('small', { textContent: play.by }))
    play.wait = 0.75 + text.length * 0.032
    play.left = 3.5 + text.length * 0.055
    play.w = box.offsetWidth
    play.h = box.offsetHeight
  }
  const hush = () => {
    play = null
    box.hidden = true
  }
  function follow(dt) {
    if (!play) return
    if (play.i < play.parts.length) {
      play.wait -= dt
      if (play.wait <= 0) more()
    } else if ((play.left -= dt) <= 0) return hush()
    if (Math.hypot(play.at.x - me.pos.x, play.at.z - me.pos.z) > 14) return hush()
    spot.set(play.at.x, play.y, play.at.z).project(camera)
    const behind = spot.z > 1,
      W = innerWidth,
      H = innerHeight,
      half = play.w / 2 + 12
    const x = behind ? W / 2 : Math.max(half, Math.min(W - half, (spot.x * 0.5 + 0.5) * W)),
      floor = H * 0.7
    const y = behind ? floor : Math.max(play.h + 76, Math.min(floor, (0.5 - spot.y * 0.5) * H))
    box.style.transform = `translate(${Math.round(x - play.w / 2)}px, ${Math.round(y - play.h)}px)`
  }

  /* ---- Cards ---- */
  const stars = n =>
    el(
      'span',
      { className: 'spots-stars', role: 'img', ariaLabel: `${n} out of 5 stars` },
      el('i', { textContent: '★'.repeat(n) }),
      '★'.repeat(5 - n),
    )
  const link = (text, href) => el('a', { textContent: text, href, target: '_blank', rel: 'noopener noreferrer' })
  const credit = l => el('p', { className: 'hint' }, 'Said by ', link(l.by, l.url))
  // Words of our own are labelled as made up. Real quotes carry their credit instead.
  const foot = p =>
    el(
      'footer',
      {},
      p.lines.some(l => l.type !== 'quote') &&
        el('p', {
          textContent: p.kind === 'review' ? 'Made-up reviews. Probably still true.' : 'Made up. Probably still true.',
        }),
      p.source && el('p', {}, 'What this is about: ', link(p.source.label, p.source.url)),
    )
  function show(l) {
    if (l.type === 'review')
      return el(
        'div',
        { className: 'spots-review' },
        stars(l.stars),
        el('p', { textContent: l.text }),
        el('small', { textContent: l.from }),
      )
    if (l.type === 'talk')
      return el(
        'div',
        { className: 'spots-talk' },
        ...l.say.map((t, i) => el('p', { className: i % 2 ? 'b' : 'a', textContent: t })),
      )
    if (l.type === 'quote')
      return el('div', { className: 'spots-note' }, el('p', { textContent: `“${l.text}”` }), credit(l))
    return el(
      'div',
      { className: 'spots-note' },
      l.title && el('h3', { textContent: l.title }),
      el('p', { textContent: l.text }),
    )
  }
  function open(title, ...nodes) {
    hush()
    game.card(title, ...nodes)
    $('card').setAttribute('aria-label', title)
    $('card').addEventListener('close', () => $('card').removeAttribute('aria-label'), { once: true })
  }
  const cap = t => t[0].toUpperCase() + t.slice(1)
  const board = p =>
    open(cap(p.name), el('ul', { className: 'spots-board' }, ...p.lines.map(l => el('li', {}, show(l)))), foot(p))
  const all = p =>
    open(cap(p.name), el('ul', { className: 'spots-all' }, ...p.lines.map(l => el('li', {}, show(l)))), foot(p))
  function reviews(p) {
    let i = 0
    const page = el('div', { className: 'spots-page', ariaLive: 'polite' }),
      count = el('span', { className: 'hint' })
    const turn = n => {
      i = (i + n + p.lines.length) % p.lines.length
      page.replaceChildren(show(p.lines[i]))
      count.textContent = `${i + 1} of ${p.lines.length}`
    }
    turn(0)
    open(
      cap(p.name),
      page,
      el(
        'div',
        { className: 'spots-turn' },
        el('button', { className: 'primary', type: 'button', textContent: 'Next review', onclick: () => turn(1) }),
        count,
      ),
      foot(p),
    )
  }
  function found(s) {
    if (mem.found[s.p.id]) return
    mem.found[s.p.id] = 1
    save()
    count()
    const n = total()
    game.toast(
      n === spots.length
        ? `That’s all ${n} spots. You may now graduate.`
        : `Found ${s.p.name.replace(/^The /, 'the ')}. ${n} of ${spots.length} spots`,
    )
  }
  const total = () => spots.filter(s => mem.found[s.p.id]).length
  function list() {
    const got = spots.filter(s => mem.found[s.p.id]),
      left = spots
        .filter(s => !mem.found[s.p.id])
        .map(s => ({ s, dx: s.mark.x - me.pos.x, dz: s.mark.z - me.pos.z }))
        .sort((a, b) => Math.hypot(a.dx, a.dz) - Math.hypot(b.dx, b.dz))
    const t = mem.tally,
      damage = [
        t.lunch && `Lunches lost to a seagull: ${t.lunch}`,
        t.vending && `Eaten by the vending machine: $${t.vending}`,
        t.bus && `Minutes spent waiting for a 2-minute bus: ${t.bus}`,
        t.umbrella && `Umbrellas gone: ${t.umbrella}`,
        t.paint && `Coats of paint on the cairn: ${t.paint}`,
      ].filter(Boolean)
    open(
      `${got.length} of ${spots.length} spots found`,
      el('progress', { max: spots.length, value: got.length, ariaLabel: 'Spots found' }),
      left[0] &&
        el('p', {
          textContent: `The nearest one you haven’t found is ${Math.max(5, Math.round(Math.hypot(left[0].dx, left[0].dz) / 5) * 5)} m ${compass(left[0].dx, left[0].dz)} of you. Look for an orange marker.`,
        }),
      got.length > 0 &&
        el(
          'ul',
          { className: 'spots-list' },
          ...got.map(s =>
            el('li', {}, el('button', { type: 'button', textContent: cap(s.p.name), onclick: () => all(s.p) })),
          ),
        ),
      damage.length > 0 &&
        el(
          'div',
          { className: 'spots-damage' },
          el('h3', { textContent: 'Damage so far' }),
          ...damage.map(d => el('p', { textContent: d })),
        ),
      el(
        'footer',
        {},
        el('p', { textContent: 'The jokes are made up. The buildings are real. This is not run by UBC.' }),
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
    ear = null,
    dist = 0,
    look = 0
  const offered = { text: '', d: 0, act }
  function act() {
    const s = near
    if (!s) return
    const { p } = s,
      first = !mem.found[p.id]
    if (play?.s === s && p.kind === 'talk') {
      if (play.i < play.parts.length) {
        while (play.i < play.parts.length) more()
        return
      }
    }
    if (p.kind === 'board') board(p)
    else if (p.kind === 'review') reviews(p)
    else if (p.kind === 'gag') {
      s.uses = (s.uses ?? 0) + 1
      // Every third go, you overhear someone else's opinion of it instead.
      const spoke = s.gag.act(s.uses)
      if (spoke === false) s.uses--
      else if (s.uses % 3 === 0 && !s.gag.busy?.()) talk(s, p.lines[s.next++ % p.lines.length])
    } else if (s.next < p.lines.length) talk(s, p.lines[s.next++], ear)
    else {
      s.next = 0
      all(p)
    }
    if (first) found(s)
  }
  function choose() {
    near = null
    let best = Infinity
    const fx = -Math.sin(me.yaw),
      fz = -Math.cos(me.yaw)
    for (const s of spots) {
      const mx = s.mark.x - me.pos.x,
        mz = s.mark.z - me.pos.z,
        far = Math.hypot(mx, mz)
      s.far = far
      if (s.group) {
        s.group.visible = s.year <= state.year && far < (s.gag ? (s.gag.far ?? 150) : 90)
        if (s.group.visible && !s.gag && !s.dressed) {
          s.dressed = true
          s.group.add(model(s.p.kind), s.p.kind === 'board' ? boardFace(s.p) : reviewFace(s.p))
        }
      }
      if (s.year > state.year || far > 220) continue
      const reach = s.p.kind === 'talk' ? HEAR : s.reach
      for (const e of s.ears) {
        const dx = e.x - me.pos.x,
          dz = e.z - me.pos.z,
          d = Math.hypot(dx, dz)
        if (d > reach) continue
        const score = d - ((dx * fx + dz * fz) / (d || 1)) * 1.5
        if (score < best) {
          best = score
          near = s
          ear = e
          dist = d
        }
      }
    }
  }
  const label = s => {
    if (s.p.kind === 'gag') return s.gag.label?.() ?? s.p.verb
    if (s.p.kind !== 'talk') return `${VERB[s.p.kind]} ${s.p.name}`
    if (play?.s === s && play.i < play.parts.length) return 'Skip ahead'
    return s.next >= s.p.lines.length ? `Read it all again` : s.next ? 'Keep listening' : `Listen at ${s.p.name}`
  }

  return {
    spots,
    list,
    talk,
    open: all,
    key(code) {
      if (code !== 'KeyL') return
      list()
      return true
    },
    offer() {
      if (!near) return null
      offered.text = label(near)
      offered.d = dist
      return offered
    },
    update(dt, now) {
      if ((look -= dt) <= 0) {
        look = 0.12
        choose()
      }
      for (const s of spots) {
        const f = s.far,
          got = mem.found[s.p.id],
          range = got ? 14 : SEE,
          on = f < range && s.year <= state.year && (!got || s.p.kind === 'talk') && play?.s !== s
        s.sprite.visible = on
        if (on) {
          const k = Math.min(1, (range - f) / 8) * (s.p.kind === 'talk' ? (got ? 0.24 : 0.34) : 0.2)
          s.sprite.scale.set(k, k, 1)
          s.sprite.material = s.p.kind === 'talk' ? (got ? heard : fresh) : dot
          if (!calm)
            s.sprite.position.y =
              s.y + s.top + (s.p.kind === 'talk' ? 0 : 0.28) + Math.sin(now / 700 + s.mark.x) * 0.035
        }
        if (s.gag?.update && f < (s.gag.far ?? 80)) s.gag.update(dt, now, f)
      }
    },
    // After the camera is placed, or bubbles trail a frame behind.
    camera(dt) {
      camera.updateMatrixWorld()
      follow(dt)
    },
  }
}
