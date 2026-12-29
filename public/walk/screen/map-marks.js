// The things that move on a map: you, other players and the 99. Also the pin on a place, and how names are written.
import { INK } from './map-tiles.js'

const FONT = 'Hanken, sans-serif'
// You, pointing the way you face. turn is how far the map itself is turned.
export function drawYou(g, x, y, yaw, size = 9) {
  g.save()
  g.translate(x, y)
  g.rotate(-yaw)
  g.beginPath()
  g.moveTo(0, -size * 1.25)
  g.lineTo(size * 0.88, size)
  g.lineTo(0, size * 0.5)
  g.lineTo(-size * 0.88, size)
  g.closePath()
  g.lineJoin = 'round'
  g.lineWidth = size * 0.55
  g.strokeStyle = '#fff'
  g.stroke()
  g.fillStyle = INK.mark
  g.fill()
  g.restore()
}
export function drawBus(g, x, y, size = 9) {
  g.beginPath()
  g.roundRect(x - size * 1.35, y - size, size * 2.7, size * 2, size * 0.5)
  g.fillStyle = '#0f3d6e'
  g.fill()
  g.lineWidth = 1.5
  g.strokeStyle = '#fff'
  g.stroke()
  g.fillStyle = '#fff'
  g.font = `800 ${size * 1.45}px ${FONT}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('99', x, y + size * 0.08)
}
export function drawPerson(g, x, y, size = 4.5) {
  g.beginPath()
  g.arc(x, y, size, 0, 7)
  g.fillStyle = '#fff'
  g.fill()
  g.lineWidth = 2
  g.strokeStyle = INK.ink
  g.stroke()
}
export function drawDot(g, x, y, size = 3, colour = INK.edge) {
  g.beginPath()
  g.arc(x, y, size, 0, 7)
  g.fillStyle = colour
  g.fill()
  g.lineWidth = 1.2
  g.strokeStyle = '#fff'
  g.stroke()
}
// A pin with its point on the place. It is the same size however far out you are.
export function drawPin(g, x, y, size = 9) {
  const top = y - size * 2.1
  g.beginPath()
  g.arc(x, top, size, Math.PI * 0.85, Math.PI * 0.15)
  g.lineTo(x, y)
  g.closePath()
  g.lineJoin = 'round'
  g.lineWidth = size * 0.5
  g.strokeStyle = '#fff'
  g.stroke()
  g.fillStyle = INK.mark
  g.fill()
  g.beginPath()
  g.arc(x, top, size * 0.36, 0, 7)
  g.fillStyle = '#fff'
  g.fill()
}
// Points off the map, toward (toX, toY).
export function drawArrow(g, x, y, toX, toY, size = 7) {
  g.save()
  g.translate(x, y)
  g.rotate(Math.atan2(toY - y, toX - x))
  g.beginPath()
  g.moveTo(size, 0)
  g.lineTo(-size * 0.7, size * 0.95)
  g.lineTo(-size * 0.7, -size * 0.95)
  g.closePath()
  g.lineJoin = 'round'
  g.lineWidth = 4
  g.strokeStyle = '#fff'
  g.stroke()
  g.fillStyle = INK.mark
  g.fill()
  g.restore()
}
export const busAt = game => game.mods.find(m => m.where)?.where() ?? null
// The way a feature is taking you along, if any: the first way() that answers. See mods.js.
export function wayAt(game) {
  for (const m of game.mods) {
    const line = m.way?.()
    if (line) return line
  }
  return null
}
// line is [x, z, x, z, ...] in metres and v is a map's view. wide is in the canvas's pixels.
export function drawWay(g, v, line, wide = 4) {
  if (!line || line.length < 4) return
  g.save()
  g.translate(v.cx, v.cy)
  g.rotate(v.turn)
  g.scale(v.scale, v.scale)
  g.translate(-v.x, -v.z)
  g.beginPath()
  g.moveTo(line[0], line[1])
  for (let i = 2; i < line.length; i += 2) g.lineTo(line[i], line[i + 1])
  g.lineWidth = wide / v.scale
  g.lineJoin = g.lineCap = 'round'
  g.strokeStyle = INK.mark
  g.stroke()
  g.restore()
}

// Breaks a name into short lines.
export function linesOf(name, most = 17) {
  const out = []
  for (const word of name.split(' ')) {
    const t = out.length ? `${out.at(-1)} ${word}` : word
    if (out.length && t.length <= most) out[out.length - 1] = t
    else out.push(word)
  }
  return out
}
const sizes = new Map()
export function measure(g, name, px, most) {
  const key = `${px}/${most}/${name}`
  if (!sizes.has(key)) {
    const lines = linesOf(name, most)
    g.font = `650 ${px}px ${FONT}`
    sizes.set(key, { lines, w: Math.max(...lines.map(l => g.measureText(l).width)), h: lines.length * px * 1.08 })
  }
  return sizes.get(key)
}
export function writeName(g, { lines, h }, x, y, px, colour = INK.ink) {
  g.font = `650 ${px}px ${FONT}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  g.lineWidth = px * 0.28
  g.strokeStyle = '#f7f9f9'
  g.fillStyle = colour
  lines.forEach((l, i) => {
    const at = y - h / 2 + (i + 0.5) * px * 1.08
    g.strokeText(l, x, at)
    g.fillText(l, x, at)
  })
}
// The name of the place you picked, on a plate, so it reads over anything.
export function writePlate(g, m, x, y, px) {
  g.beginPath()
  g.roundRect(x - m.w / 2 - 7, y - m.h / 2 - 4, m.w + 14, m.h + 8, 7)
  g.fillStyle = '#fff'
  g.fill()
  g.lineWidth = 1.5
  g.strokeStyle = INK.ink
  g.stroke()
  writeName(g, m, x, y, px)
}
// Moves a name in from the edges of a map wide by high, so none is cut off. Null if that takes it further from its place
// than (slackX, slackY).
export function keepIn(x, y, w, h, wide, high, slackX = Infinity, slackY = slackX, edge = 6) {
  const inX = Math.max(w / 2 + edge, Math.min(wide - w / 2 - edge, x)),
    inY = Math.max(h / 2 + edge, Math.min(high - h / 2 - edge, y))
  return Math.abs(inX - x) > slackX || Math.abs(inY - y) > slackY ? null : [inX, inY]
}
// Keeps names from running into each other. room(x, y, w, h) is true, and the spot taken, if nothing is there yet.
// gapX and gapY are the pixels left free around each.
export function spacer(gapX = 4, gapY = 2) {
  const taken = []
  return (x, y, w, h) => {
    const b = [x - w / 2 - gapX, y - h / 2 - gapY, x + w / 2 + gapX, y + h / 2 + gapY]
    if (taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) return false
    taken.push(b)
    return true
  }
}
