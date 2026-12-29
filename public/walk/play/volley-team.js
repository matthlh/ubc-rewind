// Volleyball: the players on each side, six indoors or two on the beach. Who takes which spot, who goes for the ball, who the setter gives it to and at what tempo,
// who blocks, and how the players without a person move and play. No drawing here.
import { chance, clamp, mix } from '../engine/maths.js'
import { JUMP } from '../people/pace.js'
import * as V from './volley-logic.js'

const { COURT, left, sign, spot } = V
export const SIX = 6
export const RUN = 4.8 // m/s, how fast they get to the ball
// Everyone keeps one job for the whole rally, as teams do once the ball is served. Spots are [metres from the net, metres to
// the left]. take: when the other side serves. wait: while the ball is over there. ready: once we have passed it.
// The team a 5-1 has when the setter is in the back row: three hitters at the net, and the setter runs in from the back. Nobody
// rotates, so it is always this one. back: they play in the back row, so they do not block and hit from behind the 3 m line.
// says: what they do, for whoever picks it.
const SIXES = [
  {
    name: 'Setter',
    says: 'Set the second ball to a hitter',
    back: true,
    take: [1.6, -1],
    wait: [4.8, -3],
    ready: [V.SETTER.d, V.SETTER.l],
  },
  {
    name: 'Outside',
    says: 'Hit and block on the left',
    zone: 'left',
    take: [5.8, 3],
    wait: [1, 2.8],
    ready: [3.7, 3.6],
  },
  {
    name: 'Middle',
    says: 'Hit quick sets, and block in the middle',
    zone: 'middle',
    take: [2.4, 1],
    wait: [1, 0],
    ready: [2.7, 0.8],
  },
  {
    name: 'Opposite',
    says: 'Hit and block on the right',
    zone: 'right',
    take: [2.6, -3.6],
    wait: [1, -2.8],
    ready: [3.7, -3.6],
  },
  {
    name: 'Back outside',
    says: 'Pass, and hit the pipe from the back',
    zone: 'pipe',
    back: true,
    take: [5.8, -3],
    wait: [7.2, 0.2],
    ready: [6.2, 0],
  },
  { name: 'Libero', says: 'Pass and dig in the back', back: true, take: [6.8, 0], wait: [5.4, 3.1], ready: [5.4, 2.2] },
]
// On the beach either of the two passes, the other one sets, and the first one hits it. While the other side has the ball, one of
// them is at the net to block and the other one has the court behind.
const PAIR = [
  {
    name: 'Left',
    says: 'Pass, set and hit on the left',
    zone: 'left',
    take: [5, 2],
    wait: [4.6, 1.8],
    ready: [3.4, 2.3],
  },
  {
    name: 'Right',
    says: 'Pass, set and hit on the right',
    zone: 'right',
    take: [5, -2],
    wait: [4.6, -1.8],
    ready: [3.4, -2.3],
  },
]
export let ROLES = SIXES
const front = p => !!ROLES[p.role].zone && !ROLES[p.role].back
let FILL = [0, 1, 4, 3, 2, 5] // which spots are filled first when a team is not full
export function playGame(n) {
  V.playGame(n)
  ROLES = n ? PAIR : SIXES
  FILL = n ? [0, 1] : [0, 1, 4, 3, 2, 5]
}
// A team of four or fewer on the big court spreads out instead, from left to right.
const FEW = [
  [],
  [[5, 0]],
  ...[
    [[5.2, 2.1], [5.2, -2.1]],
    [[5.6, 2.6], [3, 0], [5.6, -2.6]],
    [[3.2, 2.8], [6.2, 1.6], [6.2, -1.6], [3.2, -2.8]],
  ], // prettier-ignore
]
const far = (a, b) => Math.hypot(a.u - b.u, a.w - b.w)

