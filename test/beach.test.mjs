import assert from 'node:assert/strict'
import test from 'node:test'
import { campus, walker } from './helpers/feet.mjs'

const world = campus(),
  { land } = world,
  trails = Object.fromEntries(land.beach.trails.map(t => [t.name, t.line]))

test('every trail can be walked down to the beach and back up', () => {
  for (const [name, line] of Object.entries(trails)) {
    const me = walker(world, line[0].x, line[0].z)
    for (const p of line) assert.ok(me.to(p.x, p.z, 0.6), `${name} down, at ${p.x | 0}, ${p.z | 0}`)
    assert.ok(land.at(me.pos.x, me.pos.z) < 10, name)
    for (const p of [...line].reverse()) assert.ok(me.to(p.x, p.z, 0.6), `${name} up, at ${p.x | 0}, ${p.z | 0}`)
  }
})

test('rails keep you on the stairs', () => {
  const line = trails['Trail 6'],
    a = line[90],
    b = line[91],
    l = Math.hypot(b.x - a.x, b.z - a.z)
  for (const s of [-1, 1]) {
    const me = walker(world, a.x, a.z)
    for (let i = 0; i < 60; i++) me.go((-(b.z - a.z) / l) * 4 * s, ((b.x - a.x) / l) * 4 * s)
    assert.ok(land.deck(me.pos.x, me.pos.z)?.d < 0)
  }
})

// Hops of `size` metres from one spot to the next. Returns every spot reached and which others it leads to.
function explore([x0, z0], size, inside, goal) {
  const key = (i, j) => `${i},${j}`,
    spot = ([i, j]) => [x0 + i * size, z0 + j * size],
    far = c => Math.hypot(spot(c)[0] - goal.x, spot(c)[1] - goal.z),
    seen = new Map([[key(0, 0), { at: [x0, z0], to: [] }]]),
    list = [[0, 0]]
  for (let n = 0; n < list.length; n++) {
    // With somewhere to be, look near it first.
    if (goal) {
      let best = n
      for (let k = n; k < list.length; k++) if (far(list[k]) < far(list[best])) best = k
      ;[list[n], list[best]] = [list[best], list[n]]
      if (far(list[n]) < 5) break
    }
    const [i, j] = list[n],
      [x, z] = spot(list[n])
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const next = [i + a, j + b],
        [p, q] = spot(next),
        k = key(...next)
      if (!inside(p, q) || !walker(world, x, z).to(p, q, 0.5, 6)) continue
      seen.get(key(i, j)).to.push(k)
      if (seen.has(k)) continue
      seen.set(k, { at: [p, q], to: [] })
      list.push(next)
    }
  }
  return seen
}

test('you can walk from Main Mall to the top of Trail 6', () => {
  const [top] = trails['Trail 6'],
    seen = explore([-60, -60], 3, (x, z) => x > -560 && x < 0 && z > -160 && z < 330, top)
  assert.ok([...seen.values()].some(({ at: [x, z] }) => Math.hypot(x - top.x, z - top.z) < 5))
})

test('the sand joins all four trails and has no traps', () => {
  const foot = trails['Trail 6'].at(-1),
    seen = explore([foot.x, foot.z], 4, (x, z) => x < 170 && land.at(x, z) < 10 && land.at(x, z) > 0.2),
    spots = [...seen.values()]
  assert.ok(spots.length > 8000, `${spots.length} spots`)
  for (const [name, line] of Object.entries(trails)) {
    const p = line.at(-1),
      gap = Math.min(...spots.map(({ at: [x, z] }) => Math.hypot(x - p.x, z - p.z)))
    assert.ok(gap < 4, `${name} ends ${gap.toFixed(1)} m from sand you can walk to`)
  }
  // Everywhere you can get to, you can get back from.
  const from = new Map([...seen.keys()].map(k => [k, []]))
  for (const [k, { to }] of seen) for (const t of to) from.get(t).push(k)
  const home = new Set(['0,0'])
  for (const k of home) for (const f of from.get(k)) home.add(f)
  // Those hops only go four ways. From the few spots that fail, look around properly.
  const safe = [...home].map(k => seen.get(k).at),
    traps = [...seen].filter(([k, { at }]) => {
      if (home.has(k)) return false
      for (let a = 0; a < 6.28; a += 0.26) {
        const me = walker(world, ...at)
        for (let t = 0; t < 40; t++) me.go(Math.cos(a) * 4, Math.sin(a) * 4)
        const close = safe.filter(([x, z]) => Math.hypot(x - me.pos.x, z - me.pos.z) < 5)
        if (close.some(s => walker(world, me.pos.x, me.pos.z).to(...s, 0.5))) return false
      }
      return true
    })
  assert.deepEqual(
    traps.map(([, { at }]) => at),
    [],
  )
})
