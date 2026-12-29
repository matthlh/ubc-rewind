// Volleyball: the court, how the ball flies, what a touch does to it, and who wins a point. No drawing here.
// Everything is in the court's own numbers: u runs along it from the net at 0 to the back lines at 9 and -9, w runs across it,
// and y is up from the grass. Side 0 is the one nearer the E, where u is below 0. Who stands where is in volley-team.js.
import { clamp, lerp } from '../engine/maths.js'

// The two games you can switch between, with the real sizes of each court. front: the line 3 m from the net. bounce: how much of
// its speed the ball keeps off the ground. wing: how far out the outside hitters hit from. set: where a pass should go.
export const GAMES = [
  { name: '6 v 6 indoor', team: 6, long: 9, wide: 4.5, front: 3, bounce: 0.55, wing: 3.4, set: { d: 1.3, l: -0.9 } },
  { name: '2 v 2 beach', team: 2, long: 8, wide: 4, front: 0, bounce: 0.2, wing: 2.3, set: { d: 1.5, l: 0 } },
]
export const COURT = { x: 150, z: 395, turn: 0.5, ...GAMES[0] } // the one that is being played
export const SETTER = { ...COURT.set } // near the net, and with six a little right of the middle
// Metres from the middle of the court that someone can be and still tell the others what happened in the game, or change the
// teams. The ball cannot be more than about 42 m out (unpack refuses more), and whoever holds it puts it down before 18 m.
export const NEAR = 60
export const atCourt = p => Math.hypot(p.x - COURT.x, p.z - COURT.z) < NEAR
export function playGame(n) {
  Object.assign(COURT, GAMES[n])
  Object.assign(SETTER, COURT.set)
}
export const NET = { top: 2.43, low: 1.43, half: 4.75, pole: 5.25, thick: 0.05 }
export const RADIUS = 0.105,
  STEP = 1 / 120,
  FALL = 9.8
const AIR = 0.0192, // how much the air slows it, for every m/s squared: 270 g, 21 cm across
  CURL = 0.26, // how hard full topspin pulls it down, for every m/s
  TINY = 0.03,
  sin = Math.sin(COURT.turn),
  cos = Math.cos(COURT.turn)
export const toCourt = (x, z) => {
  const dx = x - COURT.x,
    dz = z - COURT.z
  return { u: dx * sin + dz * cos, w: dx * cos - dz * sin }
}
export const toWorld = (u, w) => [COURT.x + u * sin + w * cos, COURT.z + u * cos - w * sin]
// The mat or the sand is the same size for both games: its half length and half width, past the lines of the bigger one.
export const MAT = { long: GAMES[0].long + 2.5, wide: GAMES[0].wide + 1.6 }
// Its corners. The ground is cut away under it, a little inside the edge, and no grass grows there.
export const matCorners = (inset = 0) =>
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([u, w]) => toWorld(u * (MAT.long - inset), w * (MAT.wide - inset)))
export const sideOf = u => (u < 0 ? 0 : 1)
export const sign = side => (side ? 1 : -1)
// As a team sees it: d metres back from the net, and l metres to the left as they face it. left() turns w into that l.
export const spot = (side, d, l) => ({ u: sign(side) * d, w: -sign(side) * l })
export const left = (side, w) => -sign(side) * w
const flat = () => 0