export const makeBots = looks =>
  Array.from({ length: V.BOTS }, (_, i) => ({
    ...{ slot: i + 1, id: `b${i + 1}`, side: i < SIX ? 0 : 1, role: i % SIX, look: looks?.[i] ?? i, body: null },
    ...{
      ...gate({ side: i < SIX ? 0 : 1, role: i % SIX }),
      rest: null,
      gone: true,
      up: 0,
      vy: 0,
      yaw: 0,
      speed: 0,
      act: '',
      until: 0,
      serving: 0,
    },
    ...{ bot: true, on: false, leapt: null },
  }))
// Where they come from and go to: behind the back line. Nobody is drawn once they are there.
const gate = b => ({ u: sign(b.side) * (COURT.long + 2), w: b.role % 2 ? -3.2 : 3.2 })

/* ---------- While nobody is playing ---------- */
// Two of them pepper, which is passing, setting and hitting a ball back and forth, and up to four sit on the benches. The rest
// are not there until a game starts, so that nobody stands around waiting for you.
export const BENCHES = [-3.6, 3.6].map(u => ({ u, w: 5.8 }))
export const REST = [
  ...[2.4, -2.4].map(w => ({ u: 4.5, w, pepper: true })),
  ...BENCHES.flatMap(b => [0.45, -0.45].map(d => ({ u: b.u + d, w: b.w, sit: true }))),
]
// Gives everyone who is on a team a place to wait, or null. They keep the one they have for as long as it is needed.
export function relax(bots, busy) {
  const team = bots.filter(b => b.in),
    want = busy ? [] : REST.filter(r => r.sit || team.length > 1).slice(0, team.length)
  for (const b of bots) if (!b.in || !want.includes(b.rest)) b.rest = null
  for (const r of want) {
    if (team.some(b => b.rest === r)) continue
    const free = team.filter(b => !b.rest)
    free.reduce((a, b) => (far(b, r) < far(a, r) ? b : a)).rest = r
  }
}
// A touch, how high the ball is for it, and how long it then flies to the other one. Three touches and two people, so each of
// them gets to do everything.
const BEATS = [
  { kind: 'bump', y: 0.85, takes: 1.15 },
  { kind: 'set', y: 2.1, takes: 1.05 },
  { kind: 'spike', y: 2.3, takes: 0.5 },
]
const ROUND = BEATS.reduce((sum, b) => sum + b.takes, 0)
// The ball t seconds in: where it is, and who (0 or 1) plays it next, how, and in how many seconds.
export function pepper(t) {
  let n = Math.floor(t / ROUND) * 3,
    into = t % ROUND
  while (into >= BEATS[n % 3].takes) into -= BEATS[n++ % 3].takes
  const now = BEATS[n % 3],
    next = BEATS[(n + 1) % 3],
    k = into / now.takes,
    // Each plays it a little in front of them.
    [a, b] = [n % 2, (n + 1) % 2].map(i => REST[i].w * 0.86)
  return {
    ...{ u: REST[0].u, w: a + (b - a) * k, y: now.y + (next.y - now.y) * k + 4.9 * now.takes ** 2 * k * (1 - k) },
    ...{ who: (n + 1) % 2, kind: next.kind, left: now.takes - into },
  }
}

/* ---------- Who plays ---------- */
// The court with room behind and beside it. A player may go that far for a ball or to serve.
export const inReach = p => Math.abs(p.u) < 13 && Math.abs(p.w) < 6.2
// You join by stepping onto the court, and are in until you walk away from it. Next to it, as on a bench, you only watch.
// joined: they play already.
export const plays = (p, joined) => inReach(p) && (joined || V.inside(p.u, p.w))
// Who serves for a side. The serve goes round the whole team in the order of ROLES, people and bots alike, and whoever has it keeps
// it while their side wins. turn: the spot of whoever has it, or -1 before that side's first serve. past: it goes on, to whoever
// comes after them. A spot that nobody has is left out. Gives nobody if there is no one on that side.
export function server(folk, side, turn, past = false) {
  const many = ROLES.length,
    from = turn < 0 ? 0 : turn + (past ? 1 : 0),
    wait = p => (((p.role - from) % many) + many) % many
  return folk.filter(p => p.side === side).sort((a, b) => wait(a) - wait(b))[0]
}

