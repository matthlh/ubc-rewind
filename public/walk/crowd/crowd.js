// Students on their way somewhere. crowd-plan.js decides who and when, crowd-walk.js moves them, and this draws them,
// gives them something to say, and lets the rest of the game bump into them.
import { detail, drop, label, makePerson, stroll } from '../people/people.js'
import { Clock } from './clock-logic.js'
import { Network, Plan } from './crowd-plan.js'
import { Crowd, GOTO, LIMP, QUEUE, SIT, Solid, TALK, WALK } from './crowd-walk.js'
import { Far, ROWS } from './crowd-far.js'
import { modesOf } from '../play/board.js'
import { NAMES, today, Voices } from './crowd-talk.js'
import { chance, clamp, length, mix, wrap } from '../engine/maths.js'
import { student } from './students.js'
import { levelOf } from '../engine/graphics-logic.js'
import { gazeOf } from '../people/view-logic.js'
import { DOWN, lean, STUMBLE } from '../people/shove.js'
import { pathsOf } from '../engine/paths.js'
import { mayRewind } from '../online/rewind-logic.js'
import { outside } from '../buildings/handbuilt.js'

const ACTS = { sit: 1, talk: 2, phone: 3 }
export default async function make(game) {
  const { THREE, scene, camera, land, walls, me, body, state, phone, calm, uniforms, el, $ } = game

  /* ---------- Clock ---------- */
  // online/clock.js keeps it the same for everyone in a server.
  const time = (game.clock = new Clock({ may: () => mayRewind(game.lobby) }))

  const file = await pathsOf(game.id)
  if (!file) return { update: () => time.tick() }
  // Room for the largest crowd of any level, as the level can change while you play.
  const most = levelOf('high', phone).crowd,
    reach = phone ? 130 : 220
  const net = new Network(file, game.buildings),
    places = game.campus.buildings.features.map(f => f.properties),
    plan = new Plan(net, places, game.street?.stops, game.street?.benches),
    voices = new Voices(plan, places)

  // When the time jumps, everyone is somewhere else at once. A blink, so nobody is seen popping in or out.
  time.jumped.add(() => {
    crowd?.startOver()
    if (calm) return
    const view = game.canvas.style
    Object.assign(view, { transition: 'none', opacity: 0 })
    requestAnimationFrame(() => requestAnimationFrame(() => Object.assign(view, { transition: '', opacity: '' })))
  })

  /* ---------- Bodies ---------- */
  const far = new Far({ scene, uniforms, most, shadows: !phone })
  const looks = Array.from({ length: ROWS }, (_, i) => student(i)),
    idle = looks.map(() => []),
    limbo = [],
    near = []
  let ready = 0,
    bodies = 0,
    room = phone ? 8 : 24
  function build(row) {
    const body = makePerson(looks[row]),
      meshes = []
    body.traverse(m => {
      if (m.isMesh) {
        m.castShadow = false
        m.receiveShadow = true
        meshes.push(m)
      }
    })
    const slot = {
      body,
      row,
      meshes,
      person: null,
      act: null,
      bubble: null,
      until: 0,
      limp: false,
    }
    slot.entry = {
      body,
      get name() {
        return slot.person?.called ?? ''
      },
      get pos() {
        return slot.limp || !slot.person ? body.position : slot.person
      },
      shove(vx, vz, power) {
        if (slot.person) tell('crowd-shove', slot.person, vx, vz, power)
        shove(slot, vx, vz, power)
      },
      dodge: () => dodge(slot),
      // For pairs.js: they stop for an emote with you, or get on with their day. False if they can't just now.
      join(on) {
        const person = slot.person
        if (!person || slot.limp || (on && (person.id === chat.id || ![WALK, TALK, QUEUE].includes(person.mode))))
          return false
        if (on) hush(slot)
        person.pair = on
        return stopFor(person, on ? 25 : 0)
      },
    }
    if (!bodies++)
      room = Math.max(phone ? 6 : 14, Math.min(phone ? 10 : 34, Math.round((phone ? 130 : 440) / meshes.length)))
    return slot
  }
  function wear(person) {
    const { row } = person
    let slot = idle[row].pop()
    if (!slot && bodies > ROWS + room) {
      // Enough bodies already, but none of theirs is free. Making one beats handing them someone else's clothes.
      const spare = idle.reduce((a, b) => (b.length > a.length ? b : a)).shift()
      if (spare) {
        drop(spare.body)
        bodies--
      }
    }
    slot ??= build(row)
    slot.person = person
    slot.act = null
    person.near = slot
    slot.body.position.set(person.x, person.y, person.z)
    slot.body.rotation.set(0, person.yaw, 0)
    slot.body.scale.setScalar(person.tall)
    // Limp bodies draw their own shadow. Everyone else's comes from the far figures.
    scene.add(slot.body)
    near.push(slot)
    game.crowd.add(slot.entry)
  }
  function shed(slot) {
    hush(slot)
    near.splice(near.indexOf(slot), 1)
    game.crowd.delete(slot.entry)
    if (slot.person) Object.assign(slot.person, { near: null, pair: false })
    slot.person = null
    if (slot.body.userData.limp) limbo.push(slot)
    else put(slot)
  }
  function put(slot) {
    slot.body.removeFromParent()
    slot.body.rotation.set(0, 0, 0)
    slot.body.userData.pose?.('')
    idle[slot.row].push(slot)
  }

  /* ---------- The crowd itself ---------- */
  const heading = { x: 0, z: -1 }, // the way you face
    gaze = { x: 0, z: -1 }, // and the way the camera looks
    you = { x: 0, z: 0, speed: 0 }
  // Roughly in front of the camera? wide is the cosine of how far to the side still counts.
  const inFront = (x, z, wide, deep) => {
    const dx = x - me.pos.x,
      dz = z - me.pos.z,
      d = length(dx, dz) || 1
    return d < deep && (d < 4 || (dx * gaze.x + dz * gaze.z) / d > wide)
  }
  let crowd = null
  function begin() {
    crowd = new Crowd(net, plan, new Solid(walls), {
      most: game.graphics.level.crowd,
      reach,
      seen: (x, z) => inFront(x, z, 0.45, 140),
      event: (person, what) => {
        if (what === 'reset') return
        if (what === 'gone') {
          if (person.near) shed(person.near)
          return
        }
        if (person.near) react(person.near, what)
      },
    })
    game.people = crowd
  }

  /* ---------- The same for everyone ---------- */
  // Everyone in a server has the same students. What you do to one is told to the others, and what is left to chance comes
  // from who the student is and the time.
  const PART = 1024 // a message has no room for numbers as big as an id, so it goes in three parts
  const tell = (what, { id }, ...more) =>
    game.tell(what, [id % PART, Math.floor(id / PART) % PART, Math.floor(id / PART / PART), ...more])
  const luck = (id, what = 0) => chance(mix(id, Math.floor((time.t * 60) / 5), what))
  // They stop for you, or go on if seconds is 0.
  function stopFor(person, seconds) {
    if (!crowd.chat(person, seconds, you)) return false
    tell('crowd-chat', person, seconds)
    return true
  }
  // Someone else shoved or talked to a student.
  function hear(from, { k, n }) {
    const numbers = { 'crowd-chat': 4, 'crowd-shove': 6 }[k]
    if (!numbers || n?.length !== numbers || !crowd) return
    const id = n[0] + (n[1] + n[2] * PART) * PART,
      person = crowd.people.find(p => p.id === id),
      who = game.others.people.get(from)
    if (!person || !who) return
    if (k === 'crowd-chat') {
      // Not while they are talking to you.
      if (person.id !== chat.id && !person.pair) crowd.chat(person, clamp(n[3], 0, 30), who.body.position)
      return
    }
    const vx = clamp(n[3], -9, 9),
      vz = clamp(n[4], -9, 9)
    if (person.near) shove(person.near, vx, vz, clamp(n[5]))
    else crowd.nudge(person, vx, vz)
  }
  // The other players close enough to be walked around.
  const company = []
  function gather() {
    let i = 0
    for (const { body, speed } of game.others.people.values()) {
      const { x, z } = body.position
      if (!body.visible || Math.abs(x - me.pos.x) > 90 || Math.abs(z - me.pos.z) > 90) continue
      Object.assign((company[i++] ??= { x: 0.5, z: 0.5, speed: 0.5 }), { x, z, speed })
    }
    company.length = i
    return company
  }

  /* ---------- Shoves and dodges ---------- */
  function shove(slot, vx, vz, power) {
    const person = slot.person,
      { body } = slot
    if (!person || body.userData.limp || person.mode === LIMP) return
    // Sitting down, you cannot step back to catch yourself, so any real push has you off the bench.
    const seated = person.mode === SIT && power > 0.3
    if ((power >= DOWN || seated) && game.ragdoll) {
      hush(slot)
      crowd.fall(person)
      body.rotation.x = body.rotation.z = 0
      for (const m of slot.meshes) m.castShadow = true
      slot.limp = true
      const roll = luck(person.id),
        fall = { vx, vy: seated ? 1.9 : 0.5 + power * 1.3, vz, wobble: roll() }
      game.ragdoll(body, fall, (x, z) => {
        slot.limp = false
        for (const m of slot.meshes) m.castShadow = false
        if (slot.person !== person) return
        crowd.rise(person, x, z)
        say(slot, pick('up', person), true)
      })
      const other = near.find(
        s =>
          s !== slot &&
          s.person &&
          !s.bubble &&
          s.person.mode !== LIMP &&
          length(s.person.x - person.x, s.person.z - person.z) < 9,
      )
      if (other && roll() < 0.6) later(other, pick('witness', other.person), 1.1)
      return
    }
    const v = length(vx, vz) || 1,
      k = Math.min(3.4, 1 + v * 0.5) / v
    crowd.nudge(person, vx * k, vz * k)
    if (person.mode !== SIT) slot.tip = { person, vx, vz, t: 0 }
    body.userData.startle()
    say(slot, pick('stumble', person), true)
  }
  function dodge(slot) {
    const person = slot.person
    if (!person || person.mode === LIMP || person.mode === SIT || person.hop > 0) return
    // Off to whichever side of your line they are already on.
    const fx = -Math.sin(me.yaw),
      fz = -Math.cos(me.yaw),
      side = (person.z - me.pos.z) * fx - (person.x - me.pos.x) * fz >= 0 ? 1 : -1
    person.hop = 0.42
    person.wx -= fz * side * 3.6
    person.wz += fx * side * 3.6
    if (luck(person.id, 1)() < 0.6) say(slot, pick('dodge', person), true)
  }

  /* ---------- Reactions ---------- */
  const waiting = [],
    talkers = phone ? 2 : 3
  let clock = 0,
    nextReact = 0
  const pick = (kind, person) => voices.react(kind, clock, luck(person.id, 2))
  // Two bubbles on top of each other cannot be read.
  const angle = p => Math.atan2(p.x - me.pos.x, p.z - me.pos.z)
  const crowds = p =>
    near.some(
      s => s.bubble && s.person && s.person.group !== p.group && Math.abs(wrap(angle(p) - angle(s.person))) < 0.34,
    )
  function say(slot, text, urgent = false) {
    if (!slot.person || typeof text !== 'string') return false
    // Friends take turns.
    for (const s of near) if (s !== slot && s.bubble && s.person?.group === slot.person.group) hush(s)
    if (!urgent && crowds(slot.person)) return false
    const showing = near.filter(s => s.bubble)
    if (slot.bubble) hush(slot)
    else if (showing.length >= talkers) {
      if (!urgent) return false
      hush(showing.sort((a, b) => a.until - b.until)[0])
    }
    const b = (slot.bubble = label(text, { size: 20 }))
    b.position.y -= slot.act === 'sit' ? 0.48 : 0.06
    slot.until = clock + 2.1 + text.length * 0.05
    slot.body.add(b)
    return true
  }
  function hush(slot) {
    const b = slot.bubble
    if (!b) return
    b.removeFromParent()
    b.material.map.dispose()
    b.material.dispose()
    slot.bubble = null
  }
  // reply: what comes after it, as [slot, text] pairs, if anyone gets to hear this.
  const later = (slot, text, wait, reply = null) =>
    waiting.push({ slot, id: slot.person?.id, text, at: clock + wait, reply })
  function react(slot, what) {
    const person = slot.person
    if (clock < nextReact || person.waved > clock || (slot.bubble && what !== 'bump')) return
    if (what === 'runby' && luck(person.id, 3)() < 0.6) {
      person.waved = clock + 5
      return
    }
    person.waved = clock + 9
    nextReact = clock + 1.2
    // Whatever they were saying to each other is forgotten.
    for (let k = waiting.length - 1; k >= 0; k--)
      if (waiting[k].reply && waiting[k].slot.person?.group === person.group) waiting.splice(k, 1)
    say(slot, pick(what, person), true)
  }

  /* ---------- Talking to someone ---------- */
  const EAR = 2.1,
    chat = { id: 0, slot: null, lines: [], n: 0, until: 0 },
    // A bubble over their head would fill the screen from this close, so what they say is written under it.
    said = el('p', { className: 'said', hidden: true, role: 'status' }),
    offered = { text: '', d: 0, act: talk },
    talks = [WALK, TALK, SIT, QUEUE]
  $('hud').append(said)
  let facing = null
  const away = s => length(s.person.x - me.pos.x, s.person.z - me.pos.z)
  // Whoever is right in front of you, or the one you are already talking to.
  function listener() {
    let best = null,
      least = Infinity
    for (const s of near) {
      const p = s.person
      if (!p || s.body.userData.limp || !talks.includes(p.mode) || Math.abs(p.y - me.pos.y) > 1.3) continue
      const d = away(s),
        ahead = ((p.x - me.pos.x) * heading.x + (p.z - me.pos.z) * heading.z) / (d || 1),
        score = d - ahead - (p.id === chat.id ? 1 : 0)
      if (d < EAR && ahead > 0.75 && score < least) {
        least = score
        best = s
      }
    }
    return best
  }
  function doingNow(p) {
    return p.mode === SIT ? 'sit' : p.mode === TALK ? 'talk' : p.mode === QUEUE ? 'queue' : 'walk'
  }
  const together = p => near.filter(s => s.person?.group && s.person.group === p.group)
  const factsOf = (p, more) =>
    voices.facts(p, {
      day: today(time.t),
      doing: doingNow(p),
      size: Math.max(1, together(p).length),
      look: looks[p.row],
      ...more,
    })
  let met = [] // whoever you talked to lately
  function talk() {
    const s = facing,
      p = s?.person
    if (!p) return
    if (p.id !== chat.id || chat.n >= chat.lines.length) {
      const places = game.mods.find(m => m.unfound)?.unfound() ?? [],
        lines = voices.chat(factsOf(p, { places, again: met.includes(p.id) }), clock)
      Object.assign(chat, { id: p.id, slot: s, n: 0, lines })
      met = [p.id, ...met].slice(0, 40)
    }
    const last = chat.n === chat.lines.length - 1
    if (!stopFor(p, last ? 1.6 : 7)) return
    p.waved = clock + 12
    chat.until = clock + (last ? 2.4 : 7)
    if (s.bubble) hush(s)
    said.replaceChildren(el('strong', { textContent: p.called }), chat.lines[chat.n++])
    said.hidden = false
  }
  // They get on with their day if you walk off.
  function leaveThem() {
    const s = chat.slot
    if (!s) return
    const here = s.person?.id === chat.id && s.person.mode !== LIMP
    if (here && away(s) < 4 && clock < chat.until) return
    if (here) stopFor(s.person, 0)
    said.hidden = true
    Object.assign(chat, { id: 0, slot: null, n: 0, lines: [] })
  }
  game.hotkeys?.push(['People', 'E', 'Talk to someone in front of you'])

  // Now and then two friends near you say something to each other. Never while you are in the middle of something.
  // Every half a minute it is another group's turn, the same one for everyone who is there.
  const TURN = 30
  let nextChat = 12,
    had = 0
  function overhear() {
    if (clock < nextChat || !state.started) return
    nextChat = clock + 2
    const turn = Math.floor((time.t * 60) / TURN)
    if (turn === had) return
    if (chat.slot || waiting.length || near.some(s => s.bubble)) return
    const able = s => s.person && !s.body.userData.limp && !s.person.pair && [TALK, WALK].includes(s.person.mode)
    const order = s => mix(s.person?.group?.seed ?? 0, turn) - (s.person?.slot ?? 0)
    for (const a of near.slice().sort((a, b) => order(b) - order(a))) {
      if (!able(a) || a.person.d2 > 81 || a.person.d2 < 4 || !inFront(a.person.x, a.person.z, 0.6, 9)) continue
      const b = together(a.person).find(
        b => b !== a && able(b) && length(b.person.x - a.person.x, b.person.z - a.person.z) < 3,
      )
      const lines = b && voices.exchange(factsOf(a.person), clock, luck(a.person.group.seed, turn))
      if (!lines) continue
      const [first, ...rest] = lines.map((text, i) => [i % 2 ? b : a, text])
      later(...first, 0, rest)
      had = turn
      return
    }
  }

  /* ---------- Every frame ---------- */
  const choice = []
  let sorting = 0,
    frames = 0,
    warm = 0
  const goals = [
    ...new Set([...net.doors.map(d => d.node), ...net.stops.map(s => s[0]), ...net.benches.map(b => b[0])]),
  ]
  function closest() {
    choice.length = 0
    for (const p of crowd.people) {
      const behind = (p.x - me.pos.x) * gaze.x + (p.z - me.pos.z) * gaze.z < -2
      p.rank = Math.sqrt(p.d2) * (p.near ? 0.82 : 1) * (behind && p.d2 > 30 ? 1.6 : 1) - (p.mode === LIMP ? 1000 : 0)
      if (p.rank < 46) choice.push(p)
    }
    choice.sort((a, b) => a.rank - b.rank)
    for (const p of choice) p.keep = false
    for (let i = 0; i < Math.min(room, choice.length); i++) choice[i].keep = true
    for (let i = near.length - 1; i >= 0; i--) {
      const p = near[i].person
      if ((!p.keep || p.rank >= 46) && !near[i].body.userData.limp) shed(near[i])
    }
    let fresh = 0
    for (let i = 0; i < Math.min(room, choice.length); i++)
      if (!choice[i].near && near.length < room) {
        wear(choice[i])
        if (++fresh > 3 && choice[i].d2 > 60) break
      }
  }
  // Reads colours from a few bodies a frame before anyone appears, then works out every way across campus, so nobody
  // has to wait for one later. True once it is all done.
  function prepare(start) {
    if (ready < ROWS) {
      const until = start + (state.started ? 2 : 6)
      do {
        const slot = build(ready)
        far.dress(ready, slot.body)
        slot.body.userData.plain(true)
        idle[ready++].push(slot)
      } while (ready < ROWS && performance.now() < until)
      return false
    }
    if (warm < goals.length) {
      const until = start + (state.started ? 3 : 6)
      do net.tree(goals[warm++])
      while (warm < goals.length && performance.now() < until)
      if (warm < goals.length) return false
    }
    if (!crowd) begin()
    return true
  }
  const frustum = new THREE.Frustum(),
    lens = new THREE.Matrix4(),
    ball = new THREE.Sphere(new THREE.Vector3(), 1.7)
  function look() {
    camera.updateMatrixWorld()
    lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(lens, camera.coordinateSystem, camera.reversedDepth)
  }
  function onView(p) {
    ball.center.set(p.x, p.y + 1, p.z)
    return frustum.intersectsSphere(ball)
  }
  // What is under their feet: the ground, or the steps outside a building modelled by hand.
  const steps = game.buildings.filter(b => b.hand?.floor).map(b => ({ year: b.year, high: outside(b.hand) }))
  const footing = (x, z) =>
    Math.max(land.at(x, z), ...steps.map(s => (s.year <= state.year ? s.high(x, z) : -Infinity)))
  function dress(p) {
    p.dressed = p.id
    p.row = p.look % ROWS
    p.called = NAMES[p.look % NAMES.length] ?? ''
    p.gx = p.gz = 0
    p.y = footing(p.x, p.z)
  }
  // Feet on the ground, plus a hop if they are dodging. The slope only turns the soft patch under them.
  function stand(p) {
    p.y = footing(p.x, p.z) + (p.hop > 0 ? 1.15 * p.hop * (0.42 - p.hop) * 7 : 0)
    if ((p.id + frames) % 6) return
    p.gx = (land.at(p.x + 0.4, p.z) - land.at(p.x - 0.4, p.z)) / 0.8
    p.gz = (land.at(p.x, p.z + 0.4) - land.at(p.x, p.z - 0.4)) / 0.8
  }
  // What their hands are doing. Up close, people who stand together take turns to talk.
  function doing(p) {
    if (p.pair && !(p.stagger > 0)) return 'pair'
    if (p.mode === SIT) return 'sit'
    if (p.mode === TALK)
      return !p.near || p.near.bubble || (p.id + Math.floor((time.t * 60) / 3.1)) % 3 === 0 ? 'talk' : ''
    if ((p.pose && p.mode !== GOTO && !(p.stagger > 0)) || (p.mode === QUEUE && p.id % 3)) return 'phone'
    return (p.near?.bubble || p.id === chat.id || (p.talking && p.chat > crowd.now)) && p.speed < 0.3 ? 'talk' : ''
  }
  function show(i, p) {
    p.act = doing(p)
    const fade = Math.min(p.fade, Math.max(0, (reach - Math.sqrt(p.d2)) / 20))
    far.set(i, p, p.y, p.row, fade, ACTS[p.act] ?? 0)
  }
  function showNear(slot, dt) {
    const person = slot.person,
      { body } = slot,
      staggers = person.stagger > 0
    if (!staggers || slot.tip?.person !== person) slot.tip = null
    // A push tips them the way it went. Getting up, they only sway.
    const { tip } = slot,
      sway = staggers && !tip ? person.stagger * 0.24 : 0
    body.position.set(person.x, person.y, person.z)
    body.rotation.set(sway ? Math.sin(clock * 13) * sway : 0, person.yaw, sway ? Math.cos(clock * 11) * sway : 0)
    if (slot.act !== person.act) {
      slot.act = person.act
      body.userData.seat = person.act === 'sit' ? 0.47 : 0
      body.userData.pose(person.act)
    }
    stroll(body, person.speed, dt, person.d2, onView(person))
    if (tip && (tip.t += dt) < STUMBLE) lean(body, tip, tip.t / STUMBLE)
  }
  function bubbles() {
    for (const s of near) if (s.bubble && (clock > s.until || s.person.d2 > 500)) hush(s)
    for (let k = waiting.length - 1; k >= 0; k--) {
      const { slot, id, text, at, reply } = waiting[k]
      if (clock < at) continue
      waiting.splice(k, 1)
      if (reply && chat.slot) continue // you have one of them talking to you by now
      if (slot.person?.id !== id || slot.person.mode === LIMP || !say(slot, text)) continue
      if (reply?.length) later(...reply[0], 1.6 + text.length * 0.045, reply.slice(1))
    }
  }
  function update(dt) {
    const start = performance.now()
    clock += dt
    frames++
    time.tick()
    heading.x = -Math.sin(me.yaw)
    heading.z = -Math.cos(me.yaw)
    gaze.x = -Math.sin(gazeOf(me))
    gaze.z = -Math.cos(gazeOf(me))
    if (!prepare(start)) return
    you.x = me.pos.x
    you.z = me.pos.z
    you.speed = me.speed
    crowd.most = game.graphics.level.crowd
    crowd.step(dt, time.t, you, gather())
    const { people } = crowd
    for (const p of people) if (p.dressed !== p.id) dress(p)
    if (clock - sorting > 0.12) {
      sorting = clock
      closest()
    }
    let i = 0
    for (const p of people)
      if (!p.near) {
        stand(p)
        show(i++, p)
      }
    const seen = i
    look()
    for (const slot of near) {
      const person = slot.person
      if (slot.body.userData.limp) {
        detail(slot.body, person.d2)
        continue
      }
      stand(person)
      show(i++, person)
      showNear(slot, dt)
    }
    far.done(seen, i)
    overhear()
    bubbles()
    leaveThem()
    for (let k = limbo.length - 1; k >= 0; k--) if (!limbo[k].body.userData.limp) put(limbo.splice(k, 1)[0])
    stats.ms += (performance.now() - start - stats.ms) * 0.02
  }
  const stats = (game.crowdStats = {
    ms: 0,
    far,
    near,
    get room() {
      return room
    },
    set room(n) {
      room = n
    },
    idle,
    say,
  })
  return {
    update,
    hear,
    // Last of all the things E can do, and never in the way of a game or a ride.
    offer() {
      facing = null
      if (!crowd || state.near || game.ride?.kind || body.userData.limp || modesOf(game).some(m => m.playing?.()))
        return null
      facing = listener()
      if (!facing) return null
      offered.text = facing.person.id === chat.id ? 'Keep talking' : `Talk to ${facing.person.called}`
      offered.d = 20 + away(facing)
      return offered
    },
  }
}
