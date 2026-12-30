// Emotes for two: who does what when, and where the hands go. No drawing here, so it can be tested without a browser.
// Every browser plays the whole thing for both people by its own clock, so a slow line can't pull their hands apart.
// It only waits where one person's choice matters: pulling away from a high five, and rock paper scissors.
import { clamp, lerp, smooth, TAU } from '../engine/maths.js'

export const FIVE = 0,
  DAP = 1,
  RPS = 2,
  KINDS = ['five', 'dap', 'rps'],
  TITLES = ['High five', 'Dap', 'Rock paper scissors'],
  SIGNS = ['rock', 'paper', 'scissors']
export const CLOSE = 3, // metres from which you can join in
  ASKS = 14, // seconds a hand stays up for
  WINDOW = 0.9, // seconds to pull away in
  CHOOSE = 8, // seconds to pick rock, paper or scissors
  PATIENT = 5 // seconds to wait for what the other person chose, on a slow line
const LASTS = [1, 1.5, 4.4],
  // When their hands touch, or the signs show, in seconds from the start of the last stage.
  MOMENT = [0.25, 0.26, 1.75]
export const BUMP = 0.76 // and when the shoulders do, in a dap
export const momentOf = kind => MOMENT[kind]

/* ---------- Messages ---------- */
// Who may say what: how many numbers each message has, and what each must be.
const whole = most => v => Number.isInteger(v) && v >= 0 && v <= most,
  place = v => Number.isFinite(v) && Math.abs(v) < 5000,
  bits = whole(4095)
export const SAYS = {
  'pair-ask': [whole(2)], // I have my hand out for this kind
  'pair-yes': [whole(2)], // to them: let's
  'pair-on': [whole(2), place, place, v => place(v) && Math.abs(v) <= 7, v => place(v) && v >= 0 && v <= 4], // to them: kind, x, z, the way I face, seconds to walk there
  'pair-lock': [bits, bits, bits, bits, bits], // to them: I have picked, and this proves it without saying what
  'pair-show': [whole(2), bits, bits, bits, bits], // to them: what I picked, and the salt that proves it
  'pair-go': [whole(1)], // to them: 1 if I pulled my hand away
  'pair-off': [], // never mind
}
// Messages that are not about pairs are none of our business, so they pass.
export const fits = (k, n) =>
  !k.startsWith('pair-') ||
  (Object.hasOwn(SAYS, k) && n.length === SAYS[k].length && SAYS[k].every((good, i) => good(n[i])))

/* ---------- Rock paper scissors ---------- */
// 1 if a beats b, -1 if b beats a, 0 if they are the same.
export const beats = (a, b) => [0, 1, -1][(a - b + 3) % 3]
export const verdict = (a, b) => {
  const won = beats(a, b),
    [top, low] = won < 0 ? [b, a] : [a, b],
    word = SIGNS[top][0].toUpperCase() + SIGNS[top].slice(1)
  return won ? `${word} beats ${SIGNS[low]}` : `Both ${SIGNS[a]}`
}
// Each browser first sends a fingerprint of its pick, and the pick itself only once it has the other's fingerprint. So
// nobody can look before choosing, and nobody can change their mind after.
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
export const salted = (random = () => crypto.getRandomValues(new Uint16Array(4))) => [...random()].map(v => v & 4095)
// hash is hash() from codes.js. id is who picked, or someone could send your own fingerprint back to you.
export async function seal(id, pick, salt, hash) {
  const h = await hash(['pair', id, pick, ...salt].join(':'))
  return [0, 2, 4, 6, 8].map(i => DIGITS.indexOf(h[i]) * 64 + DIGITS.indexOf(h[i + 1]))
}
export const honest = async (seen, id, pick, salt, hash) =>
  (await seal(id, pick, salt, hash)).every((v, i) => v === seen[i])

