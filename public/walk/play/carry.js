// The engineers' cairn, which everyone calls the E. You start on top of it, enough people can carry it off together, and
// anyone can paint it. carry-logic.js has the rules, which the server keeps too. At night something is parked beside it.
import * as THREE from 'three'
import { HOME, need, onTop, PACE, passes, place, PLACES, stands, start, STAY, TALL, Ways } from './carry-logic.js'
import { clamp, wrap } from '../engine/maths.js'
import { JUMP } from '../people/pace.js'
import { makePerson, stroll } from '../people/people.js'
import { clear } from './spots.js'
import { ball, box, build, painted } from '../engine/shapes.js'
import { pathsOf } from '../engine/paths.js'
import { clunk, note, whoosh } from '../engine/sounds.js'
import { FACULTIES } from './toys.js'

const LIFT = 0.42, // metres it hangs off the ground while carried
  HOLD = 0.38, // seconds of holding E for the paint
  CLIMB = 0.75,
  // Trunks that stop you walking through it: [across, along, radius].
  POSTS = [
    [0, 0, 0.68],
    [0, -0.85, 0.3],
    [-0.74, 0.42, 0.3],
    [0.74, 0.42, 0.3],
  ],
  CAR = { x: 133.1, z: 355.2, yaw: 1.44, long: 1.95, wide: 0.72, body: 0.86, roof: 1.42 }

