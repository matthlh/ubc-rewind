// Things standing around campus that do something when you press E. All built here, nothing downloaded.
// Each one gets { at, group, ...game } and returns { act(uses), update(dt, now, d), label(), top, reach, solid, busy() }.
// Fronts face +z. act() may return false for "not right now".
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { DRIES } from './carry-logic.js'

/* ---------- Shapes ---------- */
export const painted = (g, colour) => {
  const c = new THREE.Color(colour),
    n = g.attributes.position.count,
    a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g.index ? g.toNonIndexed() : g
}
export const box = (w, h, d, x, y, z, c, tilt = 0) => {
  const g = new THREE.BoxGeometry(w, h, d)
  if (tilt) g.rotateX(tilt)
  return painted(g.translate(x, y, z), c)
}
export const tube = (r0, r1, h, x, y, z, c, sides = 14) =>
  painted(new THREE.CylinderGeometry(r1, r0, h, sides).translate(x, y + h / 2, z), c)
export const ball = (r, sx, sy, sz, x, y, z, c) =>
  painted(new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz).translate(x, y, z), c)
const DARK = 0x23282b,
  STEEL = 0x9aa0a4,
  WOOD = 0x8a6844,
  NAVY = 0x1d3448
let solidLook
const solid = () =>
  (solidLook ??= new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.05,
    side: THREE.DoubleSide,
  }))
export const build = (...parts) =>
  Object.assign(new THREE.Mesh(mergeGeometries(parts), solid()), { castShadow: true, receiveShadow: true })
export const lerp = (a, b, k) => a + (b - a) * k,
  ease = k => k * k * (3 - 2 * k),
  pick = (list, n) => list[n % list.length]

// Something with words on it. draw(g, w, h) paints it, and redraw() paints it again.
function panel(w, h, px, draw, glow = 0) {
  const c = Object.assign(document.createElement('canvas'), {
      width: Math.round(px),
      height: Math.round((px * h) / w),
    }),
    g = c.getContext('2d')
  const map = new THREE.CanvasTexture(c)
  Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 })
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    glow > 0.5
      ? new THREE.MeshBasicMaterial({ map, toneMapped: false })
      : new THREE.MeshStandardMaterial({
          map,
          roughness: 0.6,
          ...(glow ? { emissiveMap: map, emissive: 0xffffff, emissiveIntensity: glow } : {}),
        }),
  )
  mesh.receiveShadow = !glow
  mesh.redraw = () => {
    g.save()
    draw(g, c.width, c.height)
    g.restore()
    map.needsUpdate = true
  }
  mesh.redraw()
  return mesh
}
const place = (o, x, y, z, rx = 0, ry = 0) => {
  o.position.set(x, y, z)
  o.rotation.set(rx, ry, 0)
  return o
}
export const seeded = n => {
  const v = Math.sin(n * 127.1) * 43758.5453
  return v - Math.floor(v)
}

/* ---------- Pin boards ---------- */
let boardShape
export const board = () =>
  Object.assign(
    new THREE.Mesh(
      (boardShape ??= mergeGeometries([
        ...[-0.86, 0.86].map(x => box(0.09, 2.1, 0.09, x, 1.05, 0, WOOD)),
        box(1.8, 1.14, 0.05, 0, 1.38, 0, WOOD),
        box(1.98, 0.06, 0.34, 0, 2.13, 0.06, DARK, 0.12),
        box(1.72, 0.05, 0.08, 0, 0.83, 0.03, WOOD),
        box(1.72, 0.05, 0.08, 0, 1.93, 0.03, WOOD),
      ])),
      solid(),
    ),
    { castShadow: true, receiveShadow: true },
  )
// The place's name, and one sheet of paper for each post pinned here. count() is read again on every redraw().
export const boardFace = (name, count) =>
  place(
    panel(1.7, 1.04, 768, (g, W, H) => {
      g.fillStyle = '#b98e5e'
      g.fillRect(0, 0, W, H)
      for (let i = 0; i < 1600; i++) {
        g.fillStyle = i % 2 ? '#a57a4c' : '#c9a173'
        g.fillRect(seeded(i) * W, seeded(i + 0.5) * H, 3, 3)
      }
      const n = count()
      g.fillStyle = '#fbf8ee'
      g.fillRect(24, 20, W - 48, 118)
      g.fillStyle = '#182329'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      let size = 62
      do g.font = `800 ${size}px Hanken`
      while (g.measureText(name).width > W - 90 && (size -= 3) > 20)
      g.fillText(name, W / 2, 64)
      g.font = '500 30px Hanken'
      g.fillText(n ? `${n} ${n === 1 ? 'post' : 'posts'} pinned` : 'Nothing pinned yet', W / 2, 112)
      for (let i = 0; i < Math.min(n, 8); i++) {
        g.save()
        g.translate(((i % 4) + 0.5) * (W / 4), 220 + Math.floor(i / 4) * 160)
        g.rotate((seeded(i + name.length) - 0.5) * 0.14)
        g.shadowColor = '#0006'
        g.shadowBlur = 8
        g.shadowOffsetY = 4
        g.fillStyle = pick(['#fbf8ee', '#fdf3b0', '#dcebf5', '#e3f0d6'], i + name.length)
        g.fillRect(-76, -66, 152, 132)
        g.shadowColor = 'transparent'
        g.fillStyle = '#18232955'
        for (let k = 0; k < 5; k++) g.fillRect(-58, -36 + k * 19, k === 4 ? 62 : 116, 6)
        g.fillStyle = pick(['#d3452b', '#2b6cb0', '#2f855a'], i)
        g.beginPath()
        g.arc(0, -56, 7, 0, 7)
        g.fill()
        g.restore()
      }
    }),
    0,
    1.38,
    0.03,
  )