/* ---------- Flight ---------- */
export class Ball {
  constructor(u = 0, y = RADIUS, w = 0, vu = 0, vy = 0, vw = 0, spin = 0) {
    Object.assign(this, { u, y, w, vu, vy, vw, spin, down: false, knock: 0 })
  }
  get speed() {
    return Math.hypot(this.vu, this.vy, this.vw)
  }
  put(o) {
    for (const k of ['u', 'y', 'w', 'vu', 'vy', 'vw', 'spin']) if (o[k] !== undefined) this[k] = o[k]
    this.down = false
    return this
  }
  copy() {
    return new Ball(this.u, this.y, this.w, this.vu, this.vy, this.vw, this.spin)
  }
  pull() {
    const v = this.speed,
      wide = Math.hypot(this.vu, this.vw),
      drag = AIR * v,
      lift = this.spin * CURL
    let { vu, vy, vw } = this
    // Topspin bends the path towards the ground, at right angles to the way it is going.
    if (lift && wide > 0.1) {
      const back = lift * this.vy
      vu += (this.vu / wide) * back * STEP
      vw += (this.vw / wide) * back * STEP
      vy -= lift * wide * STEP
    }
    this.vu = vu - this.vu * drag * STEP
    this.vw = vw - this.vw * drag * STEP
    this.vy = vy - (this.vy * drag + FALL) * STEP
  }
  // heard(what) is told of the 'net', 'tape', 'pole', 'under' and 'ground' as they happen.
  step(heard, ground = flat) {
    const { u, y, w } = this
    if (this.down) {
      const v = Math.hypot(this.vu, this.vw),
        keep = Math.max(0, 1 - (1.3 * STEP) / (v || 1))
      this.vu *= keep
      this.vw *= keep
      this.vy = 0
    } else this.pull()
    const du = this.vu * STEP,
      dy = this.vy * STEP,
      dw = this.vw * STEP,
      n = Math.max(1, Math.ceil(Math.hypot(du, dy, dw) / TINY))
    let hit = ''
    for (let i = 1; i <= n && !hit; i++) {
      this.u = u + (du * i) / n
      this.y = y + (dy * i) / n
      this.w = w + (dw * i) / n
      hit = this.meet(u)
    }
    if (hit) heard?.(hit)
    else if (u * this.u < 0 && this.y < NET.low && Math.abs(this.w) < NET.pole) heard?.('under')
    const low = ground(this.u, this.w) + RADIUS
    if (this.y > low + 0.03) this.down = false
    if (this.y > low) return
    this.y = low
    if (this.down) return
    const into = -this.vy
    this.knock = Math.max(this.knock, into)
    heard?.('ground')
    this.spin = 0
    this.vu *= 0.7
    this.vw *= 0.7
    this.vy = into * COURT.bounce
    if (this.vy < 0.6) {
      this.vy = 0
      this.down = true
    }
  }
  // Off (nu, ny): what goes into it comes back smaller, and the rest rubs along.
  off(nu, ny, keep, rub) {
    const into = this.vu * nu + this.vy * ny
    if (into >= 0) return
    this.knock = Math.max(this.knock, -into)
    this.vu = (this.vu - nu * into) * rub - nu * into * keep
    this.vy = (this.vy - ny * into) * rub - ny * into * keep
    this.vw *= rub
    this.spin *= 0.3
  }
  // from: which side of the net it was on a step ago.
  meet(from) {
    const { u, y, w } = this
    for (const s of [-1, 1]) {
      const d = Math.hypot(u, w - s * NET.pole)
      if (y > NET.top + 0.12 || d >= RADIUS + NET.thick || !d) continue
      const nu = u / d,
        nw = (w - s * NET.pole) / d,
        into = this.vu * nu + this.vw * nw
      this.u = nu * (RADIUS + NET.thick)
      this.w = s * NET.pole + nw * (RADIUS + NET.thick)
      if (into < 0) {
        this.vu -= nu * into * 1.6
        this.vw -= nw * into * 1.6
      }
      return 'pole'
    }
    if (Math.abs(w) > NET.half || Math.abs(u) >= RADIUS) return ''
    const up = y - NET.top
    if (up >= 0) {
      // On the tape: it can go either way from there.
      const d = Math.hypot(u, up)
      if (d >= RADIUS) return ''
      const nu = d ? u / d : -Math.sign(this.vu),
        ny = d ? up / d : 0
      this.u = nu * RADIUS
      this.y = NET.top + ny * RADIUS
      this.off(nu, ny, 0.35, 0.86)
      return 'tape'
    }
    if (y < NET.low - RADIUS * 0.5) return ''
    // Into the net: it gives, and the ball drops down it.
    const side = Math.sign(from) || -Math.sign(this.vu) || 1
    this.u = side * RADIUS
    if (this.vu * side < 0) {
      this.knock = Math.max(this.knock, Math.abs(this.vu))
      this.vu *= -0.14
      this.vw *= 0.35
      this.vy *= 0.45
      this.spin = 0
    }
    return 'net'
  }
}

// Where a ball will be when it comes down to a height, with no net in the way: { u, w, t, top, over }, or null if it never
// is that high again. over is how high it is as it crosses the net, if it does.
export function fall(ball, y = RADIUS, most = 5) {
  const b = ball.copy ? ball.copy() : new Ball(ball.u, ball.y, ball.w, ball.vu, ball.vy, ball.vw, ball.spin)
  let top = b.y,
    over = null
  if (b.y <= y && b.vy <= 0) return null
  for (let t = STEP; t < most; t += STEP) {
    const { u } = b
    b.pull()
    b.u += b.vu * STEP
    b.y += b.vy * STEP
    b.w += b.vw * STEP
    top = Math.max(top, b.y)
    if (over === null && u * b.u <= 0 && u !== b.u) over = b.y
    if (b.vy <= 0 && b.y <= y) return top < y ? null : { u: b.u, w: b.w, t, top, over }
  }
  return null
}

