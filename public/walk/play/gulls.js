// A gull that takes food out of your hands, anywhere outdoors. Carry a wrap or a coffee cup around for a while and one
// flies in crying, circles over you, then comes down for it. Crouch, put the food down, throw it or go inside and it
// gives up. What it takes goes back to its place, the same way a guard sends a marker back, so every player agrees
// where it is. When it comes and what saves you is in gulls-logic.js.
// Your game runs the gull that is after your food. Everyone near sees it too, from two messages: that it comes, and how it
// leaves.
import { room } from '../art/quiet.js'
import { whoosh } from '../engine/sounds.js'
import { asleep, FriendsGull, Gull, isFood, MARGIN, spared } from './gulls-logic.js'
import { gullBird, squawk } from './toys.js'
import { COURT } from './volley-logic.js'

const LOOK = 0.2, // seconds between checks of where you are and what you are doing
  HINTS = 3, // how many times the hint is shown, ever
  SEE = 150, // metres. Gulls after food further off than this are not drawn
  FLOCK = 4 // most gulls of other people drawn at a time

export default function make(game) {
  if (game.id !== 'ubcv') return {}
  const { scene, me, body, state, land, store } = game,
    gull = new Gull({ calm: game.calm }),
    // What it knows about you. Kept and changed in place, so a frame makes nothing new.
    see = {
      ...{ started: false, food: false, indoors: false, quiet: false, night: false, riding: false },
      ...{ playing: false, limp: false, act: '', menu: false, low: 0 },
    },
    you = { x: 0, y: 0, z: 0, speed: 0, spared: 'no food', hx: 0, hy: 0, hz: 0 }
  // model: the bird, built the first time one comes. took: a copy of what it carries off.
  const mine = { gull, model: null, took: null, px: 0, pz: 0 },
    theirs = new Map(), // the ones after other people's food, by whose it is
    spare = [] // birds nobody is using
  let bus = null,
    wait = 0

  // Sitting on the 99, which a gull can't get into.
  function onBus() {
    bus ??= game.mods.find(m => m?.where) ?? {}
    const at = bus.where?.()
    return Boolean(at) && Math.hypot(at.x - me.pos.x, at.z - me.pos.z) < 9
  }
  // In a game: volleyball while a rally is on, or anything on the Games boards.
  function playing() {
    const match = game.volley?.S
    if (match && match.phase !== 'idle' && Math.hypot(me.pos.x - COURT.x, me.pos.z - COURT.z) < 30) return true
    for (const mode of game.modes ?? []) if (mode.playing?.()) return true
    return false
  }
  function look() {
    const item = game.hands?.item
    see.started = state.started
    see.food = Boolean(item) && isFood(item.kind)
    // Most of the time nobody holds food, and the rest need not be asked.
    if (!see.food) return (you.spared = spared(see))
    see.indoors = Boolean(game.indoors?.(me.pos.x, me.pos.z))
    see.quiet = room(me.pos.x, me.pos.z) < MARGIN
    see.night = asleep(game)
    see.riding = Boolean(game.ride?.kind) || (me.act === 'sit' && onBus())
    see.playing = playing()
    see.limp = Boolean(body.userData.limp)
    see.act = me.act ?? ''
    see.menu = Boolean(game.busy())
    see.low = me.low ?? 0
    you.spared = spared(see)
  }
  function show(one) {
    if (!one.model) {
      one.model = spare.pop() ?? gullBird()
      one.model.legs.visible = false
      scene.add(one.model.bird)
    }
    one.model.bird.visible = true
    one.px = one.gull.x
    one.pz = one.gull.z
  }
  function hide(one) {
    if (one.model) one.model.bird.visible = false
    if (one.took) scene.remove(one.took)
    one.took = null
  }
  // The same shape, to fly off with. The real one goes back to its place for everybody.
  function carry(one, item) {
    if (!item?.mesh) return
    one.took = item.mesh.clone()
    one.took.visible = true
    scene.add(one.took)
  }
  function hint() {
    const seen = store.get('rewind-gulls', 0)
    if (seen >= HINTS) return
    store.set('rewind-gulls', seen + 1)
    game.toast(
      game.phone
        ? 'A seagull is after your food. Crouch or drop it to keep it.'
        : `A seagull is after your food. Crouch with ${game.keyName('KeyC')} or put it down with ${game.keyName('KeyQ')} to keep it.`,
    )
  }
  function take() {
    const item = game.hands?.item
    if (!item || !isFood(item.kind)) return
    carry(mine, item)
    game.hands.home()
    whoosh(0.4, 700, 0.1)
    game.toast(`A seagull took ${item.k.name}. It is back in its usual place.`)
    game.award?.('gull-took')
  }
  function happened(what) {
    // Before the food goes back, so that everyone still sees it in your hand.
    const news = gull.news(what)
    if (news) game.tell?.('gull', news)
    if (what === 'spot') {
      show(mine)
      squawk()
      hint()
    } else if (what === 'dive') squawk()
    else if (what === 'take') take()
    else if (what === 'gone') hide(mine)
  }

  /* ---------- After somebody else's food ---------- */
  const person = id => game.others?.people.get(id),
    away = p => Math.hypot(p.body.position.x - me.pos.x, p.body.position.z - me.pos.z),
    foodOf = id => game.hands?.list?.find(o => o.by === id && isFood(o.kind)),
    them = { x: 0, y: 0, z: 0, hx: 0, hy: 0, hz: 0 }
  function hear(id, n) {
    const p = person(id)
    let one = theirs.get(id)
    if (!one) {
      if (!p?.body.visible || away(p) > SEE || theirs.size >= FLOCK) return
      one = { gull: new FriendsGull(), model: null, took: null, px: 0, pz: 0 }
    }
    const what = one.gull.told(n)
    if (!what) return
    if (what === 'spot') {
      theirs.set(id, one)
      show(one)
      if (p && away(p) < 40) squawk()
    } else if (what === 'take') carry(one, foodOf(id))
    else if (what === 'gone') forget(id, one)
  }
  function forget(id, one) {
    hide(one)
    if (one.model) {
      scene.remove(one.model.bird)
      spare.push(one.model)
    }
    theirs.delete(id)
  }
  function follow(id, one, dt, now) {
    const p = person(id)
    if (!p) return forget(id, one)
    const { x, y, z } = p.body.position,
      food = foodOf(id)
    Object.assign(them, { x, y, z, hx: food?.x ?? x, hy: food?.y ?? y + 1.2, hz: food?.z ?? z })
    if (one.gull.step(dt, them) === 'gone') return forget(id, one)
    draw(one, now)
  }

  function draw(one, now) {
    const { gull, took } = one,
      { bird, fold } = one.model,
      low = land.at(gull.x, gull.z) + 0.3,
      dx = gull.x - one.px,
      dz = gull.z - one.pz
    bird.position.set(gull.x, Math.max(gull.y, low), gull.z)
    if (dx * dx + dz * dz > 1e-6) bird.rotation.y = Math.atan2(-dx, -dz)
    bird.rotation.x = gull.mode === 'dive' ? -0.15 : gull.mode === 'off' || gull.mode === 'flee' ? 0.3 : 0
    // It glides while it circles, and beats its wings the rest of the time.
    fold(1, Math.sin(now * 0.021) * (gull.mode === 'circle' ? 0.2 : 0.75))
    one.px = gull.x
    one.pz = gull.z
    if (took) took.position.set(bird.position.x, bird.position.y + 0.1, bird.position.z)
  }
  return {
    update(dt, now) {
      if ((wait -= dt) <= 0) {
        wait = LOOK
        look()
      }
      const item = game.hands?.item
      you.x = me.pos.x
      you.y = me.pos.y
      you.z = me.pos.z
      you.speed = Math.hypot(me.vx, me.vz)
      if (item) {
        you.hx = item.x
        you.hy = item.y
        you.hz = item.z
      } else if (you.spared === '') look() // it left your hand since the last check
      const what = gull.step(dt, you)
      if (what) happened(what)
      if (gull.seen && mine.model) draw(mine, now)
      for (const [id, one] of theirs) follow(id, one, dt, now)
    },
    hear(id, { k, n }) {
      if (k === 'gull') hear(id, n)
    },
    // For looking at things: every gull there is, as [what it is doing, x, y, z].
    gulls: () =>
      [gull, ...[...theirs.values()].map(one => one.gull)]
        .filter(g => g.seen)
        .map(g => [g.mode, ...[g.x, g.y, g.z].map(v => Math.round(v * 10) / 10)]),
    // A new lobby: whatever it was doing, it is gone, and it may come again as if you had just arrived.
    fresh() {
      hide(mine)
      gull.mode = 'away'
      for (const [id, one] of theirs) forget(id, one)
    },
  }
}