/* ---------- Sounds, made on the spot ---------- */
let audio
function sound() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume()
    return audio
  } catch {
    return null
  }
}
export function note(from, to, len, { type = 'sine', loud = 0.06, wait = 0 } = {}) {
  const a = sound()
  if (!a) return
  const o = a.createOscillator(),
    g = a.createGain(),
    t = a.currentTime + wait
  o.type = type
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(to, t + len)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(loud, t + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(a.destination)
  o.start(t)
  o.stop(t + len + 0.05)
}
export function whoosh(len, pitch, loud = 0.09, wait = 0) {
  const a = sound()
  if (!a) return
  const b = a.createBuffer(1, a.sampleRate * len, a.sampleRate),
    d = b.getChannelData(0),
    s = a.createBufferSource(),
    f = a.createBiquadFilter(),
    g = a.createGain(),
    t = a.currentTime + wait
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  f.type = 'bandpass'
  f.frequency.setValueAtTime(pitch, t)
  f.Q.value = 0.8
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(loud, t + len * 0.3)
  g.gain.linearRampToValueAtTime(0.0001, t + len)
  s.buffer = b
  s.connect(f).connect(g).connect(a.destination)
  s.start(t)
}
const beep = (n = 1) => {
  for (let i = 0; i < n; i++) note(880, 870, 0.09, { type: 'square', loud: 0.018, wait: i * 0.14 })
}
export const clunk = () => {
  note(140, 55, 0.16, { type: 'triangle', loud: 0.14 })
  whoosh(0.08, 900, 0.1)
}
const squawk = () => {
  for (let i = 0; i < 3; i++) {
    note(1500 - i * 90, 780, 0.2, { type: 'sawtooth', loud: 0.03, wait: i * 0.22 })
    note(1720 - i * 90, 900, 0.18, { type: 'triangle', loud: 0.03, wait: i * 0.22 })
  }
}

/* ---------- The toys ---------- */
export const TOYS = { vending, cairn, gull, umbrella, bell }

// Chips that lean out, think about it, and stay.
function vending({ group }) {
  const shell = 0x2b4a63,
    colours = [0xd9482b, 0xf0b429, 0x3f8f5b, 0x4a78b5, 0x9c4f96],
    shelf = [0.62, 0.88, 1.14, 1.4, 1.66],
    across = [-0.4, -0.21, -0.02, 0.17]
  const bag = (x, y, c) =>
    mergeGeometries([box(0.13, 0.17, 0.05, x, y + 0.1, 0, c), box(0.09, 0.06, 0.054, x, y + 0.11, 0, 0xf4efe2)])
  group.add(
    build(
      box(1.12, 1.95, 0.08, 0, 0.98, -0.36, shell),
      box(0.07, 1.95, 0.8, -0.53, 0.98, 0, shell),
      box(0.36, 1.95, 0.8, 0.39, 0.98, 0, shell),
      box(1.12, 0.1, 0.8, 0, 1.9, 0, shell),
      box(1.12, 0.52, 0.8, 0, 0.26, 0, shell),
      box(0.56, 0.16, 0.02, -0.12, 0.33, 0.405, 0x10161a),
      box(0.2, 0.26, 0.02, 0.39, 1.12, 0.405, 0x10161a),
      ...[0, 1, 2, 3, 4, 5].map(i =>
        box(0.045, 0.04, 0.015, 0.33 + (i % 3) * 0.06, 1.17 - Math.floor(i / 3) * 0.07, 0.418, 0xd8dcdc),
      ),
      box(0.12, 0.02, 0.02, 0.39, 0.96, 0.41, STEEL),
      ...shelf.map(y => box(0.7, 0.015, 0.5, -0.12, y, 0.02, STEEL)),
      ...shelf.flatMap((y, r) =>
        r === 3 ? [] : across.map((x, i) => bag(x, y, pick(colours, r * 2 + i)).translate(0, 0, 0.16)),
      ),
    ),
  )
  const heroes = across.map((x, i) => {
    const m = Object.assign(new THREE.Mesh(bag(0, 0, pick(colours, i + 1)), solid()), { castShadow: true })
    m.position.set(x, shelf[3], 0.16)
    group.add(m)
    return m
  })
  const light = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 1.3),
    new THREE.MeshStandardMaterial({ color: 0x9fb4bb, emissive: 0xdfeff2, emissiveIntensity: 0.35 }),
  )
  group.add(place(light, -0.12, 1.2, -0.31))
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 1.34),
    new THREE.MeshStandardMaterial({
      color: 0xbfd2d6,
      transparent: true,
      opacity: 0.16,
      roughness: 0.05,
      metalness: 0.3,
      depthWrite: false,
    }),
  )
  group.add(place(glass, -0.12, 1.2, 0.39))
  let words = '$2.00'
  const screen = panel(
    0.26,
    0.11,
    256,
    (g, w, h) => {
      g.fillStyle = '#071a12'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#5dffa0'
      g.font = `700 ${words.length > 7 ? 44 : 58}px monospace`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(words, w / 2, h / 2)
    },
    1,
  )
  group.add(place(screen, 0.39, 1.36, 0.412))
  const show = t => {
    words = t
    screen.redraw()
  }
  const head = panel(1, 0.17, 512, (g, w, h) => {
    g.fillStyle = '#f0b429'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#182329'
    g.font = '800 58px Hanken'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('SNACKS', w / 2, h / 2 + 3)
  })
  group.add(place(head, 0, 1.99, 0.36), build(box(1.02, 0.19, 0.7, 0, 1.99, 0, 0xd09a1e)))
  let step = 0,
    t = 9,
    on = null
  return {
    top: 2.1,
    solid: [
      [-0.35, 0.42],
      [0, 0.42],
      [0.35, 0.42],
    ],
    label: () => (step ? 'Try again, $2' : 'Buy chips, $2'),
    busy: () => t < 1.4,
    act() {
      if (t < 1.4) return false
      if (step === 0)
        for (const h of heroes) {
          h.position.set(h.position.x, shelf[3], 0.16)
          h.rotation.x = 0
        }
      on = step
      t = 0
      show('THANKS')
      beep(2)
      note(90, 130, 0.9, { type: 'sawtooth', loud: 0.02 })
      step = (step + 1) % 4
    },
    update(dt) {
      if (on === null) return
      const before = t
      t += dt
      if (on < 3) {
        const h = heroes[on],
          k = ease(Math.min(1, t / 1))
        h.position.z = 0.16 + k * 0.15
        h.rotation.x = k * 0.42 + (t > 1 ? Math.exp(-(t - 1) * 3) * Math.sin(t * 22) * 0.14 : 0)
      } else
        heroes.forEach((h, i) => {
          const f = Math.max(0, t - 0.5 - i * 0.05)
          h.position.y = Math.max(0.34, shelf[3] - f * f * 5)
          h.position.z = 0.31
          h.rotation.x = f * 5
        })
      if (before < 1 && t >= 1) {
        clunk()
        if (on === 3) clunk()
        show(on === 3 ? 'ENJOY' : 'STUCK')
      }
      if (t > 4) {
        show('$2.00')
        on = null
      }
    },
  }
}

