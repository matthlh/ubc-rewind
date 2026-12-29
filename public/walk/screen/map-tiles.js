// The campus drawn flat, from the same files the walk is built from. Squares of map are drawn once and kept, so moving,
// turning and zooming only ever copies pictures. The corner map and the full map share them.
import { pools } from '../art/plaza-logic.js'

export const TILE = 512,
  LEVELS = [0.125, 0.25, 0.5, 1, 2, 4, 8] // pixels for each metre

export const INK = {
  sea: '#a9bfca',
  land: '#dfe6e4',
  forest: '#b7cbb8',
  green: '#cbdcc4',
  road: '#ffffff',
  path: '#eef1ef',
  gravel: '#e3ddd0',
  tree: '#8fb092',
  home: '#cfd8db',
  place: '#f9faf9',
  edge: '#7d9098',
  ink: '#182329',
  mark: '#ff7a1a',
}
const LAYER = {
  road: 'road',
  path: 'path',
  concrete: 'path',
  gravel: 'gravel',
  lawn: 'green',
  bed: 'green',
  planted: 'green',
}
Object.assign(LAYER, { wild: 'forest', water: 'sea' })

/* ---------- Where things land on the screen ---------- */
// A view is { x, z, scale, turn, w, h, cx, cy }: the spot in metres that sits at cx, cy, in pixels a metre, turned by `turn`.
export function toScreen(v, x, z) {
  const c = Math.cos(v.turn),
    s = Math.sin(v.turn),
    dx = (x - v.x) * v.scale,
    dz = (z - v.z) * v.scale
  return [v.cx + dx * c - dz * s, v.cy + dx * s + dz * c]
}
export function toWorld(v, px, py) {
  const c = Math.cos(v.turn),
    s = Math.sin(v.turn),
    dx = (px - v.cx) / v.scale,
    dy = (py - v.cy) / v.scale
  return [v.x + dx * c + dy * s, v.z - dx * s + dy * c]
}
// The roughest drawing that still looks sharp.
export const levelFor = scale => {
  const i = LEVELS.findIndex(l => l >= scale * 0.75)
  return i < 0 ? LEVELS.length - 1 : i
}
// Every square of this level that the view can see, as [column, row].
export function squares(v, level) {
  const size = TILE / LEVELS[level],
    corners = [
      [0, 0],
      [v.w, 0],
      [0, v.h],
      [v.w, v.h],
    ].map(p => toWorld(v, ...p)),
    span = k => {
      const all = corners.map(p => p[k])
      return [Math.floor(Math.min(...all) / size), Math.floor(Math.max(...all) / size)]
    },
    [x0, x1] = span(0),
    [z0, z1] = span(1),
    out = []
  for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) out.push([i, j])
  return out
}

/* ---------- What there is to draw ---------- */
const boxOf = rings => {
  const b = [Infinity, Infinity, -Infinity, -Infinity]
  for (const r of rings)
    for (let i = 0; i < r.length; i += 2) {
      b[0] = Math.min(b[0], r[i])
      b[1] = Math.min(b[1], r[i + 1])
      b[2] = Math.max(b[2], r[i])
      b[3] = Math.max(b[3], r[i + 1])
    }
  return b
}
export const flat = poly => poly.map(r => r.flatMap(v => [v.x, v.y]))
// In the order they are painted, ground first.
export function shapesOf({ campus, world, buildings, project }) {
  const out = [],
    add = (ink, rings, more) => rings[0]?.length > 5 && out.push({ ink, rings, box: boxOf(rings), ...more })
  for (const { geometry: ctx } of campus.forest?.features ?? [])
    for (const poly of ctx.type === 'Polygon' ? [ctx.coordinates] : ctx.coordinates)
      add(
        'forest',
        poly.map(r => r.flatMap(([lng, lat]) => project(lng, lat))),
      )
  for (const list of [world.soft, world.hard, world.pools])
    for (const [kind, ...rings] of list ?? []) add(LAYER[kind] ?? 'path', rings)
  // The small pools in the planted terraces.
  if (world.pools?.some(p => p[0] === 'planted')) for (const ring of pools()) add('sea', [ring])
  for (const b of buildings) for (const poly of b.polys) add(b.home ? 'home' : 'place', flat(poly), { b })
  return out
}
export function trace(ctx, rings) {
  for (const r of rings) {
    ctx.moveTo(r[0], r[1])
    for (let i = 2; i < r.length; i += 2) ctx.lineTo(r[i], r[i + 1])
    ctx.closePath()
  }
}