/* ---------- Who has which job ---------- */
// people: [{ id, n, side, role }], where role is the job they say they have. Two who want the same one: the lower n keeps it and
// the other gets the next free one. Bots have the rest. Gives everyone who is playing.
// sizes: how many play on each side, people included. in: they belong to the team, even while nobody is playing.
export function lineup(people, bots, busy, sizes = [COURT.team, COURT.team]) {
  const folk = [],
    many = ROLES.length
  for (const side of [0, 1]) {
    const taken = new Set()
    for (const p of people.filter(q => q.side === side).sort((a, b) => a.n - b.n)) {
      let role = (p.role ?? many - 1) % many
      for (let i = 0; i < many && taken.has(role); i++) role = (role + 1) % many
      taken.add(role)
      folk.push(Object.assign(p, { role }))
    }
    const free = FILL.filter(r => !taken.has(r)).slice(
      0,
      Math.max(0, sizes[side] - folk.filter(p => p.side === side).length),
    )
    for (const b of bots) {
      if (b.side !== side) continue
      b.in = free.includes(b.role)
      if ((b.on = busy && b.in)) folk.push(b)
    }
    const team = folk.filter(p => p.side === side),
      few = many > 2 && team.length <= 4
    team.sort((a, b) => ROLES[b.role].take[1] - ROLES[a.role].take[1])
    team.forEach((p, i) => (p.base = few ? FEW[team.length][i] : null))
  }
  return folk
}

/* ---------- What is about to happen ---------- */
// The one who should play a ball that comes down at c, n touches in. People are left what is near them.
export function taker(folk, side, c, last, n = 0) {
  let best = null,
    least = Infinity
  for (const p of folk) {
    if (p.side !== side || p.id === last) continue
    const d = far(p, c)
    let cost = d
    if (!p.bot) cost += d > [3, 4, 2.6][n] ? 2 : -1
    if (n === 0 && p.role === 0) cost += 2.5 // the setter wants the second one
    if (n === 1 && p.role === 0) cost -= 4
    if (n === 2 && front(p)) cost -= 0.8
    // One that comes down behind the 3 m line in the middle is the pipe.
    if (n === 2 && ROLES[p.role].zone === 'pipe' && Math.abs(c.u) > 2.4 && Math.abs(c.w) < 2.4) cost -= 4
    if (d / RUN > c.t + 0.3) cost += 6
    if (cost < least) {
      least = cost
      best = p
    }
  }
  return best
}
// Who gets it when nobody called: { to, zone, tempo, gap }. Worked out from seq, so it comes out the same on every screen, and as
// soon as the pass is up, so that you know it is coming to you. plain: a person sets who plays Beginner, so it is a medium one.
export function giving(plan, folk, seq, plain = false) {
  const roll = chance(mix(seq, 77)),
    from = { u: plan.u, w: plan.w },
    good = plan.kind === 'set' && V.canQuick(from) && Math.abs(plan.w) < 3,
    mates = folk.filter(p => p.side === plan.side && p.id !== plan.who?.id),
    person = mates.filter(p => !p.bot && Math.abs(p.u) < 7.5 && (p.call || ROLES[p.role].zone))
  if (person.length && roll() < 0.62) {
    const to = person[Math.floor(roll() * person.length)],
      { zone, tempo, gap } = V.SETS[to.call] ?? { zone: ROLES[to.role].zone, tempo: 2 }
    return { to, zone, gap, tempo: tempo === 1 && (!good || plain) ? 2 : tempo }
  }
  const odds = { left: 38, middle: good ? 32 : 5, right: 24, pipe: good ? 16 : 8 },
    open = mates.filter(p => p.bot && ROLES[p.role].zone)
  let r = roll() * open.reduce((sum, p) => sum + odds[ROLES[p.role].zone], 0),
    to = open[0]
  for (const p of open)
    if ((r -= odds[ROLES[p.role].zone]) < 0) {
      to = p
      break
    }
  if (!to) return null
  const { zone } = ROLES[to.role]
  if (plain) return { to, zone, tempo: 2 }
  if (zone === 'middle' && good) {
    const r = roll()
    return { to, ...V.SETS[r < 0.6 ? 3 : r < 0.85 ? 4 : 5] }
  }
  return { to, zone, tempo: zone === 'pipe' ? 2 : !good ? 3 : zone === 'right' ? 2 : roll() < 0.5 ? 2 : 3 }
}
// Who gets the ball that plan.who is about to set. A person who called one gives it to whoever hits there.
export function given(plan, folk, seq) {
  const who = folk.find(p => p.id === plan.who?.id) ?? plan.who,
    set = !who?.bot && V.SETS[who?.call]
  if (!set) return giving(plan, folk, seq, !who?.bot)
  const mates = folk.filter(p => p.side === plan.side && p.id !== who.id),
    to = mates.find(p => ROLES[p.role].zone === set.zone) ?? mates[0],
    { zone, tempo, gap } = set
  return to ? { to, zone, gap, tempo: tempo === 1 && !V.canQuick(plan) ? 2 : tempo } : null
}
const beach = () => ROLES.length === 2
export const NEAR = 3.4 // metres. A person this close to the net on the beach is the one who blocks
// The one who blocks on the beach, chosen as the ball goes over and again as the other side passes it, so that they are at the
// net before the set. With a person there: them if they are near the net, and otherwise the one the game moves goes up for them.
// Gives nobody when somebody is alone.
export function guard(folk, side) {
  const team = folk.filter(p => p.side === side),
    person = team.filter(p => !p.bot).sort((a, b) => Math.abs(a.u) - Math.abs(b.u))[0]
  if (team.length < 2) return null
  if (person && Math.abs(person.u) < NEAR) return person
  return team.find(p => p.bot && p.role === 1) ?? team.find(p => p.bot) ?? person
}
const SAVES = 0.5 // of the balls that a block sends straight down, how many get dug up, for a player of 0.5
export const PULL = 2.3 // metres. A set further off the net than this is not worth a block on the beach
const APART = 0.78, // metres from one pair of hands to the next, for two who go up together
  MIDDLE = 6 // metres past the net that most hits go
