// The round map in the corner. It turns so that ahead is up, names what is around you, and opens the full map.
// Its black ring is a compass: marks all the way round, longer at the four directions, and an N in the gap at north.
import { INK, tilesOf, toScreen } from './map-tiles.js'
import { placesOf } from './map-places.js'
import {
  busAt,
  drawArrow,
  drawBus,
  drawDot,
  drawPerson,
  drawWay,
  drawYou,
  measure,
  spacer,
  wayAt,
  writeName,
} from './map-marks.js'
import { toEdge } from './waypoint-logic.js'

const NAMES = 4,
  FAR = 350,
  STILL = 140, // metres from you to the rim when you stand. A trial from 2026-12-29: it was 90
  FAST = 170,
  MARKS = 24, // round the ring, 15 degrees apart
  RING = '#182329'

// Pulls a point that is off the round map back to its rim.
export function toRim(x, y, cx, cy, r) {
  const d = Math.hypot(x - cx, y - cy)
  return d <= r ? [x, y] : [cx + ((x - cx) / d) * r, cy + ((y - cy) / d) * r]
}
// Slides a name w wide sideways until it fits in the round map. Null if it can't, or would end up off its building.
export function fit(x, y, w, h, cx, cy, r) {
  const dy = Math.abs(y - cy) + h / 2,
    room = dy < r ? Math.sqrt(r * r - dy * dy) - w / 2 : -1
  if (room < 0) return null
  const at = Math.max(cx - room, Math.min(cx + room, x))
  return Math.abs(at - x) > w * 0.6 ? null : at
}

// Where a direction sits on the ring: d is 0 for north and goes clockwise in radians, turn is how far the map is turned.
export const onRing = (d, turn, c, r) => [c + Math.sin(d + turn) * r, c - Math.cos(d + turn) * r]