const CELL = 256
export class Tiles {
  constructor(game) {
    this.shapes = shapesOf(game)
    this.land = game.land
    this.most = game.phone ? 28 : 56
    this.done = new Map()
    this.asked = new Map()
    this.cells = new Map()
    this.shapes.forEach((s, i) => this.bin(s.box, i, 0))
    this.trees = game.world.trees ?? []
    this.trees.forEach(([x, z], i) => this.bin([x, z, x, z], i, 1))
  }
  bin([x0, z0, x1, z1], i, kind) {
    for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++)
      for (let b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) {
        const key = `${a},${b}`
        if (!this.cells.has(key)) this.cells.set(key, [[], []])
        this.cells.get(key)[kind].push(i)
      }
  }
  within(x, z, size, kind) {
    const got = new Set()
    for (let a = Math.floor(x / CELL); a <= Math.floor((x + size) / CELL); a++)
      for (let b = Math.floor(z / CELL); b <= Math.floor((z + size) / CELL); b++)
        for (const i of this.cells.get(`${a},${b}`)?.[kind] ?? []) got.add(i)
    return [...got].sort((a, b) => a - b)
  }
  // The coast comes from the height of the ground.
  coast(ctx, x, z, size) {
    ctx.fillStyle = INK.land
    ctx.fillRect(x, z, size, size)
    if (this.land.flat) return
    const n = 65,
      step = size / (n - 1),
      c = Object.assign(document.createElement('canvas'), { width: n, height: n }),
      q = c.getContext('2d'),
      dots = q.createImageData(n, n),
      [r, gr, b] = [1, 3, 5].map(i => parseInt(INK.sea.slice(i, i + 2), 16))
    let any = false
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const wet = this.land.at(x + i * step, z + j * step) < 1
        any ||= wet
        dots.data.set([r, gr, b, wet ? 255 : 0], (j * n + i) * 4)
      }
    if (!any) return
    q.putImageData(dots, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(c, x - step / 2, z - step / 2, size + step, size + step)
  }
  render(level, i, j) {
    const k = LEVELS[level],
      size = TILE / k,
      x = i * size,
      z = j * size,
      canvas = Object.assign(document.createElement('canvas'), { width: TILE, height: TILE }),
      ctx = canvas.getContext('2d')
    ctx.setTransform(k, 0, 0, k, -x * k, -z * k)
    this.coast(ctx, x, z, size)
    ctx.lineWidth = Math.max(0.35, 0.9 / k)
    ctx.strokeStyle = INK.edge
    const near = this.within(x, z, size, 0)
      .map(n => this.shapes[n])
      .filter(({ box: b }) => b[2] > x && b[0] < x + size && b[3] > z && b[1] < z + size)
      .filter(({ box: b }) => Math.max(b[2] - b[0], b[3] - b[1]) * k > 1.2)
    let leaves = k < 1
    for (const s of near) {
      // Trees shade the ground but not the roofs.
      if (s.b && !leaves) {
        leaves = true
        this.plant(ctx, x, z, size)
      }
      ctx.beginPath()
      trace(ctx, s.rings)
      ctx.fillStyle = INK[s.ink]
      ctx.fill('evenodd')
      if (s.b) ctx.stroke()
    }
    if (!leaves) this.plant(ctx, x, z, size)
    return canvas
  }
  plant(ctx, x, z, size) {
    ctx.globalAlpha = 0.5
    ctx.fillStyle = INK.tree
    ctx.beginPath()
    for (const n of this.within(x - 3, z - 3, size + 6, 1)) {
      const [a, b] = this.trees[n]
      ctx.moveTo(a + 2.4, b)
      ctx.arc(a, b, 2.4, 0, 7)
    }
    ctx.fill()
    ctx.globalAlpha = 1
  }
  // Copies the map into place. Squares not drawn yet are asked for, and a rougher one stands in until then.
  draw(ctx, v) {
    const level = levelFor(v.scale),
      size = TILE / LEVELS[level],
      lap = 0.6 / v.scale
    ctx.save()
    ctx.fillStyle = INK.land
    ctx.fillRect(0, 0, v.w, v.h)
    ctx.translate(v.cx, v.cy)
    ctx.rotate(v.turn)
    ctx.scale(v.scale, v.scale)
    ctx.translate(-v.x, -v.z)
    for (const [i, j] of squares(v, level)) {
      const key = `${level}/${i}/${j}`,
        tile = this.done.get(key)
      if (tile) {
        this.done.delete(key)
        this.done.set(key, tile)
        ctx.drawImage(tile, i * size, j * size, size + lap, size + lap)
        continue
      }
      this.asked.set(key, [level, i, j])
      for (let up = 1; up <= level; up++) {
        const n = 2 ** up,
          a = Math.floor(i / n),
          b = Math.floor(j / n),
          rough = this.done.get(`${level - up}/${a}/${b}`)
        if (!rough) continue
        const part = TILE / n
        ctx.drawImage(
          rough,
          (i - a * n) * part,
          (j - b * n) * part,
          part,
          part,
          i * size,
          j * size,
          size + lap,
          size + lap,
        )
        break
      }
    }
    ctx.restore()
  }
  // Draws one square that is wanted, so no single frame does much. True if it drew something.
  work() {
    const next = this.asked.entries().next().value
    if (!next) return false
    const [key, at] = next
    this.asked.delete(key)
    if (this.done.has(key)) return this.work()
    this.done.set(key, this.render(...at))
    if (this.done.size > this.most) this.done.delete(this.done.keys().next().value)
    return true
  }
  // What was asked for in a view nobody is looking at any more is not worth drawing.
  forget() {
    this.asked.clear()
  }
}
let shared
export const tilesOf = game => (shared?.game === game ? shared : (shared = Object.assign(new Tiles(game), { game })))
