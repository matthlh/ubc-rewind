import { mix } from '../../public/walk/engine/maths.js'
import { JUMP } from '../../public/walk/people/pace.js'
import * as V from '../../public/walk/play/volley-logic.js'
import * as T from '../../public/walk/play/volley-team.js'

const { Ball, COURT } = V,
  TOP = JUMP / 12 // seconds from the ground to the top of a jump

// A whole rally between bots, step by step, as the game plays it. nets: for every hit, who was up to block it as the ball got to
// the net, how far their hands were from it to the side, and how far the top of their jump was from that moment, in seconds.
export function rally(seed, good, people = [], seen = () => {}) {
  let i = seed * 7919,
    clock = 0,
    plan = null,
    end = null,
    set = null,
    net = null
  const any = () => mix(++i, seed) / 2 ** 32,
    bots = T.makeBots(),
    folk = T.lineup(people, bots, true),
    ball = new Ball(),
    S = { ball, phase: 'live', who: 0, rally: V.rally(), seq: seed * 100 },
    skill = () => good,
    pose = (b, name, s) => Object.assign(b, { act: name, until: clock + s, from: clock }),
    hits = [],
    nets = [],
    think = () => (plan = T.think(S, folk, clock, skill)),
    strike = (kind, go, b, give) => {
      const { why, ...r } = V.touched(S.rally, b.side, b.id, kind)
      hits.push({ kind, side: b.side, at: clock, tempo: give?.tempo, zone: give?.zone })
      seen(
        hits.at(-1),
        [0, 1].map(s => folk.filter(p => p.side === s)),
      )
      ball.put(go)
      if (kind === 'spike') net = { ...set, side: b.side, at: clock, hit: { u: go.u, w: go.w } }
      else net = null
      set = { tempo: give?.tempo, zone: give?.zone }
      S.rally = r
      S.seq++
      if (why) end = { to: 1 - b.side, why }
      think()
    }
  for (const b of bots) if (b.on) Object.assign(b, V.spot(b.side, ...T.ROLES[b.role][b.side ? 'take' : 'wait']))
  const first = folk.filter(p => p.side === 0 && p.bot).at(-1)
  Object.assign(first, { u: -COURT.long - 0.6, w: 1.2 })
  strike('serve', T.serveFrom(first, 0, any), first)
  while (!end && clock < 120) {
    clock += 1 / 60
    for (let k = 0; k < 2 && !end; k++) {
      const was = { u: ball.u }
      ball.step(what => {
        if (what === 'net' && S.rally.side === V.sideOf(was.u)) S.rally.netted = true
        if (what === 'ground') end ??= V.landed(S.rally, ball.u, ball.w)
        else if (what === 'under') end ??= { to: 1 - S.rally.side, why: 4 }
        else think()
      })
      if (net && was.u * ball.u <= 0) {
        const up = bots.filter(b => b.on && b.side !== net.side && b.up > 0.12 && b.act === 'block')
        nets.push({
          ...net,
          took: clock - net.at,
          w: ball.w,
          up: up.map(b => ({ off: Math.abs(b.w - ball.w), late: b.from + TOP - clock, up: b.up })),
        })
        net = null
      }
      const b = !end && bots.find(b => b.on && b.up > 0.12 && b.act === 'block' && V.blocked(ball, was, b))
      if (b) strike('block', V.blocked(ball, was, b), b)
    }
    for (const b of bots) if (b.on) T.move(b, T.stand(b, S, plan, clock, skill), S, plan, clock, 1 / 60, pose)
    if (end || !plan?.who?.bot || clock < plan.at) continue
    const { who, give } = plan,
      done = T.touch(who, ball, plan, S.rally, folk, good, any)
    plan = null
    if (done) strike(done.kind, done.go, who, give)
  }
  return { hits, nets, end, clock }
}

// The setter on side 0 drops the second ball over, to somewhere on the other side. Do the bots there get it up?
export function dump(seed, good) {
  let i = seed * 7919,
    clock = 0
  const any = () => mix(++i, seed) / 2 ** 32,
    bots = T.makeBots(),
    folk = T.lineup([], bots, true),
    ball = new Ball(),
    S = { ball, phase: 'live', who: 0, rally: { ...V.rally(), touches: 1, last: 'b6', kind: 'bump' }, seq: seed },
    skill = () => good,
    pose = () => {},
    near = V.spot(0, V.SETTER.d + any() - 0.5, V.SETTER.l + any() - 0.5)
  for (const b of bots) if (b.on) Object.assign(b, V.spot(b.side, ...T.ROLES[b.role].wait))
  ball.put(V.loft({ u: -6, y: 0.8, w: any() * 4 - 2 }, { ...near, y: 2.5 }, 4.9))
  let plan = T.think(S, folk, clock, skill)
  const step = () => {
    clock += 1 / 60
    for (let k = 0; k < 2; k++) ball.step()
    for (const b of bots) if (b.on) T.move(b, T.stand(b, S, plan, clock, skill), S, plan, clock, 1 / 60, pose)
  }
  while (ball.vy > 0 || ball.y > 2.6) step()
  const from = { u: Math.min(-0.16, ball.u), y: ball.y, w: ball.w },
    wild = [any() * 2 - 1, any() * 2 - 1]
  ball.put(V.play('tip', from, [1, any() * 1.6 - 0.8], { q: 0.9, n: 1, dump: true, wild }))
  S.rally = V.touched(S.rally, 0, 'b1', 'tip')
  S.seq += 5000
  plan = T.think(S, folk, clock, skill)
  while (plan?.who && clock < plan.at) step()
  const done = plan?.who && T.touch(plan.who, ball, plan, S.rally, folk, good, any)
  return !!done && done.kind !== 'body'
}
