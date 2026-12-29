// A map you can drag, zoom and tap. The Map and Photos apps each put one on the phone.
import { tilesOf, toScreen, toWorld, trace, flat, INK } from './map-tiles.js'
import { placeAt, placesOf } from './map-places.js'
import {
  busAt,
  drawBus,
  drawDot,
  drawPerson,
  drawPin,
  drawWay,
  drawYou,
  keepIn,
  measure,
  spacer,
  wayAt,
  writeName,
  writePlate,
} from './map-marks.js'

const NEAR = 5,
  TAP = 7,
  ART = 1.1, // how far in you are, in pixels a metre, when art gets its name
  FRIENDS = 1.4 // and when other players get theirs

// above is what sits on top of the map, so no name is written under it.
// pick(place, at, near) runs on a tap; place is null on open ground, at is [x, z] and near is a fingertip in metres. over(g, view, map) paints between the map and its names.
export function campusMap(game, { pick, over, people = true, marks = true, above = [] }) {
  const { el, me, buildings, others, calm } = game,
    tiles = tilesOf(game),
    places = placesOf(game).filter(p => marks || !p.mark),
    named = places.filter(p => !p.home && !p.tucked).sort((a, b) => b.size - a.size),
    canvas = el('canvas', { tabIndex: 0 }),
    ctx = canvas.getContext('2d', { alpha: false }),
    ratio = Math.min(devicePixelRatio || 1, 2)
  canvas.setAttribute('role', 'application')
  canvas.setAttribute('aria-label', 'Map of campus. Drag or use the arrow keys to move, plus and minus to zoom')
  const all = buildings.reduce(
    (a, { box: b }) => [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3])],
    [Infinity, -Infinity, Infinity, -Infinity],
  )
  // scale is in screen pixels a metre here, and in the canvas's own pixels when it is drawn.
  const at = { x: me.pos.x, z: me.pos.z, scale: 0.9 }
  let w = 0,
    h = 0,
    stale = true,
    seen = 0,
    glide = null,
    selected = null,
    // Where the middle of the free part of the map is, when a panel covers one side.
    pad = { left: 0, bottom: 0 }
  const view = (k = 1) => ({
    x: at.x,
    z: at.z,
    scale: at.scale * k,
    turn: 0,
    w: w * k,
    h: h * k,
    cx: ((w + pad.left) / 2) * k,
    cy: ((h - pad.bottom) / 2) * k,
  })
  const least = () => Math.min(0.3, (Math.min(w, h) || 400) / 3400)
  function keep() {
    at.scale = Math.max(least(), Math.min(NEAR, at.scale))
    at.x = Math.max(all[0] - 200, Math.min(all[1] + 200, at.x))
    at.z = Math.max(all[2] - 200, Math.min(all[3] + 200, at.z))
    stale = true
  }
  function zoom(by, px = view().cx, py = view().cy) {
    const [x, z] = toWorld(view(), px, py)
    at.scale = Math.max(least(), Math.min(NEAR, at.scale * by))
    const [x2, z2] = toWorld(view(), px, py)
    at.x += x - x2
    at.z += z - z2
    keep()
  }
  function look(x, z, scale = at.scale) {
    if (calm || !w) {
      Object.assign(at, { x, z, scale })
      return keep()
    }
    glide = { from: { ...at }, to: { x, z, scale }, t: 0 }
  }

  /* ---- Drawing ---- */
  function paint() {
    const v = view(ratio)
    tiles.forget()
    tiles.draw(ctx, v)
    over?.(ctx, v, map)
    if (people) drawWay(ctx, v, wayAt(game), 4 * ratio)
    if (selected?.b) {
      ctx.save()
      ctx.translate(v.cx, v.cy)
      ctx.scale(v.scale, v.scale)
      ctx.translate(-v.x, -v.z)
      ctx.beginPath()
      for (const poly of selected.b.polys) trace(ctx, flat(poly))
      // Not over what somebody else painted on it.
      if (!over) {
        ctx.fillStyle = '#ff7a1a59'
        ctx.fill('evenodd')
      }
      ctx.lineWidth = 3.5 / at.scale
      ctx.strokeStyle = INK.ink
      ctx.stroke()
      ctx.restore()
    }
    ctx.save()
    ctx.scale(ratio, ratio)
    const flatView = view(),
      room = spacer(7, 5),
      put = (x, z) => toScreen(flatView, x, z)
    for (const box of covered) room(...box)
    const mine = put(me.pos.x, me.pos.z)
    room(...mine, 24, 24)
    // Room for these is taken first, and they are drawn last.
    const led = people ? game.waypoint?.at : null,
      pins = [selected && flag(selected, 14), led && led.name !== selected?.name && flag(led, 12.5)].filter(Boolean)
    for (const p of named) {
      if (p === selected) continue
      if (p.mark) nameArt(p)
      else nameBuilding(p)
    }
    for (const { x, y, m, nameAt, px, pin } of pins) {
      if (pin) drawPin(ctx, x, y)
      writePlate(ctx, m, ...nameAt, px)
    }
    if (people) {
      for (const o of others.people.values()) if (o.to) drawFriend(o)
      const bus = busAt(game)
      if (bus) drawBus(ctx, ...put(bus.x, bus.z))
    }
    drawYou(ctx, ...mine, me.yaw)
    ctx.restore()

    // The pin and name of a place that must stay clear at every zoom. A building big enough to see needs no pin.
    function flag(p, px) {
      const [x, y] = put(p.x, p.z),
        wide = p.b ? (p.b.box[1] - p.b.box[0]) * at.scale : 0,
        pin = wide < 60,
        out = pin ? 0 : wide / 2
      if (x < -out || y < -out || x > w + out || y > h + out) return null
      const m = measure(ctx, p.name, px),
        under = y + 10 + m.h / 2,
        low = under + m.h / 2 > h - 10 ? y - 38 - m.h / 2 : under,
        nameAt = keepIn(x, pin ? low : y, m.w + 14, m.h + 8, w, h)
      if (pin) room(x, y - 14, 24, 32)
      room(...nameAt, m.w + 14, m.h + 8)
      return { x, y, m, nameAt, px, pin }
    }
    function nameArt(p) {
      if (at.scale < ART) return
      const [x, y] = put(p.x, p.z)
      if (x < 0 || y < 0 || x > w || y > h) return
      const m = measure(ctx, p.name, 11),
        low = y + 9 + m.h / 2
      // The dot and its name take one spot together. With no room for the name, the dot stays if it is clear of others.
      if (keepIn(x, low, m.w, m.h, w, h, 0) && room(x, y + (5 + m.h) / 2, Math.max(m.w, 10), m.h + 13)) {
        drawDot(ctx, x, y)
        writeName(ctx, m, x, low, 11, '#53636b')
      } else if (room(x, y, 6, 6)) drawDot(ctx, x, y)
    }
    function nameBuilding(p) {
      const [x, y] = put(p.x, p.z),
        wide = (p.b.box[1] - p.b.box[0]) * at.scale,
        deep = (p.b.box[3] - p.b.box[2]) * at.scale
      if (x < -wide / 2 || y < -deep / 2 || x > w + wide / 2 || y > h + deep / 2) return
      const m = measure(ctx, p.name, 12.5)
      // Names of small buildings, and names of many lines, wait until you zoom in, or the middle of campus is all names.
      if (m.w > Math.max(46, wide * 2.3) || m.h > Math.max(28, deep * 1.8)) return
      const spot = keepIn(x, y, m.w, m.h, w, h, wide / 2, deep / 2)
      if (spot && room(...spot, m.w, m.h)) writeName(ctx, m, ...spot, 12.5)
    }
    // Names of players come after the names of places, so they only use room that is left.
    function drawFriend({ to, name }) {
      const [x, y] = put(to.x, to.z)
      if (x < 0 || y < 0 || x > w || y > h) return
      drawPerson(ctx, x, y)
      if (!name || at.scale < FRIENDS) return
      const m = measure(ctx, name, 11.5)
      for (const side of [1, -1]) {
        const beside = y + side * (9 + m.h / 2)
        if (!keepIn(x, beside, m.w, m.h, w, h, 0) || !room(x, beside, m.w, m.h)) continue
        return writeName(ctx, m, x, beside, 11.5, '#0f3d6e')
      }
    }
  }
  let last = 0
  function frame(now) {
    if (!canvas.isConnected) return
    requestAnimationFrame(frame)
    if (!w) return
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (glide) {
      glide.t = Math.min(1, glide.t + dt * 3.2)
      const k = 1 - (1 - glide.t) ** 3
      for (const n of ['x', 'z']) at[n] = glide.from[n] + (glide.to[n] - glide.from[n]) * k
      at.scale = glide.from.scale * (glide.to.scale / glide.from.scale) ** k
      if (glide.t === 1) glide = null
      keep()
    }
    // The bus and other people keep moving while you look.
    if (now - seen > 200) stale = true
    // As many squares as fit in a frame.
    for (const t = performance.now(); performance.now() - t < 9 && tiles.work();) stale = true
    if (!stale) return
    stale = false
    seen = now
    paint()
  }
  let covered = []
  function measureAbove() {
    const r = canvas.getBoundingClientRect()
    covered = [tools, credit, ...above].flatMap(n => {
      const b = n.getBoundingClientRect()
      if (!b.width) return []
      return [[b.left - r.left + b.width / 2, b.top - r.top + b.height / 2, b.width, b.height]]
    })
  }
  const watch = new ResizeObserver(() => {
    if (!canvas.isConnected) return watch.disconnect()
    w = canvas.clientWidth
    h = canvas.clientHeight
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
    measureAbove()
    keep()
    // Resizing wipes the picture, so fill it again before anyone sees.
    if (w) paint()
  })
  watch.observe(canvas)

  /* ---- Hands ---- */
  const down = new Map()
  let moved = 0,
    spread = 0
  const here = e => {
    const r = canvas.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  canvas.onpointerdown = e => {
    if (e.button) return
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {}
    glide = null
    if (!down.size) moved = 0
    down.set(e.pointerId, here(e))
    spread = 0
  }
  canvas.onpointermove = e => {
    if (!down.has(e.pointerId)) return
    const [x0, y0] = down.get(e.pointerId),
      [x, y] = here(e)
    down.set(e.pointerId, [x, y])
    moved += Math.hypot(x - x0, y - y0)
    if (moved < TAP && down.size === 1) return
    at.x -= (x - x0) / at.scale / down.size
    at.z -= (y - y0) / at.scale / down.size
    if (down.size === 2) {
      const [a, b] = [...down.values()],
        d = Math.hypot(a[0] - b[0], a[1] - b[1])
      if (spread) zoom(d / spread, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
      spread = d
      moved = TAP
    }
    keep()
  }
  canvas.onpointerup = e => {
    if (!down.delete(e.pointerId) || moved >= TAP || down.size) return
    const [x, z] = toWorld(view(), ...here(e))
    pick?.(
      placeAt(at.scale < ART ? named.filter(p => p.b).concat(homes) : places, x, z, 16 / at.scale),
      [x, z],
      16 / at.scale,
    )
  }
  canvas.onpointercancel = e => down.delete(e.pointerId)
  const homes = places.filter(p => p.home)
  canvas.addEventListener(
    'wheel',
    e => {
      e.preventDefault()
      glide = null
      zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022)), ...here(e))
    },
    { passive: false },
  )
  canvas.onkeydown = e => {
    const step = 90 / at.scale,
      by = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]
    if (by) look(at.x + by[0] * step, at.z + by[1] * step)
    else if (e.key === '+' || e.key === '=') look(at.x, at.z, Math.min(NEAR, at.scale * 1.6))
    else if (e.key === '-') look(at.x, at.z, Math.max(least(), at.scale / 1.6))
    else return
    e.preventDefault()
  }
  const button = (text, label, onclick) =>
      el('button', { type: 'button', textContent: text, ariaLabel: label, onclick }),
    tools = el(
      'div',
      { className: 'map-tools' },
      button('+', 'Zoom in', () => look(at.x, at.z, Math.min(NEAR, at.scale * 1.8))),
      button('−', 'Zoom out', () => look(at.x, at.z, Math.max(least(), at.scale / 1.8))),
      button('You', 'Go back to where you are', () => look(me.pos.x, me.pos.z, Math.max(at.scale, 0.9))),
    ),
    credit = el(
      'p',
      { className: 'map-credit' },
      'UBC Campus + Community Planning. © ',
      el('a', {
        href: 'https://www.openstreetmap.org/copyright',
        target: '_blank',
        rel: 'noopener',
        textContent: 'OpenStreetMap contributors',
      }),
    )
  const map = {
    node: el('div', { className: 'map-view' }, canvas, tools, credit),
    canvas,
    places,
    look,
    get scale() {
      return at.scale
    },
    redraw: () => (stale = true),
    // Leaves room for a panel, so what you look at is not under it.
    pad(left, bottom) {
      if (pad.left === left && pad.bottom === bottom) return
      pad = { left, bottom }
      measureAbove()
      stale = true
    },
    // Call it after changing what lies on top of the map.
    select(p, move = true) {
      selected = p
      measureAbove()
      stale = true
      if (p && move) look(p.x, p.z, Math.max(at.scale, p.mark ? 2.4 : 1.5))
    },
  }
  // It starts once it is on the page.
  requestAnimationFrame(() => requestAnimationFrame(frame))
  return map
}