/* ---------- Sending it somewhere ---------- */
// Up to apex, and down on (to.u, to.w) at height to.y.
export function loft(from, to, apex) {
  const y = to.y ?? RADIUS,
    high = Math.max(apex, from.y + 0.15, y + 0.15)
  let vy = Math.sqrt(2 * FALL * (high - from.y)),
    t = vy / FALL + Math.sqrt((2 * (high - y)) / FALL),
    vu = (to.u - from.u) / t,
    vw = (to.w - from.w) / t
  for (let i = 0; i < 7; i++) {
    const f = fall({ ...from, vu, vy, vw, spin: 0 }, y)
    if (!f) {
      vy *= 1.05
      continue
    }
    vu += (to.u - f.u) / f.t
    vw += (to.w - f.w) / f.t
    vy += (high - f.top) * 0.8
    t = f.t
  }
  return { ...pick(from), vu, vy, vw, spin: 0 }
}
// Hard and flat at a speed, down on (to.u, to.w). over is how high it crosses the net.
export function drive(from, to, speed, spin = 0) {
  const du = to.u - from.u,
    dw = to.w - from.w,
    d = Math.hypot(du, dw) || 1
  let low = -1.3,
    high = 0.7,
    out = null
  for (let i = 0; i < 15; i++) {
    const a = (low + high) / 2,
      go = Math.cos(a) * speed
    out = { ...pick(from), vu: (du / d) * go, vy: Math.sin(a) * speed, vw: (dw / d) * go, spin }
    const f = fall(out)
    out.over = f?.over ?? null
    if (f && Math.hypot(f.u - from.u, f.w - from.w) < d) low = a
    else high = a
  }
  return out
}
const pick = ({ u, y, w }) => ({ u, y, w })
// A hit that wants to go over. If it would catch the net it goes a bit deeper, then a bit slower. room: metres over the tape.
export function spike(from, to, speed, spin = 0.8, room = 0.1) {
  const s = Math.sign(to.u) || 1,
    clears = v => v.over !== null && v.over > NET.top + RADIUS + room
  let best = null
  for (let v = speed; v > 6; v *= 0.93) {
    for (let deep = Math.abs(to.u); deep <= Math.max(Math.abs(to.u), 8.4) + 1e-6; deep += 0.8) {
      const go = drive(from, { u: s * deep, w: to.w }, v, spin)
      best ??= go
      if (clears(go)) return go
    }
  }
  return room > 0.3 ? best : loft(from, { u: s * Math.max(4, Math.abs(to.u)), w: to.w }, NET.top + 1)
}