// The engineers' cairn: one three-sided lump of concrete, 8 ft tall, standing in the grass with a red E on every side.
// Paint it whatever you like. The engineers always come back for it.
// Faculties and schools paint it too: name, letters, base coat, and the letters' colour. The colours are the ones each
// degree wears at graduation: https://vancouver.calendar.ubc.ca/establishment-and-constitution/academic-dress/hoods-and-degree-colours
export const FACULTIES = [
  ['Engineering', 'E', '#f4f2ec', '#c4281c'],
  ['Arts', 'ARTS', '#0c2f6b', '#f4f2ec'],
  ['Science', 'SCI', '#8fc4e8', '#0c2f6b'],
  ['Commerce', 'COMM', '#c9cdd0', '#1b1d1f'],
  ['Forestry', 'FRST', '#5c3d24', '#8fce72'],
  ['Law', 'LAW', '#6b479c', '#f4f2ec'],
  ['Kinesiology', 'KIN', '#1b8a63', '#f4f2ec'],
  ['Education', 'EDUC', '#f4f2ec', '#0c2f6b'],
  ['Music', 'MUSC', '#0c2f6b', '#f5b9ca'],
  ['Nursing', 'NURS', '#c4281c', '#f4f2ec'],
  ['Pharmacy', 'PHAR', '#173f2b', '#ff5b49'],
  ['Land and Food', 'LFS', '#f0c24b', '#2f6a37'],
  ['Medicine', 'MED', '#1f3c9c', '#ff5b49'],
]
// Everything past those is a pattern: base coat, then the mark on it.
const COATS = [
  ['#5e7d3a', '#d9e6bd'],
  ['#8b949a', '#dfe4e6'],
  ['#2f6fb3', '#f5e6c8'],
  ['#c8472f', '#ffe9c9'],
  ['#24395c', '#b9c7dd'],
  ['#d2a878', '#7a4a2b'],
  ['#c9c2ac', '#8a8168'],
  ['#f1e437', '#e2559c'],
  ['#eed08a', '#b8662e'],
  ['#6b4d8a', '#f1c84b'],
]
const MARKS = [
  (g, x, y) => {
    g.beginPath()
    g.arc(x, y, 70, 0, 7)
    g.moveTo(x + 40, y + 8)
    g.arc(x, y + 8, 40, 0, Math.PI)
    g.moveTo(x - 20, y - 24)
    g.arc(x - 26, y - 24, 6, 0, 7)
    g.moveTo(x + 32, y - 24)
    g.arc(x + 26, y - 24, 6, 0, 7)
    g.stroke()
  },
  (g, x, y) => {
    for (const k of [0, 46, 92]) {
      g.beginPath()
      g.moveTo(x - 60 + k * 0.15, y + 30 - k * 0.6)
      g.lineTo(x, y - 46 - k * 0.6)
      g.lineTo(x + 60 - k * 0.15, y + 30 - k * 0.6)
      g.stroke()
    }
    g.beginPath()
    g.moveTo(x, y + 30)
    g.lineTo(x, y + 90)
    g.stroke()
  },
  (g, x, y) => {
    for (const k of [-44, 0, 44]) {
      g.beginPath()
      for (let i = 0; i <= 20; i++) g.lineTo(x - 75 + i * 7.5, y + k + Math.sin(i * 0.95) * 14)
      g.stroke()
    }
  },
  (g, x, y) => {
    g.font = '800 210px Hanken'
    g.fillText('?', x, y + 6)
  },
  (g, x, y) => {
    for (let i = 0; i < 9; i++) {
      g.beginPath()
      g.arc(x + ((i % 3) - 1) * 56, y + (Math.floor(i / 3) - 1) * 62, 17, 0, 7)
      g.fill()
    }
  },
]
function cairn({ group, store }) {
  const W = 1536,
    H = 686,
    c = Object.assign(document.createElement('canvas'), { width: W, height: H }),
    g = c.getContext('2d'),
    map = new THREE.CanvasTexture(c)
  Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8, wrapS: THREE.RepeatWrapping })
  // Each side is mapped flat, so paint tapers off with the edges instead of bending. It starts a little below ground, for uneven grass.
  const shaft = new THREE.BufferGeometry(),
    at3 = [],
    uv = [],
    low = 1.1,
    high = 0.6,
    tall = 2.44,
    sunk = -0.07,
    wide = up => lerp(low, high, up)
  const corner = (a, up) => {
    const k = (a * Math.PI * 2) / 3
    return [Math.sin(k) * wide(up), up * tall, Math.cos(k) * wide(up)]
  }
  for (let f = 0; f < 3; f++)
    for (const [side, up] of [
      [0, sunk],
      [1, sunk],
      [1, 1],
      [0, sunk],
      [1, 1],
      [0, 1],
    ]) {
      at3.push(...corner(f + side, up))
      uv.push((f + 0.5 + ((side - 0.5) * wide(up)) / low) / 3, up)
    }
  at3.push(...corner(0, 1), ...corner(1, 1), ...corner(2, 1))
  for (let i = 0; i < 3; i++) uv.push(0.02, 0.99)
  shaft.setAttribute('position', new THREE.Float32BufferAttribute(at3, 3))
  shaft.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  shaft.computeVertexNormals()
  const stone = Object.assign(new THREE.Mesh(shaft, new THREE.MeshStandardMaterial({ map, roughness: 0.55 })), {
    castShadow: true,
    receiveShadow: true,
  })
  stone.rotation.y = Math.PI
  const bucket = build(tube(0.13, 0.15, 0.24, 1.35, 0, 0.95, STEEL, 12), box(0.03, 0.34, 0.05, 1.4, 0.3, 0.95, WOOD))
  bucket.visible = false
  group.add(stone, bucket)
  // The E is four slabs, painted by hand: an upright that leans with the left edge, and three bars reaching for the right one.
  const slab = (x, ...pts) => {
    g.beginPath()
    for (const [side, inset, up] of pts) g.lineTo(x + side * ((W / 6) * (wide(up) / low) - inset), H * (1 - up))
    g.closePath()
    g.fill()
  }
  const engineers = down =>
    coat('#f4f2ec', down, x => {
      g.fillStyle = '#c4281c'
      slab(x, [-1, 32, 0.035], [-1, 30, 0.965], [-1, 142, 0.962], [-1, 148, 0.038])
      for (const [a, b, inset] of [
        [0.036, 0.222, 34],
        [0.41, 0.59, 40],
        [0.79, 0.966, 31],
      ])
        slab(x, [-1, 60, a], [1, inset, a + 0.004], [1, inset + 3, b - 0.005], [-1, 60, b])
    })
  // One coat, wet edge at `down` (0 to 1), dripping a little further in places.
  function coat(colour, down, mark) {
    g.save()
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(W, 0)
    for (let x = W; x >= 0; x -= 12)
      g.lineTo(x, Math.max(0, down * (H + 140) - 110 * seeded(Math.round(x / 24)) ** 2 - 10))
    g.closePath()
    g.clip()
    g.fillStyle = colour
    g.fillRect(0, 0, W, H)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineWidth = 17
    g.lineCap = g.lineJoin = 'round'
    for (const x of [W / 6, W / 2, (W * 5) / 6]) mark(x)
    g.restore()
    map.needsUpdate = true
  }
  let n = store.get('rewind-cairn', 0),
    t = 9,
    wet = 0, // which paint is on it, or going on
    back = 0,
    rest = DRIES
  const pattern = (i, down) => {
    const [a, b] = pick(COATS, i)
    coat(a, down, x => {
      g.fillStyle = g.strokeStyle = b
      g.save()
      g.translate(x, H * 0.52)
      g.scale(1.5, 1.5)
      pick(MARKS, i * 3 + 1)(g, 0, 0)
      g.restore()
    })
  }
  // Letters one above the other, wider towards the bottom like the side they are on.
  const letters = ([, text, base, ink], down) =>
    coat(base, down, x => {
      const each = (H * 0.9) / text.length
      g.fillStyle = ink
      g.font = `800 ${Math.round(each * 1.18)}px Hanken`
      for (let i = 0; i < text.length; i++) {
        const y = H * 0.06 + each * (i + 0.5),
          room = ((W / 3) * wide(1 - y / H) * 0.82) / low,
          size = g.measureText(text[i]).width
        g.save()
        g.translate(x, y + each * 0.05)
        g.scale(Math.min(1.9, room / size), 1)
        g.fillText(text[i], 0, 0)
        g.restore()
      }
    })
  const cover = (i, down) =>
    !i ? engineers(down) : i < FACULTIES.length ? letters(FACULTIES[i], down) : pattern(i - FACULTIES.length, down)
  cover(0, 1)
  return {
    top: 2.62,
    reach: 4.4,
    far: 700,
    solid: [
      [0, 0.68],
      [0, 0.3, -0.85],
      [-0.74, 0.3, 0.42],
      [0.74, 0.3, 0.42],
    ],
    label: () => (back > 0 ? 'Paint over that' : 'Repaint the cairn'),
    busy: () => t < 1.6,
    // A place in FACULTIES, or a pattern past the end. age is how many seconds ago it was painted.
    paint(i, age = 0) {
      wet = i
      rest = DRIES - age
      back = 0
      if (age) {
        cover(i, 1)
        t = 9
        back = rest
        return
      }
      t = 0
      bucket.visible = true
      whoosh(0.5, 2400, 0.05)
      whoosh(0.5, 1900, 0.05, 0.55)
      whoosh(0.4, 2200, 0.05, 1.1)
    },
    // Back to the engineers' own paint, at once.
    clean() {
      if (wet || t < 1.6) cover(0, 1)
      wet = back = 0
      t = 9
      bucket.visible = false
    },
    act() {
      if (t < 1.6) return false
      this.paint(FACULTIES.length + (n++ % 27))
      store.set('rewind-cairn', n)
    },
    update(dt) {
      if (t < 1.6) {
        t += dt
        cover(wet, Math.min(1, t / 1.5))
        if (t >= 1.6) {
          if (wet) back = rest
          else bucket.visible = false
        }
        return
      }
      // The engineers are back.
      if (back > 0 && (back -= dt) <= 0) wet = t = 0
    },
  }
}