/* ---------- One of them, from the first step to the last ---------- */
// near: they walk up. ready: hands are up, and either may still pull away. pick: both choose. act: it happens. over: done.
export class Pair {
  constructor(kind, spot, near = 0.8) {
    Object.assign(this, { kind, spot, near, stage: 'near', t: 0, a: null, b: null, why: '' })
  }
  get over() {
    return this.stage === 'over'
  }
  // The moment has come and gone.
  get met() {
    return this.stage === 'act' && this.t >= MOMENT[this.kind]
  }
  // Nobody can change their mind once the window has shut.
  get shut() {
    return this.stage === 'act' || (this.stage === 'ready' && this.t >= WINDOW)
  }
  choose(side, what) {
    if (this.over || this.stage === 'act' || this[side] !== null) return false
    this[side] = what
    return true
  }
  to(stage) {
    this.stage = stage
    this.t = 0
  }
  end(why = '') {
    if (this.over) return
    this.why = why
    this.to('over')
  }
  step(dt) {
    this.t += dt
    const both = this.a !== null && this.b !== null
    if (this.stage === 'near' && this.t >= this.near) this.to(['ready', 'act', 'pick'][this.kind])
    else if (this.stage === 'ready' && this.t >= WINDOW) {
      if (both) this.to('act')
      else if (this.t > WINDOW + PATIENT) this.end('slow')
    } else if (this.stage === 'pick') {
      if (both) this.to('act')
      else if (this.t > CHOOSE + PATIENT) this.end('slow')
    } else if (this.stage === 'act' && this.t >= LASTS[this.kind]) this.end('done')
  }
}

/* ---------- Where they stand ---------- */
export const ahead = yaw => [-Math.sin(yaw), -Math.cos(yaw)],
  right = yaw => [Math.cos(yaw), -Math.sin(yaw)]
const GAP = [0.84, 0.92, 1.12]
// How far apart they are, and how far each steps to their own left, so that their right hands meet in the middle.
export function room({ kind, stage, t }) {
  if (kind !== DAP) return { gap: GAP[kind], left: kind === FIVE ? 0.1 : 0.04 }
  // Hands first. Then they pull each other in, shoulder to shoulder, and step back.
  const k = stage === 'act' ? smooth(0.36, 0.7, t) * (1 - smooth(0.92, 1.26, t)) : 0
  return { gap: lerp(GAP[DAP], 0.4, k), left: lerp(0.08, 0.17, k), in: k }
}
// The place and way to face for side 'a' or 'b'. spot is the middle, and yaw the way a faces.
export function stand(spot, side, { gap, left }) {
  const yaw = spot.yaw + (side === 'b' ? Math.PI : 0),
    [dx, dz] = ahead(yaw),
    [rx, rz] = right(yaw)
  return { x: spot.x - (dx * gap) / 2 - rx * left, z: spot.z - (dz * gap) / 2 - rz * left, yaw }
}
// Halfway between two people who are about to meet, and how long the walk takes.
export function meeting(a, b, kind) {
  const spot = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, yaw: Math.atan2(a.x - b.x, a.z - b.z) },
    size = room({ kind }),
    far = Math.max(
      ...['a', 'b'].map((s, i) => Math.hypot(...((q, p) => [q.x - p.x, q.z - p.z])(stand(spot, s, size), [a, b][i]))),
    )
  // A high five and a dap are quick. Rock paper scissors takes its time.
  return { spot, near: kind === RPS ? clamp(far / 1.5 + 0.35, 0.7, 4) : clamp(far / 1.9 + 0.25, 0.5, 4) }
}

/* ---------- Where the hands go ---------- */
// A hand is where the middle of the palm is, which way the fingers point and which way the palm faces, all as
// [forward, right, up] from the point between the two people, at the height of their shoulders. curl closes the fingers and k
// is how much of the arm's own swing it replaces.
const hand = (at, fingers, palm, curl = 0.15, pole = [0.1, 0.9, -0.7]) => ({ at, fingers, palm, curl, pole, k: 1 }),
  line = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)),
  blend = (a, b, k) => ({
    at: line(a.at, b.at, k),
    fingers: line(a.fingers, b.fingers, k),
    palm: line(a.palm, b.palm, k),
    pole: line(a.pole, b.pole, k),
    curl: lerp(a.curl, b.curl, k),
    k: lerp(a.k, b.k, k),
    thumb: lerp(a.thumb ?? 0, b.thumb ?? 0, k),
  })