/* ---------- Your touches ---------- */
export const KINDS = ['', 'serve', 'toss', 'bump', 'set', 'spike', 'tip', 'block', 'body', 'lift']
export const REACH = { bump: 0.8, set: 2.05, spike: 2.45 } // metres from your feet to the ball as you play it
export const LEAP = 0.12 // metres off the ground from when you are in the air
// In the air with the ball up where you can hit it.
export const above = (ball, up) => up > LEAP && ball.y > 2.1 && ball.y - up > 1.5
// What a press means, from where the ball is now. up: how far your feet are off the ground. first: nobody on your side
// has touched it yet. second: it is the second touch, with somebody to set to. Gives 'spike', 'set' or 'bump'.
export function choose(ball, up, first = false, second = false) {
  const y = ball.y - up
  if (above(ball, up)) return second ? 'set' : 'spike'
  const quick = ball.speed ?? Math.hypot(ball.vu, ball.vy, ball.vw)
  if (quick > (first ? 8.5 : 11) || y < 1.5) return 'bump'
  // Overhead now, or just about to be.
  const f = y > REACH.set ? fall(ball, REACH.set + up) : { t: 0 }
  return f && f.t < 0.42 ? 'set' : 'bump'
}
// How well timed: 1 is just right. lead: seconds between the press and the ball getting there. off: metres you had to stretch.
// quick: how fast it came, in m/s. pace: how fast you were moving. sharp: you play Advanced, which asks for more.
export const WINDOW = { easy: 0.32, sharp: 0.18 } // seconds before the ball gets there from when a press is just right
export const early = sharp => (sharp ? WINDOW.sharp : WINDOW.easy)
export function quality(lead, off = 0, quick = 0, pace = 0, sharp = false) {
  const time = lead < 0.03 ? 0.75 : 1 - clamp((lead - early(sharp)) / 0.3) * (sharp ? 0.7 : 0.5),
    hard = clamp((quick - (sharp ? 11 : 13)) / 10) * 0.35
  return clamp(time - clamp((off - (sharp ? 0.5 : 0.7)) / 0.9) * 0.35 - hard - clamp((pace - 6) / 6) * 0.15)
}
// What to tell someone about their timing, if it was off.
export const timing = (lead, sharp) => (lead < 0.03 ? 'Late' : lead > early(sharp) + 0.1 ? 'Early' : '')
// A point across from you, in the direction you look. face: [u, w], any length. deep: metres past the net. inset: how far inside
// the side line it is kept, or below 0 how far past it you can send it.
function across(from, face, deep, inset = 0.5) {
  const s = -sign(sideOf(from.u)),
    go = Math.max(0.25, face[0] * s),
    w = from.w + (face[1] / go) * (deep + Math.abs(from.u))
  return { u: s * deep, w: clamp(w, inset - COURT.wide, COURT.wide - inset) }
}

// Tempo is how long the one hitting has. A quick set is hardly above the net, and they are already in the air for it. A high
// one gives everybody time, the block too. top: how high it goes, in metres. takes: seconds until it is hit, about.
export const TEMPO = [
  null,
  { name: 'Quick', top: 2.98, takes: 0.63 },
  { name: 'Medium', top: 3.9, takes: 1.1 },
  { name: 'High', top: 5.3, takes: 1.57 },
]
export const ZONES = ['left', 'middle', 'right', 'pipe']
const QUICK = 3.2 // metres from the net. From further back than this a quick set is not on
export const PIPE = 3.05 // metres from the net. A back row player hits from behind the 3 m line
// The sets you can call in Advanced, by number: the one you set, or as a hitter the one you want. The same key again gives the next
// one it has. gap: metres in front of the setter, below 0 behind them. 0 is no call, which is what Beginner has.
export const SETS = [
  null,
  { key: 0, name: 'Left', zone: 'left', tempo: 2 },
  { key: 0, name: 'High left', zone: 'left', tempo: 3 },
  { key: 1, name: '51', zone: 'middle', tempo: 1, gap: 0.9 },
  { key: 1, name: '31', zone: 'middle', tempo: 1, gap: 2.6 },
  { key: 1, name: '61', zone: 'middle', tempo: 1, gap: -0.9 },
  { key: 2, name: 'Right', zone: 'right', tempo: 2 },
  { key: 2, name: 'High right', zone: 'right', tempo: 3 },
  { key: 3, name: 'Pipe', zone: 'pipe', tempo: 2 },
  { key: 3, name: 'High pipe', zone: 'pipe', tempo: 3 },
]
// The call after a key is pressed. now: the call you have.
export function nextSet(now, key) {
  const own = SETS.flatMap((s, i) => (s?.key === key ? [i] : []))
  return own[(own.indexOf(now) + 1) % own.length] ?? now
}
export const setFor = zone =>
  Math.max(
    1,
    SETS.findIndex(s => s?.zone === zone),
  )