// One bird, one lunch, no contest.
function gull({ group, at, me, scene, land, calm }) {
  group.add(
    build(
      tube(0.3, 0.28, 0.03, 0, 0, 0, DARK, 20),
      tube(0.035, 0.035, 0.72, 0, 0, 0, DARK, 8),
      tube(0.42, 0.42, 0.035, 0, 0.72, 0, 0xc9cdcc, 28),
      ...[-0.78, 0.78].flatMap(x => [
        tube(0.18, 0.18, 0.04, x, 0.44, 0.1, WOOD, 18),
        tube(0.03, 0.03, 0.44, x, 0, 0.1, DARK, 8),
        tube(0.16, 0.16, 0.02, x, 0, 0.1, DARK, 16),
      ]),
      box(0.3, 0.02, 0.22, -0.12, 0.765, 0.1, 0xc4532f),
      box(0.12, 0.09, 0.08, -0.14, 0.81, 0.1, 0xf3efe4),
      ...[0, 1, 2, 3, 4].map(i =>
        box(0.013, 0.1, 0.013, -0.18 + i * 0.02, 0.87, 0.09 + (i % 2) * 0.02, 0xe8bf5a, (i - 2) * 0.1),
      ),
    ),
  )
  const bird = new THREE.Group(),
    WHITE = 0xf2f3f1,
    GREY = 0x9aa3a8,
    YOLK = 0xf0b52b,
    body = build(
      ball(0.115, 0.85, 0.8, 1.55, 0, 0.2, 0, WHITE),
      ball(0.06, 0.95, 0.95, 1.1, 0, 0.335, -0.155, WHITE),
      ball(0.05, 0.85, 1.5, 0.9, 0, 0.27, -0.12, WHITE),
      box(0.022, 0.026, 0.085, 0, 0.325, -0.245, YOLK),
      box(0.024, 0.012, 0.016, 0, 0.314, -0.27, 0xc8361f),
      box(0.1, 0.02, 0.14, 0, 0.21, 0.22, WHITE, 0.12),
      box(0.09, 0.018, 0.06, 0, 0.195, 0.29, DARK, 0.12),
      ball(0.0095, 1, 1, 1, -0.052, 0.35, -0.18, 0x111111),
      ball(0.0095, 1, 1, 1, 0.052, 0.35, -0.18, 0x111111),
    )
  const legs = build(
      ...[-0.035, 0.035].flatMap(x => [
        tube(0.007, 0.007, 0.12, x, 0, 0.01, YOLK, 5),
        box(0.045, 0.006, 0.055, x, 0.004, -0.01, YOLK),
      ]),
    ),
    wings = [-1, 1].map(s => {
      const arm = new THREE.Group(),
        tip = new THREE.Group()
      arm.position.set(s * 0.075, 0.245, 0)
      tip.position.x = s * 0.3
      arm.add(build(box(0.3, 0.016, 0.17, s * 0.15, 0, 0.01, GREY)))
      tip.add(build(box(0.26, 0.013, 0.13, s * 0.13, 0, 0.02, GREY), box(0.13, 0.014, 0.09, s * 0.31, 0, 0.03, DARK)))
      arm.add(tip)
      bird.add(arm)
      return { s, arm, tip }
    })
  const PERCH = new THREE.Vector3(0.2, 0.755, -0.05),
    wrapped = build(
      painted(new THREE.CapsuleGeometry(0.036, 0.13, 4, 10).rotateZ(1.35), 0xe6c891),
      painted(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 12).rotateZ(1.35).translate(-0.045, -0.01, 0), 0xdfe4e6),
    )
  wrapped.visible = false
  bird.add(body, legs)
  scene.add(bird, wrapped)
  bird.scale.setScalar(1.15)
  const home = PERCH.clone()
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), at.turn)
      .add(new THREE.Vector3(at.x, at.y, at.z)),
    from = new THREE.Vector3(),
    to = new THREE.Vector3(),
    prev = new THREE.Vector3()
  bird.position.copy(home)
  bird.visible = false
  let act = 'sit',
    t = 0,
    n = 0
  const fold = (k, flap) => {
    for (const w of wings) {
      const q = 1 - k
      w.arm.rotation.set(w.s * -1.5 * q, -w.s * lerp(0.12, 1.42, q), w.s * (flap * k - 0.16 * q), 'YZX')
      w.arm.scale.set(1 - 0.48 * q, 1, 1 - 0.25 * q)
      w.arm.position.y = lerp(0.245, 0.215, q)
      w.tip.rotation.set(0, -w.s * 0.1 * k, w.s * flap * 0.7 * k)
      w.arm.position.x = w.s * lerp(0.075, 0.098, q)
    }
  }
  fold(0, 0)
  // Out in front of you, about where you would hold it.
  const held = new THREE.Vector3(),
    holding = () => {
      const d = me.third ? 0.55 : 0.95
      return held.set(me.pos.x - Math.sin(me.yaw) * d, me.pos.y + 1.3, me.pos.z - Math.cos(me.yaw) * d)
    }
  return {
    top: 1.5,
    reach: 4.5,
    solid: [
      [0, 0.4],
      [-0.78, 0.16],
      [0.78, 0.16],
    ],
    label: () => 'Eat lunch outside',
    busy: () => act !== 'sit',
    act() {
      if (act !== 'sit') return false
      act = 'eye'
      t = 0
      wrapped.visible = true
    },
    update(dt, now, d) {
      bird.visible = d < 80
      t += dt
      const beat = Math.sin(now * 0.021)
      if (act === 'sit') {
        bird.rotation.set(
          0,
          Math.atan2(bird.position.x - me.pos.x, bird.position.z - me.pos.z) + (d > 9 ? Math.sin(now / 2300) * 0.9 : 0),
          0,
        )
        body.position.y = Math.max(0, Math.sin(now / 420)) * 0.006
        return
      }
      if (act === 'eye') {
        wrapped.position.copy(holding())
        wrapped.rotation.y = me.yaw
        bird.rotation.y = Math.atan2(bird.position.x - me.pos.x, bird.position.z - me.pos.z)
        if (t > 0.8) {
          act = 'swoop'
          t = 0
          from.copy(bird.position)
          squawk()
        }
        return
      }
      prev.copy(bird.position)
      legs.visible = false
      if (act === 'swoop') {
        const k = Math.min(1, t / (calm ? 1.3 : 0.85))
        to.copy(holding())
        wrapped.position.copy(to)
        bird.position.lerpVectors(from, to, ease(k))
        bird.position.y += Math.sin(k * Math.PI) * 0.75
        fold(Math.min(1, t * 5), beat * 0.8)
        if (k >= 1) {
          act = 'away'
          t = 0
          from.copy(bird.position)
          whoosh(0.4, 700, 0.1)
          const a = me.yaw + 2.6
          to.set(
            from.x - Math.sin(me.yaw) * 16 + Math.cos(a) * 5,
            from.y + 8,
            from.z - Math.cos(me.yaw) * 16 + Math.sin(a) * 5,
          )
        }
      } else if (act === 'away') {
        const k = Math.min(1, t / 2.6)
        bird.position.lerpVectors(from, to, k)
        bird.position.y = lerp(from.y, to.y, k * k * 0.7 + k * 0.3)
        fold(1, beat * 0.7)
        wrapped.position.copy(bird.position)
        wrapped.position.y += 0.1
        if (k >= 1) {
          act = 'back'
          t = 0
          from.copy(bird.position)
          wrapped.visible = false
        }
      } else if (act === 'back') {
        const k = Math.min(1, t / 3)
        bird.position.lerpVectors(from, home, ease(k))
        bird.position.y += Math.sin(k * Math.PI) * 1.5
        bird.position.y = Math.max(bird.position.y, land.at(bird.position.x, bird.position.z) + 0.3)
        fold(k > 0.94 ? (1 - k) / 0.06 : 1, beat * (k > 0.75 ? 0.75 : 0.25))
        if (k >= 1) {
          act = 'sit'
          bird.position.copy(home)
          fold(0, 0)
          legs.visible = true
        }
      }
      if (bird.position.distanceToSquared(prev) > 1e-6) {
        bird.rotation.y = Math.atan2(prev.x - bird.position.x, prev.z - bird.position.z)
        bird.rotation.x = act === 'away' ? 0.3 : act === 'swoop' ? -0.15 : 0
      }
    },
  }
}