const FIST = 2.35
export { FIST }
// What one person does. mine and theirs are what each chose. Gives { right, left, twist, lean, nod, sign }: twist brings the
// right shoulder forward, lean tips them forward, and sign is what a rock paper scissors hand shows.
// already is how many seconds they have had their hand out for before this began, and wind how much they draw it back first.
export function hands({ kind, stage, t }, mine, theirs, { already = 0, wind: far = 1 } = {}) {
  const { gap, left, in: pull = 0 } = room({ kind, stage, t }),
    // From somewhere on their own body to the point between them.
    own = (f, r, h) => [f - gap / 2, r - left, h],
    out = { right: null, left: null, twist: 0, lean: 0, nod: 0, sign: null },
    act = stage === 'act',
    rest = { ...hand(own(0.08, 0.27, -0.6), [0.2, 0, -1], [0, -1, 0], 0.3), k: 0 }
  if (kind === FIVE) {
    const sway = act ? 0 : Math.sin(t * 5) * 0.012,
      // Far enough in front to see it yourself while you wait.
      up = hand(own(0.3, 0.15, 0.24 + sway), [-0.12, 0, 1], [1, 0, 0.1], 0.08),
      meet = hand([0, 0, 0.2], [0, -0.16, 1], [1, 0, 0], -0.2)
    if (!act) {
      const k = stage === 'near' ? smooth(0, 0.35, t + already) : 1
      out.right = blend(rest, up, k)
      out.twist = -0.12 * k
      return out
    }
    // A little back first, or there is nothing to swing.
    const wind = blend(
        up,
        hand(own(0.2, 0.17, 0.34), [-0.35, 0, 1], [1, 0, 0.3], 0.12),
        far * smooth(0, 0.1, t) * (1 - smooth(0.1, 0.25, t)),
      ),
      u = clamp((t - 0.08) / (MOMENT[FIVE] - 0.08)),
      // Slows a little before it lands.
      hit = lerp(u * u, smooth(0, 1, u), 0.6)
    if (mine) {
      // Goes for it like anyone would, then whips it back over the shoulder.
      const go = smooth(0.02, 0.19, t) * 0.62,
        back = hand(own(-0.02, 0.24, 0.42), [-0.75, 0.05, 0.75], [0.7, 0, 0.7], 0.25),
        away = smooth(0.13, 0.28, t)
      out.right = blend(blend(blend(wind, meet, go), back, away), rest, smooth(0.66, 0.94, t))
      out.twist = lerp(-0.12, -0.32, away) * (1 - smooth(0.66, 0.94, t))
      out.lean = -0.1 * away * (1 - smooth(0.62, 0.88, t))
      return out
    }
    // Hits a hand, springs back off it and drops. With nothing there it goes on through and down.
    const wide = hand(own(0.5, 0.0, -0.32), [0.85, -0.2, -0.45], [0.35, -0.3, -0.9], 0.15)
    out.right = blend(wind, meet, hit)
    if (theirs) {
      const past = smooth(0.23, 0.41, t)
      out.right = blend(out.right, wide, past)
      out.lean = 0.2 * past * (1 - smooth(0.55, 0.9, t))
    } else {
      out.right.at[0] -= 0.04 * smooth(MOMENT[FIVE], MOMENT[FIVE] + 0.09, t)
      out.lean = 0.06 * smooth(0.12, MOMENT[FIVE], t) * (1 - smooth(0.4, 0.85, t))
    }
    out.right = blend(out.right, rest, smooth(theirs ? 0.52 : 0.42, 0.95, t))
    out.twist = lerp(-0.12, 0.22, hit) * (1 - smooth(0.42, 0.95, t))
    return out
  }
  if (kind === DAP) {
    const low = hand(own(0.27, 0.27, -0.38), [0.8, 0, 0.45], [0, -1, 0], 0.15),
      // A little past each other, so the fingers close round the edge of the other hand and not through it.
      clasp = { ...hand([0.024, 0, -0.218 + 0.05 * pull], [0.72, 0, 0.69], [0, -1, 0], 0.1), thumb: 0 }
    if (!act) {
      out.right = blend(rest, low, stage === 'near' ? smooth(0, 0.4, t + already) : 1)
      return out
    }
    clasp.curl = lerp(0.1, 1.3, smooth(0.24, 0.35, t))
    clasp.thumb = 0.55 * smooth(0.24, 0.35, t)
    // A small shake before the pull.
    clasp.at[2] += Math.sin(clamp((t - 0.27) / 0.16) * TAU) * 0.02
    const wind = blend(
      low,
      hand(own(0.12, 0.34, -0.34), [0.7, -0.1, 0.6], [0, -1, 0], 0.1),
      Math.sin(clamp(t / 0.23) * Math.PI) * 0.5,
    )
    out.right = blend(wind, clasp, smooth(0.06, MOMENT[DAP], t))
    out.right = blend(out.right, rest, smooth(1.08, 1.44, t))
    out.twist = 0.6 * pull
    out.lean = 0.13 * pull
    out.nod = -0.1 * pull
    return out
  }
  // Fist on palm, three beats, and on the third the hand opens into the sign.
  const beat = act ? clamp(t / MOMENT[RPS]) * 3 : 0,
    shown = act ? smooth(MOMENT[RPS] - 0.12, MOMENT[RPS] + 0.04, t) : 0,
    lift = act && t < MOMENT[RPS] ? Math.sin((beat % 1) * Math.PI) * 0.17 : 0,
    down = act ? smooth(LASTS[RPS] - 0.5, LASTS[RPS] - 0.1, t) : 0,
    ready = stage === 'near' ? smooth(0, 0.4, t + already) : 1,
    fist = hand(own(0.33, 0.1, -0.27 + lift), [1, -0.25, 0.1], [-0.1, -1, 0], FIST),
    plate = hand(own(0.31, 0.06, -0.375), [0.55, 0.75, 0], [0, 0, 1], 0.1, [0, -0.9, -0.7])
  const open = [
    hand([-0.15, 0.03, -0.2], [1, -0.1, 0.05], [0, -1, 0], FIST),
    hand([-0.15, 0.03, -0.2], [1, -0.05, 0.05], [0, -0.12, -1], 0.03),
    hand([-0.2, 0.03, -0.2], [1, -0.05, 0.05], [0, -0.75, -0.66], FIST),
  ][mine ?? 0]
  out.right = blend(blend(blend(rest, fist, ready), open, shown), rest, down)
  out.left = blend({ ...plate, k: 0 }, plate, ready * (1 - shown))
  out.sign = act && t > MOMENT[RPS] - 0.05 && t < LASTS[RPS] - 0.35 ? (mine ?? 0) : null
  out.nod = -0.12 * ready * (1 - down)
  return out
}
// The hand you hold out while you wait for someone to join in.
export const waiting = (kind, t) => hands({ kind, stage: 'near', t }, null, null)

