// Words on clothes: UBC and the names of its faculties. All of them are drawn once into one picture, and the shaders of near
// and far people read it, so a print costs no shapes, no extra draws, and can never flicker against the cloth under it.
// Plain letters only: no crest, no logo, no team marks, and nothing from any First Nation.
import * as THREE from 'three'

// Every one is a real faculty or school at UBC Vancouver (vancouver.calendar.ubc.ca), under the short name people use.
export const FACULTIES = {
  engineering: 'ENGINEERING',
  science: 'SCIENCE',
  arts: 'ARTS',
  sauder: 'SAUDER',
  forestry: 'FORESTRY',
  kin: 'KINESIOLOGY',
  nursing: 'NURSING',
  medicine: 'MEDICINE',
  law: 'LAW',
  education: 'EDUCATION',
}
const DESIGNS = ['', 'block', 'arc', 'plain', 'bars', 'stack', 'city', ...Object.keys(FACULTIES)]
export const design = name => Math.max(0, DESIGNS.indexOf(name))

// Where words can go. Each has three slots of four numbers: [design, x, height, width], the letters' colour, and the outline's
// with a 1 after it, or 0 for no outline.
// x is metres to the right as you look at it. On a sleeve or a leg it says which one: -1 left, 1 right, 0 both.
export const PLACES = ['front', 'back', 'sleeve', 'bag', 'hat', 'leg'],
  PRINT_SLOTS = PLACES.length * 3
const HOME = {
  front: [0, 1.252, 0.29],
  back: [0, 1.215, 0.33],
  sleeve: [0, 1.29, 0.2],
  bag: [0, 1.155, 0.215],
  hat: [0, 1.708, 0.092],
  leg: [-1, 0.68, 0.3],
}
const colour = new THREE.Color()
// Writes someone's prints into `into` from `at` on. prints: { front: { design, ink, edge, at: [x, height, width] }, ... }
export function writePrints(into, at, prints) {
  into.fill(0, at, at + PRINT_SLOTS * 4)
  PLACES.forEach((place, i) => {
    const p = prints?.[place]
    if (!p) return
    into.set([design(p.design), ...(p.at ?? HOME[place])], at + i * 12)
    colour.set(p.ink)
    into.set([colour.r, colour.g, colour.b, 1], at + i * 12 + 4)
    colour.set(p.edge ?? 0)
    into.set([colour.r, colour.g, colour.b, p.edge === undefined ? 0 : 1], at + i * 12 + 8)
  })
}

/* ---------- The picture ---------- */
const COLS = 2,
  ROWS = 8,
  W = 512,
  H = 256,
  EDGE = 14 // empty all round, so neighbours do not bleed in from afar