// Eight ribs, all of them optimistic.
function canopy(colour) {
  const N = 16,
    M = 5,
    g = new THREE.BufferGeometry(),
    position = new Float32Array(N * M * 6 * 3)
  g.setAttribute('position', new THREE.BufferAttribute(position, 3))
  // k = 1 is an umbrella. k = -1 is a bowl.
  const bend = k => {
    let i = 0
    const p = (r, a) => {
      const e = r / M,
        rib = 1 - 0.09 * e * (a % 2),
        turn = (a / N) * Math.PI * 2
      position[i++] = Math.cos(turn) * e * rib * 0.62
      position[i++] = k * 0.26 * (1 - e * e) - (k < 0 ? k * 0.02 * (a % 2) : 0.035 * e * (a % 2 ? 0 : 1))
      position[i++] = Math.sin(turn) * e * rib * 0.62
    }
    for (let r = 0; r < M; r++)
      for (let a = 0; a < N; a++) {
        p(r, a)
        p(r + 1, a + 1)
        p(r + 1, a)
        p(r, a)
        p(r, a + 1)
        p(r + 1, a + 1)
      }
    g.attributes.position.needsUpdate = true
    g.computeVertexNormals()
    g.computeBoundingSphere()
  }
  bend(1)
  const top = Object.assign(
      new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: colour, side: THREE.DoubleSide, roughness: 0.7 })),
      { castShadow: true },
    ),
    all = new THREE.Group()
  const pole = build(
    tube(0.009, 0.009, 0.82, 0, -0.56, 0, STEEL, 8),
    tube(0.017, 0.017, 0.12, 0, -0.66, 0, DARK, 10),
    tube(0.004, 0.008, 0.06, 0, 0.26, 0, DARK, 8),
  )
  all.add(top, pole)
  return { all, bend, top }
}
function umbrella({ group, me, scene, land, calm }) {
  const stubs = [0x9c2f2a, 0x24395c, 0x2f6a4f, 0x23282b, 0xd0a13a, 0x23282b]
  group.add(
    build(
      tube(0.3, 0.34, 0.72, 0, 0, 0, 0x3a4246, 20),
      tube(0.355, 0.355, 0.04, 0, 0.7, 0, DARK, 20),
      ...stubs.flatMap((c, i) => {
        const a = i * 1.05,
          lean = 0.22,
          m = new THREE.Matrix4()
            .makeRotationFromEuler(new THREE.Euler(Math.sin(a) * lean, 0, -Math.cos(a) * lean))
            .setPosition(Math.cos(a) * 0.13, 0.32, Math.sin(a) * 0.13)
        return [
          tube(0.045, 0.02, 0.55, 0, 0.1, 0, c, 9).applyMatrix4(m),
          tube(0.008, 0.008, 0.3, 0, 0.6, 0, STEEL, 6).applyMatrix4(m),
          painted(new THREE.TorusGeometry(0.035, 0.01, 6, 10, Math.PI).translate(0.035, 0.9, 0), DARK).applyMatrix4(m),
        ]
      }),
    ),
  )
  const dead = canopy(0x6b7780)
  dead.bend(-0.9)
  dead.all.position.set(0.62, 0.5, 0.1)
  dead.all.rotation.set(0.5, 0.4, 1.9)
  group.add(dead.all)
  const label = panel(0.44, 0.2, 256, (g, w, h) => {
    g.fillStyle = '#f4f0e4'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#182329'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '800 36px Hanken'
    g.fillText('UMBRELLAS', w / 2, 40)
    g.font = '600 25px Hanken'
    g.fillText('take one', w / 2, 82)
  })
  group.add(place(label, 0, 0.42, 0.345))
  const COLOURS = [0xd9482b, 0xf0b429, 0x2f6fb3, 0x3f8f5b, 0x9c4f96],
    yours = canopy(COLOURS[0])
  yours.all.visible = false
  scene.add(yours.all)
  const v = new THREE.Vector3()
  let t = 0,
    on = false,
    n = 0
  return {
    top: 1.15,
    reach: 4,
    solid: [[0, 0.36]],
    label: () => (n ? 'Try another umbrella' : 'Open an umbrella on Main Mall'),
    busy: () => on,
    act() {
      if (on) return false
      on = true
      t = 0
      yours.top.material.color.set(pick(COLOURS, n))
      yours.bend(1)
      yours.all.visible = true
      yours.all.scale.setScalar(0.2)
      whoosh(0.12, 1400, 0.1)
      if (!calm) whoosh(2.4, 420, 0.14, 0.5)
    },
    update(dt) {
      if (!on) return
      const before = t
      t += dt
      const hold = () => {
        const s = Math.sin(me.yaw),
          c = Math.cos(me.yaw),
          d = me.third ? 0.3 : 1.15
        return v.set(me.pos.x - s * d + c * 0.28, me.pos.y + (me.third ? 1.95 : 1.88), me.pos.z - c * d - s * 0.28)
      }
      if (t < 1.9) {
        const shake = t > 0.7 ? Math.min(1, (t - 0.7) * 1.4) : 0
        yours.all.position.copy(hold())
        yours.all.scale.setScalar(Math.min(1, 0.2 + t * 5))
        yours.all.rotation.set(
          -0.12 + Math.sin(t * 31) * 0.06 * shake,
          me.yaw,
          0.1 + Math.sin(t * 23) * 0.09 * shake + shake * 0.25,
        )
        if (t > 1.45) yours.bend(lerp(1, -1, ease(Math.min(1, (t - 1.45) / 0.22))))
        if (before < 1.45 && t >= 1.45) {
          note(320, 90, 0.12, { type: 'triangle', loud: 0.16 })
          whoosh(0.15, 2600, 0.16)
        }
      } else {
        if (before < 1.9) n++
        // The wind comes off the water, down the mall.
        const k = t - 1.9,
          p = yours.all.position
        p.x += dt * (1.5 + k * 2.6) * 0.5
        p.z += dt * (1.5 + k * 2.6) * 0.86
        p.y = Math.max(land.at(p.x, p.z) + 0.4, p.y + dt * (Math.sin(k * 2.4) * 1.9 + 0.25))
        if (!calm) {
          yours.all.rotation.x += dt * 5.2
          yours.all.rotation.z += dt * 3.1
        }
        if (t > 5.4) yours.all.scale.setScalar(Math.max(0.01, 1 - (t - 5.4) * 2))
        if (t > 5.9) {
          on = false
          yours.all.visible = false
        }
      }
    },
  }
}