export default function minimap(game) {
  const { $, el, me, state, others, phone } = game,
    tiles = tilesOf(game),
    named = placesOf(game).filter(p => p.b && !p.home),
    canvas = el('canvas'),
    node = el(
      'button',
      { type: 'button', className: 'minimap', ariaLabel: 'Open the map', onclick: () => game.openApp('map') },
      canvas,
    ),
    ctx = canvas.getContext('2d', { alpha: false }),
    ratio = Math.min(devicePixelRatio || 1, 2)
  $('hud').append(node)
  let size = 0,
    reach = STILL,
    names = [],
    chosen = 0,
    drawn = 0,
    was = ''
  // Its size comes from the page's styles, which change when a phone is turned.
  new ResizeObserver(() => {
    size = canvas.clientWidth
    canvas.width = canvas.height = Math.round(size * ratio)
    was = ''
    // Resizing wipes the picture, so fill it again before anyone sees.
    if (size) {
      choose()
      paint()
    }
  }).observe(canvas)

  // The nearest buildings, and of those the bigger ones. Not every frame, so the names do not flicker.
  function choose() {
    names = named
      .filter(p => p.b.year <= state.year || !p.b.year)
      .map(p => {
        const [x0, x1, z0, z1] = p.b.box,
          d = Math.hypot(Math.max(x0 - me.pos.x, 0, me.pos.x - x1), Math.max(z0 - me.pos.z, 0, me.pos.z - z1))
        return { p, d, s: d - Math.sqrt(p.size) * 0.5 }
      })
      .filter(o => o.d < reach)
      .sort((a, b) => a.s - b.s)
      .slice(0, 9)
      .map(o => o.p)
  }
  const lens = (size, k) => ({
    x: me.pos.x,
    z: me.pos.z,
    scale: (size / 2 / reach) * k,
    turn: me.yaw,
    w: size * k,
    h: size * k,
    cx: (size / 2) * k,
    // You stand a little low on it, since what is ahead matters more.
    cy: size * 0.6 * k,
  })
  // The squares around the start are drawn while the campus is still loading, not in your first steps.
  tiles.draw(ctx, lens(196, ratio))
  while (tiles.work());
  function paint() {
    const r = size / 2,
      inner = r - (phone ? 13 : 16),
      v = lens(size, 1),
      cy = v.cy,
      px = phone ? 9.5 : 11
    tiles.forget()
    tiles.draw(ctx, lens(size, ratio))
    ctx.save()
    ctx.scale(ratio, ratio)
    drawWay(ctx, v, wayAt(game), 3.5)
    const room = spacer()
    room(r, cy, 20, 22)
    // Where you are being led: a dot, or an arrow at the rim while it is further off.
    const led = game.waypoint?.at,
      goal = led && toScreen(v, led.x, led.z),
      off = goal && Math.hypot(goal[0] - r, goal[1] - r) > inner - 9,
      sign = off ? toEdge([r, cy], goal, r, r, inner - 11) : goal
    if (sign) room(...sign, 14, 14)
    let left = NAMES
    for (const p of names) {
      if (!left) break
      const [x, y] = toScreen(v, p.x, p.z),
        m = measure(ctx, p.name, px, 13),
        at = fit(x, y, m.w, m.h, r, r, inner - 4)
      if (at === null || !room(at, y, m.w, m.h)) continue
      writeName(ctx, m, at, y, px)
      left--
    }
    for (const o of others.people.values()) {
      if (!o.to) continue
      const [x, y] = toScreen(v, o.to.x, o.to.z)
      if (Math.hypot(x - r, y - r) < inner - 2) drawPerson(ctx, x, y, 3.5)
    }
    const bus = busAt(game)
    if (bus && Math.hypot(bus.x - me.pos.x, bus.z - me.pos.z) < FAR)
      drawBus(ctx, ...toRim(...toScreen(v, bus.x, bus.z), r, r, inner - 11), phone ? 6 : 7)
    if (off) drawArrow(ctx, ...sign, ...goal, phone ? 6 : 7)
    else if (sign) drawDot(ctx, ...sign, phone ? 5 : 6, INK.mark)
    drawYou(ctx, r, cy, 0, phone ? 6.5 : 7.5)
    ring(v.turn, r, inner)
    ctx.restore()
  }
  function ring(turn, r, inner) {
    const wide = r - inner,
      mid = inner + wide / 2
    ctx.beginPath()
    ctx.rect(0, 0, r * 2, r * 2)
    ctx.moveTo(r + inner, r)
    ctx.arc(r, r, inner, 0, Math.PI * 2)
    ctx.fillStyle = RING
    ctx.fill('evenodd')
    ctx.lineCap = 'butt'
    for (let i = 1; i < MARKS; i++) {
      const main = i % (MARKS / 4) === 0,
        d = (i * Math.PI * 2) / MARKS,
        long = wide * (main ? 0.29 : 0.14)
      // The two beside the N would touch it.
      if (i === 1 || i === MARKS - 1) continue
      ctx.beginPath()
      ctx.moveTo(...onRing(d, turn, r, mid - long))
      ctx.lineTo(...onRing(d, turn, r, mid + long))
      ctx.lineWidth = main ? 2 : 1.25
      ctx.strokeStyle = main ? '#fff' : '#9fb0b7'
      ctx.stroke()
    }
    // Always the right way up. On its side it would read as a Z.
    const [x, y] = onRing(0, turn, r, mid)
    ctx.font = `800 ${wide * 0.86}px Hanken, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = '#ff8d3a'
    ctx.fillText('N', x, y + wide * 0.31)
  }
  return {
    update(dt, now) {
      if (!state.started || !size || game.busy()) return
      // Further out when you are quick, so there is time to read what is coming.
      const want = STILL + (FAST - STILL) * Math.min(1, Math.max(0, me.speed - 4.5) / 13)
      reach += (want - reach) * (1 - Math.exp(-dt * 1.2))
      if (now - drawn < 30) return
      if (now - chosen > 700) {
        chosen = now
        choose()
      }
      // Nothing is drawn again while nothing has changed. Other people and the bus are checked now and then.
      const all = [me.pos.x * 5, me.pos.z * 5, me.yaw * 200, reach * 2, now / 500].map(Math.round).join()
      if (!tiles.work() && all === was) return
      was = all
      drawn = now
      paint()
    },
  }
}