export const canQuick = from => Math.abs(from.u) <= QUICK
// Where a set to a zone is hit. from: where it is set. mate: whoever is there, if it matters where they are. gap: as in SETS.
export function hitAt(side, zone, from, mate, gap) {
  if (zone === 'pipe') return spot(side, PIPE, mate ? clamp(left(side, mate.w), -2, 2) : 0)
  if (gap !== undefined) return spot(side, 0.8, clamp(left(side, from.w) + gap, 0.6 - COURT.wide, COURT.wide - 0.6))
  const l = mate
    ? left(side, mate.w)
    : zone === 'left'
      ? COURT.wing
      : zone === 'right'
        ? -COURT.wing
        : left(side, from.w) + 1.1 // just in front of the setter
  return spot(
    side,
    zone === 'middle' ? 0.8 : 0.95,
    clamp(l, zone === 'middle' && !mate ? -1.6 : -3.9, zone === 'middle' && !mate ? 1.8 : 3.9),
  )
}
// from: { u, y, w } where it is touched. face: the way you look, as [u, w]. o: { q, held, last, pitch, wild } where held is
// that you kept the button down, last that it has to go over now, and wild two numbers from -1 to 1 for what goes wrong. n is how
// many touches your side has had: the first goes to the setter, and the second to a hitter at a tempo. zone, gap and mate say which,
// so a set never depends on where you look and you can set behind you. dump: a tip on the second touch, which goes as low as gets it
// over from there. sharp: Advanced, where a mistake costs more, and a hit can go into the net or out.
export function play(kind, from, face, o = {}) {
  const {
      q = 1,
      held = false,
      last = false,
      pitch = 0,
      wild = [0, 0],
      n = 0,
      tempo = 3,
      zone = 'left',
      mate,
      gap,
      sharp = false,
      dump = false,
    } = o,
    side = sideOf(from.u),
    s = sign(side),
    long = Math.hypot(face[0], face[1]) || 1,
    [fu, fw] = [face[0] / long, face[1] / long],
    miss = (1 - q) * (sharp ? 3.4 : 2.6)
  if (kind === 'spike' || kind === 'tip') {
    const hit = sharp ? lerp(8.7, 3, clamp((0.02 - pitch) / 0.55)) : lerp(7, 3.4, clamp((-pitch - 0.12) / 0.5)),
      to = across(from, [fu, fw], kind === 'tip' ? 2.6 : hit, sharp ? -0.6 : 0.5)
    to.w += wild[1] * miss * 0.8
    to.u += -s * wild[0] * miss * (sharp ? 1.6 : 0.7)
    if (kind === 'tip')
      for (let up = dump ? 0.3 : 0.75; ; up += 0.15) {
        const go = loft(from, to, Math.max(from.y, NET.top) + up)
        if (up >= 0.75 || fall(go).over > NET.top + 0.25) return go
      }
    const high = clamp((from.y - 2.45) / 0.55)
    const room = sharp ? lerp(-0.6, 0.09, clamp(q * 1.35)) : lerp(-0.12, 0.09, clamp(q * 1.6))
    return spike(from, to, lerp(12, 17, q) + 3.5 * high * q, 0.85, room)
  }
  if (held || last) {
    const to = across(from, [fu, fw], held && !last ? 6.6 : 5.6)
    to.u += -s * wild[0] * miss
    to.w += wild[1] * miss
    return loft(from, to, kind === 'set' ? 3.9 : 4.4)
  }
  if (n === 1) {
    // Off the arms it is only ever a high one, and not as exact.
    const t = kind !== 'set' ? 3 : tempo === 1 && !canQuick(from) ? 2 : tempo,
      off = miss * (kind === 'set' ? [0, 0.55, 0.75, 1][t] : 1.25),
      to = { ...hitAt(side, zone, from, mate, gap), y: 2.7 }
    to.u = s * clamp(Math.abs(to.u) + wild[0] * off, 0.3, 9)
    to.w += wild[1] * off
    // Set from up in the air a quick one goes higher, or the hitter would have no time.
    return loft(from, to, Math.max(TEMPO[t].top, kind === 'set' ? from.y + 0.45 : 0) + wild[1] * off * 0.15)
  }
  // Up to the setter, whichever way you look.
  const to = { ...spot(side, SETTER.d, SETTER.l), y: 2.2 }
  to.u = s * clamp(Math.abs(to.u) + wild[0] * miss, 0.3, 10)
  to.w += wild[1] * miss
  return loft(from, to, 4.9)
}
// How a bot serves. power: 0 to 1, and about half lands it well in.
export const serveDeep = power => lerp(-1.5, 12.5, power)
export function serve(from, face, power) {
  const deep = serveDeep(power),
    s = -sign(sideOf(from.u)),
    w = clamp(from.w + (face[1] / Math.max(0.25, face[0] * s)) * (Math.abs(from.u) + deep), -5.1, 5.1)
  return loft(from, { u: s * deep, w }, lerp(3.1, 4.4, clamp(power * 1.2)))
}
// A click: an easy one that always goes in, to the side you look at.
export const easyServe = (from, face) => loft(from, across(from, face, 5.8, 0.9), 4.3)
// Or you toss it up in front of you, high enough to run in, jump and swing at it. ahead: metres it comes down in front of you.
export const LIFT = { ahead: 1, top: 4.6, hold: 0.25 } // hold: seconds you hold the button for it
export function lift(from, face) {
  const long = Math.hypot(...face) || 1,
    [u, w] = face.map(v => (v / long) * LIFT.ahead)
  return loft(from, { u: from.u + u, w: from.w + w, y: 2.4 }, LIFT.top)
}
// The swing at it. jump: you are in the air, which makes it hard, with topspin. From the ground it floats over. o: as in play.
// Badly timed it can go long, wide or into the net. A click is there for whoever does not want that.
export function swing(from, face, jump, { q = 1, pitch = 0, wild = [0, 0], sharp = false } = {}) {
  const miss = (1 - q) * (sharp ? 5 : 3),
    to = across(from, face, lerp(COURT.long - (jump ? 1.4 : 1.8), 4.4, clamp((-pitch - 0.1) / 0.4)), sharp ? -0.5 : 0.5)
  to.u += Math.sign(to.u) * wild[0] * miss
  to.w += wild[1] * miss * 0.7
  if (!jump) return loft(from, to, 3.35 + (1 - q) * 0.9)
  // Two people have more ground to cover, so on the beach it is slower.
  return spike(from, to, lerp(14.5, COURT.front ? 22 : 16.5, q), 0.95, lerp(-0.45, 0.12, clamp(q * 1.4)))
}
// Up in front of you, to hit yourself.
export const toss = (from, face) => {
  const long = Math.hypot(...face) || 1
  return loft(from, { u: from.u + (face[0] / long) * 0.5, w: from.w + (face[1] / long) * 0.5, y: 2.4 }, 4.1)
}