// Who goes up at the net against a hit: [{ b, w, jump, lead }]. A quick one leaves time for one blocker at most, a high one for two.
// w: where their hands go. lead: how long before the hit they jump. About 0.26 s is right. The better they are, the more often they
// go up, and the closer they get to both.
export function blockers(plan, folk, seq, skill) {
  const roll = chance(mix(seq, 31)),
    side = 1 - plan.side,
    // Where the ball gets to the net, which is not where it is hit: with six most hits are for the middle of the court. On the beach
    // the other one has the diagonal, and whoever blocks has the line.
    w = beach() ? plan.w : (plan.w * MIDDLE) / (MIDDLE + Math.abs(plan.u)),
    line = beach()
      ? [plan.guard].filter(p => p?.bot && Math.abs(plan.u) < PULL)
      : folk.filter(p => p.side === side && p.bot && front(p)).sort((a, b) => Math.abs(a.w - w) - Math.abs(b.w - w)),
    // A person who is there already keeps their place, and the others go up beside them.
    first = beach()
      ? null
      : folk.find(p => p.side === side && !p.bot && Math.abs(p.u) < 1.6 && Math.abs(p.w - w) < 1.4),
    up = line.slice(0, (plan.t > 0.95 ? 2 : 1) - (first ? 1 : 0)).map(b => {
      const good = skill(b, true),
        reads = (beach() ? 0.95 : plan.t < 0.75 ? 0.57 : plan.t < 1.25 ? 0.75 : 0.87) * Math.min(1, 0.55 + good * 0.75)
      return {
        b,
        off: (roll() - 0.5) * 0.5 * (1.3 - good),
        lead: 0.26 + (roll() - 0.5) * (0.81 - good * 0.36),
        jump: roll() < reads && Math.abs(b.w - w) / RUN + 0.12 < plan.t,
      }
    }),
    // With six, whoever does not go up is off the net for the tips. Two who do have the ball between them.
    out = up.filter(x => x.jump || beach()).sort((a, b) => a.b.w - b.b.w)
  return out.map(({ off, ...x }, i) => {
    const beside = first ? Math.sign(x.b.w - first.w) || 1 : i - (out.length - 1) / 2
    return { ...x, w: clamp((first?.w ?? w) + beside * APART + off, -4.2, 4.2) }
  })
}
// Who it will be set to. For a quick set the hitter runs in before it is set. A person can call another one until they touch it.
export function heed(plan, folk, seq) {
  plan.give = given(plan, folk, seq)
  plan.early = plan.give?.tempo === 1 ? plan.give.to : null
}
// match: { ball, rally, seq }. Gives { side, n, kind, u, w, t, at, from, out, who, give, block }, or null if nobody can get to it.
export function think(match, folk, clock, skill) {
  const { ball, rally } = match,
    down = V.fall(ball)
  if (!down || ball.down || rally.kind === 'lift') return null
  // One that would come down over there but is too low to get past the net is still this side's to save.
  const side = V.sideOf(down.over !== null && down.over < V.NET.top ? ball.u : down.u),
    ours = rally.side === side,
    n = ours && rally.kind !== 'block' ? rally.touches : 0,
    c = n < 3 && V.chance(ball, side, n)
  // A serve that comes down on their own side is lost already.
  if (!c || (ours && rally.kind === 'serve')) return null
  const plan = {
    side,
    n,
    ...c,
    from: clock,
    at: clock + c.t,
    out: V.sideOf(down.u) === side && !V.inside(down.u, down.w),
    give: null,
    early: null,
    block: [],
    guard: null,
    // They were waiting for a set. How long a dump on the second touch takes them to see, from 0 to 1.
    fooled:
      rally.kind === 'tip' && rally.touches === 2 && folk.filter(p => p.side === rally.side).length > 1
        ? chance(mix(match.seq, 59))()
        : 0,
  }
  // By the time it is hit they have their places.
  if (beach())
    plan.guard = match.guard = n === 2 && match.guard ? folk.find(p => p.id === match.guard.id) : guard(folk, 1 - side)
  plan.who = taker(folk, side, c, ours ? rally.last : null, n)
  // Off a good block it is on the ground before most people can move.
  if (rally.kind === 'block' && ball.vy < -2 && c.t < 0.45 && plan.who?.bot)
    if (chance(mix(match.seq, 53))() > SAVES * (0.5 + skill(plan.who))) return null
  if (n === 1 && plan.who) {
    heed(plan, folk, match.seq)
  }
  if (n === 2 && plan.kind === 'spike') plan.block = blockers(plan, folk, match.seq, skill)
  return plan
}

