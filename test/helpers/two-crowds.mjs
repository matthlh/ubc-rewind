// Two browsers in one server: two crowds on the same clock, each at its own frame rate, with its own player in its own place.
import { Crowd } from '../../public/walk/crowd/crowd-walk.js'

const NEAR = 45 // metres. Close enough to both players that both draw everyone

// players: two of { x, z, fps, late, turns, most, faces }. late: how many seconds after the first one they arrive. turns: how far they
// walk up and down, in metres. faces: which way they look, so nobody turns up in front of them. act(crowds, seconds) runs every second. Gives how far apart each student was on the two screens,
// in metres, once for every second they were near both players. Infinity is somebody only one of them could see.
const sight =
  ({ x, z, faces }) =>
  (px, pz) => {
    const d = Math.hypot(px - x, pz - z)
    return faces !== undefined && d < 140 && (-(px - x) * Math.sin(faces) - (pz - z) * Math.cos(faces)) / d > 0.45
  }
export function twoCrowds({ net, plan, solid, from, minutes, players, act = () => {} }) {
  const all = players.map(p => ({ late: 0, turns: 0, ...p })),
    crowds = all.map(p => new Crowd(net, plan, solid, { most: p.most ?? 300, seen: sight(p) })),
    frames = all.map(() => 0),
    gaps = []
  const at = (p, s) => ({
    x: p.x + Math.sin((s * 1.4) / (p.turns || 1)) * p.turns,
    z: p.z,
    speed: p.turns ? 1.4 : 0,
  })
  for (let second = 1; second <= minutes * 60; second++) {
    all.forEach((p, i) => {
      for (; frames[i] / p.fps < second; frames[i]++) {
        const s = frames[i] / p.fps
        if (s < p.late) continue
        const others = all.filter(o => o !== p && s >= o.late).map(o => at(o, s))
        crowds[i].step(1 / p.fps, from + s / 60, at(p, s), others)
      }
    })
    act(crowds, second)
    // The first moments after somebody arrives are for finding their feet.
    if (second < Math.max(...all.map(p => p.late)) + 5) continue
    const [here, there] = crowds.map(c => new Map(c.people.map(p => [`${p.group?.seed} ${p.slot}`, p]))),
      both = p => all.every(o => Math.hypot(p.x - at(o, second).x, p.z - at(o, second).z) < NEAR)
    for (const [who, p] of here) {
      const q = there.get(who)
      if (both(p)) gaps.push(q ? Math.hypot(p.x - q.x, p.z - q.z) : Infinity)
    }
    for (const [who, q] of there) if (both(q) && !here.has(who)) gaps.push(Infinity)
  }
  return { crowds, gaps }
}
// The share of them that were at most this many metres apart.
export const within = (gaps, metres) => gaps.filter(g => g <= metres).length / gaps.length