// Letters like the ones on a team jacket: thick strokes with cut corners and little feet. Drawn from (0, 0) to (1, 1).
const CUT = 0.24
const LETTERS = {
  U: ctx => {
    ctx.moveTo(0.02, 0)
    ctx.lineTo(0.02, 1 - CUT)
    ctx.lineTo(CUT, 1)
    ctx.lineTo(1 - CUT, 1)
    ctx.lineTo(0.98, 1 - CUT)
    ctx.lineTo(0.98, 0)
  },
  B: ctx => {
    ctx.moveTo(0.02, 0)
    ctx.lineTo(1 - CUT, 0)
    ctx.lineTo(0.95, CUT * 0.8)
    ctx.lineTo(0.95, 0.5 - CUT * 0.45)
    ctx.lineTo(0.8, 0.5)
    ctx.lineTo(0.98, 0.5 + CUT * 0.45)
    ctx.lineTo(0.98, 1 - CUT * 0.8)
    ctx.lineTo(1 - CUT, 1)
    ctx.lineTo(0.02, 1)
    ctx.closePath()
    ctx.moveTo(0.02, 0.5)
    ctx.lineTo(0.82, 0.5)
  },
  C: ctx => {
    ctx.moveTo(0.98, 0.33)
    ctx.lineTo(0.98, CUT)
    ctx.lineTo(1 - CUT, 0)
    ctx.lineTo(CUT, 0)
    ctx.lineTo(0.02, CUT)
    ctx.lineTo(0.02, 1 - CUT)
    ctx.lineTo(CUT, 1)
    ctx.lineTo(1 - CUT, 1)
    ctx.lineTo(0.98, 1 - CUT)
    ctx.lineTo(0.98, 0.67)
  },
}
// Little feet: [letter][x, y] of each, as wide as a bit more than the stroke.
const FEET = {
  U: [
    [0.02, 0],
    [0.98, 0],
  ],
  B: [
    [-0.02, 0],
    [-0.02, 1],
  ],
  C: [],
}
function letter(ctx, l, x, y, w, h, thick) {
  const t = thick / 2,
    at = (px, py) => [x + t + px * (w - thick), y + t + py * (h - thick)]
  ctx.lineWidth = thick
  ctx.lineJoin = 'miter'
  ctx.lineCap = 'butt'
  ctx.beginPath()
  // At an open end the stroke has to reach the very top of the letter.
  LETTERS[l]({
    moveTo: (px, py) => {
      const [a, b] = at(px, py)
      ctx.moveTo(a, l === 'U' ? b - t : b)
    },
    lineTo: (px, py) => {
      const [a, b] = at(px, py)
      ctx.lineTo(a, l === 'U' && py === 0 ? b - t : b)
    },
    closePath: () => ctx.closePath(),
  })
  ctx.stroke()
  for (const [px, py] of FEET[l]) {
    const [a, b] = at(px, py)
    ctx.fillRect(a - thick * 0.72, b - t, thick * 1.44, thick * 0.62)
  }
}
function team(ctx, x, y, w, h, fat = 0.31, gap = w * 0.06) {
  const each = (w - gap * 2) / 3
  ;[...'UBC'].forEach((l, i) => letter(ctx, l, x + i * (each + gap), y, each, h, each * fat))
}
function word(ctx, text, x, y, w, h, spread = false) {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.font = '900 100px Hanken, sans-serif'
  const box = ctx.measureText(text),
    high = box.actualBoundingBoxAscent || 72,
    wide = box.width || 60 * text.length,
    ky = h / high,
    // Short words are not blown up sideways, and long ones are squeezed only a little.
    kx = spread ? w / wide : Math.min(w / wide, ky * 1.12)
  ctx.save()
  ctx.translate(x + w / 2, y + h)
  ctx.scale(kx, Math.min(ky, kx * 1.6))
  ctx.fillText(text, 0, 0)
  // A little fatter, to hold up from across the road.
  ctx.lineWidth = 4
  ctx.lineJoin = 'round'
  ctx.strokeText(text, 0, 0)
  ctx.restore()
}

const DRAW = {
  block: ctx => team(ctx, 22, 22, W - 44, H - 44),
  plain: ctx => word(ctx, 'UBC', 24, 30, W - 48, H - 60, true),
  // Bent upwards like a team name, with the city underneath.
  arc: (ctx, sheet) => {
    const flat = sheet()
    team(flat, 24, 66, W - 48, 138)
    for (let x = 0; x < W; x += 2) {
      const k = (x - W / 2) / (W / 2)
      ctx.drawImage(flat.canvas, x, 0, 2, H, x, -48 + 62 * k * k, 2, H)
    }
    word(ctx, 'VANCOUVER', 84, 196, W - 168, 40, true)
  },
  bars: ctx => {
    ctx.fillRect(24, 24, W - 48, 17)
    ctx.fillRect(24, 50, W - 48, 7)
    team(ctx, 40, 68, W - 80, H - 136, 0.24)
    ctx.fillRect(24, H - 57, W - 48, 7)
    ctx.fillRect(24, H - 41, W - 48, 17)
  },
  // One letter under the other, for sleeves and legs. It lies on its side in here.
  stack: ctx => {
    ctx.translate(0, H)
    ctx.rotate(-Math.PI / 2)
    ;[...'UBC'].forEach((l, i) => letter(ctx, l, 60, 24 + i * 160, H - 120, 144, 40))
  },
  city: ctx => {
    team(ctx, 50, 20, W - 100, 150)
    word(ctx, 'VANCOUVER', 50, 186, W - 100, 50, true)
  },
}
for (const [id, name] of Object.entries(FACULTIES))
  DRAW[id] = ctx => {
    team(ctx, 96, 18, W - 192, 122)
    word(ctx, name, 20, 160, W - 40, 76)
  }