// Rings once for each hour, like the real one.
function bell({ group }) {
  group.add(
    build(
      tube(0.16, 0.16, 0.04, 0, 0, 0, DARK, 18),
      tube(0.04, 0.04, 1.62, 0, 0, 0, DARK, 10),
      box(0.34, 0.035, 0.035, 0.13, 1.6, 0, DARK),
    ),
  )
  const swing = new THREE.Group(),
    brass = 0xb98a34
  swing.position.set(0.25, 1.58, 0)
  swing.add(
    build(
      painted(
        new THREE.LatheGeometry(
          [
            [0.001, 0],
            [0.035, -0.004],
            [0.05, -0.03],
            [0.058, -0.09],
            [0.085, -0.14],
            [0.092, -0.15],
          ].map(([x, y]) => new THREE.Vector2(x, y)),
          22,
        ),
        brass,
      ),
      ball(0.019, 1, 1, 1, 0, -0.155, 0, DARK),
      tube(0.005, 0.005, 0.4, 0, -0.57, 0, 0xd9cfb4, 6),
      ball(0.02, 1, 1.4, 1, 0, -0.58, 0, 0xc4302b),
    ),
  )
  group.add(swing)
  const plate = panel(0.4, 0.27, 384, (g, w, h) => {
    g.fillStyle = '#26343c'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#f4f0e4'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '800 56px Hanken'
    g.fillText('Ring the hour', w / 2, h / 2, w - 40)
  })
  group.add(place(plate, 0, 1.12, 0.06, -0.12), build(box(0.44, 0.31, 0.02, 0, 1.12, 0.045, DARK, -0.12)))
  const hour = () => new Date().getHours() % 12 || 12
  let t = 99,
    k = 3
  return {
    top: 1.75,
    reach: 3.8,
    solid: [[0, 0.16]],
    label: () => 'Ring the hour',
    busy: () => t < k * 1.15,
    act() {
      if (t < k * 1.15) return false
      k = hour()
      t = 0
      for (let i = 0; i < k; i++)
        [
          [196, 3],
          [392.5, 2.1],
          [466, 1.5],
          [587, 1.2],
          [784, 0.9],
        ].forEach(([f, len], j) => note(f, f * 0.998, len, { loud: 0.075 / (j + 1), wait: i * 1.15 }))
    },
    update(dt, now) {
      if (t > 40) return
      const before = t
      t += dt
      const end = k * 1.15
      swing.rotation.x = Math.sin(now / 170) * 0.42 * Math.max(0, Math.min(1, 1.2 - t / end))
      if (before < end && t >= end) {
        swing.rotation.x = 0
        t = 50
      }
    },
  }
}