// Hands over the net. b: { u, w, up }: where the one blocking stands, and how far off the ground. leap: how high a jump goes, and
// timed: how much of that makes it a well timed block. square: how much of the hands, from the middle, sends it straight back.
export const BLOCK = { half: 0.42, tall: 2.42, low: 0.75, near: 1.15, leap: 0.77, timed: 0.68, square: 0.84 }
// Well timed and square to the ball, it goes straight back down. Off the outside of the hands it flies off sideways, which near the
// line is a block-out. Too early or too late, or off the fingertips, it bounces up on the side of the one who blocked.
export function blocked(ball, was, b) {
  const s = Math.sign(b.u) || 1,
    at = s * 0.12,
    top = b.up + BLOCK.tall
  // Only a ball that comes at them from the other side, crossing the line of their hands on this step.
  if (Math.abs(b.u) > BLOCK.near || b.up < 0.12 || ball.vu * s <= 0) return null
  const before = (was.u - at) * s,
    after = (ball.u - at) * s
  if (before > RADIUS * 0.5 || after < -RADIUS) return null
  if (Math.abs(ball.w - b.w) > BLOCK.half + RADIUS * 0.6 || ball.y > top + RADIUS || ball.y < top - BLOCK.low)
    return null
  const edge = (ball.w - b.w) / BLOCK.half,
    fast = Math.hypot(ball.vu, ball.vy, ball.vw),
    timing = clamp(b.up / BLOCK.leap),
    out = { y: ball.y, w: ball.w, spin: 0 },
    past = at + s * RADIUS // clear of the hands, so they touch it once
  if (Math.abs(edge) > BLOCK.square)
    return {
      ...{ ...out, how: 'out', u: past },
      ...{ vu: s * (0.8 + fast * 0.16), vy: 1.6 + fast * 0.05, vw: Math.sign(edge) * (2.4 + fast * 0.3) },
    }
  if (timing < BLOCK.timed || ball.y > top - 0.06)
    return {
      ...{ ...out, how: 'up', u: past },
      ...{ vu: s * (0.6 + fast * 0.13), vy: 3.6 + (1 - timing) * 2.4, vw: ball.vw * 0.25 + edge * 1.2 },
    }
  return {
    ...{ ...out, how: 'down', u: s * 0.02 },
    ...{ vu: -s * (1.6 + fast * 0.3), vy: -3 - fast * 0.2, vw: ball.vw * 0.3 + edge * 1.6 },
  }
}

/* ---------- Rules ---------- */
export const WHY = ['', 'In', 'Out', 'Net', 'Under the net', 'Four touches', 'Two in a row', 'Block out', 'Blocked']
export const BEST = 15 // first to 15, by 2
const LINE = 0.07 // the ball only has to touch the line
export const inside = (u, w) => Math.abs(u) <= COURT.long + LINE && Math.abs(w) <= COURT.wide + LINE

