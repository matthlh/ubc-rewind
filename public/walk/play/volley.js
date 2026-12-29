// Volleyball on Main Mall, just south of the engineers' E. Six a side as indoors, or two as on the beach: whoever is there, and
// as many players the game moves as you want. The rules, the flight and what a touch does are in volley-logic.js, who stands and goes where is
// in volley-team.js, and the court is drawn in volley-court.js.
//
// One message, 'volley', carries the whole state each time somebody touches the ball. Whoever touched it last looks after
// it until the next touch: they say what the players without a person do, and when a point is over. Everyone works out the
// flight for themselves. A second one, 'court', says which spot on the team you have and the set you call. A third,
// 'teams', says which game it is and how many play on each side, when somebody changes that. A fourth, 'turns', comes after
// 'volley' and says whose turn it is to serve.
import * as THREE from 'three'
import { keyCap, KEYS } from '../screen/bindings.js'
import { jumpUp } from '../screen/controls.js'
import { clamp, lerp, wrap } from '../engine/maths.js'
import { style } from '../people/limbs-shape.js'
import { makePerson, stroll } from '../people/people.js'
import { note, whoosh } from '../engine/sounds.js'
import { drawCourt } from './volley-court.js'
import * as V from './volley-logic.js'
import * as T from './volley-team.js'

