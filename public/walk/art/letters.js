// Plain capital letters as solid shapes, for names that stand up by themselves. Each is drawn as strokes in a box one unit high.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const bend = (cx, cy, rx, ry, a, b, n = 7) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = ((a + ((b - a) * i) / n) * Math.PI) / 180
    return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]
  })
// [width, ...strokes]. A stroke is a list of points.
const H = 0.92,
  L = 0.08
const SHAPES = {
  A: [0.7, [[0.06, L], [0.35, H], [0.64, L]], [[0.17, 0.34], [0.53, 0.34]]], // prettier-ignore
  B: [0.62, [[0.08, L], [0.08, H]], [[0.08, H], [0.33, H], ...bend(0.33, 0.71, 0.19, 0.21, 90, -90), [0.08, 0.5]], [[0.08, L], [0.35, L], ...bend(0.35, 0.29, 0.21, 0.21, -90, 90), [0.08, 0.5]]], // prettier-ignore
  C: [0.7, bend(0.42, 0.5, 0.34, 0.42, 50, 310, 12)],
  E: [0.56, [[0.08, L], [0.08, H]], [[0.08, H], [0.52, H]], [[0.08, 0.5], [0.46, 0.5]], [[0.08, L], [0.52, L]]], // prettier-ignore
  F: [0.54, [[0.08, L], [0.08, H]], [[0.08, H], [0.5, H]], [[0.08, 0.5], [0.44, 0.5]]], // prettier-ignore
  H: [0.68, [[0.08, L], [0.08, H]], [[0.6, L], [0.6, H]], [[0.08, 0.5], [0.6, 0.5]]], // prettier-ignore
  I: [0.18, [[0.09, L], [0.09, H]]], // prettier-ignore
  L: [0.54, [[0.08, H], [0.08, L]], [[0.08, L], [0.5, L]]], // prettier-ignore
  M: [0.84, [[0.08, L], [0.12, H], [0.42, 0.24], [0.72, H], [0.76, L]]], // prettier-ignore
  N: [0.7, [[0.08, L], [0.08, H], [0.62, L], [0.62, H]]], // prettier-ignore
  O: [0.8, bend(0.4, 0.5, 0.33, 0.42, 0, 360, 18)],
  P: [0.6, [[0.08, L], [0.08, H]], [[0.08, H], [0.33, H], ...bend(0.33, 0.69, 0.2, 0.23, 90, -90), [0.08, 0.46]]], // prettier-ignore
  R: [0.62, [[0.08, L], [0.08, H]], [[0.08, H], [0.33, H], ...bend(0.33, 0.7, 0.2, 0.22, 90, -90), [0.08, 0.48]], [[0.3, 0.48], [0.56, L]]], // prettier-ignore
  S: [0.58, [...bend(0.29, 0.71, 0.2, 0.21, 30, 270, 9), ...bend(0.29, 0.29, 0.21, 0.21, 90, -150, 9)]],
  T: [0.62, [[0.02, H], [0.6, H]], [[0.31, H], [0.31, L]]], // prettier-ignore
  U: [0.68, [[0.08, H], [0.08, 0.36], ...bend(0.34, 0.34, 0.26, 0.26, 180, 360, 9), [0.6, H]]], // prettier-ignore
  V: [0.7, [[0.05, H], [0.35, L], [0.65, H]]], // prettier-ignore
  Y: [0.68, [[0.05, H], [0.34, 0.48], [0.63, H]], [[0.34, 0.48], [0.34, L]]], // prettier-ignore
  Z: [0.62, [[0.05, H], [0.56, H], [0.06, L], [0.58, L]]], // prettier-ignore
}
const WIDE = 0.15,
  GAP = 0.22,
  SPACE = 0.42
export const known = text => [...text].every(c => c === ' ' || SHAPES[c])
// Where each letter goes, in units of its height: { c, at: its middle }. The whole line is centred on 0.
export function line(text) {
  const list = []
  let x = 0
  for (const c of text) {
    const wide = c === ' ' ? SPACE : SHAPES[c][0]
    if (c !== ' ') list.push({ c, at: x + wide / 2 })
    x += wide + GAP
  }
  const half = (x - GAP) / 2
  return { list: list.map(l => ({ ...l, at: l.at - half })), wide: half * 2 }
}
// One letter, high metres tall and deep metres thick, standing on y = 0 with its middle at x = 0, facing +z.
export function letter(c, high, deep) {
  const [wide, ...strokes] = SHAPES[c],
    parts = []
  for (const s of strokes)
    for (let i = 1; i < s.length; i++) {
      const [a, b] = [s[i - 1], s[i]],
        long = Math.hypot(b[0] - a[0], b[1] - a[1]) + WIDE * (s.length > 6 ? 0.45 : 0.98)
      parts.push(
        new THREE.BoxGeometry(long * high, WIDE * high, deep)
          .rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0]))
          .translate(((a[0] + b[0]) / 2 - wide / 2) * high, ((a[1] + b[1]) / 2) * high, 0),
      )
    }
  return mergeGeometries(parts)
}