/* ---------- Where they go ---------- */
export const serveSpot = side => ({ u: sign(side) * (COURT.long + 0.6), w: 1.2 })
// match: { phase, who, first, rally }. Gives { u, w }, and go: it is theirs, or block: they are going up, if jump.
export function stand(bot, match, plan, clock, skill) {
  const { side } = bot,
    s = sign(side),
    job = ROLES[bot.role]
  if (!bot.on) return bot.rest ?? gate(bot)
  if (match.phase === 'held' && match.who === bot.slot) return serveSpot(side)
  const before = match.phase === 'held' || match.rally.kind === 'lift', // the serve
    serving = before && match.rally.side === side,
    waiting = spot(side, ...(bot.base ?? job.wait)),
    taking = spot(side, ...(bot.base ?? job.take))
  if (match.phase !== 'live' || before) return serving || match.phase === 'dead' ? waiting : taking
  if (!plan) return waiting
  if (plan.side !== side) {
    const up = plan.block.find(x => x.b === bot)
    if (up) return { u: s * 0.55, w: up.w, block: true, jump: up.jump, lead: up.lead }
    if (beach()) {
      const l = left(side, plan.w)
      // At the net before the set, in front of the ball.
      if (plan.guard?.id === bot.id && plan.n < 2) return { ...spot(side, 0.8, clamp(l * 0.6, -2.4, 2.4)), run: true }
      // A set too far from the net, or nobody at the net: the two of them share the court.
      if (plan.n < 2) return spot(side, 5.2, clamp(l * -0.2, -1, 1))
      if (!plan.guard || (plan.guard.bot && !plan.block.length)) return { ...spot(side, 4.6, job.wait[1]), run: true }
      // The other one has the rest of the court, behind and beside the block.
      return spot(side, 5, clamp(-l * 0.5, -2, 2))
    }
    // Front row, not blocking: off the net, for the tips.
    if (plan.n === 2 && front(bot)) return spot(side, 3, clamp(left(side, plan.w) * 0.5 + job.wait[1] * 0.5, -3.6, 3.6))
    return waiting
  }
  const base = match.rally.kind === 'serve' && match.rally.side !== side ? taking : waiting,
    good = skill(bot),
    slow = 0.3 - good * 0.15 + plan.fooled * (1.6 - good) * 0.6
  // Nobody moves the moment a ball is hit at them.
  if (plan.n === 0 && clock < plan.from + slow) return base
  if (plan.who === bot) {
    if (plan.out && plan.n === 0 && match.rally.side !== side) return base // it is going out
    return { u: plan.u + s * (plan.kind === 'spike' ? 0.45 : 0.3), w: plan.w, go: true }
  }
  if (plan.n < 2) {
    if (plan.early?.id === bot.id && plan.at - clock < 0.45) {
      const at = V.hitAt(side, plan.give.zone, plan, null, plan.give.gap)
      return { u: at.u + s * 0.5, w: at.w, run: true }
    }
    return { ...spot(side, ...job.ready), run: true }
  }
  // Somebody is hitting: close in behind them, in case it comes back off the block.
  const l = left(side, plan.w)
  return spot(side, front(bot) || !bot.role ? 2.8 : job.ready[0], clamp(job.ready[1] * 0.55 + l * 0.45, -3.8, 3.8))
}
// Where a person should be, to mark on the ground: where the game would send whoever has their job. A person at the net is sent to
// block, as only they can. Gives null while the ball is theirs.
export function post(p, match, plan, clock, skill) {
  if (match.phase === 'live' && plan?.who?.id === p.id) return null
  const { side } = p,
    [d, l] = ROLES[p.role].wait
  if (match.phase === 'live' && plan && plan.side !== side && plan.n === 2) {
    const at = left(side, plan.w)
    if (beach() && plan.guard?.id === p.id) return spot(side, 0.8, at)
    if (!beach() && front(p) && Math.abs(at - l) < 2.6) return spot(side, d, clamp(at, -3.8, 3.8))
  }
  return stand({ ...p, on: true, slot: -1 }, match, plan, clock, skill)
}
// Moves them there, and up for a hit or a block so that the top of the jump meets the ball. pose(name, seconds) is told.
export function move(b, to, match, plan, clock, dt, pose) {
  const du = to.u - b.u,
    dw = to.w - b.w,
    d = Math.hypot(du, dw),
    hurry = to.go || to.block || to.run ? RUN : b.on ? 3.6 : 1.8,
    pace = d > 0.05 ? Math.min(hurry, d * 7) : 0
  b.speed += (pace - b.speed) * (1 - Math.exp(-dt * 9))
  if (d > 0.02) {
    const step = Math.min(d, b.speed * dt)
    b.u += (du / d) * step
    b.w += (dw / d) * step
  }
  if (match.phase === 'live' && plan?.kind === 'spike' && b.up === 0 && b.leapt !== plan) {
    const wait = plan.at - clock
    if ((to.go && wait < 0.34 && d < 0.8) || (to.block && to.jump && wait < (to.lead ?? 0.26))) {
      b.vy = JUMP
      b.leapt = plan
      pose(b, to.block ? 'block' : 'spike', to.block ? 0.7 : 0.75)
    }
  }
  if (b.vy || b.up > 0) {
    b.up = Math.max(0, b.up + (b.vy - 6 * dt) * dt)
    b.vy -= 12 * dt
    if (!b.up) b.vy = 0
  }
  if (b.until < clock) b.act = ''
  // Getting ready for it.
  if (to.go && !b.act && plan.at - clock < 0.3 && plan.kind !== 'spike') pose(b, plan.kind, plan.at - clock + 0.4)
  return { du, dw, d }
}

