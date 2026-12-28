// Volleyball on the grass of Main Mall, just south of the engineers' E. Two a side: whoever is there, and the rest are made
// up of players the game moves. The rules, the flight and what a touch does are in volley-logic.js, and the court is drawn
// in volley-court.js.
//
// One message, 'volley', carries the whole state each time somebody touches the ball. Whoever touched it last looks after
// it until the next touch: they say what the players without a person do, and when a point is over. Everyone works out the
// flight for themselves.
import * as THREE from 'three'
import { KEYS } from '../screen/bindings.js'
import { clamp, lerp, wrap } from '../engine/maths.js'
import { makePerson, stroll } from '../people/people.js'
import { note, whoosh } from '../engine/sounds.js'
import { drawCourt } from './volley-court.js'
import * as V from './volley-logic.js'

const { Ball, COURT, fall, NET, R, sideOf, sign } = V
const SEE = 170, // metres. The court is drawn from this far
  AWAKE = 60, // and the players without a person from this far
  FULL = 0.9, // seconds of holding for all of the meter
  RUN = 4.8, // m/s, how fast they get to the ball
  STRETCH = 2.1, // metres from the ball a press still carries you to it
  LOOKS = [2412, 51237, 8841, 73310]

export default function make(game) {
  if (game.id !== 'ubcv') return {}
  const { scene, camera, land, walls, me, body, state, others, buildings, store, phone, canvas, $, el } = game,
    floor = land.at(COURT.x, COURT.z),
    ground = (u, w) => land.at(...V.toWorld(u, w)) - floor,
    sin = Math.sin(COURT.turn),
    cos = Math.cos(COURT.turn),
    faceOf = yaw => {
      const dx = -Math.sin(yaw),
        dz = -Math.cos(yaw)
      return [dx * sin + dz * cos, dx * cos - dz * sin]
    },
    yawOf = (du, dw) => Math.atan2(-(du * sin + dw * cos), -(du * cos - dw * sin)),
    key = id => `p${id}`,
    myId = () => (game.lobby?.id ?? others.id ?? 0) % 10000

  // You can walk round the net and not through it.
  for (let w = -NET.pole; w <= NET.pole + 0.01; w += 0.25) walls.block(...V.toWorld(0, w), NET.thick)

  let clock = 0,
    court = null
  const START = { u: -8.7, w: 0.7 }, // where the ball lies: behind the back line on the side of the E
    S = {}
  function reset() {
    Object.assign(S, {
      ...{ ball: new Ball(START.u, R, START.w), phase: 'idle', kind: '', who: 0, by: 0, owner: 0, seq: 0 },
      ...{ rally: V.rally(), first: 0, counts: false, why: 0, score: [0, 0], since: 0, fell: 0, asked: 0, down: null },
    })
    S.ball.down = true
  }
  reset()

  /* ---------- Everyone at the court ---------- */
  const inReach = p => Math.abs(p.u) < 12 && Math.abs(p.w) < 6.4
  const spotOf = p => ({ ...V.toCourt(p.x, p.z), up: 0 })
  let folk = [], // people and bots who are playing: { id, side, u, w, up, bot }
    humans = []
  const bots = LOOKS.map((look, i) => ({
    ...{ slot: i + 1, id: `b${i + 1}`, side: i < 2 ? 0 : 1, look, body: null },
    ...{
      u: [-3.2, -1.7, 1.7, 3.2][i],
      w: 5.5,
      up: 0,
      vy: 0,
      yaw: 0,
      speed: 0,
      act: '',
      until: 0,
      bot: true,
      on: false,
    },
  }))
  function gather() {
    humans = []
    const mine = V.toCourt(me.pos.x, me.pos.z)
    if (state.started && inReach(mine))
      humans.push({ id: key(myId()), n: myId(), me: true, side: sideOf(mine.u), ...mine, up: me.up })
    for (const [id, p] of others.people) {
      if (!p.to) continue
      const at = V.toCourt(p.body.position.x, p.body.position.z)
      if (inReach(at))
        humans.push({ id: key(id % 10000), n: id % 10000, side: sideOf(at.u), ...at, up: p.body.userData.up ?? 0 })
    }
    const busy = humans.length > 0 && S.phase !== 'idle'
    folk = [...humans]
    for (const side of [0, 1]) {
      const need = 2 - humans.filter(h => h.side === side).length
      bots.filter(b => b.side === side).forEach((b, i) => (b.on = busy && i < need))
    }
    for (const b of bots) if (b.on) folk.push(b)
  }
  const here = () => humans.some(h => h.me)
  // Who says what the bots do and when a point is over.
  function boss() {
    const ids = humans.map(h => h.n),
      gone = S.owner !== myId() && !ids.includes(S.owner),
      quiet = clock - S.since > 9 // their tab may be asleep
    if (!gone && !quiet) return S.owner === myId()
    const next = ids.filter(id => id !== S.owner)
    return here() && myId() === Math.min(...(next.length ? next : ids))
  }

  /* ---------- Telling the others ---------- */
  const share = to =>
    game.tell('volley', V.pack({ ...S, side: S.rally.side, touches: Math.min(4, S.rally.touches) }), to)
  function change(what) {
    Object.assign(S, { why: 0, who: 0, by: myId() }, what, { owner: myId(), seq: (S.seq + 1) % 10000, since: clock })
    share()
    changed()
  }
  let plan = null
  // Something new happened to the ball: work out again who goes for it.
  function changed() {
    S.fell = 0
    S.down = null
    plan = null
    if (S.phase === 'live') think()
  }
  function think() {
    const { ball, rally } = S,
      land1 = fall(ball)
    plan = null
    if (!land1 || ball.down) return
    const side = sideOf(land1.u),
      n = rally.side === side && rally.kind !== 'serve' && rally.kind !== 'block' ? rally.touches : 0,
      c = n < 3 && V.chance(ball, side, n)
    if (!c) return
    const last = rally.side === side && rally.kind !== 'serve' ? rally.last : null
    plan = {
      side,
      n,
      ...c,
      from: clock,
      luck: Math.random(),
      at: clock + c.t,
      out: !V.inside(land1.u, land1.w),
      who: V.taker(folk, side, c, last),
    }
  }

  /* ---------- Touching it ---------- */
  function strike(kind, go, side, id, who = 0) {
    const { why, ...rally } = V.touched(S.rally, side, id, kind)
    S.ball.put(go)
    if (S.phase === 'held') S.counts = kind === 'serve'
    S.rally = rally
    change({ phase: 'live', kind, who })
    felt(kind)
    if (why) point(1 - side, why)
  }
  function felt(kind) {
    const loud = clamp(1 - Math.hypot(me.pos.x - COURT.x, me.pos.z - COURT.z) / 45)
    if (loud <= 0) return
    if (kind === 'spike' || kind === 'serve') {
      note(260, 90, 0.09, { type: 'triangle', loud: 0.14 * loud })
      whoosh(0.06, 1700, 0.1 * loud)
    } else if (kind === 'set') whoosh(0.05, 900, 0.05 * loud)
    else if (kind === 'block') note(210, 110, 0.1, { type: 'triangle', loud: 0.12 * loud })
    else note(200, 120, 0.08, { type: 'triangle', loud: 0.09 * loud })
  }
  // A rally is over. Whoever looks after the ball says so.
  function point(to, why) {
    if (S.counts) S.score = S.score.map((n, i) => n + (i === to ? 1 : 0))
    change({ phase: 'dead', first: S.counts ? to : S.first, why, kind: '' })
    call()
  }
  function call() {
    const mine = side()
    said = { text: S.counts || S.why > 1 ? (V.WHY[S.why] ?? '') : '', until: clock + 1.9 }
    if (!S.counts || !here()) return
    const won = S.first === mine
    note(won ? 523 : 330, won ? 523 : 330, 0.12, { type: 'triangle', loud: 0.05 })
    note(won ? 784 : 262, won ? 784 : 262, 0.2, { type: 'triangle', loud: 0.05, wait: 0.12 })
  }
  // The next serve: to a person if there is one on that side, taking turns.
  function nextServe() {
    if (V.won(S.score)) S.score = [0, 0]
    const side = S.first,
      people = humans.filter(h => h.side === side).sort((a, b) => a.n - b.n)
    S.rally = { ...V.rally(), side }
    if (people.length) change({ phase: 'held', by: people[(S.score[0] + S.score[1]) % people.length].n, kind: '' })
    else change({ phase: 'held', who: bots.find(b => b.on && b.side === side)?.slot ?? 0, kind: '' })
  }
  function lay(u = START.u, w = START.w) {
    S.ball.put({ u, y: ground(u, w) + R, w, vu: 0, vy: 0, vw: 0, spin: 0 })
    S.rally = V.rally()
    change({ phase: 'idle', kind: '' })
  }

  /* ---------- You ---------- */
  const holding = () => S.phase === 'held' && !S.who && S.by === myId() && state.started,
    side = () => sideOf(V.toCourt(me.pos.x, me.pos.z).u),
    able = () => state.started && !body.userData.limp && !game.ride?.kind && !game.hands?.item && !game.cairn?.up
  let press = null, // { at, down, kind, far }
    wind = null, // a serve or toss on its way up from your hand
    posed = '',
    poseFor = 0,
    said = { text: '', until: 0 },
    ownHit = 0
  function strikePose(name, seconds) {
    if (me.act && me.act !== posed) return
    me.act = posed = name
    poseFor = seconds
  }
  // Is it yours to play? Not if you were the last to touch it.
  function mayPlay() {
    const { rally } = S
    return S.phase === 'live' && !(rally.side === side() && rally.last === key(myId()))
  }
  function down() {
    if (press?.down || wind || !able()) return
    if (holding()) return void (press = { at: clock, down: true, hold: true })
    if (!here() || !mayPlay() || S.ball.down) return
    const { rally, ball } = S,
      first = rally.side !== side() || rally.kind === 'serve',
      kind = V.choose(ball, me.up, first)
    press = { at: clock, down: true, kind, far: 0 }
    const f = kind === 'spike' ? null : fall(ball, V.REACH[kind])
    // Much too early, and nothing is near: only the arms move.
    if (kind !== 'spike' && (f ? f.t : 0) > 1.05) return void (press = null)
    if (f) press.spot = f
    if (kind !== 'spike') strikePose(kind, 1.2)
  }
  function up() {
    if (!press) return
    press.down = false
    if (!press.hold) return
    const power = clamp((clock - press.at) / FULL),
      at = V.toCourt(me.pos.x, me.pos.z)
    press = null
    if (!holding()) return
    const behind = Math.abs(at.u) > COURT.long - 0.1 && Math.abs(at.w) < COURT.wide + 1.2,
      jump = behind && me.up > 0.12
    wind = { t: jump ? 0.1 : behind ? 0.36 : 0.12, all: jump ? 0.1 : behind ? 0.36 : 0.12, power, jump, behind }
    if (behind) strikePose(jump ? 'spike' : 'serve', jump ? 0.5 : 0.8)
    else strikePose('set', 0.4)
  }
  // Where you would meet the ball: a little in front of you.
  function mineAt(ahead = 0.35) {
    const at = V.toCourt(me.pos.x, me.pos.z),
      [fu, fw] = faceOf(me.yaw)
    return { u: at.u + fu * ahead, w: at.w + fw * ahead, fu, fw }
  }
  function launch() {
    const { power, jump, behind } = wind,
      { u, w, fu, fw } = mineAt(),
      from = { u, y: me.pos.y - floor + (behind ? 2.35 : 1.7), w }
    wind = null
    if (!holding()) return
    body.userData.holding = 0
    if (behind) {
      learnt('serve')
      strike('serve', V.serve(from, [fu, fw], power, jump), sideOf(u), key(myId()))
    } else strike('toss', V.toss(from, [fu, fw], power), sideOf(u), key(myId()))
  }
  // Every step of the ball: has a press met it, did it hit your hands at the net, or you?
  let near = Infinity
  function meet(was) {
    const { ball } = S,
      feet = me.pos.y - floor,
      at = mineAt(),
      d = Math.hypot(ball.u - at.u, ball.w - at.w),
      closing = d < near
    near = d
    if (!mayPlay() || clock < ownHit) return
    const mine = side()
    if (posed === 'block' && me.act === 'block') {
      const go = V.blocked(ball, was, { u: at.u - at.fu * 0.35, w: at.w - at.fw * 0.35, up: me.up })
      if (go) {
        ownHit = clock + 0.12
        press = null
        return strike('block', go, mine, key(myId()))
      }
    }
    if (sideOf(ball.u) !== mine) return
    if (press?.kind) {
      if (me.up > 0.12 && ball.y > 2.1 && ball.y - feet > 1.5 && press.kind !== 'spike') {
        press.kind = 'spike'
      }
      const { kind } = press,
        y = ball.y - feet,
        level = V.REACH[kind],
        lowest = kind === 'spike' ? 1.5 : kind === 'set' ? 1.45 : 0.12,
        reach = kind === 'spike' ? 1.25 : 1.05
      if (d < reach && y >= lowest && y <= level + 0.06 && (ball.vy <= 0 || !closing || d < 0.5)) {
        const lead = clock - press.at,
          held = press.down && lead > 0.25,
          last = S.rally.side === mine && S.rally.touches === 2 && S.rally.kind !== 'serve',
          real = kind === 'spike' && held ? 'tip' : kind,
          q = V.quality(lead, press.far + Math.max(0, d - 0.5), ball.speed, me.speed)
        press = null
        ownHit = clock + 0.35
        if (kind !== 'spike') strikePose(kind, 0.42)
        learnt(kind)
        const wild = [Math.random() * 2 - 1, Math.random() * 2 - 1],
          from = { u: mine ? Math.max(0.16, ball.u) : Math.min(-0.16, ball.u), y: ball.y, w: ball.w },
          go = V.play(real, from, [at.fu, at.fw], { q, held, last, pitch: me.pitch, wild })
        return strike(real, go, mine, key(myId()))
      }
      if (y > 0.3) return
    }
    // Nobody played it, and it came down on you.
    const u = at.u - at.fu * 0.35,
      w = at.w - at.fw * 0.35
    if (Math.hypot(ball.u - u, ball.w - w) < 0.27 && ball.y > feet + 0.1 && ball.y < feet + 1.75 && ball.speed > 2) {
      ownHit = clock + 0.4
      const { u, y, w, vu, vy, vw } = ball
      strike(
        'body',
        { u, y, w, vu: -vu * 0.25, vy: 1.6 + Math.abs(vy) * 0.2, vw: -vw * 0.25, spin: 0 },
        mine,
        key(myId()),
      )
    }
  }
  function you(dt) {
    if (poseFor > 0 && (poseFor -= dt) <= 0) {
      if (me.act === posed) me.act = ''
      posed = ''
    }
    if (press && !press.hold) {
      const gone =
        S.phase !== 'live' || S.ball.down || (!press.down && clock - press.at > 1.1) || clock - press.at > 2.2
      if (gone) press = null
      // The arm starts so that it comes through as the ball gets there.
      else if (press.kind === 'spike' && !press.swung) {
        const gap = S.ball.y - (me.pos.y - floor) - V.REACH.spike
        if (gap < 0.14 * Math.max(0.5, me.vy - S.ball.vy)) {
          press.swung = true
          me.act = posed = 'spike'
          poseFor = 0.56
        }
      }
    }
    if (wind && (wind.t -= dt) <= 0) launch()
    if (wind && !holding()) wind = null
    if (holding()) {
      body.userData.holding = wind ? 0 : 2
      const { u, w } = V.toCourt(me.pos.x, me.pos.z)
      if (Math.abs(u) > 15 || Math.abs(w) > 9 || !able()) {
        press = wind = null
        lay(clamp(u, -12, 12), clamp(w, -5.5, 5.5))
      }
    } else if (press?.hold) press = null
    // Going up at the net with the ball on their side puts your hands up.
    const at = V.toCourt(me.pos.x, me.pos.z),
      [fu] = faceOf(me.yaw),
      theirs = S.phase === 'live' && S.rally.side !== sideOf(at.u)
    if (me.up > 0.08 && able() && theirs && Math.abs(at.u) < V.BLOCK.near && fu * -sign(sideOf(at.u)) > 0.3 && !press)
      strikePose('block', 0.12)
  }

  /* ---------- Those the game moves ---------- */
  // From 0 to 1. Your own partner is steady, and the other side gets better as you pull ahead and eases off if you fall behind.
  const skill = b => {
    const sides = new Set(humans.map(h => h.side))
    if (sides.size !== 1) return 0.55
    if (sides.has(b.side)) return 0.7
    return clamp(0.42 + (S.score[1 - b.side] - S.score[b.side]) * 0.06, 0.2, 0.85)
  }
  const strikeBot = (b, name, seconds) => {
    b.act = name
    b.until = clock + seconds
  }
  function where(b) {
    const s = sign(b.side)
    if (!b.on) return { u: [-3.2, -1.7, 1.7, 3.2][b.slot - 1], w: 5.5 }
    if (S.phase === 'held' && S.who === b.slot) return { u: s * 8.6, w: 1.2 }
    const mate = folk.find(p => p !== b && p.side === b.side),
      half = mate ? (mate.bot ? (b.slot % 2 ? -1 : 1) : mate.w > 0 ? -1 : 1) : 0,
      base = { u: s * 4.9, w: half * 2 }
    if (S.phase !== 'live' || !plan) return base
    if (plan.side !== b.side) {
      // Their last touch: one of us goes up at the net.
      if (plan.n === 2 && plan.kind === 'spike' && plan.luck < skill(b) - 0.2 && (b.slot % 2 || !mate?.bot))
        return { u: s * 0.6, w: clamp(plan.w, -3.6, 3.6), block: true }
      return base
    }
    // Nobody moves the moment a ball is hit at them.
    if (plan.n === 0 && clock < plan.from + 0.3 - skill(b) * 0.15) return base
    if (plan.who === b) {
      if (plan.out && plan.n === 0 && S.rally.side !== b.side) return base // it is going out
      return { u: plan.u + s * (plan.kind === 'spike' ? 0.45 : 0.3), w: plan.w, go: true }
    }
    // Somebody else has it: get to the net for the set, or back for the hit.
    if (plan.n === 0) return { u: s * 1.9, w: clamp(plan.w * 0.3, -1.5, 1.5) }
    return { u: s * 2.9, w: half * 2 }
  }
  function moveBot(b, dt, seen) {
    const to = where(b),
      du = to.u - b.u,
      dw = to.w - b.w,
      d = Math.hypot(du, dw),
      hurry = to.go || to.block ? RUN : b.on ? 3.4 : 1.6,
      pace = d > 0.05 ? Math.min(hurry, d * 6) : 0
    b.speed += (pace - b.speed) * (1 - Math.exp(-dt * 9))
    if (d > 0.02) {
      const step = Math.min(d, b.speed * dt)
      b.u += (du / d) * step
      b.w += (dw / d) * step
    }
    // Up for a hit or a block, so that the top of the jump meets the ball.
    if (S.phase === 'live' && plan?.kind === 'spike' && b.up === 0 && b.leapt !== plan) {
      const left = plan.at - clock
      if ((to.go && left < 0.34 && d < 0.8) || (to.block && left < 0.2)) {
        b.vy = 4.3
        b.leapt = plan
        strikeBot(b, to.block ? 'block' : 'spike', to.block ? 0.7 : 0.75)
      }
    }
    if (b.vy || b.up > 0) {
      b.vy -= 12 * dt
      b.up = Math.max(0, b.up + b.vy * dt)
      if (!b.up) b.vy = 0
    }
    const eye = S.phase === 'idle' ? { u: 0, w: 0 } : S.ball,
      yaw = d > 1.2 && !b.on ? yawOf(du, dw) : yawOf(eye.u - b.u, eye.w - b.w)
    b.yaw += wrap(yaw - b.yaw) * (1 - Math.exp(-dt * 8))
    if (b.until < clock) b.act = ''
    // Getting ready for it.
    if (to.go && !b.act && plan.at - clock < 0.3 && plan.kind !== 'spike')
      strikeBot(b, plan.kind, plan.at - clock + 0.4)
    if (!seen) return
    b.body ??= scene.add(makePerson(b.look)).children.at(-1)
    const [x, z] = V.toWorld(b.u, b.w),
      ud = b.body.userData
    b.body.position.set(x, land.at(x, z) + b.up, z)
    b.body.rotation.y = b.yaw
    ud.up = b.up
    ud.holding = S.phase === 'held' && S.who === b.slot && !b.serving ? 2 : 0
    ud.pose(b.act)
    stroll(b.body, b.speed, dt, b.body.position.distanceToSquared(me.pos))
  }
  // Only on the computer that looks after the ball.
  function botPlays() {
    if (S.phase === 'held' && S.who) {
      const b = bots[S.who - 1]
      if (!b.on) return nextServe()
      if (!b.serving && clock - S.since > 1.6 && Math.hypot(b.u - sign(b.side) * 8.6, b.w - 1.2) < 0.4) {
        b.serving = clock + 0.36
        strikeBot(b, 'serve', 0.8)
      }
      if (b.serving && clock >= b.serving) {
        b.serving = 0
        const s = sign(b.side),
          from = { u: b.u - s * 0.35, y: ground(b.u, b.w) + 2.35, w: b.w },
          aim = (Math.random() * 2 - 1) * 2.6,
          power = 0.52 + (Math.random() - 0.5) * 0.22
        strike('serve', V.serve(from, towards(from, aim, V.serveDeep(power)), power), b.side, b.id, b.slot)
      }
      return
    }
    const b = plan?.who
    if (S.phase !== 'live' || !b?.bot || clock < plan.at) return
    const p = plan,
      { ball } = S
    plan = null
    if ((p.out && p.n === 0 && S.rally.side !== b.side) || Math.hypot(ball.u - b.u, ball.w - b.w) > (p.n ? 1.25 : 0.95))
      return
    const good = skill(b),
      s = sign(b.side),
      from = { u: s * Math.max(0.16, ball.u * s), y: ball.y, w: ball.w },
      wild = [Math.random() * 2 - 1, Math.random() * 2 - 1],
      quick = ball.speed
    if (Math.random() < 0.03 + clamp((quick - 9) / 9) * (0.85 - 0.5 * good)) {
      // Off the arms and away.
      const go = V.loft(from, { u: from.u + s * (wild[0] * 4 + 1.5), w: from.w + wild[1] * 6 }, from.y + 0.7)
      return strike('body', go, b.side, b.id, b.slot)
    }
    let kind = p.kind,
      deep = 5
    if (kind === 'spike' && Math.random() > 0.25 + good * 0.75) kind = 'tip'
    if (kind === 'tip') deep = 2.6
    const last = p.n === 2,
      foes = folk.filter(f => f.side !== b.side),
      off = foes.reduce((a, f) => a + f.w, 0) / (foes.length || 1),
      mate = folk.find(f => f !== b && f.side === b.side)
    let face = towards(from, last ? (off > 0 ? -1 : 1) * (0.6 + Math.random() * 2.4) : 0, deep)
    if (!last) {
      // To the net, on the side of whoever is next.
      const to = clamp((mate?.w ?? 0) * (p.n ? 0.9 : 0.35), -2.8, 2.8)
      face = [-s * 3, to - from.w]
    }
    const q = last ? 0.2 + good * 0.5 : 0.72 + good * 0.25
    strike(kind, V.play(kind, from, face, { q, last, pitch: -0.15, wild }), b.side, b.id, b.slot)
    if (kind !== 'spike' && kind !== 'tip') strikeBot(b, kind, 0.4)
  }
  const towards = (from, w, deep) => [-sign(sideOf(from.u)), (w - from.w) / (deep + Math.abs(from.u))]

  /* ---------- The ball ---------- */
  let owed = 0,
    netHit = 0
  function flyOn(dt) {
    const { ball } = S,
      live = S.phase === 'live',
      was = { u: 0 },
      heard = what => {
        const loud = clamp(1 - Math.hypot(me.pos.x - COURT.x, me.pos.z - COURT.z) / 45)
        if (what === 'net' || what === 'tape') {
          if (clock - netHit > 0.15) court?.net.push(ball.w, ball.y, (was.u < 0 ? 1 : -1) * Math.max(3, ball.knock))
          if (clock - netHit > 0.15 && loud) whoosh(0.09, 700, 0.06 * loud)
          netHit = clock
          if (S.rally.side === sideOf(was.u)) S.rally.netted = what === 'net' || S.rally.netted
        }
        if (what === 'pole' && loud) note(300, 280, 0.2, { type: 'triangle', loud: 0.06 * loud })
        if (what === 'ground') {
          if (loud && ball.knock > 1) note(130, 65, 0.1, { loud: Math.min(0.12, ball.knock * 0.012) * loud })
          if (S.phase === 'live' && !S.down) S.down = { ...V.landed(S.rally, ball.u, ball.w), at: clock }
        }
        if (what === 'under' && S.phase === 'live' && !S.down) S.down = { to: 1 - S.rally.side, why: 4, at: clock }
        ball.knock = 0
        if (what !== 'ground' && S.phase === 'live' && !S.down) think()
      }
    owed = Math.min(owed + dt, 0.25)
    near = Infinity
    while (owed >= V.STEP) {
      owed -= V.STEP
      was.u = ball.u
      ball.step(heard, ground)
      if (!live || S.phase !== 'live' || S.down) continue
      if (here() && able()) meet(was)
      if (S.phase === 'live' && boss())
        for (const b of bots)
          if (b.on && b.up > 0.12 && b.act === 'block') {
            const go = V.blocked(ball, was, b)
            if (go) {
              strike('block', go, b.side, b.id, b.slot)
              break
            }
          }
    }
  }
  const palm = new THREE.Vector3(),
    out = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    axis = new THREE.Vector3(),
    spun = new THREE.Quaternion()
  function carried() {
    const b = S.who ? bots[S.who - 1].body : S.by === myId() ? body : bodyOf(S.by)
    if (!b?.userData.bones) return
    const hand = b.userData.bones.handR
    if (!S.who && b !== body) b.userData.holding = 2
    hand.updateWorldMatrix(true, false)
    hand.getWorldQuaternion(turn)
    hand.getWorldPosition(palm)
    palm.addScaledVector(out.set(-1, 0, 0).applyQuaternion(turn), 0.115)
    palm.addScaledVector(out.set(0, -1, 0).applyQuaternion(turn), 0.08)
    const { u, w } = V.toCourt(palm.x, palm.z)
    let y = palm.y - floor,
      at = { u, w }
    const tossed = b === body ? wind && 1 - wind.t / wind.all : S.who && bots[S.who - 1].serving
    if (tossed) {
      // Up off the hand to where it is hit.
      const k = b === body ? tossed : clamp(1 - (bots[S.who - 1].serving - clock) / 0.36),
        m = b === body ? mineAt() : { u: bots[S.who - 1].u - sign(bots[S.who - 1].side) * 0.35, w: bots[S.who - 1].w }
      at = m
      y = b.position.y - floor + lerp(1.35, 2.35, k) + Math.sin(k * Math.PI) * 0.35
    }
    S.ball.put({ ...at, y, vu: 0, vy: 0, vw: 0, spin: 0 })
  }
  function bodyOf(n) {
    for (const [id, p] of others.people) if (id % 10000 === n) return p.body
    return null
  }
  function drawBall(dt) {
    const { ball } = S,
      [x, z] = V.toWorld(ball.u, ball.w),
      mesh = court.ball
    mesh.position.set(x, floor + ball.y, z)
    const v = Math.hypot(ball.vu, ball.vw)
    if (v < 0.05) return
    // Rolling on the ground, or turning over itself in the air: a lot after a hit, hardly at all after a set.
    const rate = ball.down ? v / R : ball.spin ? 26 * ball.spin : S.kind === 'set' ? 1.2 : 4
    axis.set(ball.vu * cos - ball.vw * sin, 0, -(ball.vu * sin + ball.vw * cos)).normalize()
    mesh.quaternion.premultiply(spun.setFromAxisAngle(axis, rate * dt))
  }

  /* ---------- The view ---------- */
  // From behind you while you play, or you could not see a ball over your head. V still changes it.
  let before = null, // the view you had before
    wide = 0,
    lift = 0
  const gaze = new THREE.Vector3(),
    eye = new THREE.Vector3()
  function view(playing) {
    if (playing === (before !== null)) return
    if (playing) {
      before = me.third
      me.third = true
    } else {
      me.third = before
      before = null
    }
  }
  // Further back and higher than the usual one, and it looks up by itself just enough to keep the ball in the picture.
  function watch(dt) {
    wide = before !== null && me.third && !game.ride?.kind ? Math.min(1, wide + (game.calm ? 1 : dt * 2.5)) : 0
    if (!wide) return void (lift = 0)
    const back = 5.4,
      pitch = clamp(me.pitch * 0.6, -0.5, 0.3)
    gaze.set(0, 0, 1).applyEuler(camera.rotation.set(0, me.yaw, 0, 'YXZ'))
    const hit = walls.look(me.pos.x, me.pos.z, gaze.x, gaze.z, back, state.year),
      far = Math.min(back, hit ? Math.max(1, hit.t - 0.3) : back)
    eye.set(me.pos.x + gaze.x * far + Math.cos(me.yaw) * 0.6, 0, me.pos.z + gaze.z * far - Math.sin(me.yaw) * 0.6)
    eye.y = Math.max(land.at(eye.x, eye.z) + 0.4, me.pos.y - me.up * 0.6 + 2.35 - pitch * 2.2)
    let want = 0
    if (S.phase === 'live' && court) {
      const b = court.ball.position,
        ahead = -(b.x - eye.x) * gaze.x - (b.z - eye.z) * gaze.z
      if (ahead > 1) {
        const half = (camera.fov * Math.PI) / 360
        want = clamp(Math.atan2(b.y - eye.y, ahead) - pitch - half * 0.6, 0, 0.7)
      }
    }
    lift += (want - lift) * (1 - Math.exp(-dt * 6))
    camera.position.lerp(eye, wide * wide * (3 - 2 * wide))
    camera.rotation.set(lerp(me.pitch, pitch + lift, wide), me.yaw, 0, 'YXZ')
  }

  /* ---------- On screen ---------- */
  const score = el('div'),
    line = el('div'),
    chip = el('div', { className: 'volley', hidden: true }, score, line),
    fill = el('i'),
    meter = el('div', { className: 'power shot', hidden: true }, fill)
  $('hud').append(chip, meter)
  const known = store.get('rewind-volley', {}) // how often you have done each, so the hints stop
  function learnt(what) {
    known[what] = (known[what] ?? 0) + 1
    if (known[what] <= 3) store.set('rewind-volley', known)
  }
  const hint = (what, text) => ((known[what] ?? 0) < 3 ? text : '')
  const tap = phone ? 'tap Hit' : 'click'
  function words() {
    if (said.until > clock) return said.text
    const { u, w } = V.toCourt(me.pos.x, me.pos.z)
    if (holding()) {
      if (Math.abs(u) > COURT.long - 0.1 && Math.abs(w) < COURT.wide + 1.2)
        return hint('serve', `Hold ${phone ? 'Hit' : 'the mouse button'}, and let go in the white marks to serve`)
      return hint('serve', `Serve from behind the back line, or ${tap} to toss it up`)
    }
    if (S.phase !== 'live' || !plan?.who?.me) return ''
    if (plan.kind === 'spike') return hint('spike', `Jump, then ${tap} to hit it`)
    if (plan.kind === 'set') return hint('set', `${tap[0].toUpperCase() + tap.slice(1)} while it is overhead to set`)
    return hint('bump', `Get to the ring, and ${tap} as it turns gold to pass`)
  }
  let shownText = '',
    shownLine = ''
  function hud() {
    const show = here() && S.phase !== 'idle' && !game.busy()
    if (chip.hidden === show) chip.hidden = !show
    if (show) {
      const s = side(),
        a = String(S.score[s]),
        b = String(S.score[1 - s]),
        text = `${a} ${b}`
      if (text !== shownText) {
        shownText = text
        score.replaceChildren('You', el('strong', { textContent: a }), '–', el('strong', { textContent: b }), 'Them')
      }
      const now = words()
      if (now !== shownLine) line.textContent = shownLine = now
    }
    const charging = !!press?.hold
    if (meter.hidden === charging) meter.hidden = !charging
    if (charging) fill.style.transform = `scaleX(${clamp((clock - press.at) / FULL).toFixed(3)})`
    if (pad) {
      const on = here() && S.phase !== 'idle' && !game.hands?.item
      if (pad.hidden === on) pad.hidden = !on
    }
  }
  function marker() {
    const { ring } = court,
      mine = side()
    if (!here() || S.phase !== 'live' || S.down || !plan || plan.side !== mine || plan.at < clock) return ring.hide()
    const left = plan.at - clock,
      yours = mayPlay(),
      soon = plan.kind === 'spike' ? 0.5 : 0.34,
      [x, z] = V.toWorld(plan.u, plan.w)
    ring.show(x, land.at(x, z), z, left, yours && plan.who?.me, yours && left < soon)
  }
  let pad = null
  if (phone) {
    const hit = game.button('Hit', () => {}),
      jump = game.button('Jump', () => {})
    hit.dataset.act = 'hit'
    pad = el('div', { className: 'volley-pad', hidden: true }, jump, hit)
    $('hud').append(pad)
    hit.addEventListener('pointerdown', e => {
      hit.setPointerCapture(e.pointerId)
      down()
    })
    for (const type of ['pointerup', 'pointercancel']) hit.addEventListener(type, up)
    jump.addEventListener('pointerdown', () => {
      if (!me.up) me.vy = 4.3 * (game.cheat.jump ?? 1)
    })
    for (const b of [hit, jump]) b.addEventListener('contextmenu', e => e.preventDefault())
  }
  document.addEventListener('pointerdown', e => {
    if (e.button === 0 && e.pointerType === 'mouse' && document.pointerLockElement === canvas) down()
  })
  document.addEventListener('pointerup', e => e.pointerType === 'mouse' && up())
  addEventListener('blur', () => {
    press = null
  })
  function rules() {
    const press1 = phone ? 'Tap Hit' : 'Click',
      hold = phone ? 'Hold Hit' : 'Hold the button',
      leap = phone ? 'Tap Jump' : `Press ${game.keyName('Space')}`,
      rows = [
        ['Pass', `${press1} as the ball drops to your waist`],
        ['Set', `${press1} while the ball is over your head`],
        ['Hit', `${leap}, then ${tap}. Look down to hit it shorter`],
        ['Block', `${leap} at the net, facing it, as they hit`],
        ['Serve', `Behind the back line, hold and let go in the white marks. Let go in the air for a jump serve`],
        ['Over', `${hold} through a pass or set to send it over the net, or through a hit to tip it`],
        ['Aim', 'Look where you want it to go'],
      ]
    game.card(
      'Volleyball',
      el('p', {
        textContent: `The ring on the grass is where the ball will be, and it turns gold when it is time. Three touches a side, and nobody twice in a row. First to ${V.BEST}, by two.`,
      }),
      el(
        'dl',
        { className: 'volley-how' },
        ...rows.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })]),
      ),
    )
  }
  game.hotkeys?.push([KEYS.find(k => k[0] === 'KeyE')[1], 'Click', 'At the volleyball net: pass, set, hit or serve'])
  // For checking, and for anything that wants to know how the game is going.
  game.volley = {
    ...{ S, bots, down, up },
    get plan() {
      return plan
    },
    get clock() {
      return clock
    },
  }

  // Someone new hears where the ball is, once their game is ready to listen.
  others.ears.push(m => {
    if (m.t === 'who' && S.phase !== 'idle' && S.owner === myId()) S.asked = clock + 1.2
  })
  return {
    key(code) {
      if (code !== 'KeyQ' || !holding()) return false
      const { u, w } = mineAt(0.5)
      press = wind = null
      lay(u, w)
      return true
    },
    offer() {
      if (!court || game.hands?.item || holding()) return null
      const { u, w } = V.toCourt(me.pos.x, me.pos.z),
        d = Math.hypot(S.ball.u - u, S.ball.w - w),
        free = S.phase === 'idle' || (S.phase === 'dead' && !S.counts)
      if (free && d < 1.9 && able())
        return {
          text: 'Pick up the volleyball',
          d,
          act() {
            S.score = clock - S.since > 90 ? [0, 0] : S.score
            S.rally = { ...V.rally(), side: side() }
            change({ phase: 'held', kind: '', first: side() })
            note(300, 520, 0.09, { loud: 0.03 })
          },
        }
      const pole = Math.hypot(u, Math.abs(w) - NET.pole)
      return pole < 1.7 && S.phase !== 'live' ? { text: 'How to play volleyball', d: pole, act: rules } : null
    },
    hear(id, m) {
      if (m.k !== 'volley') return
      const n = V.unpack(m.n)
      if (!n || (S.seq && !V.newer(n.seq, id % 10000, S.seq, S.owner))) return
      const from = id % 10000,
        who = n.who ? `b${n.who}` : key(from),
        { ball, touches, side, ...rest } = n
      if (S.phase === 'held') for (const p of others.people.values()) p.body.userData.holding = 0
      Object.assign(S, rest, { owner: from, since: clock })
      S.ball.put(ball)
      const netted = false
      S.rally = { side, touches, last: ['toss', 'block'].includes(n.kind) ? null : who, kind: n.kind, netted }
      if (press && !press.hold) press = null
      changed()
      if (n.phase === 'live') {
        felt(n.kind)
        const b = bots[n.who - 1]
        if (b && n.kind !== 'body') strikeBot(b, n.kind === 'tip' ? 'spike' : n.kind, 0.45)
        if (b) b.serving = 0
      }
      if (n.phase === 'dead') call()
    },
    camera: watch,
    move(dt) {
      // A press carries you the last step to the ball.
      if (!press?.spot || !here()) return
      const f = press.spot,
        at = mineAt(0.3),
        du = f.u - at.u,
        dw = f.w - at.w,
        d = Math.hypot(du, dw),
        left = press.at + f.t - clock
      if (d < 0.08 || d + press.far > STRETCH || left < 0 || sideOf(f.u) !== side()) return
      const step = Math.min(d, 5 * dt)
      press.far += step
      const [x0, z0] = V.toWorld(0, 0),
        [x1, z1] = V.toWorld((du / d) * step, (dw / d) * step)
      walls.step(me.pos, x1 - x0, z1 - z0, 0.38, buildings, state.year)
    },
    update(dt) {
      clock += dt
      // The meter waits while you are in the air: fill it, then jump and let go.
      if (press?.hold && me.up > 0.05) press.at += dt
      const far = Math.hypot(me.pos.x - COURT.x, me.pos.z - COURT.z)
      if (far < SEE && !court) scene.add((court = drawCourt(land, floor)).group)
      if (!court) return
      court.group.visible = far < SEE
      if (far > SEE) return view(false)
      gather()
      you(dt)
      if (S.asked && clock > S.asked) {
        S.asked = 0
        share()
      }
      if (S.phase === 'held') carried()
      else flyOn(dt)
      if (here() && S.phase !== 'idle' && boss()) {
        if (S.phase === 'live' && S.down && clock - S.down.at > 0.35) point(S.down.to, S.down.why)
        else if (S.phase === 'dead' && clock - S.since > (V.won(S.score) ? 4 : 1.9)) nextServe()
        else if (S.phase === 'held' && !S.who && S.by !== myId() && !humans.some(h => h.n === S.by)) lay()
        // They have wandered off with it in their hands, and others are waiting.
        else if (S.phase === 'held' && !S.who && humans.length > 1 && !press && clock - S.since > 40) lay()
        else botPlays()
      }
      // Everyone has gone.
      if (humans.length || S.phase === 'idle') S.empty = clock
      else if (clock - S.empty > 6) {
        S.phase = 'idle'
        S.score = [0, 0]
        S.ball.put({ u: START.u, y: ground(START.u, START.w) + R, w: START.w, vu: 0, vy: 0, vw: 0, spin: 0 })
      }
      const playing = here() && S.phase !== 'idle'
      view(playing)
      // Nobody walks through the game, not even where somebody walked before.
      if (playing) for (const g of others.ghosts ?? []) if (inReach(spotOf(g.body.position))) g.body.visible = false
      for (const b of bots) {
        if (b.body) b.body.visible = far < AWAKE + 20
        moveBot(b, dt, far < AWAKE)
      }
      court.net.update(dt)
      drawBall(dt)
      marker()
      hud()
    },
    fresh() {
      view(false)
      press = wind = plan = null
      body.userData.holding = game.hands?.item ? body.userData.holding : 0
      reset()
    },
  }
}