// Red is the letters, green the letters and their outline together. Everyone brings their own colours.
let picture = null
export function atlas() {
  if (picture) return picture
  const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d'),
    page = make(W * COLS, H * ROWS)
  page.fillStyle = '#000'
  page.fillRect(0, 0, W * COLS, H * ROWS)
  page.globalCompositeOperation = 'lighter'
  const sheet = colour => () => {
    const ctx = make(W, H)
    ctx.fillStyle = ctx.strokeStyle = colour
    return ctx
  }
  DESIGNS.forEach((name, i) => {
    if (!name) return
    const x = (i % COLS) * W,
      y = Math.floor(i / COLS) * H,
      red = sheet('#f00')()
    red.save()
    DRAW[name](red, sheet('#f00'))
    red.restore()
    page.drawImage(red.canvas, x, y)
    // The outline is the same letters again, nudged every way round.
    const fat = make(W, H)
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2
      fat.drawImage(red.canvas, Math.cos(a) * 8, Math.sin(a) * 8)
    }
    fat.globalCompositeOperation = 'source-in'
    fat.fillStyle = '#0f0'
    fat.fillRect(0, 0, W, H)
    page.drawImage(fat.canvas, EDGE / 2, EDGE / 2, W - EDGE, H - EDGE, x + EDGE / 2, y + EDGE / 2, W - EDGE, H - EDGE)
  })
  picture = new THREE.CanvasTexture(page.canvas)
  picture.format = THREE.RGFormat
  picture.generateMipmaps = true
  picture.minFilter = THREE.LinearMipmapLinearFilter
  picture.anisotropy = 8
  // Everyone shares it, so clearing one person away must not free it.
  picture.dispose = () => {}
  return picture
}

/* ---------- Shader ---------- */
// How high a print is for its width. Team letters look best a little taller than they are drawn.
const TALL = 0.62
// at: a point on someone standing straight, as in BONES. place: 1 for the body of a top, front or back, then as in PLACES, and
// 0 for nowhere. Each shader brings its own `kept(i)`, which reads slot i of their prints.
export const PRINT = `
  uniform sampler2D uPrints;
  vec2 onPrint(vec3 at, int place, vec4 where, float side) {
    if (place == 2 || place == 5)
      return vec2((where.z - at.y) / where.w, -side * at.z / where.w * 2.) + .5;
    float across = place == 0 || place == 4 ? -at.x : at.x;
    return vec2((across - where.y) / where.w, (at.y - where.z) / where.w / ${TALL}) + .5;
  }
  void print(inout vec3 cloth, vec3 at, int place) {
    vec3 dx = dFdx(at), dy = dFdy(at);
    if (place < 1) return;
    if (place == 1 && at.z < 0.) place = 0;
    vec4 where = kept(place * 3);
    if (where.x < .5) return;
    float side = at.x < 0. ? -1. : 1.;
    if (place == 2 || place == 5) {
      if (where.y * side < -.5 || abs(at.x) < (place == 2 ? .172 : .094)) return;
    } else if (place == 3 ? at.z < .2 : place == 4 && at.z > 0.) return;
    vec2 q = onPrint(at, place, where, side);
    if (min(q.x, q.y) < 0. || max(q.x, q.y) > 1.) return;
    vec2 gx = onPrint(at + dx, place, where, side) - q, gy = onPrint(at + dy, place, where, side) - q,
      cell = vec2(${COLS}., ${ROWS}.), spot = vec2(mod(where.x, cell.x), cell.y - 1. - floor(where.x / cell.x));
    vec2 ink = textureGrad(uPrints, (spot + q) / cell, gx / cell, gy / cell).rg;
    vec4 edge = kept(place * 3 + 2);
    cloth = mix(cloth, edge.rgb, ink.g * edge.a);
    cloth = mix(cloth, kept(place * 3 + 1).rgb, ink.r);
  }`
