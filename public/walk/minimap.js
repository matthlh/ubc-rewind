// The round map in the corner. It turns so that ahead is up, names what is around you, and opens the full map.
import { tilesOf, toScreen } from './map-tiles.js'
import { placesOf } from './map-places.js'
import { busAt, drawBus, drawPerson, drawYou, measure, spacer, writeName } from './map-marks.js'

const NAMES = 4,
  FAR = 350,
  STILL = 90, // metres from you to the rim when you stand
  FAST = 170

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
    g = canvas.getContext('2d', { alpha: false }),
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
  tiles.draw(g, lens(184, ratio))
  while (tiles.work());
  function paint() {
    const r = size / 2,
      v = lens(size, 1),
      cy = v.cy,
      px = phone ? 9.5 : 11
    tiles.forget()
    tiles.draw(g, lens(size, ratio))
    g.save()
    g.scale(ratio, ratio)
    const room = spacer()
    room(r, cy, 20, 22)
    let left = NAMES
    for (const p of names) {
      if (!left) break
      const [x, y] = toScreen(v, p.x, p.z),
        m = measure(g, p.name, px, 13),
        at = fit(x, y, m.w, m.h, r, r, r - 7)
      if (at === null || !room(at, y, m.w, m.h)) continue
      writeName(g, m, at, y, px)
      left--
    }
    for (const o of others.people.values()) {
      if (!o.to) continue
      const [x, y] = toScreen(v, o.to.x, o.to.z)
      if (Math.hypot(x - r, y - r) < r) drawPerson(g, x, y, 3.5)
    }
    const north = toRim(...toScreen(v, me.pos.x, me.pos.z - 9999), r, r, r - 9)
    g.font = '800 11px Hanken, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.beginPath()
    g.arc(...north, 8, 0, 7)
    g.fillStyle = '#182329'
    g.fill()
    g.fillStyle = '#fff'
    g.fillText('N', north[0], north[1] + 0.5)
    const bus = busAt(game)
    if (bus && Math.hypot(bus.x - me.pos.x, bus.z - me.pos.z) < FAR)
      drawBus(g, ...toRim(...toScreen(v, bus.x, bus.z), r, r, r - 14), phone ? 6 : 7)
    drawYou(g, r, cy, 0, phone ? 6.5 : 7.5)
    g.restore()
  }
  return {
    update(dt, now) {
      if (!state.started || !size || game.busy()) return
      // Further out when you are quick, so there is time to read what is coming.
      const want = STILL + (FAST - STILL) * Math.min(1, Math.max(0, me.speed - 3) / 9)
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