// A rally, as everyone keeps it. touches: how many side has had. last: who touched it last, any value.
export const rally = () => ({ side: 0, touches: 0, last: null, kind: '', netted: false })
// Someone on a side touches it. Gives the rally after, and a number from WHY if that was a fault.
export function touched(r, side, who, kind) {
  const next = { side, touches: 1, last: who, kind, netted: false }
  if (kind === 'serve' || kind === 'lift') return { ...next, touches: 0, why: 0 }
  if (kind === 'toss') return { ...next, touches: 0, last: null, why: 0 }
  if (kind === 'block') return { ...next, touches: 0, last: null, why: 0 }
  if (r.side !== side || r.kind === 'serve') return { ...next, why: 0 }
  next.touches = r.touches + 1
  return { ...next, why: next.touches > 3 ? 5 : r.last !== null && r.last === who ? 6 : 0 }
}
// Whose touch it can be. A ball tossed up to serve is only for whoever tossed it, and a serve only for the other side.
export const mayTouch = (r, side, who) =>
  r.kind === 'lift' ? r.last === who : r.side !== side || (r.kind !== 'serve' && r.last !== who)
// It came down at (u, w). Gives { to: the side that wins the point, why }.
export function landed(r, u, w) {
  const at = sideOf(u)
  if (r.netted && at === r.side) return { to: 1 - r.side, why: 3 }
  const block = r.kind === 'block'
  if (!inside(u, w)) return { to: 1 - r.side, why: block ? 7 : 2 }
  return { to: 1 - at, why: block && at !== r.side ? 8 : 1 }
}
export const won = ([a, b]) => Math.max(a, b) >= BEST && Math.abs(a - b) >= 2

/* ---------- Who looks after the ball ---------- */
// Seconds from a point to the next serve: longer after a won game.
export const pause = score => (won(score) ? 4 : 1.9)
const LATE = 1.5 // seconds the one who looks after the ball may be late to say what happened
// Have they gone quiet, as when they look at another tab? A ball on the ground and a point that was called are followed by
// something at a known time. Otherwise nothing has to happen for a while, as while a bot walks to the serve.
function quiet({ phase, down, since, score }, clock) {
  if (phase === 'live' && down) return clock - down.at > LATE
  return clock - since > (phase === 'dead' ? pause(score) + LATE : 9)
}
// Is it me who says what the bots do and when a point is over? ids: the people who play. The owner touched the ball last, and when
// they are gone or quiet it is the lowest id of the others.
export function looksAfter(match, ids, me, clock) {
  const { owner } = match,
    gone = owner !== me && !ids.includes(owner)
  if (!gone && !quiet(match, clock)) return owner === me
  const next = ids.filter(id => id !== owner)
  return ids.includes(me) && me === Math.min(...(next.length ? next : ids))
}

/* ---------- Playing it by themselves ---------- */
// How a bot would play the ball, with n touches gone on its side: { kind, y } and where and when, or null.
export function chance(ball, side, n) {
  const s = sign(side),
    tries = [n === 2 && ['spike', 2.85], n > 0 && ['set', 2.05], ['bump', 0.8]]
  for (const go of tries) {
    if (!go) continue
    const f = fall(ball, go[1])
    if (!f || f.t < (go[0] === 'spike' ? 0.36 : 0.12)) continue
    if (go[0] === 'spike' && (f.u * s < 0.35 || f.u * s > (COURT.front ? 3.8 : 3.2) || Math.abs(f.w) > 4.8)) continue
    if (go[0] !== 'spike' && f.u * s < 0.1) continue // the net is in the way by then
    if (go[0] === 'set' && f.top < 2.7) continue
    return { kind: go[0], y: go[1], ...f }
  }
  return null
}

