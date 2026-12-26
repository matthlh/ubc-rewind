// Students on their way somewhere. crowd-plan.js decides who and when, crowd-walk.js moves them, and this draws them,
// gives them something to say, and lets the rest of the game bump into them.
import { label, makePerson } from './people.js'
import {
  changesOn,
  mix,
  Network,
  nextChange,
  Plan,
  sayMoment,
  sayTime,
  season,
  vancouver,
  wave,
  weekday,
} from './crowd-plan.js'
import { Crowd, GOTO, LIMP, QUEUE, SIT, Solid, TALK } from './crowd-walk.js'
import { Far, ROWS } from './crowd-far.js'
import { LINES, NAMES } from './crowd-talk.js'

const TUMBLE = 0.45,
  ACTS = { sit: 1, talk: 2, phone: 3 }
export default async function make(game) {
  const { scene, camera, land, walls, me, state, phone, calm, uniforms, el, $ } = game

  /* ---------- Clock ---------- */
  let ahead = 0,
    t = vancouver(Date.now()),
    told = ''
  const line = el('span', { id: 'clock' })
  game.clock = {
    get minutes() {
      return ((t % 1440) + 1440) % 1440
    },
    get day() {
      return weekday(Math.floor(t / 1440))
    },
    get wave() {
      return wave(t)
    },
    get t() {
      return t
    },
    skip,
  }

  const file = await fetch(`/campuses/${game.id}.paths.json`)
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null)
  if (!file) {
    game.clock.skip = () => {}
    return {
      update() {
        t = vancouver(Date.now())
      },
    }
  }
  const most = phone ? 80 : 300,
    reach = phone ? 130 : 220
  const net = new Network(file),
    plan = new Plan(
      net,
      game.campus.buildings.features.map(f => f.properties),
      game.street?.stops,
      game.street?.benches,
    )
  $('place').parentElement.append(line)
  const key = el('span', {}, el('kbd', { textContent: 'N' }), ' class change ')
  $('keys')?.prepend(key)

  // Jump to the moment classes let out, or back to now.
  let fading = 0
  function skip() {
    if (fading) return
    const back = ahead !== 0,
      next = back ? null : nextChange(t)
    if (!back && !next) return
    // Look away for a moment, so nobody is seen popping in or out.
    const view = game.canvas.style
    if (!calm) view.opacity = 0
    fading = setTimeout(
      () => {
        ahead = back ? 0 : next.at + 0.55 - vancouver(Date.now())
        fading = 0
        view.opacity = ''
        const same = next && Math.floor(next.at / 1440) === Math.floor(t / 1440),
          day = next && new Date(next.at * 6e4).toLocaleDateString('en-CA', { weekday: 'long', timeZone: 'UTC' })
        game.toast(
          back
            ? 'Back to the real time in Vancouver.'
            : `Skipped to ${same ? '' : `${day}, `}${sayTime(next.at)}. Classes are letting out! ${phone ? 'Tap Time' : 'Press N'} again to go back to now.`,
        )
      },
      calm ? 0 : 650,
    )
  }
  game.button('Time', skip)

  /* ---------- Bodies ---------- */
  const far = new Far({ scene, uniforms, most, shadows: !phone })
  const looks = Array.from({ length: ROWS }, (_, i) => mix(i, 4177) % 99999),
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
      all: body.userData.bones?.all,
      home: body.userData.bones?.all?.position.y,
      person: null,
      act: null,
      bubble: null,
      until: 0,
      limp: false,
      owed: 0,
    }
    slot.entry = {
      body,
      get name() {
        return slot.person?.called ?? ''
      },
      get pos() {
        return slot.limp || !slot.person ? body.position : slot.person
      },
      shove: (vx, vz, power) => shove(slot, vx, vz, power),
      dodge: () => dodge(slot),
    }
    if (!bodies++)
      room = Math.max(phone ? 6 : 14, Math.min(phone ? 10 : 34, Math.round((phone ? 130 : 440) / meshes.length)))
    return slot
  }
  function wear(p) {
    let row = p.row,
      slot = idle[row].pop()
    if (!slot && bodies > ROWS + room) {
      for (let k = 1; k < ROWS && !slot; k++) slot = idle[(row + k) % ROWS].pop()
      if (slot) p.row = slot.row
    }
    slot ??= build(row)
    slot.person = p
    slot.act = null
    slot.owed = 0
    p.near = slot
    slot.body.position.set(p.x, p.y, p.z)
    slot.body.rotation.set(0, p.yaw, 0)
    slot.body.scale.setScalar(p.tall)
    // Limp bodies draw their own shadow. Everyone else's comes from the far figures.
    scene.add(slot.body)
    near.push(slot)
    game.crowd.add(slot.entry)
  }
  function shed(slot) {
    hush(slot)
    near.splice(near.indexOf(slot), 1)
    game.crowd.delete(slot.entry)
    if (slot.person) slot.person.near = null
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
  const view = { x: 0, z: -1 },
    you = { x: 0, z: 0, speed: 0 }
  const ahead_ = (x, z, wide, deep) => {
    const dx = x - me.pos.x,
      dz = z - me.pos.z,
      d = Math.hypot(dx, dz) || 1
    return d < deep && (d < 4 || (dx * view.x + dz * view.z) / d > wide)
  }
  let crowd = null
  function begin() {
    crowd = new Crowd(net, plan, new Solid(walls), {
      most,
      reach,
      seen: (x, z) => ahead_(x, z, 0.45, 140),
      event: (p, what) => {
        if (what === 'reset') return
        if (what === 'gone') {
          if (p.near) shed(p.near)
          return
        }
        if (p.near) react(p.near, what)
      },
    })
    game.people = crowd
  }

  /* ---------- Shoves and dodges ---------- */
  function shove(slot, vx, vz, power) {
    const p = slot.person,
      { body } = slot
    if (!p || body.userData.limp || p.mode === LIMP) return
    if (power >= TUMBLE && game.ragdoll) {
      hush(slot)
      crowd.fall(p)
      body.rotation.x = body.rotation.z = 0
      for (const m of slot.meshes) m.castShadow = true
      slot.limp = true
      game.ragdoll(body, { vx, vy: 0.5 + power * 1.3, vz }, (x, z) => {
        slot.limp = false
        for (const m of slot.meshes) m.castShadow = false
        if (slot.person !== p) return
        crowd.rise(p, x, z)
        say(slot, pick('up'), true)
      })
      const other = near.find(
        s =>
          s !== slot &&
          s.person &&
          !s.bubble &&
          s.person.mode !== LIMP &&
          Math.hypot(s.person.x - p.x, s.person.z - p.z) < 9,
      )
      if (other && Math.random() < 0.6) later(other, pick('witness'), 1.1)
      return
    }
    const v = Math.hypot(vx, vz) || 1,
      k = Math.min(3.4, 1 + v * 0.5) / v
    crowd.nudge(p, vx * k, vz * k)
    say(slot, pick('stumble'), true)
  }
  function dodge(slot) {
    const p = slot.person
    if (!p || p.mode === LIMP || p.mode === SIT || p.hop > 0) return
    // Off to whichever side of your line they are already on.
    const fx = -Math.sin(me.yaw),
      fz = -Math.cos(me.yaw),
      side = (p.z - me.pos.z) * fx - (p.x - me.pos.x) * fz >= 0 ? 1 : -1
    p.hop = 0.42
    p.wx -= fz * side * 3.6
    p.wz += fx * side * 3.6
    if (Math.random() < 0.6) say(slot, pick('dodge'), true)
  }

  /* ---------- Talk ---------- */
  const bags = {},
    waiting = [],
    talkers = phone ? 2 : 3
  let clock = 0,
    nextTalk = 3,
    nextReact = 0
  // Every line gets its turn before any comes round again.
  function pick(kind) {
    const list = LINES[kind]
    if (!bags[kind]?.length) bags[kind] = list.map((_, i) => i).sort(() => Math.random() - 0.5)
    return list[bags[kind].pop()]
  }
  // Two bubbles on top of each other cannot be read.
  const angle = p => Math.atan2(p.x - me.pos.x, p.z - me.pos.z)
  const crowds = p =>
    near.some(
      s =>
        s.bubble &&
        s.person &&
        s.person.group !== p.group &&
        Math.abs(Math.atan2(Math.sin(angle(p) - angle(s.person)), Math.cos(angle(p) - angle(s.person)))) < 0.34,
    )
  const words = s => s.replace('{now}', sayTime(lastChange())).replace('{t}', sayTime(nextChange(t)?.at ?? t))
  const lastChange = () => changesOn(Math.floor(t / 1440)).findLast(c => c.at <= t)?.at ?? t
  function say(slot, text, urgent = false) {
    if (!slot.person || typeof text !== 'string') return
    // Friends take turns.
    for (const s of near) if (s !== slot && s.bubble && s.person?.group === slot.person.group) hush(s)
    if (!urgent && crowds(slot.person)) return
    const showing = near.filter(s => s.bubble)
    if (slot.bubble) hush(slot)
    else if (showing.length >= talkers) {
      if (!urgent) return
      hush(showing.sort((a, b) => a.until - b.until)[0])
    }
    const b = (slot.bubble = label(words(text), { size: 20 }))
    b.position.y -= slot.act === 'sit' ? 0.48 : 0.06
    slot.until = clock + 2.1 + text.length * 0.05
    slot.body.add(b)
  }
  function hush(slot) {
    const b = slot.bubble
    if (!b) return
    b.removeFromParent()
    b.material.map.dispose()
    b.material.dispose()
    slot.bubble = null
  }
  const later = (slot, text, wait) => waiting.push({ slot, person: slot.person, text, at: clock + wait })
  function react(slot, what) {
    const p = slot.person
    if (clock < nextReact || p.waved > clock || (slot.bubble && what !== 'bump')) return
    if (what === 'runby' && Math.random() < 0.6) {
      p.waved = clock + 5
      return
    }
    p.waved = clock + 9
    nextReact = clock + 1.2
    say(slot, pick(what), true)
  }
  function mood(p) {
    if (p.mode === QUEUE) return 'bus'
    if (p.mode === SIT) return Math.random() < 0.6 ? 'bench' : 'any'
    if (p.group?.hurry) return 'late'
    if (p.pose === 'phone' && Math.random() < 0.5) return 'phone'
    const day = Math.floor(t / 1440),
      h = (t % 1440) / 60,
      s = season(day),
      last = changesOn(day).findLast(c => c.at <= t),
      wd = weekday(day),
      odds = ['any', 'any', 'any', 'food']
    if (last && t - last.at < 8) return Math.random() < 0.65 ? 'change' : 'any'
    if (h > 11 && h < 14) odds.push('food', 'food')
    if (h < 10 && h > 5) odds.push('morning', 'morning')
    if (h > 20 || h < 5) odds.push('night', 'night', 'night')
    if (wd === 0 || wd === 6 || !s.classes) odds.push('weekend', 'weekend')
    if (s.name === 'term') odds.push('term', 'term')
    if (s.name === 'exams') odds.push('exams', 'exams', 'exams')
    if (wd === 1) odds.push('monday')
    if (wd === 5) odds.push('friday')
    return odds[Math.floor(Math.random() * odds.length)]
  }
  function chat() {
    let best = null,
      score = 0
    for (const s of near) {
      const p = s.person
      if (s.bubble || !p || p.mode === LIMP || p.d2 > 196 || p.waved > clock) continue
      if (!ahead_(p.x, p.z, 0.72, 14) || crowds(p)) continue
      const k = (Math.random() * (p.mode === TALK ? 3 : p.group.size > 1 ? 1.6 : 1)) / (3 + Math.sqrt(p.d2))
      if (k > score) {
        score = k
        best = s
      }
    }
    if (!best) return
    const p = best.person,
      friend = near.find(
        s =>
          s !== best && s.person?.group === p.group && !s.bubble && Math.hypot(s.person.x - p.x, s.person.z - p.z) < 3,
      )
    // Friends mostly get a chat, and people on their own always get a single line.
    let text
    for (let i = 0; i < 12; i++) {
      text = pick(mood(p))
      if (Array.isArray(text) === Boolean(friend) || (friend && i > 3)) break
      text = null
    }
    if (!text) return
    p.waved = clock + 14
    if (!Array.isArray(text)) return say(best, text)
    let at = 0
    text.forEach((s, i) => {
      const who = i % 2 ? friend : best
      if (i) later(who, s, at)
      else say(who, s)
      at += 1.25 + s.length * 0.042
    })
    friend.person.waved = clock + 14
  }

  /* ---------- Every frame ---------- */
  const choice = []
  let sorting = 0,
    frames = 0,
    warm = 0,
    heard = 0
  const goals = [
    ...new Set([...net.doors.map(d => d.node), ...net.stops.map(s => s[0]), ...net.benches.map(b => b[0])]),
  ]
  function closest() {
    choice.length = 0
    for (const p of crowd.people) {
      const behind = (p.x - me.pos.x) * view.x + (p.z - me.pos.z) * view.z < -2
      p.rank = Math.sqrt(p.d2) * (p.near ? 0.82 : 1) * (behind && p.d2 > 30 ? 1.6 : 1) - (p.mode === LIMP ? 1000 : 0)
      if (p.rank < 46) choice.push(p)
    }
    choice.sort((a, b) => a.rank - b.rank)
    for (const p of choice) p.keep = false
    for (let i = 0; i < Math.min(room, choice.length); i++) choice[i].keep = true
    for (let i = near.length - 1; i >= 0; i--) {
      const p = near[i].person
      if (!p.keep || p.rank >= 46) if (!near[i].body.userData.limp) shed(near[i])
    }
    let fresh = 0
    for (let i = 0; i < Math.min(room, choice.length); i++)
      if (!choice[i].near && near.length < room) {
        wear(choice[i])
        if (++fresh > 3 && choice[i].d2 > 60) break
      }
  }
  function update(dt, now) {
    const start = performance.now()
    clock += dt
    frames++
    t = vancouver(Date.now()) + ahead
    view.x = -Math.sin(me.yaw)
    view.z = -Math.cos(me.yaw)
    if (now - heard > 500) {
      heard = now
      const s = `${sayTime(t)}, ${sayMoment(t)}`
      if (s !== told) line.textContent = told = s
    }
    // Get colours from one body a frame before anyone appears, and work out ways ahead of time.
    if (ready < ROWS) {
      const until = start + (state.started ? 2 : 6)
      do {
        const s = build(ready)
        far.dress(ready, s.body)
        idle[ready].push(s)
        ready++
      } while (ready < ROWS && performance.now() < until)
      if (ready < ROWS) return
    }
    if (!crowd) begin()
    if (warm < goals.length) {
      const until = start + (state.started ? 0.4 : 5)
      do net.tree(goals[warm++])
      while (warm < goals.length && performance.now() < until)
    }
    you.x = me.pos.x
    you.z = me.pos.z
    you.speed = me.speed
    crowd.step(dt, t, you)
    const people = crowd.people
    // Dress whoever is new, then decide who is close enough for a full body.
    for (const p of people)
      if (p.dressed !== p.id) {
        p.dressed = p.id
        p.row = p.look % ROWS
        p.called = NAMES[p.look % NAMES.length]
        p.gx = p.gz = 0
        p.y = land.at(p.x, p.z)
      }
    if (clock - sorting > 0.12) {
      sorting = clock
      closest()
    }
    let i = 0
    for (let pass = 0; pass < 2; pass++) {
      for (let q = 0; q < people.length; q++) {
        const p = people[q]
        if (Boolean(p.near) !== Boolean(pass)) continue
        if (!pass || !p.near.body.userData.limp) {
          p.y = land.at(p.x, p.z) + (p.hop > 0 ? 1.15 * p.hop * (0.42 - p.hop) * 7 : 0)
          if ((p.id + frames) % 6 === 0) {
            p.gx = (land.at(p.x + 0.4, p.z) - land.at(p.x - 0.4, p.z)) / 0.8
            p.gz = (land.at(p.x, p.z + 0.4) - land.at(p.x, p.z - 0.4)) / 0.8
          }
        } else if (pass) continue
        const act =
          p.mode === SIT
            ? 'sit'
            : p.mode === TALK
              ? p.near
                ? p.near.bubble || (p.id + Math.floor(clock / 3.1)) % 3 === 0
                  ? 'talk'
                  : ''
                : 'talk'
              : (p.pose && p.mode !== GOTO && !(p.stagger > 0)) || (p.mode === QUEUE && p.id % 3)
                ? 'phone'
                : p.near?.bubble && p.speed < 0.3
                  ? 'talk'
                  : ''
        p.act = act
        far.set(i++, p, p.y, p.row, Math.min(p.fade, Math.max(0, (reach - Math.sqrt(p.d2)) / 20)), ACTS[act] ?? 0)
        if (!pass) continue
        const { body } = p.near
        body.position.set(p.x, p.y, p.z)
        const sway = p.stagger > 0 ? p.stagger * 0.24 : 0
        body.rotation.set(sway ? Math.sin(clock * 13) * sway : 0, p.yaw, sway ? Math.cos(clock * 11) * sway : 0)
        if (p.near.act !== act) {
          p.near.act = act
          body.userData.seat = act === 'sit' ? 0.47 : 0
          body.userData.pose?.(act)
        }
        // Further off, legs move on every other frame. Nobody can tell from there, and it halves the work.
        p.near.owed += dt
        if (p.d2 > 324 && (p.id + frames) % 2) continue
        if (p.near.all) p.near.all.position.y = p.near.home // so the bounce in a step never adds up
        body.userData.walk(p.speed, p.near.owed)
        p.near.owed = 0
      }
      if (!pass) far.first = i
    }
    far.done(far.first, i)
    for (const s of near) if (s.bubble && (clock > s.until || s.person.d2 > 500)) hush(s)
    for (let k = waiting.length - 1; k >= 0; k--) {
      const w = waiting[k]
      if (clock >= w.at) {
        waiting.splice(k, 1)
        if (w.slot.person === w.person && w.person.mode !== LIMP) say(w.slot, w.text)
      }
    }
    if (state.started && clock > nextTalk) {
      nextTalk = clock + 1.6 + Math.random() * 2.6
      if (near.reduce((n, s) => n + (s.bubble ? 1 : 0), waiting.length) < talkers - 1) chat()
    }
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
    key: code => {
      if (code !== 'KeyN') return false
      skip()
      return true
    },
  }
}