// The height of someone's shoulders out in the world. A body is a person from makePerson.
export const shoulder = body => body.position.y + 1.42 * body.scale.x * body.userData.bones.all.scale.x
// How far you see your own hand drawn back for the slap. All the way would take it off the screen.
export const OWN_WIND = 0.25
// The point someone's hands go by while they still have to walk: where the middle would be if they were in place already.
export function before(at, high, yaw, now) {
  const own = stand({ x: 0, z: 0, yaw }, 'a', room(now))
  return { x: at.x - own.x, y: high, z: at.z - own.z }
}
// Turns what hands() says for someone facing yaw into places and directions out in the world, which is what the pair pose in
// limbs-motion.js wants. mid is the point between the two people, at the height of their shoulders.
export function outside(plan, yaw, mid) {
  const [fx, fz] = ahead(yaw),
    [rx, rz] = right(yaw),
    way = ([f, r, h]) => [fx * f + rx * r, h, fz * f + rz * r],
    put = h => {
      if (!h) return null
      const [x, y, z] = way(h.at)
      return {
        ...h,
        at: [mid.x + x, mid.y + y, mid.z + z],
        fingers: way(h.fingers),
        palm: way(h.palm),
        pole: way(h.pole),
      }
    }
  return { ...plan, right: put(plan.right), left: put(plan.left) }
}