/* ---------- Over the line ---------- */
// Six numbers, each two in one: a signed part up to 4999, and a part after the point up to 9999. And a seventh for the serve.
export const BOTS = 12
export const PHASES = ['idle', 'held', 'live', 'dead']
const join = (p, q) => clamp(Math.round(p), -4999, 4998) + clamp(Math.round(q), 0, 9999) / 1e4
const part = v => {
  const p = Math.floor(v + 5e-5)
  return [p, Math.round((v - p) * 1e4)]
}
// m: { ball, phase, kind, who, by, side, touches, first, counts, why, score, seq, turns }. who: 0 for the sender or by, 1 to 12 for
// a bot. by: which player holds or touched it. first: who served, 0 or 1. turns: for each side the spot on the team, 0 to 5, whose
// turn it is to serve there, or -1 before their first one.
export const pack = m => [
  join(m.ball.vu * 100, m.ball.u * 100 + 5000),
  join(m.ball.vy * 100, m.ball.y * 100 + 1000),
  join(m.ball.vw * 100, m.ball.w * 100 + 5000),
  join(m.ball.spin * 1000, ((KINDS.indexOf(m.kind) * (BOTS + 1) + m.who) * 5 + m.touches) * WHY.length + m.why),
  join(m.score[0] * 100 + m.score[1], m.seq % 10000),
  join(PHASES.indexOf(m.phase) * 1000 + m.side * 100 + m.first * 10 + (m.counts ? 1 : 0), m.by % 10000),
  (m.turns[0] + 1) * 10 + m.turns[1] + 1,
]
// null when any of it makes no sense: it may come from somebody else's browser. Without turns if there were only six: a game
// server from before the seventh cuts it off, and it updates itself later than the site does.
export function unpack(n) {
  if (!Array.isArray(n) || n.length < 6 || n.length > 7) return null
  if (!n.every(v => Number.isFinite(v) && Math.abs(v) < 5000)) return null
  const [[vu, u], [vy, y], [vw, w], [spin, what], [points, seq], [state, by]] = n.map(part),
    turns = n.length > 6 ? [Math.floor(n[6] / 10) - 1, (n[6] % 10) - 1] : null,
    why = what % WHY.length,
    touches = Math.floor(what / WHY.length) % 5,
    hand = Math.floor(what / WHY.length / 5),
    who = hand % (BOTS + 1),
    kind = KINDS[Math.floor(hand / (BOTS + 1))],
    phase = PHASES[Math.floor(state / 1000)],
    side = Math.floor(state / 100) % 10,
    first = Math.floor(state / 10) % 10,
    score = [Math.floor(points / 100), points % 100],
    ball = new Ball(u / 100 - 50, y / 100 - 10, w / 100 - 50, vu / 100, vy / 100, vw / 100, spin / 1000)
  if (kind === undefined || !phase || state < 0 || points < 0) return null
  if (turns && (!Number.isInteger(n[6]) || !turns.every(t => t >= -1 && t < 6))) return null
  if (side > 1 || first > 1 || state % 10 > 1 || Math.max(...score) > 40 || Math.abs(ball.spin) > 1) return null
  if (Math.abs(ball.u) > 30 || Math.abs(ball.w) > 30 || ball.y < -3 || ball.y > 30 || ball.speed > 40) return null
  const all = { ball, phase, kind, who, by, side, touches, first, counts: state % 10 === 1, why, score, seq }
  return turns ? { ...all, turns } : all
}
// Is a message newer than what we have? The numbers go round after 9999. With two at once, the lower id wins on every screen.
export function newer(seq, from, mine, owner) {
  const ahead = (((seq - mine) % 10000) + 10000) % 10000
  return ahead ? ahead < 5000 : from < owner
}

// What each player says about themselves, when it changes: the spot on the team they have taken (0 to 5, in the order of ROLES
// in volley-team.js), and the set they call, an index into SETS.
export const packPlace = (role, call) => [role, call]
export function unpackPlace(n) {
  if (!Array.isArray(n) || n.length !== 2 || !n.every(Number.isInteger)) return null
  const [role, call] = n
  return role >= 0 && role < 6 && call >= 0 && call < SETS.length ? { role, call } : null
}

// Which game it is, an index into GAMES, and how many play on each side, people included: the game moves whoever is missing.
// n counts the changes, so that the newest one wins.
export const packTeams = ({ game, sizes, n }) => [game, ...sizes, n]
export function unpackTeams(v) {
  if (!Array.isArray(v) || v.length !== 4 || !v.every(Number.isInteger)) return null
  const [game, a, b, n] = v,
    { team } = GAMES[game] ?? {}
  return team && Math.min(a, b) >= 0 && Math.max(a, b) <= team && n > 0 && n < 10000 ? { game, sizes: [a, b], n } : null
}
// One more or one fewer player moved by the game on a side with some people on it. Gives the new sizes.
export function resize(sizes, side, by, people, team) {
  const next = [...sizes],
    bots = clamp(sizes[side] - people, 0, team)
  next[side] = clamp(people + bots + by, Math.min(people, team), team)
  return next
}