export default async function make(game) {
  const { scene, me, body, camera, land, walls, buildings, state, others, phone, el, $ } = game,
    spot = game.mods.flatMap(m => m.spots ?? []).find(s => s.p.toy === 'cairn')
  if (!spot) return {}
  const { group, toy } = spot
  const cairn = {
    ...HOME,
    high: 0,
    up: false, // is it being carried
    until: 0, // when it goes home, or 0 if it is there
    ok: { ...HOME }, // the last place it was allowed to stand
    goal: null, // where whoever leads says it is
  }
  game.cairn = cairn
  let ways = null
  pathsOf(game.id).then(p => {
    if (p) ways = new Ways(p)
  })

  /* ---------- Standing on it, walking into it ---------- */
  const base = () => land.at(cairn.x, cairn.z) + cairn.high
  const lump = { x: cairn.x, z: cairn.z, low: 0.98, high: 0.5, base: base(), top: TALL }
  ;(game.lumps ??= []).push(lump)
  ;(game.perches ??= []).push((x, z) => (onTop(cairn, x, z) ? base() + TALL : -Infinity))
  // Other people look at their feet too, so nobody on top seems to be falling.
  others.under = (x, z, y) => {
    const ground = land.at(x, z)
    let best = 0
    for (const top of game.perches) {
      const up = top(x, z) - ground
      if (up > best && up < y + 0.35) best = up
    }
    return best
  }
  // spots.js stood posts here that stay where they are. These move with it.
  const cells = new Map()
  for (const [dx, dz, r] of POSTS) {
    const { trunks } = walls.cell(Math.floor((spot.mark.x + dx) / 12), Math.floor((spot.mark.z + dz) / 12)),
      i = trunks.findIndex(t => Math.hypot(t[0] - spot.mark.x - dx, t[1] - spot.mark.z - dz) < 0.02 && t[2] === r)
    if (i >= 0) trunks.splice(i, 1)
  }
  const posts = list => list.map(([dx, dz, r]) => ({ dx, dz, r, trunk: [0, 0, -9] }))
  // Puts posts where something stands. solid goes from 0 to 1.
  function plant(list, x, z, turn, solid) {
    const cos = Math.cos(turn),
      sin = Math.sin(turn)
    for (const p of list) {
      p.trunk[0] = x + p.dx * cos + p.dz * sin
      p.trunk[1] = z - p.dx * sin + p.dz * cos
      p.trunk[2] = solid > 0 ? p.r * solid : -9
      const cell = walls.cell(Math.floor(p.trunk[0] / 12), Math.floor(p.trunk[1] / 12))
      if (cells.get(p) === cell) continue
      const old = cells.get(p)?.trunks
      old?.splice(old.indexOf(p.trunk), 1)
      cell.trunks.push(p.trunk)
      cells.set(p, cell)
    }
  }
  const stone = posts(POSTS)
  function settle() {
    const y = base()
    group.position.set(cairn.x, y, cairn.z)
    group.rotation.y = cairn.turn
    Object.assign(spot.mark, { x: cairn.x, z: cairn.z, turn: cairn.turn })
    spot.y = y
    spot.sprite.position.set(cairn.x, y + spot.top + 0.28, cairn.z)
    Object.assign(lump, { x: cairn.x, z: cairn.z, base: y })
    // On top of it you are over the posts, and they close in as you drop past the edge.
    const over = me.pos.y - y
    plant(stone, cairn.x, cairn.z, cairn.turn, climbing ? 0 : clamp((TALL - 0.1 - over) / 0.6))
  }

  /* ---------- Finding room when you arrive ---------- */
  // You stand in the middle of the top until the others have said where they are, then move to the first free place.
  let fresh = me.on === TALL && Math.hypot(me.pos.x - HOME.x, me.pos.z - HOME.z) < 0.1,
    look = 0.35,
    looks = 0
  const here = () => [...others.people.values()].filter(p => p.to).map(p => p.to)
  const open = (x, z) => clear(x, z, 0.3, { buildings, walls }) && (ways?.gap(x, z) ?? 1) > 0
  function stand(s) {
    me.pos.x = stood.x = s.x
    me.pos.z = stood.z = s.z
    me.up = me.on = s.top ? base() + TALL - land.at(s.x, s.z) : 0
    me.vx = me.vz = me.vy = 0
    me.pos.y = land.at(s.x, s.z) + me.up
    if (!s.top) me.yaw = Math.atan2(s.x - cairn.x, s.z - cairn.z)
  }
  let spotted = null
  const stood = { x: HOME.x, z: HOME.z } // where you were last put, or carried to
  function arrive(dt) {
    if (!state.started || !fresh) return
    // Walking off, or falling over, means you have found your own place.
    if (Math.hypot(me.pos.x - stood.x, me.pos.z - stood.z) > 0.12) return (fresh = false)
    if ((look -= dt) > 0) return
    const taken = here()
    if (!spotted || taken.some(t => Math.hypot(t.x - me.pos.x, t.z - me.pos.z) < 0.4))
      stand((spotted = start(cairn, taken, open)))
    // Two people arriving together pick the same place, so look again, at a moment of your own.
    look = 0.25 + Math.random() * 0.5
    if (++looks > 9) fresh = false
  }

  /* ---------- Climbing ---------- */
  let climbing = null
  const far = () => Math.hypot(me.pos.x - cairn.x, me.pos.z - cairn.z),
    onIt = () => me.on > 1 && onTop(cairn, me.pos.x, me.pos.z)
  const canClimb = () =>
    !climbing &&
    !lifting() &&
    !onIt() &&
    !body.userData.limp &&
    !game.ride?.kind &&
    far() < 2.3 &&
    me.up < 1.2 &&
    !cairn.up
  function climb() {
    if (!canClimb()) return false
    const s = start(cairn, here(), () => false)
    climbing = { t: 0, x: me.pos.x, y: me.pos.y, z: me.pos.z, to: s }
    me.vx = me.vz = me.vy = 0
    whoosh(0.25, 500, 0.04)
    return true
  }
  function clamber(dt) {
    const c = climbing
    c.t += dt / CLIMB
    const up = clamp(c.t / 0.7),
      over = clamp((c.t - 0.45) / 0.55)
    me.pos.x = c.x + (c.to.x - c.x) * over
    me.pos.z = c.z + (c.to.z - c.z) * over
    me.pos.y = c.y + (base() + TALL - c.y) * Math.sin((up * Math.PI) / 2)
    me.up = me.pos.y - land.at(me.pos.x, me.pos.z)
    me.on = 0
    me.speed = 0
    if (c.t < 1) return
    climbing = null
    me.up = me.on = base() + TALL - land.at(me.pos.x, me.pos.z)
    clunk()
  }

  /* ---------- Lifting ---------- */
  const hands = new Map(), // 'me' or a player's number: which place they hold
    wishes = new Map() // who: which way they want to go
  let third = null, // the view you had before
    told = 0,
    moved = 0,
    warned = -9,
    clock = 0
  const lifting = () => hands.has('me'),
    alone = () => !others.people.size,
    wanted = () => need(others.people.size + 1)
  const leads = () => lifting() && [...hands.keys()].every(id => id === 'me' || id > game.lobby.id)
  const warn = text => {
    if (clock - warned < 4) return
    warned = clock
    game.toast(text)
  }
  // It is between you and a camera in front of you.
  ;(game.fromBehind ??= []).push(lifting)
  function lift() {
    if (lifting() || body.userData.limp || game.ride?.kind || (me.act && me.act !== 'lift')) return
    const taken = new Set(hands.values()),
      free = [...Array(PLACES).keys()].filter(i => !taken.has(i)).sort((a, b) => gap(a) - gap(b))
    if (!free.length) return game.toast('There is no room for more hands')
    game.hands?.drop()
    hands.set('me', free[0])
    game.tell('lift', [free[0]])
    me.act = 'lift'
    me.vx = me.vz = me.vy = 0
    third = me.third
    me.third = true
    const more = wanted() - hands.size
    if (alone()) call()
    else if (more > 0) game.toast(`Heavy. ${more} more ${more === 1 ? 'person has' : 'people have'} to lift too.`)
    else game.toast(phone ? 'Walk to carry it' : `Walk to carry it. ${game.keyName('KeyE')} puts it down.`)
  }
  const gap = i => {
    const p = place(cairn, i)
    return Math.hypot(p.x - me.pos.x, p.z - me.pos.z)
  }
  // Where it goes when you let go here: this spot, the nearest one that blocks nobody, or the last good one.
  function rest() {
    const fits = (x, z) => stands(x, z, ways) && clear(x, z, 1.25, { buildings, walls: bare })
    for (const r of [0, 0.7, 1.4, 2.1])
      for (let i = 0; i < (r ? 12 : 1); i++) {
        const x = cairn.x + Math.sin(i * 0.5236) * r,
          z = cairn.z + Math.cos(i * 0.5236) * r
        if (fits(x, z)) return { x, z, near: true }
      }
    return { ...cairn.ok, near: false }
  }
  // The walls without the E's own posts in them.
  const bare = {
    *near(x, z, r) {
      for (const c of walls.near(x, z, r))
        yield { walls: c.walls, trunks: c.trunks.filter(t => !stone.some(p => p.trunk === t)) }
    },
  }
  function letGo() {
    if (!lifting()) return
    const last = hands.size - 1 < wanted() || alone()
    if (cairn.up && last) {
      const s = rest()
      if (s.near) {
        ground(s.x, s.z)
        game.tell('e', [cairn.x, cairn.z, cairn.turn, 0])
      } else {
        warn('It would block a path here, so it goes back to the last clear spot.')
        ground(s.x, s.z)
      }
    }
    hands.delete('me')
    game.tell('lift', [-1])
    if (me.act === 'lift') me.act = ''
    me.third = third
    dismiss()
  }
  function ground(x, z, age = 0) {
    const r2 = v => Math.round(v * 100) / 100
    Object.assign(cairn, { x: r2(x), z: r2(z), up: false, goal: null, until: clock + STAY - age })
    if (Math.hypot(x - HOME.x, z - HOME.z) < 0.5) cairn.until = 0
    Object.assign(cairn.ok, { x: cairn.x, z: cairn.z })
    clunk()
  }
  function goHome() {
    Object.assign(cairn, HOME, { up: false, high: 0, until: 0, goal: null, ok: { ...HOME } })
    if (Math.hypot(me.pos.x - HOME.x, me.pos.z - HOME.z) < 1.4 && me.up < 1) me.pos.z += 2
  }
  // Moves it by a wish, if that is somewhere it may go. Everyone holding it comes along.
  function haul(dt) {
    let x = 0,
      z = 0,
      n = 0
    for (const id of hands.keys()) {
      const w = wishes.get(id)
      n++
      if (w) {
        x += w[0]
        z += w[1]
      }
    }
    x = (x / n) * PACE * dt
    z = (z / n) * PACE * dt
    if (Math.hypot(x, z) < 1e-5) return
    const p = { x: cairn.x, z: cairn.z }
    for (const q of stone) q.trunk[2] = -9
    walls.step(p, x, z, 1.75, buildings, state.year)
    if (!passes(p.x, p.z)) return warn('Not this way. The space around Indigenous works and houses is left as it is.')
    const rise = land.at(p.x, p.z) - land.at(cairn.x, cairn.z),
      went = Math.hypot(p.x - cairn.x, p.z - cairn.z)
    if (land.at(p.x, p.z) < 1 || Math.abs(rise) > went * 0.7 + 0.02) return
    shift(p.x, p.z)
  }
  function shift(x, z) {
    const dx = x - cairn.x,
      dz = z - cairn.z
    // Whoever is standing on it rides along.
    if (onIt()) {
      me.pos.x += dx
      me.pos.z += dz
      stood.x += dx
      stood.z += dz
    }
    cairn.x = x
    cairn.z = z
    if (lifting() && (moved += Math.hypot(dx, dz)) > 10) game.award?.('carried-e')
  }

  /* ---------- Students who help when it is just you ---------- */
  const team = []
  function call() {
    if (!team.length)
      for (const seed of [3301, 5524, 7783]) {
        const b = makePerson(seed)
        scene.add(b)
        team.push({ body: b, speed: 0, x: 0, z: 0, slot: 0, busy: false, gone: 0 })
      }
    const free = [...Array(PLACES).keys()].filter(i => ![...hands.values()].includes(i))
    team.forEach((h, k) => {
      // Spread round it: across from you first.
      h.slot = free[[2, 0, 4][k]]
      if (!h.body.visible || !h.gone) {
        const p = place(cairn, h.slot),
          a = p.yaw
        h.x = p.x + Math.sin(a) * 6
        h.z = p.z + Math.cos(a) * 6
      }
      h.busy = true
      h.gone = 0
      h.body.visible = true
      h.body.userData.pose('')
      h.ready = false
    })
  }
  function dismiss() {
    for (const h of team)
      if (h.busy) {
        h.busy = h.ready = false
        h.gone = 5
        h.body.userData.pose('wave')
      }
  }
  // Walks to their side of it and takes hold, then stays with it.
  function comeOver(h, dt) {
    const p = place(cairn, h.slot),
      dx = p.x - h.x,
      dz = p.z - h.z,
      d = Math.hypot(dx, dz)
    if (h.ready || d < 0.12) {
      h.x = p.x
      h.z = p.z
      h.body.rotation.y = p.yaw
      if (!h.ready) h.body.userData.pose('lift')
      h.ready = true
      return
    }
    const go = Math.min(d, 3.4 * dt)
    h.x += (dx / d) * go
    h.z += (dz / d) * go
    h.body.rotation.y = Math.atan2(-dx, -dz)
  }
  function help(dt) {
    for (const h of team) {
      const b = h.body
      if (!b.visible) continue
      const was = [h.x, h.z]
      if (h.busy) comeOver(h, dt)
      else if ((h.gone -= dt) <= 0) b.visible = false
      else if (h.gone < 3.4) {
        // Off they go again.
        if (h.gone + dt >= 3.4) b.userData.pose('')
        const a = place(cairn, h.slot).yaw
        h.x += Math.sin(a) * dt * 1.6
        h.z += Math.cos(a) * dt * 1.6
        b.rotation.y = a + Math.PI
      }
      h.speed += (Math.hypot(h.x - was[0], h.z - was[1]) / Math.max(dt, 0.001) - h.speed) * 0.25
      b.position.set(h.x, land.at(h.x, h.z), h.z)
      stroll(b, h.speed, dt, (h.x - me.pos.x) ** 2 + (h.z - me.pos.z) ** 2)
    }
  }
  const enough = () => hands.size >= wanted() && (!alone() || team.every(h => h.ready))

  /* ---------- Paint ---------- */
  function paint(i, age = 0) {
    toy.paint(i, age)
  }
  function paints() {
    const coat = i => {
      $('card').close()
      game.resume()
      if (toy.busy()) return
      paint(i)
      game.tell('paint', [i])
      if (i) game.award?.('cairn')
    }
    game.card(
      'Paint the E',
      el(
        'div',
        { className: 'paints' },
        ...FACULTIES.map(([name, , base, ink], i) => {
          const b = el('button', { type: 'button', textContent: name, onclick: () => coat(i) })
          Object.assign(b.style, { background: base, color: ink })
          return b
        }),
        el('button', {
          type: 'button',
          textContent: 'A pattern',
          onclick: () => coat(FACULTIES.length + Math.floor(Math.random() * 27)),
        }),
      ),
      el('p', {
        className: 'hint',
        textContent:
          'The colours are the ones each degree wears at graduation. The engineers paint it back after a while.',
      }),
    )
  }
  // Everyone starts up here, so clothes only come up once you have been off it and climbed back.
  let left = false
  toy.label = () =>
    lifting()
      ? 'Put the E down'
      : onIt()
        ? !left
          ? 'Paint the E'
          : `Open your wardrobe${phone ? '' : `. Hold ${game.keyName('KeyE')} to paint the E`}`
        : phone
          ? hands.size
            ? 'Help lift the E'
            : 'Lift the E'
          : `${hands.size ? 'Help lift' : 'Lift'} the E. Hold ${game.keyName('KeyE')} to paint it, ${game.keyName('Space')} to climb it`
  const change = () => (phone ? game.openApp : game.openMenu)('wardrobe')
  toy.act = () => (lifting() ? letGo() : onIt() ? (left ? change() : paints()) : lift())
  let pressed = 0
  addEventListener('keyup', k => {
    if (game.codeOf(k) !== 'KeyE' || !pressed) return
    pressed = 0
    state.offer?.act()
  })
  const climbUp = phone && game.button('Climb', climb),
    brush = phone && game.button('Paint', paints)
  const offered = { text: '', d: 0, act: letGo }

  /* ---------- Parked beside it at night ---------- */
  // The shell of a Volkswagen Beetle, which UBC engineering students have hung from bridges:
  // https://magazine.alumni.ubc.ca/node/4418
  let car = null,
    lamps = null,
    blink = 0
  const wheels = posts([-1.3, -0.45, 0.45, 1.3].map(z => [0, z, 0.72]))
  const night = () => {
    const m = game.clock?.minutes ?? 720
    return m >= 21 * 60 || m < 5 * 60
  }
  function park() {
    const RED = 0xb3261e,
      GLASS = 0x26343c,
      CHROME = 0xc9ced1,
      dome = (rx, ry, rz, y, z, c) => {
        // The top half of an egg, sitting at y.
        const g = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2)
        return painted(g.scale(rx, ry, rz).translate(0, y, z), c)
      },
      wheel = (x, z) => [
        painted(new THREE.CylinderGeometry(0.31, 0.31, 0.17, 20).rotateZ(Math.PI / 2).translate(x, 0.31, z), 0x1b1d1f),
        painted(new THREE.CylinderGeometry(0.17, 0.17, 0.18, 16).rotateZ(Math.PI / 2).translate(x, 0.31, z), CHROME),
      ],
      fender = (x, z) =>
        painted(
          new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)
            .scale(0.2, 0.34, 0.46)
            .translate(x, 0.34, z),
          RED,
        )
    car = new THREE.Group()
    car.add(
      build(
        box(1.16, 0.2, 3.3, 0, 0.32, 0, RED),
        dome(0.66, 0.5, 1.02, 0.4, -0.98, RED),
        dome(0.68, 0.56, 1.12, 0.4, 0.92, RED),
        box(1.26, 0.42, 1.7, 0, 0.6, 0, RED),
        dome(0.6, 0.66, 0.98, 0.78, 0.12, GLASS),
        dome(0.52, 0.2, 0.72, 1.25, 0.12, RED),
        ...[-0.56, 0.56].map(x => box(0.05, 0.56, 0.07, x * 0.93, 1.02, 0.1, RED)),
        ...[-0.66, 0.66].flatMap(x => [...wheel(x, -1.2), ...wheel(x, 1.2), fender(x, -1.2), fender(x, 1.2)]),
        ...[-0.7, 0.7].map(x => box(0.16, 0.04, 1.5, x, 0.32, 0, 0x1b1d1f)),
        ...[-1.95, 1.95].map(z => box(1.3, 0.07, 0.05, 0, 0.42, z, CHROME)),
        ...[-0.42, 0.42].map(x => ball(0.045, 1, 0.8, 1, x, 0.62, 1.86, 0xe0452f)),
      ),
    )
    lamps = new THREE.Mesh(
      new THREE.CircleGeometry(0.1, 20),
      new THREE.MeshBasicMaterial({ color: 0xfff2c4, toneMapped: false, side: THREE.DoubleSide }),
    )
    const other = lamps.clone()
    lamps.position.set(-0.6, 0.66, -1.63)
    other.position.set(0.6, 0.66, -1.63)
    car.add(lamps, other)
    car.position.set(CAR.x, land.at(CAR.x, CAR.z), CAR.z)
    car.rotation.y = CAR.yaw
    scene.add(car)
    const inCar = (x, z, long, wide) => {
      const dx = x - CAR.x,
        dz = z - CAR.z,
        cos = Math.cos(CAR.yaw),
        sin = Math.sin(CAR.yaw)
      return Math.abs(dx * cos - dz * sin) < wide && Math.abs(dx * sin + dz * cos) < long
    }
    game.perches.push((x, z) =>
      !car.visible
        ? -Infinity
        : inCar(x, z, 0.85, 0.55)
          ? car.position.y + CAR.roof
          : inCar(x, z, CAR.long, CAR.wide)
            ? car.position.y + CAR.body
            : -Infinity,
    )
    for (const w of wheels) {
      const cos = Math.cos(CAR.yaw),
        sin = Math.sin(CAR.yaw)
      w.lump = { x: CAR.x + w.dz * sin, z: CAR.z + w.dz * cos, low: 0.75, high: 0.6, base: car.position.y, top: 1 }
    }
  }
  const honk = () => {
    blink = 1.3
    for (const wait of [0, 0.32]) for (const f of [349, 440]) note(f, f, 0.2, { type: 'square', loud: 0.035, wait })
  }
  function honked() {
    honk()
    game.tell('honk')
    if (game.store.get('rewind-beetle', false)) return
    game.store.set('rewind-beetle', true)
    game.toast('UBC engineering students are known for hanging Volkswagen Beetle shells from bridges.')
  }
  let away = 99,
    shown = false
  function parked(dt) {
    away = Math.hypot(me.pos.x - CAR.x, me.pos.z - CAR.z)
    const show = away < 200 && night() && Math.hypot(cairn.x - CAR.x, cairn.z - CAR.z) > 4
    if (show && !car) park()
    if (!car) return
    if (shown !== show) {
      car.visible = shown = show
      game.lumps = game.lumps.filter(l => !wheels.some(w => w.lump === l))
      if (show) game.lumps.push(...wheels.map(w => w.lump))
    }
    plant(wheels, CAR.x, CAR.z, CAR.yaw, show ? clamp((CAR.body - 0.05 - (me.pos.y - car.position.y)) / 0.4) : 0)
    blink = Math.max(0, blink - dt)
    lamps.material.color.setHex(blink && Math.floor(blink * 6) % 2 ? 0x5a5648 : 0xfff2c4)
  }

  /* ---------- Every frame ---------- */
  const eye = new THREE.Vector3()
  settle()
  return {
    key(code) {
      if (code === 'Space') {
        if (climb()) return true
        // On the ground controls.js jumps for you. Up here the ground is further down than it thinks.
        if (me.on > 0 && me.up - me.on < 0.02 && !climbing) me.vy = JUMP * (game.cheat.jump ?? 1)
        return false
      }
      if (code !== 'KeyE' || !state.offer || state.offer.text !== toy.label() || lifting() || (onIt() && !left))
        return false
      pressed = clock || 0.001
      return true
    },
    move(dt, { f, s }) {
      if (climbing) return (clamber(dt), true)
      if (!lifting()) return
      if (body.userData.limp || me.act !== 'lift') {
        letGo()
        return
      }
      const sin = Math.sin(me.yaw),
        cos = Math.cos(me.yaw),
        w = [-sin * f + cos * s, -cos * f - sin * s].map(v => Math.round(v * 100) / 100),
        old = wishes.get('me')
      wishes.set('me', w)
      if (!leads() && (!old || Math.hypot(w[0] - old[0], w[1] - old[1]) > 0.15)) game.tell('heave', w)
      const p = place(cairn, hands.get('me')),
        was = [me.pos.x, me.pos.z],
        k = 1 - Math.exp(-dt * 12)
      me.pos.x += (p.x - me.pos.x) * k
      me.pos.z += (p.z - me.pos.z) * k
      me.pos.y = land.at(me.pos.x, me.pos.z)
      me.up = me.on = me.vy = 0
      me.speed = Math.hypot(me.pos.x - was[0], me.pos.z - was[1]) / Math.max(dt, 0.001)
      return true
    },
    camera() {
      if (!lifting()) return
      body.rotation.y = place(cairn, hands.get('me')).yaw
      // Far enough back to see over it.
      const sin = Math.sin(me.yaw),
        cos = Math.cos(me.yaw),
        hit = walls.look(cairn.x, cairn.z, sin, cos, 7, state.year),
        back = Math.min(6.2, hit ? hit.t - 0.3 : 9)
      eye.set(cairn.x + sin * back, 0, cairn.z + cos * back)
      camera.position.set(eye.x, Math.max(land.at(eye.x, eye.z) + 0.4, base() + 3.3 - me.pitch * 3), eye.z)
      camera.rotation.x = me.pitch * 0.6 - 0.24
    },
    offer() {
      // Wherever it is carried to, letting go comes first.
      if (lifting()) return Object.assign(offered, { text: 'Put the E down', act: letGo })
      if (car?.visible && away < 2.9 && !climbing) return { text: 'Honk the horn', d: away - 1.4, act: honked }
      return null
    },
    update(dt) {
      clock += dt
      if (pressed && clock - pressed > HOLD) {
        pressed = 0
        paints()
      }
      arrive(dt)
      if (!left && state.started && !fresh && me.up < 1) left = true
      if (cairn.until && clock > cairn.until) goHome()
      const up = hands.size && (leads() ? enough() : cairn.up)
      if (leads() && up) {
        if (!cairn.up) {
          cairn.up = true
          cairn.until = 0
          game.tell('e', [cairn.x, cairn.z, cairn.turn, 1])
          told = clock
          clunk()
        }
        if (cairn.high > LIFT * 0.8) haul(dt)
        if (clock - told > 0.16) {
          told = clock
          game.tell('e', [Math.round(cairn.x * 100) / 100, Math.round(cairn.z * 100) / 100, cairn.turn, 1])
        }
        if (stands(cairn.x, cairn.z, ways)) Object.assign(cairn.ok, { x: cairn.x, z: cairn.z })
      } else if (cairn.goal) {
        const k = 1 - Math.exp(-dt * 10)
        shift(cairn.x + (cairn.goal.x - cairn.x) * k, cairn.z + (cairn.goal.z - cairn.z) * k)
        if (!cairn.up && Math.hypot(cairn.x - cairn.goal.x, cairn.z - cairn.goal.z) < 0.01) cairn.goal = null
      }
      const high = cairn.up ? LIFT + Math.sin(clock * 5.2) * 0.018 : 0
      cairn.high += (high - cairn.high) * (1 - Math.exp(-dt * (cairn.up ? 4 : 11)))
      settle()
      help(dt)
      if (game.phone) {
        const c = !canClimb(),
          b = far() > 4.4 || lifting()
        if (climbUp.hidden !== c) climbUp.hidden = c
        if (brush.hidden !== b) brush.hidden = b
      }
      // The others holding it are drawn at their places, so nobody's hands slide off.
      for (const [id, i] of hands) {
        const b = others.people.get(id)?.body
        if (!b) continue // you, or someone you blocked
        const p = place(cairn, i),
          k = 1 - Math.exp(-dt * 12)
        b.position.x += (p.x - b.position.x) * k
        b.position.z += (p.z - b.position.z) * k
        b.rotation.y += wrap(p.yaw - b.rotation.y) * k
      }
      parked(dt)
    },
    fresh() {
      if (lifting()) letGo()
      hands.clear()
      wishes.clear()
      goHome()
      toy.clean()
    },
    hear(id, { k, n }) {
      if (k === 'lift') {
        // The server says this to everyone, you included.
        const who = id === game.lobby.id ? 'me' : id
        if (who === 'me' && !lifting()) return
        if (n[0] < 0) {
          hands.delete(who)
          wishes.delete(who)
        } else hands.set(who, n[0])
      } else if (k === 'heave') wishes.set(id, n)
      else if (k === 'e') {
        const [x, z, turn, up, age = 0] = n
        if (leads() && up && id) return
        cairn.turn = turn
        if (!id || Math.hypot(x - cairn.x, z - cairn.z) > 12) shift(x, z)
        cairn.goal = { x, z }
        if (cairn.up && !up) clunk()
        cairn.up = Boolean(up)
        cairn.until = up || Math.hypot(x - HOME.x, z - HOME.z) < 0.5 ? 0 : clock + STAY - age
        if (!up) Object.assign(cairn.ok, { x, z })
      } else if (k === 'paint') paint(n[0], n[1] ?? 0)
      else if (k === 'honk' && away < 60) honk()
    },
    e: cairn,
  }
}