const { Ball, COURT, fall, NET, RADIUS, sideOf, sign } = V
const SEE = 170, // metres. The court is drawn from this far
  AWAKE = 60, // and the players without a person from this far
  SEAT = 0.48, // metres, how high the benches are
  TURN = 20, // seconds somebody has to serve before the ball goes to the next one
  STRETCH = { easy: 2.1, sharp: 1.1 }, // metres from the ball a press still carries you to it
  CALLS = ['Digit1', 'Digit2', 'Digit3', 'Digit4'], // the keys for who you set, in Advanced: left, middle, right and the pipe
  TEAMS = 'KeyP', // the key for your position, the game and the teams
  // The two teams, in plain shirts so that you can tell them apart.
  SHIRTS = [0x2c5a94, 0xe3dccb],
  kit = (look, side) => {
    const s = style(look)
    return {
      ...{ ...s, top: 'tee', bottom: 'shorts', hat: '', bag: false },
      colors: { ...s.colors, top: SHIRTS[side], trim: SHIRTS[side], legs: 0x23282e, shin: s.colors.skin },
    }
  },
  LOOKS = [2412, 51237, 8841, 73310, 1207, 60443, 33815, 4096, 91022, 15573, 27644, 70981].map((n, i) =>
    kit(n, i < T.SIX ? 0 : 1),
  )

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
  for (const { u, w } of T.BENCHES) {
    const [x, z] = V.toWorld(u, w)
    for (const d of [-0.7, 0, 0.7]) walls.block(...V.toWorld(u + d, w), 0.26, land.at(x, z) + SEAT)
    walls.tops.add({ x, z, turn: COURT.turn + Math.PI / 2, wide: 1, long: 0.26, high: SEAT })
  }

  // How often you have done each thing, so the hints stop. spots: your position in each game. sharp: you play Advanced.
  const known = store.get('rewind-volley', {}),
    save = () => store.set('rewind-volley', known)
  let clock = 0,
    court = null
  const START = {
      get u() {
        return -COURT.long - 0.7
      },
      w: 0.7,
    }, // where the ball lies: behind the back line on the side of the E
    NEW = { score: [0, 0], turns: [-1, -1] }, // a game nobody has served in. Neither list is ever changed in place
    match = {}
  function reset() {
    Object.assign(match, {
      ...{ ball: new Ball(START.u, RADIUS, START.w), phase: 'idle', kind: '', who: 0, by: 0, owner: 0, seq: 0 },
      ...{ rally: V.rally(), first: 0, counts: false, why: 0, since: 0, fell: 0, asked: 0, down: null },
      ...NEW,
    })
    match.ball.down = true
  }
  reset()

  /* ---------- Everyone at the court ---------- */
  const spotOf = p => ({ ...V.toCourt(p.x, p.z), up: 0 })
  let folk = [], // people and bots who are playing: { id, side, u, w, up, bot }
    humans = []
  const bots = T.makeBots(LOOKS),
    places = new Map(), // what the others say about themselves
    joined = new Set() // which of the others play. Whoever is only watching is not in it
  let playing = false // whether you do
  let role = null, // your spot on the team, as an index into ROLES
    call = 0, // the set you call, an index into SETS. 0 in Beginner
    teams = { game: 0, sizes: [6, 6], n: 0, by: 0 }, // n: 0 until somebody changes it, and by: who did
    mode = 0, // the game the court is drawn for
    settled = false
  function gather() {
    humans = []
    const mine = V.toCourt(me.pos.x, me.pos.z)
    playing = state.started && T.plays(mine, playing)
    if (playing) {
      if (role === null) {
        role = known.spots?.[mode] ?? (mode ? 0 : 1)
        callFor()
        tellTeams()
      }
      humans.push({ id: key(myId()), n: myId(), me: true, side: sideOf(mine.u), ...mine, up: me.up, role, call })
    } else role = null
    for (const [id, p] of others.people) {
      if (!p.to) continue
      const at = V.toCourt(p.body.position.x, p.body.position.z),
        n = id % 10000
      if (!T.plays(at, joined.has(n))) joined.delete(n)
      else {
        joined.add(n)
        humans.push({ id: key(n), n, side: sideOf(at.u), ...at, up: p.body.userData.up ?? 0, ...places.get(n) })
      }
    }
    const busy = humans.length > 0 && match.phase !== 'idle'
    folk = T.lineup(humans, bots, busy, teams.sizes)
    // Walking up to them sends nobody away. They make room for you once a game starts.
    if (!busy) T.lineup([], bots, false, teams.sizes)
    T.relax(bots, busy)
    // The first time you see them they are there already.
    if (!settled) for (const b of bots) Object.assign(b, T.stand(b, match), { gone: !b.rest })
    settled = true
  }
  const myself = () => folk.find(p => p.me)
  const tellPlace = to => role !== null && game.tell('court', V.packPlace(role, call), to)
  // Your position, which you pick on the card and keep. Whoever the game moves takes one that is left.
  function pick(n) {
    if (playing) role = n
    known.spots = Object.assign([1, 0], known.spots, { [mode]: n })
    save()
    callFor()
    showTeams()
  }
  // To start with, a hitter wants the set of their own spot.
  function callFor() {
    call = known.sharp ? V.setFor(T.ROLES[role]?.zone) : 0
    tellPlace()
  }
  function setSharp(sharp) {
    known.sharp = sharp
    save()
    if (role !== null) callFor()
    showTeams()
  }
  function callSet(key) {
    const next = V.nextSet(call, key)
    if (mode && V.SETS[next].zone === 'pipe') return
    call = next
    tellPlace()
  }
  /* ---------- Which game, and how many ---------- */
  const tellTeams = to => teams.n && game.tell('teams', V.packTeams(teams), to),
    peopleOn = s => humans.filter(h => h.side === s).length
  // What somebody chose, you or a friend.
  function setTeams(next) {
    teams = next
    if (next.game !== mode) {
      mode = next.game
      T.playGame(mode)
      court?.lay()
      // A new game starts from nothing, with the ball behind the line.
      press = wind = plan = null
      for (const b of bots) b.serving = 0
      role = null
      const { seq } = match
      reset()
      match.seq = seq
      match.since = clock
    }
    showTeams()
  }
  function chooseTeams(what) {
    setTeams({ ...teams, ...what, n: (teams.n % 9999) + 1, by: myId() })
    tellTeams()
  }
  const chooseGame = n => n !== teams.game && chooseTeams({ game: n, sizes: [V.GAMES[n].team, V.GAMES[n].team] })
  function moreBots(s, by) {
    chooseTeams({ sizes: V.resize(teams.sizes, s, by, peopleOn(s), V.GAMES[teams.game].team) })
  }
  const here = () => humans.some(h => h.me)
  // Who says what the bots do and when a point is over.
  const boss = () =>
    V.looksAfter(
      match,
      humans.map(h => h.n),
      myId(),
      clock,
    )

  /* ---------- Telling the others ---------- */
  const share = to =>
      game.tell('volley', V.pack({ ...match, side: match.rally.side, touches: Math.min(4, match.rally.touches) }), to),
    tellTurns = () => game.tell('turns', match.turns)
  function change(what) {
    Object.assign(match, { why: 0, who: 0, by: myId() }, what, {
      owner: myId(),
      seq: (match.seq + 1) % 10000,
      since: clock,
    })
    share()
    if (what.turns) tellTurns()
    changed()
  }
  let plan = null
  // Something new happened to the ball: work out again who goes for it.
  function changed() {
    match.fell = 0
    match.down = null
    plan = null
    if (match.phase === 'live') think()
  }
  const think = () => (plan = T.think(match, folk, clock, skill))

  /* ---------- Touching it ---------- */
  function strike(kind, go, side, id, who = 0) {
    const { why, ...rally } = V.touched(match.rally, side, id, kind)
    if (alone(side) && kind !== 'lift') rally.last = null
    match.ball.put(go)
    if (kind === 'serve') match.counts = true
    else if (match.phase === 'held') match.counts = false
    match.rally = rally
    // It is the serve of the side it came from, also when the ball was carried there.
    const serve = kind === 'serve' && { first: side, turns: turnsWith(folk.find(p => p.id === id)) }
    change({ phase: 'live', kind, who, ...serve })
    felt(kind)
    if (why) point(1 - side, why)
  }
  // With nobody to pass to, you may play it again yourself.
  const alone = side => folk.filter(p => p.side === side).length < 2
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
    if (match.counts) match.score = match.score.map((n, i) => n + (i === to ? 1 : 0))
    // They win the serve back: it goes on to the next one on their team.
    const back = match.counts && to !== match.first && { turns: turnsWith(T.server(folk, to, match.turns[to], true)) }
    change({ phase: 'dead', first: match.counts ? to : match.first, why, kind: '', ...back })
    announce()
  }
  function announce() {
    const mine = side()
    if (mode && match.counts && here()) learnt('guard')
    said = { text: match.counts || match.why > 1 ? (V.WHY[match.why] ?? '') : '', until: clock + 1.9 }
    if (!match.counts || !here()) return
    const won = match.first === mine
    note(won ? 523 : 330, won ? 523 : 330, 0.12, { type: 'triangle', loud: 0.05 })
    note(won ? 784 : 262, won ? 784 : 262, 0.2, { type: 'triangle', loud: 0.05, wait: 0.12 })
  }
  // Whose turn it is to serve on each side, once it is p's.
  const turnsWith = p => match.turns.map((t, i) => (i === p?.side ? p.role : t))
  function nextServe() {
    if (V.won(match.score)) match.score = [0, 0]
    // A side with nobody on it does not serve.
    if (!folk.some(p => p.side === match.first)) match.first = 1 - match.first
    const side = match.first
    match.rally = { ...V.rally(), side }
    give(T.server(folk, side, match.turns[side]))
  }
  const give = p =>
    change({ phase: 'held', kind: '', turns: turnsWith(p), ...(p?.bot ? { who: p.slot } : p && { by: p.n }) })
  // Whoever has the ball does not serve. Everyone at the court works out the same next one.
  function passOn() {
    const { side } = match.rally,
      had = folk.find(p => p.id === key(match.by)),
      next = T.server(folk, side, had?.role ?? match.turns[side], true)
    next && next !== had ? give(next) : lay()
  }
  function lay(u = START.u, w = START.w) {
    match.ball.put({ u, y: ground(u, w) + RADIUS, w, vu: 0, vy: 0, vw: 0, spin: 0 })
    match.rally = V.rally()
    change({ phase: 'idle', kind: '' })
  }

  /* ---------- You ---------- */
  const holding = () => match.phase === 'held' && !match.who && match.by === myId() && state.started,
    side = () => sideOf(V.toCourt(me.pos.x, me.pos.z).u),
    able = () => state.started && !body.userData.limp && !game.ride?.kind && !game.hands?.item && !game.cairn?.up
  let press = null, // { at, down, kind, far, dump }. dump: it was the right button
    wind = null, // { kind, t, all }: a serve or a toss on its way up from your hand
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
  const mayPlay = () => match.phase === 'live' && V.mayTouch(match.rally, side(), key(myId())),
    // You tossed it up to serve, and it is yours to hit.
    lifted = () => match.phase === 'live' && match.rally.kind === 'lift' && !match.who && match.by === myId(),
    // The second touch, with somebody to set to. In the air it is a jump set, or a dump that drops just over the net.
    second = () => match.rally.side === side() && match.rally.touches === 1 && !alone(side())
  // dump: the right button, which is only for that.
  function down(dump = false) {
    if (press?.down || wind || !able() || (dump && !second())) return
    if (holding()) return void (press = { at: clock, down: true, hold: true })
    if (!here() || !mayPlay() || match.ball.down) return
    if (lifted() || dump) return void (press = { at: clock, down: true, kind: 'spike', far: 0, dump })
    const { rally, ball } = match,
      first = rally.side !== side() || rally.kind === 'serve',
      kind = V.choose(ball, me.up, first, second())
    press = { at: clock, down: true, kind, far: 0 }
    const f = kind === 'spike' ? null : fall(ball, V.REACH[kind] + (kind === 'set' ? me.up : 0))
    // Much too early, and nothing is near: only the arms move.
    if (kind !== 'spike' && (f ? f.t : 0) > 1.05) return void (press = null)
    if (f) press.spot = f
    if (kind !== 'spike') strikePose(kind, 1.2)
  }
  function up() {
    if (!press) return
    press.down = false
    if (!press.hold) return
    press = null
    if (holding()) send(behind() ? 'serve' : 'toss')
  }
  // Are you where you may serve from?
  function behind() {
    const { u, w } = V.toCourt(me.pos.x, me.pos.z)
    return Math.abs(u) > COURT.long - 0.1 && Math.abs(w) < COURT.wide + 1.2
  }
  function send(kind) {
    const all = { serve: 0.36, lift: 0.2, toss: 0.12 }[kind]
    wind = { kind, t: all, all }
    strikePose(kind === 'serve' ? 'serve' : 'set', kind === 'serve' ? 0.8 : 0.4)
  }
  // Where you would meet the ball: a little in front of you.
  function mineAt(ahead = 0.35) {
    const at = V.toCourt(me.pos.x, me.pos.z),
      [fu, fw] = faceOf(me.yaw)
    return { u: at.u + fu * ahead, w: at.w + fw * ahead, fu, fw }
  }
  function launch() {
    const { kind } = wind,
      { u, w, fu, fw } = mineAt(),
      from = { u, y: me.pos.y - floor + (kind === 'serve' ? 2.35 : 1.7), w },
      go = { serve: V.easyServe, lift: V.lift, toss: V.toss }[kind](from, [fu, fw])
    wind = null
    if (!holding()) return
    if (kind === 'serve') learnt('serve')
    strike(kind, go, sideOf(u), key(myId()))
  }
  // Every step of the ball: has a press met it, did it hit your hands at the net, or you?
  let near = Infinity
  function meet(was) {
    const { ball } = match,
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
    if (lifted()) return serveIt(at, d, ball.y - feet)
    const two = second(),
      jumped = two && me.up > V.LEAP
    // Pressed before you jumped, or before somebody else touched it.
    if (press?.kind && !press.dump && V.above(ball, me.up)) press.kind = V.choose(ball, me.up, false, two)
    if (press?.kind && (!press.dump || jumped)) {
      const { kind } = press,
        y = ball.y - feet,
        level = V.REACH[kind],
        lowest = kind === 'spike' ? 1.5 : kind === 'set' ? 1.45 : 0.12,
        reach = kind === 'spike' ? 1.25 : 1.05
      if (d < reach && y >= lowest && y <= level + 0.06 && (ball.vy <= 0 || !closing || d < 0.5)) {
        const lead = clock - press.at,
          // In the air a click and holding it do different things, and at first they look the same: so while there is time it waits.
          unsure = jumped && press.down && !press.dump && lead < 0.25
        if (unsure && y > 1.8) return
        const held = press.down && lead > (unsure ? 0.13 : 0.25),
          last = match.rally.side === mine && match.rally.touches === 2 && match.rally.kind !== 'serve',
          dump = press.dump || (jumped && held),
          real = dump || (kind === 'spike' && held) ? 'tip' : kind,
          q = V.quality(lead, press.far + Math.max(0, d - 0.5), ball.speed, me.speed, known.sharp),
          off = V.timing(lead, known.sharp)
        if (off && !held) said = { text: off, until: clock + 0.8 }
        press = null
        ownHit = clock + 0.35
        if (kind !== 'spike') strikePose(dump ? 'spike' : kind, 0.42)
        if (two && (known.set >= 3 || jumped)) learnt('air')
        if (!dump) learnt(kind)
        const wild = [Math.random() * 2 - 1, Math.random() * 2 - 1],
          from = { u: mine ? Math.max(0.16, ball.u) : Math.min(-0.16, ball.u), y: ball.y, w: ball.w },
          { rally } = match,
          n = rally.side === mine && !['serve', 'block'].includes(rally.kind) ? rally.touches : 0,
          who = myself(),
          mark = plan?.n === 1 && plan.who?.me ? plan.give : null,
          // Who it goes to is who you called, or in Beginner whoever the game picks. Never where you look.
          give =
            n === 1 && who ? (mark ?? T.given({ side: mine, who, kind, u: ball.u, w: ball.w }, folk, match.seq)) : null,
          // A friend who is there gets it where they are.
          mate = give && !give.to.bot ? folk.find(p => p.id === give.to.id) : undefined,
          { zone, tempo, gap } = give ?? {},
          o = { q, held, last, dump, pitch: me.pitch, wild, n, tempo, zone, gap, mate, sharp: known.sharp },
          go = V.play(real, from, [at.fu, at.fw], o)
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
  // The ball you tossed up comes down to your hand.
  function serveIt({ fu, fw }, d, y) {
    const { ball } = match
    if (press?.kind !== 'spike' || ball.vy > 0 || d > 1.25 || y < 1.5 || y > V.REACH.spike + 0.06) return
    const lead = clock - press.at,
      { sharp } = known,
      q = V.quality(lead, Math.max(0, d - 0.5), 0, 0, sharp),
      wild = [Math.random() * 2 - 1, Math.random() * 2 - 1],
      off = V.timing(lead, sharp)
    if (off) said = { text: off, until: clock + 0.8 }
    press = null
    ownHit = clock + 0.35
    learnt('lift')
    const go = V.swing({ u: ball.u, y: ball.y, w: ball.w }, [fu, fw], me.up > 0.12, { q, pitch: me.pitch, wild, sharp })
    strike('serve', go, side(), key(myId()))
  }
  function you(dt) {
    // Held for a moment behind the line, it goes up for you to hit.
    if (press?.hold && !wind && holding() && behind() && clock - press.at > V.LIFT.hold) {
      press = null
      send('lift')
    }
    if (poseFor > 0 && (poseFor -= dt) <= 0) {
      if (me.act === posed) me.act = ''
      posed = ''
    }
    if (press && !press.hold) {
      const gone =
        match.phase !== 'live' || match.ball.down || (!press.down && clock - press.at > 1.1) || clock - press.at > 2.2
      if (gone) press = null
      // The arm starts so that it comes through as the ball gets there.
      else if (press.kind === 'spike' && !press.swung && (!press.dump || me.up > V.LEAP)) {
        const gap = match.ball.y - (me.pos.y - floor) - V.REACH.spike
        if (gap < 0.14 * Math.max(0.5, me.vy - match.ball.vy)) {
          press.swung = true
          me.act = posed = 'spike'
          poseFor = 0.56
        }
      }
    }
    if (wind && (wind.t -= dt) <= 0) launch()
    if (wind && !holding()) wind = null
    if (holding()) {
      const { u, w } = V.toCourt(me.pos.x, me.pos.z)
      if (Math.abs(u) > 15 || Math.abs(w) > 9 || !able()) {
        press = wind = null
        lay(clamp(u, -12.5, 12.5), clamp(w, -5.5, 5.5))
      }
    } else if (press?.hold) press = null
    // Going up at the net with the ball on their side puts your hands up.
    const at = V.toCourt(me.pos.x, me.pos.z),
      [fu] = faceOf(me.yaw),
      theirs = match.phase === 'live' && match.rally.side !== sideOf(at.u)
    if (me.up > 0.08 && able() && theirs && Math.abs(at.u) < V.BLOCK.near && fu * -sign(sideOf(at.u)) > 0.3 && !press)
      strikePose('block', 0.12)
  }

  /* ---------- Those the game moves ---------- */
  // From 0 to 1. Your own partner is steady, and the other side gets better as you pull ahead and eases off if you fall behind.
  // block: how good they are at the net. Your own side is not as good there, or the other side would hardly ever score with a hit.
  const skill = (b, block = false) => {
    const sides = new Set(humans.map(h => h.side))
    if (sides.size !== 1) return 0.55
    if (sides.has(b.side)) return block ? 0.2 : 0.7
    return clamp(0.42 + (match.score[1 - b.side] - match.score[b.side]) * 0.06, 0.2, 0.85)
  }
  const strikeBot = (b, name, seconds) => {
    b.act = name
    b.until = clock + seconds
  }
  function moveBot(b, dt, seen, near) {
    const to = T.stand(b, match, plan, clock, skill),
      { du, dw, d } = T.move(b, to, match, plan, clock, dt, strikeBot)
    const { rest } = b,
      sat = rest?.sit && d < 0.12,
      eye = rest?.pepper ? { u: rest.u, w: -rest.w } : sat ? { u: b.u, w: 0 } : match.ball,
      yaw = d > (rest ? 0.4 : 1.2) && !b.on ? yawOf(du, dw) : yawOf(eye.u - b.u, eye.w - b.w)
    b.gone = !b.on && !rest && (b.gone || d < 0.3)
    if (b.body) b.body.visible = near && !b.gone
    b.yaw += wrap(yaw - b.yaw) * (1 - Math.exp(-dt * 8))
    if (!seen || b.gone) return
    b.body ??= scene.add(makePerson(b.look)).children.at(-1)
    const [x, z] = V.toWorld(b.u, b.w),
      ud = b.body.userData
    b.body.position.set(x, land.at(x, z) + b.up, z)
    b.body.rotation.y = b.yaw
    ud.up = b.up
    ud.holding = match.phase === 'held' && match.who === b.slot && !b.serving ? 2 : 0
    if (sat) ud.seat = SEAT
    ud.pose(sat ? 'sit' : b.act)
    stroll(b.body, b.speed, dt, b.body.position.distanceToSquared(me.pos))
  }
  // The two who pass a ball back and forth while nobody is playing.
  let since = 0
  function pepper(dt) {
    const two = [0, 1].map(i => bots.find(b => b.rest === T.REST[i])),
      ready = two.every(b => b && Math.hypot(b.u - b.rest.u, b.w - b.rest.w) < 0.3)
    court.spare.visible = ready
    if (!ready) return void (since = 0)
    const { u, w, y, who, kind, left } = T.pepper((since += dt)),
      b = two[who]
    if (left < 0.3 && !b.act) strikeBot(b, kind, left + 0.4)
    const [x, z] = V.toWorld(u, w)
    court.spare.position.set(x, land.at(x, z) + y, z)
    court.spare.rotateX(dt * 5)
  }
  // Only on the computer that looks after the ball.
  function botPlays() {
    if (match.phase === 'held' && match.who) {
      const b = bots[match.who - 1]
      if (!b.on) return nextServe()
      if (!b.serving && clock - match.since > 1.6 && Math.hypot(b.u - T.serveSpot(b.side).u, b.w - 1.2) < 0.4) {
        b.serving = clock + 0.36
        strikeBot(b, 'serve', 0.8)
      }
      if (b.serving && clock >= b.serving) {
        b.serving = 0
        strike('serve', T.serveFrom(b, ground(b.u, b.w)), b.side, b.id, b.slot)
      }
      return
    }
    const b = plan?.who
    if (match.phase !== 'live' || !b?.bot || clock < plan.at) return
    const done = T.touch(b, match.ball, plan, match.rally, folk, skill(b))
    plan = null
    if (!done) return
    strike(done.kind, done.go, b.side, b.id, b.slot)
    if (!['spike', 'tip', 'body'].includes(done.kind)) strikeBot(b, done.kind, 0.4)
  }

  /* ---------- The ball ---------- */
  let owed = 0,
    netHit = 0
  // The ball touched something: 'net', 'tape', 'pole', 'ground', or 'under' for going under the net. was: where it came from.
  function ballHit(what, was) {
    const { ball } = match,
      loud = clamp(1 - Math.hypot(me.pos.x - COURT.x, me.pos.z - COURT.z) / 45),
      inPlay = match.phase === 'live' && !match.down
    if (what === 'net' || what === 'tape') netHeard(what, was, loud)
    if (what === 'pole' && loud) note(300, 280, 0.2, { type: 'triangle', loud: 0.06 * loud })
    if (what === 'ground' && loud && ball.knock > 1)
      note(130, 65, 0.1, { loud: Math.min(0.12, ball.knock * 0.012) * loud })
    if (what === 'ground' && inPlay) match.down = { ...V.landed(match.rally, ball.u, ball.w), at: clock }
    if (what === 'under' && inPlay) match.down = { to: 1 - match.rally.side, why: 4, at: clock }
    ball.knock = 0
    if (what !== 'ground' && inPlay && !match.down) think()
  }
  function netHeard(what, was, loud) {
    const { ball } = match,
      isNew = clock - netHit > 0.15
    if (isNew) court?.net.push(ball.w, ball.y, (was.u < 0 ? 1 : -1) * Math.max(3, ball.knock))
    if (isNew && loud) whoosh(0.09, 700, 0.06 * loud)
    netHit = clock
    if (match.rally.side === sideOf(was.u)) match.rally.netted = what === 'net' || match.rally.netted
  }
  function flyOn(dt) {
    const { ball } = match,
      live = match.phase === 'live',
      was = { u: 0 },
      heard = what => ballHit(what, was)
    owed = Math.min(owed + dt, 0.25)
    near = Infinity
    while (owed >= V.STEP) {
      owed -= V.STEP
      was.u = ball.u
      ball.step(heard, ground)
      if (!live || match.phase !== 'live' || match.down) continue
      if (here() && able()) meet(was)
      if (match.phase === 'live' && boss()) botBlock(was)
    }
  }
  // The first bot whose hands are in the way at the net, if any.
  function botBlock(was) {
    for (const b of bots) {
      if (!b.on || b.up <= 0.12 || b.act !== 'block') continue
      const go = V.blocked(match.ball, was, b)
      if (go) return strike('block', go, b.side, b.id, b.slot)
    }
  }
  const palm = new THREE.Vector3(),
    out = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    axis = new THREE.Vector3(),
    spun = new THREE.Quaternion()
  function carried() {
    const b = match.who ? bots[match.who - 1].body : bodyOf(match.by)
    if (!b?.userData.bones) return
    const hand = b.userData.bones.handR
    hand.updateWorldMatrix(true, false)
    hand.getWorldQuaternion(turn)
    hand.getWorldPosition(palm)
    palm.addScaledVector(out.set(-1, 0, 0).applyQuaternion(turn), 0.115)
    palm.addScaledVector(out.set(0, -1, 0).applyQuaternion(turn), 0.08)
    const { u, w } = V.toCourt(palm.x, palm.z)
    let y = palm.y - floor,
      at = { u, w }
    const tossed = b === body ? wind && 1 - wind.t / wind.all : match.who && bots[match.who - 1].serving
    if (tossed) {
      // Up off the hand to where it is hit.
      const k = b === body ? tossed : clamp(1 - (bots[match.who - 1].serving - clock) / 0.36),
        m =
          b === body
            ? mineAt()
            : { u: bots[match.who - 1].u - sign(bots[match.who - 1].side) * 0.35, w: bots[match.who - 1].w }
      at = m
      y =
        b.position.y -
        floor +
        lerp(1.35, wind && wind.kind !== 'serve' ? 1.7 : 2.35, k) +
        Math.sin(k * Math.PI) * (wind?.kind === 'lift' ? 0 : 0.35)
    }
    match.ball.put({ ...at, y, vu: 0, vy: 0, vw: 0, spin: 0 })
  }
  function bodyOf(n) {
    if (n === myId()) return body
    for (const [id, p] of others.people) if (id % 10000 === n) return p.body
    return null
  }
  // Whoever has the volleyball has their hands on it, you or a friend, and nobody else does. Worked out again every frame and
  // only here, so however the ball leaves them, their hands come down. What you carry is up to items.js.
  let holder = null
  function hold(near) {
    const has = near && match.phase === 'held' && !match.who ? bodyOf(match.by) : null,
      free = b => b && !(b === body && game.hands?.item)
    if (holder !== has && free(holder)) holder.userData.holding = 0
    if (free(has)) has.userData.holding = has === body && wind ? 0 : 2
    holder = has
  }
  function drawBall(dt) {
    const { ball } = match,
      [x, z] = V.toWorld(ball.u, ball.w),
      mesh = court.ball
    mesh.position.set(x, floor + ball.y, z)
    const v = Math.hypot(ball.vu, ball.vw)
    if (v < 0.05) return
    // Rolling on the ground, or turning over itself in the air: a lot after a hit, hardly at all after a set.
    const rate = ball.down ? v / RADIUS : ball.spin ? 26 * ball.spin : match.kind === 'set' ? 1.2 : 4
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
    if (match.phase === 'live' && court) {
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
    // In Advanced, who you can set. The one you called is lit.
    names = CALLS.map(() => el('span')),
    sets = CALLS.map((code, i) =>
      phone
        ? el('button', { type: 'button', onclick: () => callSet(i) }, names[i])
        : el('span', {}, keyCap(code), ' ', names[i]),
    ),
    calls = el('div', { className: 'calls' }, ...sets),
    now = el('span'),
    which = el(
      'div',
      { className: 'which' },
      now,
      ...(phone ? [] : [el('span', { className: 'swap' }, keyCap(TEAMS), ' change')]),
    ),
    chip = el('div', { className: 'volley', hidden: true }, score, which, calls, line)
  $('hud').append(chip)
  function learnt(what) {
    known[what] = (known[what] ?? 0) + 1
    if (known[what] <= 3) save()
  }
  const hint = (what, text) => ((known[what] ?? 0) < 3 ? text : '')
  const tap = phone ? 'tap Hit' : 'click'
  function words() {
    if (said.until > clock) return said.text
    if (holding()) {
      if (!behind()) return hint('serve', `Serve from behind the back line, or ${tap} to toss it up`)
      return (
        hint('serve', `${tap[0].toUpperCase() + tap.slice(1)} for an easy serve`) ||
        hint('lift', `Hold ${phone ? 'Hit' : 'the button'} to toss it up, then jump and hit it`)
      )
    }
    if (lifted()) return hint('lift', `Jump, then ${tap} as it comes down`)
    if (match.phase === 'held') {
      const { name, says } = T.ROLES[myself()?.role ?? role] ?? T.ROLES.at(-1)
      return phone ? `You are the ${name.toLowerCase()}` : `${name}: ${says[0].toLowerCase()}${says.slice(1)}`
    }
    if (match.phase === 'live' && plan?.give?.to.me)
      return plan.give.tempo === 1
        ? hint('quick', 'Quick one to you. Run in, and jump as it is set')
        : hint('spike', 'It is coming to you. Get to the ring')
    // On the beach one of you blocks and the other has the court behind.
    if (match.phase === 'live' && plan?.guard && plan.side !== side() && myself())
      return hint('guard', plan.guard.me ? 'You block: stay at the net' : 'Your partner blocks: stay back')
    if (match.phase !== 'live' || !plan?.who?.me) return ''
    if (plan.n === 1 && plan.kind === 'set')
      return (
        hint(
          'set',
          `${tap[0].toUpperCase() + tap.slice(1)} while it is overhead to set${known.sharp ? ` ${V.SETS[call].name.toLowerCase()}` : ''}`,
        ) ||
        (second()
          ? hint('air', `Or jump: ${tap} to set, ${phone ? 'hold Hit' : 'right-click'} to drop it over the net`)
          : '')
      )
    if (plan.kind === 'spike') return hint('spike', `Jump, then ${tap} to hit it`)
    if (plan.kind === 'set') return hint('set', `${tap[0].toUpperCase() + tap.slice(1)} while it is overhead to set`)
    return hint('bump', `Get to the ring, and ${tap} as it turns gold to pass`)
  }
  let shownText = '',
    shownLine = '',
    shownCall = '',
    shownGame = ''
  function hud() {
    const show = here() && !game.busy(),
      on = match.phase !== 'idle'
    if (chip.hidden === show) chip.hidden = !show
    if (show) {
      if (score.hidden === on) for (const part of [score, line]) part.hidden = !on
      callsShown(on)
      // Nothing to change in the middle of a rally, and a phone has little room.
      which.hidden = match.phase === 'live' || (phone && match.phase !== 'idle')
      const count = [side(), 1 - side()].map(s => folk.filter(p => p.side === s).length),
        what = on ? `${count.join(' v ')} ${V.GAMES[mode].name.split(' ').at(-1)}` : `Volleyball: ${V.GAMES[mode].name}`
      if (what !== shownGame) now.textContent = shownGame = what
      const s = side(),
        a = String(match.score[s]),
        b = String(match.score[1 - s]),
        text = `${a} ${b}`
      if (text !== shownText) {
        shownText = text
        score.replaceChildren('You', el('strong', { textContent: a }), '–', el('strong', { textContent: b }), 'Them')
      }
      const says = words()
      if (says !== shownLine) line.textContent = shownLine = says
    }
    if (pad) {
      const at = here() && !game.hands?.item
      if (pad.hidden === at) pad.hidden = !at
      // Before the game there is only something to choose.
      if (pad.classList.contains('idle') === on) pad.classList.toggle('idle', !on)
    }
  }
  // On a phone they are buttons, so they are only there while you could use them.
  function callsShown(on) {
    const mine = plan?.side === side() && plan.n < 2 && (plan.who?.me || !myself()?.role || mode),
      show = !!(on && known.sharp && (!phone || match.phase === 'held' || (match.phase === 'live' && mine))),
      now = `${call} ${mode} ${show}`
    if (now === shownCall) return
    shownCall = now
    calls.hidden = !show
    sets.forEach((part, i) => {
      const mineNow = V.SETS[call]?.key === i
      part.hidden = !!mode && i === 3
      part.classList.toggle('on', mineNow)
      names[i].textContent = mineNow ? V.SETS[call].name : V.SETS.find(s => s?.key === i).name
    })
  }
  // Where you should be: before the serve, and while somebody else has the ball.
  function spotMark() {
    const p = here() && match.phase !== 'idle' && !holding() && !lifted() ? myself() : null,
      at = p && T.post(p, match, plan, clock, skill)
    if (!at || Math.hypot(at.u - p.u, at.w - p.w) < 0.5 || Math.abs(at.u) > COURT.long) return court.spot.hide()
    const [x, z] = V.toWorld(at.u, at.w)
    court.spot.show(x, land.at(x, z), z)
  }
  function marker() {
    const { ring } = court,
      mine = side(),
      give = match.phase === 'live' && !match.down && here() ? plan?.give : null,
      up = here() && !match.down && lifted() ? fall(match.ball, 2.9) : null
    // Your own toss: gold is when to jump.
    if (up) {
      const [x, z] = V.toWorld(up.u, up.w)
      return ring.show(x, land.at(x, z), z, up.t, true, up.t < 0.5)
    }
    // It is about to be set to you: this is where to hit it.
    if (give?.to.me && plan.at > clock) {
      const at = V.hitAt(mine, give.zone, plan, give.gap === undefined ? myself() : null, give.gap),
        [x, z] = V.toWorld(at.u, at.w)
      return ring.show(x, land.at(x, z), z, plan.at - clock + V.TEMPO[give.tempo].takes, true, false)
    }
    if (!here() || match.phase !== 'live' || match.down || !plan || plan.side !== mine || plan.at < clock)
      return ring.hide()
    // In the air it gets to your hands sooner.
    const high = plan.who?.me && second() && me.up > V.LEAP && fall(match.ball, V.REACH.set + me.up),
      left = high ? high.t : plan.at - clock,
      yours = mayPlay(),
      soon = plan.kind === 'spike' ? 0.5 : V.early(known.sharp),
      [x, z] = V.toWorld(plan.u, plan.w)
    ring.show(x, land.at(x, z), z, left, yours && plan.who?.me, yours && left < soon)
  }
  let pad = null
  if (phone) {
    const hit = game.button('Hit', () => {}),
      jump = game.button('Jump', () => {}),
      sides = game.button('Setup', () => options())
    hit.dataset.act = 'hit'
    sides.dataset.act = 'teams'
    sides.setAttribute('aria-label', 'Your position, the game and the teams')
    pad = el('div', { className: 'volley-pad', hidden: true }, sides, jump, hit)
    $('hud').append(pad)
    hit.addEventListener('pointerdown', e => {
      hit.setPointerCapture(e.pointerId)
      down()
    })
    for (const type of ['pointerup', 'pointercancel']) hit.addEventListener(type, up)
    jump.addEventListener('pointerdown', () => jumpUp(game))
    for (const b of [hit, jump]) b.addEventListener('contextmenu', e => e.preventDefault())
  }
  document.addEventListener('pointerdown', e => {
    if ([0, 2].includes(e.button) && e.pointerType === 'mouse' && document.pointerLockElement === canvas)
      down(e.button === 2)
  })
  canvas.addEventListener('contextmenu', e => here() && V.atCourt(me.pos) && e.preventDefault())
  document.addEventListener('pointerup', e => e.pointerType === 'mouse' && up())
  addEventListener('blur', () => {
    press = null
  })
  // The card where you change it. It stays right while it is open, whoever changes something.
  const setup = el('div', { className: 'volley-teams' })
  function showTeams() {
    if (!setup.isConnected) return
    const focus = document.activeElement?.dataset?.what,
      mine = here() ? side() : 0,
      { team } = V.GAMES[teams.game],
      row = (s, name) => {
        const people = peopleOn(s),
          count = clamp(teams.sizes[s] - people, 0, team),
          step = (by, sign, says) =>
            el('button', {
              ...{ type: 'button', textContent: sign, ariaLabel: `${says}: ${name.toLowerCase()}` },
              disabled: V.resize(teams.sizes, s, by, people, team)[s] === people + count,
              onclick: () => moreBots(s, by),
            })
        const less = step(-1, '−', 'One bot fewer'),
          more = step(1, '+', 'One bot more')
        less.dataset.what = `less${s}`
        more.dataset.what = `more${s}`
        return el(
          'div',
          { className: 'bots' },
          el('span', { textContent: name }),
          less,
          el('output', { textContent: `${count} ${count === 1 ? 'bot' : 'bots'}` }),
          more,
        )
      }
    const choice = (what, says, list, now, choose) =>
        el(
          'div',
          { className: 'games', role: 'group', ariaLabel: says },
          ...list.map((name, i) => {
            const b = el('button', { type: 'button', textContent: name, onclick: () => choose(i) })
            b.setAttribute('aria-pressed', i === now)
            b.dataset.what = `${what}${i}`
            return b
          }),
        ),
      own = myself()?.role ?? role ?? known.spots?.[mode] ?? (mode ? 0 : 1),
      friends = new Set(folk.filter(p => !p.bot && !p.me && p.side === mine).map(p => p.role)),
      // Your half from above, with the net at the top, and everyone where they are once the ball is served.
      spots = el(
        'div',
        { className: 'spots', role: 'group', ariaLabel: 'Your position' },
        ...T.ROLES.map((r, i) => {
          const [d, l] = r.wait,
            b = el('button', {
              ...{ type: 'button', textContent: r.name, disabled: friends.has(i), onclick: () => pick(i) },
              title: friends.has(i) ? 'A friend plays here' : r.says,
            })
          b.style.left = `${50 - (l / COURT.wide) * 50}%`
          b.style.top = `${(d / COURT.long) * 100}%`
          b.setAttribute('aria-pressed', i === own)
          b.dataset.what = `spot${i}`
          return b
        }),
      )
    setup.replaceChildren(
      choice('game', 'Which game', V.GAMES.map(g => g.name), teams.game, chooseGame), // prettier-ignore
      choice('sharp', 'How you play', ['Beginner', 'Advanced'], known.sharp ? 1 : 0, i => setSharp(!!i)),
      el('p', {
        className: 'hint',
        textContent: known.sharp
          ? `Your timing counts for more, and you call each set${phone ? '' : `: ${CALLS.map(c => game.keyName(c)).join(', ')} for left, middle, right and pipe`}.`
          : 'Easy timing, and the game picks who you set.',
      }),
      el('h3', { textContent: 'Your position' }),
      spots,
      el('p', { className: 'hint', textContent: `${T.ROLES[own].name}: ${T.ROLES[own].says}.` }),
      row(mine, 'Your side'),
      row(1 - mine, 'Other side'),
    )
    if (focus) setup.querySelector(`[data-what="${focus}"]`)?.focus()
  }
  function options() {
    game.card(
      'Volleyball',
      setup,
      el('p', {
        className: 'hint',
        textContent: 'The game and the bots are the same for everyone at the court. A new game starts at 0–0.',
      }),
      el('button', { type: 'button', className: 'quiet', textContent: 'How to play', onclick: rules }),
    )
    showTeams()
  }
  function rules() {
    const press1 = phone ? 'Tap Hit' : 'Click',
      hold = phone ? 'Hold Hit' : 'Hold the button',
      leap = phone ? 'Tap Jump' : `Press ${game.keyName('Space')}`,
      rows = [
        ['Pass', `${press1} as the ball drops to your waist`],
        ['Set', `${press1} while the ball is over your head. In Beginner the game picks who hits it`],
        [
          'Advanced',
          `${phone ? 'Tap' : `Press ${CALLS.map(c => game.keyName(c)).join(', ')} for`} left, middle, right or pipe to pick who you set, whichever way you face. The same one again changes it: a high one, or in the middle a 51, 31 or 61. When you hit, it is the set you want. For the quick ones in the middle, the pass has to be near the net and the hitter jumps as it is set`,
        ],
        ['Jump set', `${leap} for the second touch, then ${tap}. It goes to the same player as a set from the ground`],
        [
          'Dump',
          `${leap} for the second touch, then ${phone ? 'hold Hit' : 'right-click, or hold the button,'} to drop it just over the net on the side you face`,
        ],
        ['Your position', 'Pick it on the card before this one. The thin ring on the ground is where to stand'],
        ['Hit', `${leap}, then ${tap}. Look down to hit it shorter`],
        [
          'Block',
          `${leap} at the net, facing it, just before they hit. Well timed, it goes straight down. Early or late, it bounces up, and off the side of your hands it can fly out. With two a side, one blocks and one stays back: be at the net and that is you`,
        ],
        [
          'Serve',
          `Behind the back line, ${tap} for an easy serve that always goes in. Or hold it for a moment to toss the ball up, jump when the ring turns gold, and ${tap} as it comes down. Well timed it is hard to pass, and badly timed it can miss. Without the jump it floats over. If you miss the ball, you get another go`,
        ],
        ['Over', `${hold} through a pass or set to send it over the net, or through a hit to tip it`],
        ['Aim', 'Look where you want it to go'],
      ]
    game.card(
      'Volleyball',
      el('p', {
        textContent: `Two a side on sand, or six as in a gym${phone ? '' : `: press ${game.keyName(TEAMS)} to change that, your position, or how many bots play`}. The ring on the ground is where the ball will be, and it turns gold when it is time. Pass to the setter, set to a hitter, hit it over. Three touches a side, and nobody twice in a row. First to ${V.BEST}, by two.`,
      }),
      el(
        'dl',
        { className: 'volley-how' },
        ...rows.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })]),
      ),
    )
  }
  const group = KEYS.find(k => k[0] === 'KeyE')[1]
  game.hotkeys?.push(
    [group, 'Click', 'At the volleyball net: pass, set, hit or serve'],
    [group, 'Right click', 'In the air on the second touch in volleyball: drop it just over the net'],
  )
  // For checking, and for anything that wants to know how the game is going.
  game.volley = {
    ...{ S: match, bots, down, up, chooseGame, moreBots },
    get teams() {
      return teams
    },
    get folk() {
      return folk
    },
    get plan() {
      return plan
    },
    get clock() {
      return clock
    },
  }

  // Someone new hears where the ball is, once their game is ready to listen.
  let placed = 0
  others.ears.push(m => {
    if (m.t !== 'who') return
    if (here()) placed = clock + 1.2
    if (match.phase !== 'idle' && match.owner === myId()) match.asked = clock + 1.2
  })
  return {
    key(code) {
      if (code === TEAMS && here()) {
        options()
        return true
      }
      const n = CALLS.indexOf(code) + 1
      if (n && known.sharp && here() && match.phase !== 'idle') {
        callSet(n - 1)
        return true
      }
      if (code !== 'KeyQ' || !holding()) return false
      const { u, w } = mineAt(0.5)
      press = wind = null
      lay(u, w)
      return true
    },
    offer() {
      if (!court || game.hands?.item || holding()) return null
      const { u, w } = V.toCourt(me.pos.x, me.pos.z),
        d = Math.hypot(match.ball.u - u, match.ball.w - w),
        free = match.phase === 'idle' || (match.phase === 'dead' && !match.counts)
      if (free && d < 1.9 && able())
        return {
          text: 'Pick up the volleyball',
          d,
          act() {
            // Whoever picks it up plays, even from behind the line. A friend hears that before they hear who has the ball.
            playing = true
            gather()
            if (clock - match.since > 90) Object.assign(match, NEW)
            match.rally = { ...V.rally(), side: side() }
            change({ phase: 'held', kind: '', first: side(), turns: turnsWith(myself()) })
            note(300, 520, 0.09, { loud: 0.03 })
            // The first time, you pick your position before you play.
            if (known.seen) return
            known.seen = 1
            save()
            options()
          },
        }
      const pole = Math.hypot(u, Math.abs(w) - NET.pole)
      return pole < 1.7 && match.phase !== 'live'
        ? { text: 'Volleyball: teams and how to play', d: pole, act: options }
        : null
    },
    hear(id, m) {
      if (m.k === 'court') {
        const at = V.unpackPlace(m.n)
        if (!at) return
        places.set(id % 10000, at)
        joined.add(id % 10000)
        return
      }
      if (m.k === 'teams') {
        const next = V.unpackTeams(m.n)
        if (next && (!teams.n || V.newer(next.n, id % 10000, teams.n, teams.by))) setTeams({ ...next, by: id % 10000 })
        return
      }
      if (m.k === 'turns') {
        // It comes right after what they did with the ball. When somebody else has played it since, theirs is the newest.
        const turns = V.unpackTurns(m.n)
        if (turns && id % 10000 === match.owner) match.turns = turns
        return
      }
      if (m.k !== 'volley') return
      const n = V.unpack(m.n)
      if (!n || (match.seq && !V.newer(n.seq, id % 10000, match.seq, match.owner))) return
      const from = id % 10000,
        who = n.who ? `b${n.who}` : key(from),
        { ball, touches, side, ...rest } = n
      Object.assign(match, rest, { owner: from, since: clock })
      match.ball.put(ball)
      const netted = false
      match.rally = {
        side,
        touches,
        last: ['toss', 'block'].includes(n.kind) || (alone(side) && n.kind !== 'lift') ? null : who,
        kind: n.kind,
        netted,
      }
      if (press && !press.hold) press = null
      changed()
      if (n.phase === 'live') {
        felt(n.kind)
        const b = bots[n.who - 1]
        if (b && n.kind !== 'body') strikeBot(b, n.kind === 'tip' ? 'spike' : n.kind, 0.45)
        if (b) b.serving = 0
      }
      if (n.phase === 'dead') announce()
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
      if (
        d < 0.08 ||
        d + press.far > (known.sharp ? STRETCH.sharp : STRETCH.easy) ||
        left < 0 ||
        sideOf(f.u) !== side()
      )
        return
      const step = Math.min(d, 5 * dt)
      press.far += step
      const [x0, z0] = V.toWorld(0, 0),
        [x1, z1] = V.toWorld((du / d) * step, (dw / d) * step)
      walls.step(me.pos, x1 - x0, z1 - z0, 0.38, buildings, state.year)
    },
    update(dt) {
      clock += dt
      const far = Math.hypot(me.pos.x - COURT.x, me.pos.z - COURT.z)
      if (far < SEE && !court) scene.add((court = drawCourt(land, floor)).group)
      if (!court) return
      hold(far < SEE)
      court.group.visible = far < SEE
      if (far > SEE) return view(false)
      gather()
      // Whoever sets can call another one until they touch it.
      if (match.phase === 'live' && plan?.n === 1 && plan.who && !plan.who.bot) {
        const who = folk.find(p => p.id === plan.who.id)
        if (who?.call) T.heed(plan, folk, match.seq)
      }
      you(dt)
      if (placed && clock > placed) {
        placed = 0
        tellPlace()
        tellTeams()
      }
      if (match.asked && clock > match.asked) {
        match.asked = 0
        share()
        tellTurns()
      }
      if (match.phase === 'held') carried()
      else flyOn(dt)
      // Whoever has to serve is not there, or their tab is asleep. Anyone else who plays can pass the ball on.
      const stuck = match.phase === 'held' && !match.who && match.by !== myId() && clock - match.since > TURN
      if (here() && stuck) passOn()
      else if (here() && match.phase !== 'idle' && boss()) {
        // Tossed up and not hit: they get it back.
        if (match.phase === 'live' && match.down && match.rally.kind === 'lift')
          change({ phase: 'held', by: match.by, kind: '' })
        else if (match.phase === 'live' && match.down && clock - match.down.at > 0.35)
          point(match.down.to, match.down.why)
        else if (match.phase === 'dead' && clock - match.since > V.pause(match.score)) nextServe()
        else if (match.phase === 'held' && !match.who && match.by !== myId() && !humans.some(h => h.n === match.by))
          lay()
        else botPlays()
      }
      // Everyone has gone.
      if (humans.length || match.phase === 'idle') match.empty = clock
      else if (clock - match.empty > 6) {
        match.phase = 'idle'
        Object.assign(match, NEW)
        match.ball.put({ u: START.u, y: ground(START.u, START.w) + RADIUS, w: START.w, vu: 0, vy: 0, vw: 0, spin: 0 })
      }
      const busy = here() && match.phase !== 'idle'
      view(busy)
      // Nobody walks through the game, not even where somebody walked before.
      if (busy) for (const g of others.ghosts ?? []) if (T.inReach(spotOf(g.body.position))) g.body.visible = false
      for (const b of bots) moveBot(b, dt, far < AWAKE, far < AWAKE + 20)
      pepper(dt)
      court.net.update(dt)
      drawBall(dt)
      marker()
      spotMark()
      hud()
    },
    fresh() {
      view(false)
      press = wind = plan = null
      places.clear()
      joined.clear()
      playing = false
      setTeams({ game: 0, sizes: [6, 6], n: 0, by: 0 })
      reset()
      settled = false
    },
  }
}
