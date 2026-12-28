// The race down Main Mall, from the engineers' E to the north end. Everyone gets the same bike. Alone you race your own best
// run, and with friends in the lobby you race them. The course and the rules are race-logic.js.
import * as THREE from 'three'
import { keyCap } from '../screen/bindings.js'
import { makePerson } from '../people/people.js'
import {
  along,
  clock,
  COUNT,
  Field,
  GATES,
  GATHER,
  heard,
  LANES,
  LEFT,
  LENGTH,
  LONGEST,
  newRace,
  newRun,
  nth,
  place,
  readBest,
  RIGHT,
  spotAt,
  step,
  Trail,
  YAW,
} from './race-logic.js'
import { makeVehicle } from './rides-models.js'
import { box, build } from '../engine/shapes.js'
import { note } from '../engine/sounds.js'

const BEST = 'rewind-race-mall',
  ORANGE = 0xff7a1a,
  PALE = 0xf4f1ea,
  DARK = 0x23282b,
  NEAR = 160 // in a public lobby, only people this close to the course are asked to join

export default function make(game) {
  if (game.id !== 'ubcv') return {}
  const { scene, land, me, state, store, body, crowd, others, el, $, walls } = game
  const rivals = (game.rivals = new Set())
  let run = null, // the race you are in: { t, spot, bike, field, trail, best, go, ... }
    call = null, // one you could join: { id, race, at }
    results = null // the last race with friends, until everyone is in: { field, names, list }

  /* ---------- What stands there ---------- */
  // Chequered lines painted on both paved ways, at the start and at the finish.
  const SQUARE = 0.45,
    ink = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  function line(d) {
    const at = [],
      colours = [],
      light = new THREE.Color(PALE),
      dark = new THREE.Color(DARK)
    for (const [a, b] of LANES) {
      const n = Math.round((b - a) / SQUARE),
        w = (b - a) / n
      for (let i = 0; i < n; i++)
        for (let j = 0; j < 3; j++) {
          const corner = (p, q) => {
            const { x, z } = spotAt(d - (j + q) * SQUARE, a + (i + p) * w)
            return [x, land.at(x, z) + 0.025, z]
          }
          const c = (i + j) % 2 ? light : dark
          for (const [p, q] of [
            [0, 0],
            [0, 1],
            [1, 1],
            [0, 0],
            [1, 1],
            [1, 0],
          ]) {
            at.push(...corner(p, q))
            colours.push(c.r, c.g, c.b)
          }
        }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, ink)
    m.receiveShadow = true
    scene.add(m)
    return { m, ...spotAt(d) }
  }
  const lines = [line(0), line(LENGTH)]

  // One small sign, on the edge of the grass beside the start line.
  const sign = { ...spotAt(1.5, 6.2), yaw: YAW + Math.PI }
  {
    const g = new THREE.Group(),
      c = Object.assign(document.createElement('canvas'), { width: 512, height: 304 }),
      map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    g.add(build(box(0.07, 1.32, 0.07, 0, 0.66, 0, DARK), box(0.98, 0.6, 0.05, 0, 1.6, 0, DARK)))
    const write = () => {
      const k = c.getContext('2d')
      k.fillStyle = '#ff7a1a'
      k.fillRect(0, 0, 512, 304)
      k.fillStyle = '#182329'
      k.textAlign = 'center'
      k.textBaseline = 'middle'
      k.font = '800 82px Hanken'
      k.fillText('Main Mall', 256, 112)
      k.fillText('race', 256, 200)
      map.needsUpdate = true
    }
    write()
    document.fonts?.load('800 82px Hanken').then(write, () => {})
    const face = new THREE.PlaneGeometry(0.92, 0.54),
      look = new THREE.MeshStandardMaterial({ map, roughness: 0.7 })
    for (const side of [1, -1]) {
      const m = new THREE.Mesh(face, look)
      m.position.set(0, 1.6, side * 0.028)
      if (side < 0) m.rotation.y = Math.PI
      g.add(m)
    }
    g.position.set(sign.x, land.at(sign.x, sign.z), sign.z)
    g.rotation.y = sign.yaw
    walls.block?.(sign.x, sign.z, 0.1)
    scene.add(g)
    sign.g = g
  }

  // The next checkpoint: a post at each side of the mall and a low band of light between them. Only you see it, only in a race.
  const gate = new THREE.Group(),
    glow = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
    posts = []
  {
    // Fades out upwards.
    const sheet = (w, h, strong) => {
      const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0),
        p = g.attributes.position,
        c = new THREE.Color(ORANGE),
        a = new Float32Array(p.count * 4)
      for (let i = 0; i < p.count; i++) a.set([c.r, c.g, c.b, p.getY(i) > h / 2 ? 0 : strong], i * 4)
      g.setAttribute('color', new THREE.BufferAttribute(a, 4))
      return new THREE.Mesh(g, glow)
    }
    const middle = (LEFT + RIGHT) / 2,
      band = sheet(RIGHT - LEFT, 1.1, 0.42)
    band.position.x = middle
    gate.add(band)
    for (const side of [LEFT, RIGHT]) {
      const post = build(
          box(0.12, 3, 0.12, 0, 1.5, 0, ORANGE),
          box(0.5, 0.34, 0.05, side < 0 ? 0.3 : -0.3, 2.78, 0, PALE),
        ),
        beam = sheet(0.5, 16, 0.5)
      post.position.x = beam.position.x = side
      gate.add(post, beam)
      posts.push(post, beam)
    }
    gate.position.y = -99
    gate.rotation.y = YAW
    gate.visible = false
    scene.add(gate)
  }
  function showGate(i) {
    gate.visible = i < GATES.length
    if (!gate.visible) return
    const { x, z } = spotAt(GATES[i])
    gate.position.set(x, land.at(x, z), z)
    for (const p of posts) {
      const at = spotAt(GATES[i], p.position.x)
      p.position.y = land.at(at.x, at.z) - gate.position.y
    }
  }

  // You, on your best run.
  let ghost = null
  function showGhost(on) {
    if (!on) {
      if (ghost) ghost.body.visible = ghost.bike.root.visible = false
      return
    }
    if (!ghost) {
      ghost = {
        body: makePerson(0, true),
        bike: makeVehicle(
          'bike',
          {},
          new THREE.MeshBasicMaterial({ color: 0xffb47a, transparent: true, opacity: 0.3, depthWrite: false }),
        ),
      }
      ghost.body.userData.pose('bike')
      ghost.bike.root.traverse(o => (o.castShadow = o.receiveShadow = false))
      scene.add(ghost.body, ghost.bike.root)
    }
    ghost.body.visible = ghost.bike.root.visible = true
    ghost.d = null
  }
  function moveGhost(t, dt) {
    const p = run.best.trail.at(Math.max(0, t)),
      { x, z } = spotAt(p.d, p.side),
      { root } = ghost.bike,
      went = ghost.d === null ? 0 : Math.max(0, p.d - ghost.d)
    ghost.d = p.d
    root.position.set(x, land.at(x, z), z)
    root.rotation.set(0, p.yaw, 0)
    ghost.body.position.copy(root.position)
    ghost.body.rotation.set(0, p.yaw, 0)
    ghost.bike.turn(went)
    ghost.body.userData.walk(went / Math.max(dt, 1e-3), dt)
    ghost.bike.spin(ghost.body.userData.pedal ?? 0.3)
    // Right on top of you it would only be in the way.
    const near = Math.hypot(x - me.pos.x, z - me.pos.z) < 1.6
    ghost.body.visible = root.visible = !near
  }

  /* ---------- On screen ---------- */
  const big = el('strong'),
    small = el('span'),
    chip = el(
      'div',
      { className: 'race-chip', hidden: true },
      big,
      small,
      el('button', { type: 'button', className: 'quiet', onclick: () => quit() }, 'Quit ', keyCap('KeyG')),
    )
  $('hud').append(chip)
  const write = (n, text) => {
    if (n.textContent !== text) n.textContent = text
  }

  /* ---------- Starting ---------- */
  const lobby = () => game.lobby,
    muted = id => lobby()?.mutes?.includes(id),
    company = () => [...others.people.keys()].filter(id => !muted(id)).length
  const say = (k, ...n) => run?.field && game.tell(k, [run.field.race, ...n])
  // left is how many seconds until "Go".
  function begin(left, race = 0, caller = 0) {
    if (body.userData.limp || game.cheat?.fly) return game.toast('Get on your feet first')
    if (run) stop()
    results = null
    call = null
    if ($('card').open) $('card').close()
    game.ride?.leave?.(true)
    run = {
      go: performance.now() + left * 1000,
      caller,
      field: race ? new Field(race, lobby().id) : null,
      names: new Map(),
      bike: 3, // frames until you get on: whatever you were sitting on has to let go of you first
      slot: -1,
      spot: null,
      count: 0,
      state: null,
      trail: new Trail(),
      best: readBest(store.get(BEST, null)),
      told: 0,
      note: null,
    }
    lineUp()
    showGate(0)
    showGhost(false)
    chip.hidden = false
    tick(0)
  }
  // Friends who join can change who stands where, and everyone works that out the same way.
  function lineUp() {
    const slot = run.field ? Math.max(0, run.field.slot(lobby()?.id)) : 0
    if (slot === run.slot) return
    run.slot = slot
    run.spot = place(slot)
    me.pos.set(run.spot.x, land.at(run.spot.x, run.spot.z), run.spot.z)
    me.vx = me.vz = me.vy = me.up = me.speed = 0
    me.yaw = YAW
    me.pitch = 0
  }
  function start() {
    if (!company()) return begin(COUNT)
    const pick = (text, act, className) => el('button', { type: 'button', className, textContent: text, onclick: act })
    game.card(
      'Main Mall race',
      el('p', { textContent: `Friends have ${GATHER} seconds to join.` }),
      el(
        'div',
        { className: 'race-pick' },
        pick('Race friends', () => begin(GATHER, newRace(), lobby().id), 'primary'),
        pick('Race alone', () => begin(COUNT), 'quiet'),
      ),
    )
  }
  const join = c => begin((c.at - performance.now()) / 1000, c.race, c.id)

  /* ---------- Stopping ---------- */
  function stop() {
    run = null
    rivals.clear()
    gate.visible = false
    showGhost(false)
    chip.hidden = true
  }
  function quit(text = 'You left the race') {
    if (!run) return
    say('race-out')
    stop()
    game.toast(text)
    if (!game.busy()) game.resume()
  }
  function finish() {
    const { state: s, best, field, names, trail } = run,
      t = s.t,
      record = s.fair && (!best || t < best.t)
    if (record) store.set(BEST, { t, trail: trail.list })
    if (s.fair) {
      game.award?.('race-mall')
      field?.end(lobby()?.id, t)
      say('race-end', t)
    } else {
      field?.out(lobby()?.id)
      say('race-out')
    }
    note(660, 660, 0.12, { loud: 0.04 })
    note(990, 990, 0.3, { loud: 0.04, wait: 0.12 })
    const together = field && field.all.size > 1
    stop()
    const list = together && el('ol', { className: 'race-list' })
    if (together) {
      results = { field, names, list, until: performance.now() + 180000 }
      showResults()
    }
    game.card(
      together ? 'Results' : 'You finished',
      el('p', { className: 'race-time', textContent: clock(t) }),
      s.fair && el('p', { textContent: record ? 'That’s your best time.' : `Your best: ${clock(best.t)}` }),
      !s.fair && el('p', { className: 'hint', textContent: 'You cheated or used the map, so this one isn’t saved.' }),
      list,
      el('button', { className: 'primary', type: 'button', textContent: 'Race again', onclick: start }),
    )
  }
  const called = (r, names) => (r.id === lobby()?.id ? 'You' : names.get(r.id) || 'Someone')
  function showResults() {
    const { field, names, list } = results
    list.replaceChildren(
      ...field
        .order()
        .map(r =>
          el(
            'li',
            {},
            el('span', { textContent: called(r, names) }),
            el('b', { textContent: r.t !== null ? clock(r.t) : r.out ? 'Didn’t finish' : 'Still riding' }),
          ),
        ),
    )
  }

  /* ---------- Every frame ---------- */
  const mount = () => game.ride?.kind === 'bike' || Boolean(game.ride?.mount?.('bike', YAW))
  // Before "Go": 3, 2, 1, and with friends the wait for them first.
  function waiting(left) {
    if (run.bike > 0 && --run.bike === 0) {
      if (!mount()) run.bike = 5
    }
    if (run.field) lineUp()
    const n = Math.ceil(left)
    if (n > COUNT) {
      write(big, `${n}`)
      const all = run.field.all.size
      write(small, all > 1 ? `${all} racing. Waiting for others` : 'Waiting for friends to join')
      return
    }
    write(big, `${n}`)
    write(small, 'Get ready')
    if (n !== run.count) {
      run.count = n
      note(440, 440, 0.12, { loud: 0.04 })
    }
  }
  function go() {
    if (!mount()) return quit('The race couldn’t start: you need to be on your feet')
    run.state = newRun(me.pos.x, me.pos.z)
    note(880, 880, 0.35, { loud: 0.045 })
    if (run.best?.trail && !(run.field?.all.size > 1)) showGhost(true)
  }
  // People ahead step out of your way, or luck would decide the race.
  const [fx, fz] = [-Math.sin(YAW), -Math.cos(YAW)]
  function clearWay() {
    for (const c of crowd) {
      if (c.body === body || !c.dodge) continue
      const p = c.pos,
        dx = p.x - me.pos.x,
        dz = p.z - me.pos.z,
        on = dx * fx + dz * fz
      if (on > 0 && on < 16 && Math.abs(dx * fz - dz * fx) < 1.3) c.dodge()
    }
  }
  function racing(dt) {
    const s = run.state,
      cheat = game.cheat ?? {}
    if (cheat.speed > 1 || cheat.jump || cheat.fly || cheat.god || (cheat.time ?? 1) !== 1) s.fair = false
    const did = step(s, me.pos.x, me.pos.z, dt)
    run.trail.add(s.t, s.d, s.side, me.yaw)
    if (did === 'finish') return finish()
    if (s.t > LONGEST) return quit('Race over. That took ten minutes.')
    if (did) {
      showGate(s.next)
      note(660, 660, 0.12, { loud: 0.035 })
      const was = !(run.field?.all.size > 1) && run.best?.trail?.when(GATES[s.next - 1])
      if (was) {
        const by = s.t - was
        run.note = {
          text: `${Math.abs(by).toFixed(1)} s ${by < 0 ? 'ahead of' : 'behind'} your best`,
          until: s.t + 2.5,
        }
      }
    }
    if (ghost?.bike && !(run.field?.all.size > 1) && run.best?.trail) moveGhost(s.t, dt)
    if ((run.shown = (run.shown ?? 0) - dt) > 0) return
    run.shown = 0.1
    clearWay()
    write(big, s.t < 0.8 ? 'Go' : clock(s.t))
    const left = Math.max(0, Math.round(GATES[s.next] - s.d)),
      many = run.field?.all.size ?? 1,
      where = `${s.next === GATES.length - 1 ? 'Finish' : 'Next checkpoint'} in ${left} m`
    write(
      small,
      s.missed
        ? 'You missed a checkpoint. Go back'
        : run.note && s.t < run.note.until
          ? run.note.text
          : many > 1
            ? `${nth(run.field.rank(lobby()?.id))} of ${many}. ${where}`
            : where,
    )
  }
  function tick(dt) {
    const now = performance.now(),
      left = (run.go - now) / 1000,
      { field } = run,
      id = lobby()?.id
    if (field) {
      for (const r of field.all.values())
        if (r.id !== id && !r.out && r.t === null && !others.people.has(r.id)) field.out(r.id)
      if (run.state) field.at(id, run.state.d, run.state.next)
      // Once a second while people join, then twice a second.
      if (now - run.told > (run.state ? 500 : 1000)) {
        run.told = now
        if (!run.state && run.caller === id) say('race-call', Math.max(0, +left.toFixed(2)))
        say('race-at', run.state ? +run.state.d.toFixed(1) : 0, run.state?.next ?? 0)
      }
    }
    if (run.state) return racing(dt)
    if (left > 0) return waiting(left)
    go()
  }

  /* ---------- Asked to join ---------- */
  const offered = { text: '', d: 0, act: null },
    offer = (text, d, act) => Object.assign(offered, { text, d, act }),
    elsewhere = () => game.modes?.some(m => m.playing?.())
  const whose = id => (others.people.get(id)?.name ? `${lobby().name(id)}’s` : 'the')
  // Is this race worth telling you about?
  function invited() {
    if (!call || run) return false
    if (performance.now() > call.at - 1500 || !others.people.has(call.id)) {
      call = null
      return false
    }
    const { d, side } = along(me.pos.x, me.pos.z)
    return !elsewhere() && (!lobby()?.open || (d > -NEAR && d < LENGTH + NEAR && Math.abs(side) < NEAR))
  }

  ;(game.modes ??= []).unshift({
    id: 'race-mall',
    name: 'Main Mall race',
    about: 'Bike down Main Mall, alone against your best time or with friends.',
    start,
    playing: () => Boolean(run),
    stop: quit,
  })
  return {
    // For checking it from outside.
    get race() {
      return run
    },
    begin,
    offer() {
      if (run || body.userData.limp || game.cheat?.fly) return null
      if (invited()) return offer(`Join ${whose(call.id)} bike race`, 0, () => join(call))
      const d = Math.hypot(sign.x - me.pos.x, sign.z - me.pos.z)
      return d < 2.6 && !elsewhere() ? offer('Race down Main Mall', d, start) : null
    },
    key(code) {
      if (!run || code !== 'KeyG') return false
      quit()
      return true
    },
    // Nobody leaves before "Go", but you can look around.
    move(dt, input) {
      if (!run || run.state) return false
      input.f = input.s = 0
      input.jump = false
      me.pos.x = run.spot.x
      me.pos.z = run.spot.z
      return false
    },
    hear(id, m) {
      const h = heard(m.k, m.n)
      if (!h || muted(id)) return
      const { k, race } = h,
        now = performance.now(),
        mine = [run, results].find(r => r?.field?.race === race)
      if (k === 'race-call') {
        const at = now + h.left * 1000
        // The quickest message to get here is the nearest to the truth.
        if (mine === run && run) {
          if (id === run.caller && !run.state) run.go = Math.min(run.go, at)
        } else if (!run && h.left > 2) {
          const fresh = call?.race !== race
          call = { id, race, at: fresh ? at : Math.min(call.at, at) }
          if (fresh && invited() && game.ride?.kind) game.toast(`Get off to join ${whose(id)} bike race on Main Mall`)
        }
        return
      }
      if (!mine) return
      const { field } = mine
      mine.names.set(id, lobby()?.name(id))
      // Nobody new once it has begun.
      if (k === 'race-at' && (field.all.has(id) || !run?.state) && mine === run) field.at(id, h.d, h.next)
      if (!field.all.has(id)) return
      if (k === 'race-end') field.end(id, h.t)
      if (k === 'race-out') field.out(id)
      if (mine === run) rivals.add(id)
      else showResults()
    },
    // Another lobby: whoever you were racing is not here.
    fresh() {
      call = results = null
      if (!run?.field) return
      stop()
      game.toast('The race is over: you changed lobbies')
    },
    update(dt) {
      for (const l of lines) l.m.visible = Math.hypot(l.x - me.pos.x, l.z - me.pos.z) < 220
      sign.g.visible = Math.hypot(sign.x - me.pos.x, sign.z - me.pos.z) < 160
      if (run && state.started) tick(dt)
      if (!results) return
      const now = performance.now()
      let left = false
      for (const r of results.field.all.values())
        if (r.id !== lobby()?.id && r.t === null && !r.out && !others.people.has(r.id)) {
          results.field.out(r.id)
          left = true
        }
      if (left) showResults()
      if (!results.field.going || now > results.until) results = null
    },
  }
}