/* ---------- What they do with it ---------- */
const towards = (from, w, deep) => [-sign(V.sideOf(from.u)), (w - from.w) / (deep + Math.abs(from.u))]
export function serveFrom(b, floor = 0, any = Math.random) {
  const s = sign(b.side),
    from = { u: b.u - s * 0.35, y: floor + 2.35, w: b.w },
    power = 0.52 + (any() - 0.5) * 0.22
  return V.serve(from, towards(from, (any() * 2 - 1) * 3.2, V.serveDeep(power)), power)
}
// b plays the ball as planned. good: 0 to 1. Gives { kind, go }, or null if it went past them.
export function touch(bot, ball, plan, rally, folk, good, any = Math.random) {
  if ((plan.out && plan.n === 0 && rally.side !== bot.side) || far(ball, bot) > (plan.n ? 1.25 : 0.95)) return null
  const s = sign(bot.side),
    from = { u: s * Math.max(0.16, ball.u * s), y: ball.y, w: ball.w },
    wild = [any() * 2 - 1, any() * 2 - 1],
    quick = ball.speed,
    last = plan.n === 2
  // Off the arms and away.
  if (any() < 0.03 + clamp((quick - 9) / 9) * (0.8 - 0.5 * good))
    return {
      kind: 'body',
      go: V.loft(from, { u: from.u + s * (wild[0] * 4 + 1.5), w: from.w + wild[1] * 6 }, from.y + 0.7),
    }
  let { kind } = plan
  if (!last) {
    // A hard one is not passed as well, and then there is no quick set.
    const q = 0.74 + good * 0.24 - (plan.n ? 0 : clamp((quick - 8) / 10) * 0.45),
      { give } = plan,
      mate = give && !give.to.bot ? give.to : undefined
    return {
      kind,
      go: V.play(kind, from, [-s, 0], {
        q,
        n: plan.n,
        tempo: give?.tempo,
        zone: give?.zone,
        gap: give?.gap,
        mate,
        wild,
      }),
    }
  }
  if (kind === 'spike' && any() > 0.35 + good * 0.62) kind = 'tip'
  // Back row players do not hit from in front of the 3 m line.
  if (kind === 'spike' && ROLES[bot.role].back && Math.abs(ball.u) < 2.6) kind = 'tip'
  // Where the fewest of them are, and often around whoever is up to block it. A person who blocks they do not see.
  const foes = folk.filter(p => p.side !== bot.side),
    hands = any() < good * 0.8 ? foes.filter(p => p.bot && p.act === 'block' && p.up > 0.1) : [],
    deep = kind === 'tip' ? 2.6 : 6
  let aim = 0,
    most = -Infinity
  const side = COURT.wide - 1.1
  for (let w = -side; w <= side + 0.1; w += side / 2) {
    const over = from.w + ((w - from.w) * Math.abs(from.u)) / (deep + Math.abs(from.u)), // as it crosses the net
      room =
        Math.min(...foes.map(p => Math.hypot(Math.abs(p.u) - deep, p.w - w)), 9) +
        any() * 3 * (1.2 - good) -
        (hands.some(p => Math.abs(p.w - over) < 0.5) ? 4 : 0)
    if (room > most) {
      most = room
      aim = w
    }
  }
  const q = 0.25 + good * 0.5
  return { kind, go: V.play(kind, from, towards(from, aim, deep), { q, n: 2, last, pitch: -0.15 - any() * 0.2, wild }) }
}
