// The drawn faces: dot eyes, line eyebrows and a line mouth, all in one dark colour. Every piece is drawn once into one
// picture, and the shader that draws people reads it (limbs-shape.js), so a face costs no shapes and no extra draws, and a
// new expression only changes three numbers. Which face shows when is in faces-logic.js.
import * as THREE from 'three'
import { PRINT_SLOTS } from './prints.js'

// Drawn on a head 58 wide and 62 tall with 0, 0 in its middle, x to the right as you look at it and y down.
const oval = (x, y, a, b = a) => `M${x - a} ${y}a${a} ${b} 0 1 0 ${a * 2} 0a${a} ${b} 0 1 0 ${-a * 2} 0Z`
// line: a stroke with round ends. fill: filled in. The first of each is what someone has before anything happens.
// The shader cuts the face at these two heights, so eyebrows stay above the first and mouths below the second.
const BROWS_END = -8.6,
  MOUTH_STARTS = 3
export const PICTURES = {
  eyes: {
    dots: { fill: oval(-11, -4, 2.7) + oval(11, -4, 2.7) },
    wide: { fill: oval(-11, -4, 3.4) + oval(11, -4, 3.4) },
    arcs: { line: 'M-15 -3q4 -5 8 0M7 -3q4 -5 8 0' },
    crosses: { line: 'M-14 -7l6 6m0 -6l-6 6M8 -7l6 6m0 -6l-6 6' },
    wink: { fill: oval(-11, -4, 2.7), line: 'M7 -3q4 -5 8 0' },
    shut: { line: 'M-15 -5q4 4 8 0M7 -5q4 4 8 0' },
  },
  brows: {
    none: {},
    raised: { line: 'M-15 -14Q-11 -18 -7 -14M15 -14Q11 -18 7 -14' },
    worried: { line: 'M-16 -12L-7 -15M16 -12L7 -15' },
    cross: { line: 'M-16 -15L-7 -11M16 -15L7 -11' },
  },
  mouth: {
    flat: { line: 'M-6 12H6' },
    smile: { line: 'M-8 10Q0 18 8 10' },
    laugh: { fill: 'M-8 9H8Q0 22 -8 9Z', line: 'M-8 9H8Q0 22 -8 9Z' },
    oh: { fill: oval(0, 13, 3.4) },
    frown: { line: 'M-7 15Q0 8 7 15' },
    scowl: { line: 'M-6 14Q0 10 6 14' },
    wavy: { line: 'M-8 13q2-3 4 0t4 0 4 0 4 0' },
    smirk: { line: 'M-6 11Q2 17 8 9' },
    say: { fill: oval(0, 13, 6, 4.4) }, // wide open, for talking
  },
}
const PARTS = Object.keys(PICTURES),
  AT = Object.fromEntries(PARTS.map(part => [part, Object.keys(PICTURES[part])]))
// Writes someone's face into `into` at `at`: which eyes, eyebrows and mouth, by number.
export const writeFace = (into, at, face) => PARTS.forEach((part, i) => (into[at + i] = AT[part].indexOf(face[part])))

// One square of the picture for each number. Eyebrows, eyes and mouths never overlap, so the same square holds one of each.
export const CELL = { cols: 4, rows: 3 }
const SPAN = 44, // how much of the drawing a square shows, a little empty all round so neighbours do not bleed in from afar
  PIXELS = 384,
  THICK = 2.6
let drawn = null
export function faceAtlas() {
  if (drawn) return drawn
  const canvas = Object.assign(document.createElement('canvas'), {
      width: PIXELS * CELL.cols,
      height: PIXELS * CELL.rows,
    }),
    ctx = canvas.getContext('2d'),
    k = PIXELS / SPAN
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = ctx.strokeStyle = '#fff'
  ctx.lineWidth = THICK
  ctx.lineCap = ctx.lineJoin = 'round'
  for (const part of PARTS)
    Object.values(PICTURES[part]).forEach(({ fill, line }, i) => {
      ctx.setTransform(k, 0, 0, k, ((i % CELL.cols) + 0.5) * PIXELS, (Math.floor(i / CELL.cols) + 0.5) * PIXELS)
      if (fill) ctx.fill(new Path2D(fill))
      if (line) ctx.stroke(new Path2D(line))
    })
  drawn = new THREE.CanvasTexture(canvas)
  drawn.format = THREE.RedFormat
  drawn.flipY = false
  drawn.anisotropy = 8
  // Everyone shares it, so clearing one person away must not free it.
  drawn.dispose = () => {}
  return drawn
}

/* ---------- Shader ---------- */
const INK = new THREE.Color(0x0e0907)
  .toArray()
  .map(v => v.toFixed(4))
  .join()
const MIDDLE = 1.625, // metres up someone standing straight. A little below the middle of the head, or hats hide raised eyebrows
  SIZE = 0.0034 // metres for each step of the drawing. Heads are taller than the drawing's, so it is a little big for the width
// How much ink is at a point on someone, 0 to 1. at: where that is on them standing straight, as in BONES. on: 1 for the skin
// of the head. The numbers from writeFace come right after the prints, so `kept` is the same as the one in prints.js.
export const DRAWN_FACE = `
  uniform sampler2D uFaces;
  const vec3 INK = vec3(${INK});
  float inked(vec3 at, float on) {
    vec2 q = vec2(-at.x, ${MIDDLE} - at.y) / ${SIZE * SPAN} + .5, gx = dFdx(q), gy = dFdy(q);
    if (on < .5 || at.z > 0. || min(q.x, q.y) < 0. || max(q.x, q.y) > 1.) return 0.;
    vec4 face = kept(${PRINT_SLOTS});
    float y = (q.y - .5) * ${SPAN}., i = y < ${BROWS_END.toFixed(1)} ? face.y : y < ${MOUTH_STARTS.toFixed(1)} ? face.x : face.z;
    vec2 cell = vec2(${CELL.cols}., ${CELL.rows}.), spot = vec2(mod(i, cell.x), floor(i / cell.x));
    return textureGrad(uFaces, (spot + q) / cell, gx / cell, gy / cell).r;
  }`
