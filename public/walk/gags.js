// The physical jokes: things standing around campus that do something when you press E. All built here, nothing downloaded.
// Each gag gets { at, group, tell(...lines), tally(name, n), ...game } and returns { act(uses), update(dt, now, d), label(), top, reach, solid, busy() }.
// Fronts face +z. act() may return false for "not right now".
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/* ---------- Shapes ---------- */
const painted = (g, colour) => {
  const c = new THREE.Color(colour),
    n = g.attributes.position.count,
    a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g.index ? g.toNonIndexed() : g
}
const box = (w, h, d, x, y, z, c, tilt = 0) => {
  const g = new THREE.BoxGeometry(w, h, d)
  if (tilt) g.rotateX(tilt)
  return painted(g.translate(x, y, z), c)
}
const tube = (r0, r1, h, x, y, z, c, sides = 14) =>
  painted(new THREE.CylinderGeometry(r1, r0, h, sides).translate(x, y + h / 2, z), c)
const ball = (r, sx, sy, sz, x, y, z, c) =>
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
const build = (...parts) =>
  Object.assign(new THREE.Mesh(mergeGeometries(parts), solid()), { castShadow: true, receiveShadow: true })
const lerp = (a, b, k) => a + (b - a) * k,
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
function wrap(g, text, width) {
  const lines = ['']
  for (const w of text.split(' ')) {
    const t = `${lines.at(-1)} ${w}`.trim()
    if (g.measureText(t).width > width && lines.at(-1)) lines.push(w)
    else lines[lines.length - 1] = t
  }
  return lines
}
const place = (o, x, y, z, rx = 0, ry = 0) => {
  o.position.set(x, y, z)
  o.rotation.set(rx, ry, 0)
  return o
}
const seeded = n => {
  const v = Math.sin(n * 127.1) * 43758.5453
  return v - Math.floor(v)
}

/* ---------- Notice boards and review stands ---------- */
const MODELS = {
  board: () => [
    ...[-0.86, 0.86].map(x => box(0.09, 2.1, 0.09, x, 1.05, 0, WOOD)),
    box(1.8, 1.14, 0.05, 0, 1.38, 0, WOOD),
    box(1.98, 0.06, 0.34, 0, 2.13, 0.06, DARK, 0.12),
    box(1.72, 0.05, 0.08, 0, 0.83, 0.03, WOOD),
    box(1.72, 0.05, 0.08, 0, 1.93, 0.03, WOOD),
  ],
  review: () => [
    box(0.7, 1.08, 0.035, 0, 0.55, 0.17, DARK, -0.2),
    box(0.7, 1.08, 0.035, 0, 0.55, -0.17, DARK, 0.2),
    box(0.5, 0.03, 0.3, 0, 0.4, 0, STEEL),
  ],
}
const shapes = {}
export const model = kind =>
  Object.assign(new THREE.Mesh((shapes[kind] ??= mergeGeometries(MODELS[kind]())), solid()), {
    castShadow: true,
    receiveShadow: true,
  })
const PAPER = ['#fbf8ee', '#fdf3b0', '#dcebf5', '#f7d9d3', '#e3f0d6']
export const boardFace = p =>
  place(
    panel(1.7, 1.04, 1024, (g, W, H) => {
      g.fillStyle = '#b98e5e'
      g.fillRect(0, 0, W, H)
      for (let i = 0; i < 2600; i++) {
        g.fillStyle = i % 2 ? '#a57a4c' : '#c9a173'
        g.fillRect(seeded(i) * W, seeded(i + 0.5) * H, 3, 3)
      }
      const list = p.lines.slice(0, 6),
        cols = list.length < 3 ? list.length : list.length === 4 ? 2 : 3,
        rows = Math.ceil(list.length / cols),
        cw = W / cols,
        ch = H / rows
      list.forEach((l, i) => {
        const w = cw * 0.86,
          h = ch * 0.84
        g.save()
        g.translate(((i % cols) + 0.5) * cw, (Math.floor(i / cols) + 0.5) * ch)
        g.rotate((seeded(i + p.id.length) - 0.5) * 0.09)
        g.shadowColor = '#0006'
        g.shadowBlur = 10
        g.shadowOffsetY = 5
        g.fillStyle = pick(PAPER, i + p.id.length)
        g.fillRect(-w / 2, -h / 2, w, h)
        g.shadowColor = 'transparent'
        g.fillStyle = '#182329'
        g.textBaseline = 'top'
        const size = Math.min(27, w / 12)
        let y = -h / 2 + 34
        g.font = `800 ${size * 1.2}px Hanken`
        for (const t of wrap(g, l.title ?? '', w - 44)) {
          g.fillText(t, -w / 2 + 22, y)
          y += size * 1.35
        }
        g.font = `500 ${size}px Hanken`
        y += 6
        for (const t of wrap(g, l.text, w - 44)) {
          if (y > h / 2 - size * 1.3) break
          g.fillText(t, -w / 2 + 22, y)
          y += size * 1.28
        }
        g.fillStyle = pick(['#d3452b', '#2b6cb0', '#2f855a'], i)
        g.beginPath()
        g.arc(0, -h / 2 + 15, 9, 0, 7)
        g.fill()
        g.restore()
      })
    }),
    0,
    1.38,
    0.03,
  )
export const reviewFace = p =>
  place(
    panel(0.6, 0.96, 512, (g, W, H) => {
      g.fillStyle = '#20282b'
      g.fillRect(0, 0, W, H)
      g.strokeStyle = '#e8e4d8'
      g.lineWidth = 5
      g.strokeRect(20, 20, W - 40, H - 40)
      g.fillStyle = '#f4f0e4'
      g.textAlign = 'center'
      g.textBaseline = 'top'
      let y = 70,
        size = 68
      const name = p.name.replace(/^the /, '')
      g.font = `800 ${size}px Hanken`
      for (const t of wrap(g, name, W - 90)) {
        while (g.measureText(t).width > W - 80) g.font = `800 ${(size -= 4)}px Hanken`
        g.fillText(t, W / 2, y)
        y += size * 1.1
      }
      const n = Math.round(p.lines.reduce((a, l) => a + (l.stars ?? 5), 0) / p.lines.length)
      g.font = '84px sans-serif'
      g.fillStyle = '#ffb44a'
      g.fillText('★'.repeat(n) + '☆'.repeat(5 - n), W / 2, H * 0.55)
      g.fillStyle = '#f4f0e4'
      g.font = '500 38px Hanken'
      g.fillText(`${p.lines.length} honest reviews`, W / 2, H * 0.72)
      g.fillText('(we wrote them)', W / 2, H * 0.79)
    }),
    0,
    0.555,
    0.193,
    -0.2,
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
function note(from, to, len, { type = 'sine', loud = 0.06, wait = 0 } = {}) {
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
function whoosh(len, pitch, loud = 0.09, wait = 0) {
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
const clunk = () => {
  note(140, 55, 0.16, { type: 'triangle', loud: 0.14 })
  whoosh(0.08, 900, 0.1)
}
const squawk = () => {
  for (let i = 0; i < 3; i++) {
    note(1500 - i * 90, 780, 0.2, { type: 'sawtooth', loud: 0.03, wait: i * 0.22 })
    note(1720 - i * 90, 900, 0.18, { type: 'triangle', loud: 0.03, wait: i * 0.22 })
  }
}

/* ---------- The gags ---------- */
export const GAGS = { vending, seats, sign99, cairn, gull, umbrella, queue, parking, textbook, detour, bell }

// Chips that lean out, think about it, and stay.
function vending({ group, tell, tally }) {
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
    g.fillText('SNACKS, MOSTLY', w / 2, h / 2 + 3)
  })
  group.add(place(head, 0, 1.99, 0.36), build(box(1.02, 0.19, 0.7, 0, 1.99, 0, 0xd09a1e)))
  const LINES = [
    ['It leaned out.', 'It looked at the drop.', 'It stayed.'],
    ['Two bags are stuck now.', 'They’re keeping each other company.'],
    ['The third one is holding the second one.', 'That’s not vending. That’s mountaineering.'],
    ['All four fell at once!', 'The flap is locked.'],
  ]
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
      tally('vending', 2)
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
        if (on === 3) {
          clunk()
          show('LOCKED')
        } else show('NO REFUND')
        tell(...LINES[on])
      }
      if (t > 4) {
        show('$2.00')
        on = null
      }
    },
  }
}

// Finds you a seat, in the sense that it found one once.
function seats({ group, tell }) {
  group.add(
    build(
      box(0.7, 0.06, 0.5, 0, 0.03, 0, DARK),
      box(0.12, 0.9, 0.1, 0, 0.5, -0.03, DARK),
      box(0.86, 1.2, 0.08, 0, 1.45, 0, DARK),
    ),
  )
  const FLOORS = ['Level 4', 'Level 3', 'Level 2', 'Level 1', 'The stairs'],
    LINES = [
      ['There’s one on Level 3!', 'It’s a jacket.', 'The jacket has a midterm.'],
      ['Got one! Level 2!', 'It’s the chair that wobbles.', 'Somebody took it anyway.'],
      ['Level 4 has a whole table free.', 'It’s a photo of a table.'],
      ['One seat on the stairs.', 'It’s been there since 2008.', 'So has the student.'],
    ],
    WIN = [1, 2, 0, 4]
  let state = 'idle',
    floor = 0
  const screen = panel(
    0.76,
    1.1,
    512,
    (g, w, h) => {
      g.fillStyle = '#0d1c26'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#fff'
      g.textBaseline = 'middle'
      g.font = '800 54px Hanken'
      g.fillText('Seat finder', 34, 66)
      g.font = '500 27px Hanken'
      g.fillStyle = '#9fb6c2'
      g.fillText(
        state === 'look' ? 'Looking very hard...' : state === 'yes' ? 'Hurry.' : 'Live, unfortunately',
        34,
        116,
      )
      FLOORS.forEach((f, i) => {
        const y = 200 + i * 100,
          yes = state === 'yes' && i === floor
        g.fillStyle = yes ? '#1d7a48' : '#17303f'
        g.beginPath()
        g.roundRect(26, y - 40, w - 52, 82, 14)
        g.fill()
        g.fillStyle = '#fff'
        g.font = '600 34px Hanken'
        g.textAlign = 'left'
        g.fillText(f, 48, y)
        g.textAlign = 'right'
        g.fillStyle = yes ? '#fff' : '#ff8a72'
        g.fillText(state === 'look' ? '...' : yes ? '1 free!' : '0 free', w - 48, y)
        g.textAlign = 'left'
      })
    },
    0.75,
  )
  group.add(place(screen, 0, 1.45, 0.045))
  const set = s => {
    state = s
    screen.redraw()
  }
  let t = 0,
    n = 0
  return {
    top: 2.05,
    label: () => (n ? 'Look for a seat again' : 'Look for a free seat'),
    busy: () => state !== 'idle',
    act() {
      if (state !== 'idle') return false
      t = 0
      floor = pick(WIN, n)
      beep()
      set('look')
    },
    update(dt) {
      if (state === 'idle') return
      t += dt
      if (state === 'look' && t > 1) {
        set('yes')
        note(660, 660, 0.1, { loud: 0.05 })
        note(990, 990, 0.22, { loud: 0.05, wait: 0.1 })
      }
      if (state === 'yes' && t > 2.3) {
        set('idle')
        note(300, 150, 0.35, { type: 'triangle', loud: 0.07 })
        tell(...pick(LINES, n++))
      }
    },
  }
}

// It has said two minutes since September.
function sign99({ group, tell, tally }) {
  group.add(
    build(
      tube(0.05, 0.05, 3.1, -0.95, 0, 0, DARK, 8),
      tube(0.05, 0.05, 3.1, 0.95, 0, 0, DARK, 8),
      box(2.1, 0.74, 0.16, 0, 2.72, 0, DARK),
      box(2.2, 0.05, 0.4, 0, 3.12, 0.06, DARK),
    ),
  )
  let due = '2 min',
    row = '2 min'
  const face = panel(
    1.96,
    0.62,
    1024,
    (g, w, h) => {
      g.fillStyle = '#0c0a05'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#ffb21f'
      g.textBaseline = 'middle'
      g.font = '700 92px monospace'
      g.fillText('99 Broadway', 28, 88)
      g.fillText('99 Broadway', 28, 238)
      g.textAlign = 'right'
      g.fillText(due, w - 28, 88)
      g.fillText(row, w - 28, 238)
      g.textAlign = 'left'
      g.fillStyle = '#0c0a05'
      for (let x = 0; x < w; x += 6) g.fillRect(x, 0, 1.6, h)
      for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 1.6)
    },
    0.9,
  )
  group.add(place(face, 0, 2.72, 0.085))
  const back = panel(1.96, 0.62, 256, (g, w, h) => {
    g.fillStyle = '#23282b'
    g.fillRect(0, 0, w, h)
  })
  group.add(place(back, 0, 2.72, -0.085, 0, Math.PI))
  const set = (a, b = '2 min') => {
    if (a !== due || b !== row) {
      due = a
      row = b
      face.redraw()
    }
  }
  const LINES = [
      ['One minute!', 'It’s thinking.', 'Two minutes.'],
      ['It said “Now”.', 'It meant “now” as a feeling.'],
      ['That was the bus.', 'It had a different number. And no passengers. And no plans.'],
      ['Two minutes.', 'You’ve heard that one before.'],
    ],
    STEPS = [['1 min'], ['1 min', 'Now'], ['Now', 'Full'], ['3 min', '99 min']]
  let t = 0,
    i = -1,
    n = 0,
    idle = 0
  return {
    top: 3.05,
    reach: 5,
    solid: [
      [-0.95, 0.1],
      [0.95, 0.1],
    ],
    label: () => (n ? 'Check again. It must be close' : 'Check when the 99 is coming'),
    busy: () => i >= 0,
    act() {
      if (i >= 0) return false
      i = 0
      t = 0
      tally('bus', 2)
      beep()
      set(pick(STEPS, n)[0])
    },
    update(dt) {
      if (i < 0) {
        if ((idle += dt) > 9) idle = 0
        set(idle > 8.2 ? '1 min' : '2 min')
        return
      }
      if ((t += dt) < 1.1) return
      t = 0
      i++
      const s = pick(STEPS, n)
      if (i < s.length) {
        set(s[i])
        beep(2)
      } else {
        set('2 min')
        note(420, 210, 0.3, { type: 'square', loud: 0.015 })
        tell(...pick(LINES, n++))
        i = -1
        idle = 0
      }
    },
  }
}

// The engineers' cairn: one three-sided lump of concrete, 8 ft tall, standing in the grass with a red E on every side.
// Paint it whatever you like. The engineers always come back for it.
const COATS = [
  ['Moss, Actually', '#5e7d3a', '#d9e6bd'],
  ['Main Mall in November', '#8b949a', '#dfe4e6'],
  ['Blue Chip', '#2f6fb3', '#f5e6c8'],
  ['Overdue Notice', '#c8472f', '#ffe9c9'],
  ['Quarter-Zip Navy', '#24395c', '#b9c7dd'],
  ['Reading Week Tan', '#d2a878', '#7a4a2b'],
  ['Dry Patch', '#c9c2ac', '#8a8168'],
  ['Someone Else’s Highlighter', '#f1e437', '#e2559c'],
  ['Residence Noodle', '#eed08a', '#b8662e'],
  ['8 a.m. Purple', '#6b4d8a', '#f1c84b'],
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
function cairn({ group, tell, tally, store }) {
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
    wet = null,
    back = 0
  const layer = (i, down) => {
    const [, a, b] = pick(COATS, i)
    coat(a, down, x => {
      g.fillStyle = g.strokeStyle = b
      g.save()
      g.translate(x, H * 0.52)
      g.scale(1.5, 1.5)
      pick(MARKS, i * 3 + 1)(g, 0, 0)
      g.restore()
    })
  }
  engineers(1)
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
    act() {
      if (t < 1.6) return false
      wet = n++
      t = 0
      back = 0
      bucket.visible = true
      store.set('rewind-cairn', n)
      tally('paint', 1)
      whoosh(0.5, 2400, 0.05)
      whoosh(0.5, 1900, 0.05, 0.55)
      whoosh(0.4, 2200, 0.05, 1.1)
    },
    update(dt, now, d) {
      if (t < 1.6) {
        t += dt
        const k = Math.min(1, t / 1.5)
        wet === null ? engineers(k) : layer(wet, k)
        if (t >= 1.6) {
          if (wet !== null) {
            tell(
              `You painted it “${pick(COATS, wet)[0]}”.`,
              pick(
                [
                  'It’s still wet. So is everything here.',
                  'It covers beautifully. It’s had practice.',
                  'Somewhere, an engineer just sat up in bed.',
                ],
                wet,
              ),
            )
            back = 55
          } else {
            bucket.visible = false
            if (d < 14) tell('Red and white again.', 'You looked away for one minute.')
          }
        }
        return
      }
      if (back > 0 && (back -= dt) <= 0) {
        wet = null
        t = 0
      }
    },
  }
}

// One bird, one lunch, no contest.
function gull({ group, at, tell, tally, me, scene, land, calm }) {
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
  const LINES = [
    ['Your wrap is gone.', 'It didn’t even look sorry.'],
    ['You held on tighter.', 'It held on professionally.'],
    ['You tried hiding it in your bag.', 'The seagull knows about bags.'],
    ['That was a salad.', 'It brought the salad back.', 'It wants to talk about your choices.'],
    ['You offered to share.', 'It heard “share” and stopped listening.'],
  ]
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
    label: () => (n ? 'Try eating lunch again' : 'Eat your lunch outside'),
    busy: () => act !== 'sit',
    act() {
      if (act !== 'sit') return false
      act = 'eye'
      t = 0
      wrapped.visible = true
      tally('lunch', 1)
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
        if (t > 0.7 && t - dt <= 0.7) tell(...pick(LINES, n++))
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
function umbrella({ group, tell, tally, me, scene, land, calm }) {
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
    g.fillText('take one, briefly', w / 2, 82)
  })
  group.add(place(label, 0, 0.42, 0.345))
  const COLOURS = [0xd9482b, 0xf0b429, 0x2f6fb3, 0x3f8f5b, 0x9c4f96],
    yours = canopy(COLOURS[0])
  yours.all.visible = false
  scene.add(yours.all)
  const LINES = [
    ['Your umbrella lasted four seconds.', 'That’s above average.'],
    ['It’s a satellite dish now.', 'It’s getting Nanaimo.'],
    ['There it goes.', 'It’ll be at Forestry before you are.'],
    ['You bought the “windproof” one.', 'The wind bought it too.'],
  ]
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
      tally('umbrella', 1)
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
        if (before < 1.9) tell(...pick(LINES, n++))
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

// Now serving: not you.
function queue({ group, tell, store }) {
  group.add(
    build(
      box(0.5, 0.05, 0.42, 0, 0.025, 0, DARK),
      tube(0.05, 0.05, 1, 0, 0.03, 0, STEEL, 10),
      box(0.3, 0.34, 0.22, 0, 1.12, 0, 0xc4302b),
      box(0.12, 0.02, 0.06, 0, 1.0, 0.12, DARK),
      tube(0.03, 0.03, 0.8, 0, 1.2, -0.06, STEEL, 8),
      box(1.02, 0.56, 0.1, 0, 2.02, -0.03, DARK),
    ),
  )
  let serving = 3,
    mine = store.get('rewind-ticket', 0)
  const screen = panel(
    0.94,
    0.48,
    512,
    (g, w, h) => {
      g.fillStyle = '#12090a'
      g.fillRect(0, 0, w, h)
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillStyle = '#f3d9d4'
      g.font = '700 32px Hanken'
      g.fillText('NOW SERVING', w / 2, 38)
      g.fillStyle = '#ff4a35'
      g.font = '700 118px Stamp, monospace'
      g.fillText(String(serving), w / 2, 128)
      g.fillStyle = '#f3d9d4'
      g.font = '600 28px Hanken'
      g.fillText(mine ? `You are number ${mine.toLocaleString('en-CA')}` : 'Please take a number', w / 2, 226)
    },
    0.8,
  )
  group.add(place(screen, 0, 2.02, 0.025))
  const slip = panel(0.09, 0.13, 128, (g, w, h) => {
    g.fillStyle = '#fbf8ee'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#182329'
    g.textAlign = 'center'
    g.font = '800 38px Hanken'
    g.fillText(String(mine), w / 2, h * 0.6)
  })
  slip.material.side = THREE.DoubleSide
  group.add(slip)
  slip.visible = false
  const LINES = [
    [2, 'They just called 2.', 'They were at 3.'],
    [2.5, 'Two and a half?', 'Someone is here with a friend.'],
    [3, 'Back to 3.', '3 had one more question.'],
    [3, 'The desk is closed for lunch.', 'It’s 9:15.'],
    [4, 'Number 4!', 'Number 4 graduated in 2019.'],
  ]
  let t = 9,
    n = 0
  return {
    top: 2.35,
    reach: 3.8,
    label: () => (mine ? 'Ask if it’s your turn' : 'Take a number'),
    busy: () => t < 1,
    act() {
      if (t < 1) return false
      t = 0
      if (!mine) {
        mine = 4812
        store.set('rewind-ticket', mine)
        slip.redraw()
        screen.redraw()
      }
      slip.visible = true
      note(1200, 700, 0.1, { type: 'square', loud: 0.015 })
      whoosh(0.22, 3200, 0.05)
    },
    update(dt) {
      if (t > 3) {
        slip.visible = false
        return
      }
      const before = t
      t += dt
      slip.position.set(0, 0.93 - Math.min(1, t * 3) * 0.03, 0.13 + Math.min(1, t * 3) * 0.03)
      slip.rotation.x = -0.25
      if (before < 0.9 && t >= 0.9) {
        if (n) {
          const [to, ...say] = pick(LINES, n - 1)
          serving = to
          screen.redraw()
          note(780, 780, 0.18, { loud: 0.05 })
          note(620, 620, 0.3, { loud: 0.05, wait: 0.18 })
          tell(...say)
        } else tell('You’re number 4,812.', 'They’re on number 3.', 'It’s moving, though.')
        n++
      }
    },
  }
}

// The longer you look, the more it is.
function parking({ group, tell }) {
  group.add(
    build(
      box(0.62, 0.06, 0.5, 0, 0.03, 0, 0x8d8a84),
      box(0.52, 1.5, 0.36, 0, 0.8, 0, 0x2f5d50),
      box(0.44, 0.1, 0.02, 0, 0.62, 0.185, DARK),
      box(0.1, 0.015, 0.02, 0.12, 0.92, 0.19, DARK),
      ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i =>
        box(0.035, 0.03, 0.02, -0.14 + (i % 3) * 0.05, 0.98 - Math.floor(i / 3) * 0.045, 0.185, 0xd8dcdc),
      ),
      box(0.05, 0.5, 0.05, 0, 1.75, 0, STEEL),
    ),
  )
  const top = panel(0.5, 0.5, 256, (g, w) => {
      g.fillStyle = '#2458a6'
      g.fillRect(0, 0, w, w)
      g.strokeStyle = '#fff'
      g.lineWidth = 10
      g.strokeRect(12, 12, w - 24, w - 24)
      g.fillStyle = '#fff'
      g.font = '800 190px Hanken'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText('P', w / 2, w / 2 + 12)
    }),
    other = top.clone()
  group.add(place(top, 0, 2.2, 0.03), place(other, 0, 2.2, -0.03, 0, Math.PI))
  const RATES = [
    ['$4.00', 'Good morning'],
    ['$6.50', 'You hesitated'],
    ['$11.00', 'Event rate: Tuesday'],
    ['$19.75', 'Card not read. Time passed.'],
    ['$32.00', 'Includes a tip'],
    ['1 kidney', 'Exact change only'],
    ['ALL DONE', 'Receipt: out of paper'],
  ]
  const LINES = [
    ['It was $4 when you got here.', 'It saw you coming.'],
    ['What’s the event?', 'Tuesday.'],
    ['Tap again, please.', 'No, slower.', 'Too slow.'],
    ['A tip for who?', 'The parkade. It held your car.'],
    ['Exact change only.', 'You have two. That’s not exact.'],
    ['Paid!', 'You’re parked in the other parkade.'],
  ]
  let i = 0,
    t = 9
  const screen = panel(
    0.42,
    0.3,
    384,
    (g, w, h) => {
      g.fillStyle = '#cfe0c4'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#1b2a1b'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = `800 ${RATES[i][0].length > 7 ? 68 : 84}px Hanken`
      g.fillText(RATES[i][0], w / 2, 108)
      let s = 32
      g.font = `600 ${s}px Hanken`
      while (g.measureText(RATES[i][1]).width > w - 24) g.font = `600 ${--s}px Hanken`
      g.fillText(RATES[i][1], w / 2, 204)
    },
    0.3,
  )
  group.add(place(screen, 0, 1.3, 0.185))
  return {
    top: 2.4,
    solid: [[0, 0.36]],
    label: () => (i === RATES.length - 1 ? 'Start over' : i ? `Pay ${RATES[i][0]}` : 'Pay for parking, $4'),
    busy: () => t < 0.7,
    act() {
      if (t < 0.7) return false
      t = 0
      i = (i + 1) % RATES.length
      beep(i === RATES.length - 1 ? 3 : 1)
      screen.redraw()
      if (i) tell(...LINES[i - 1])
    },
    update(dt) {
      t += dt
    },
  }
}

// Every edition is new. That is the edition's whole job.
function textbook({ group, tell }) {
  const cover = new THREE.MeshStandardMaterial({ color: 0x2f6fb3, roughness: 0.35 }),
    book = new THREE.Group(),
    slab = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.74), cover),
    spine = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.74), cover),
    under = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.74), cover)
  slab.position.y = 0.27
  under.position.y = 0.02
  spine.position.set(-0.265, 0.145, 0)
  for (const m of [slab, spine, under]) m.castShadow = true
  book.add(slab, spine, under, build(box(0.5, 0.21, 0.68, 0.005, 0.145, 0, 0xf1ead6)))
  group.add(place(book, 0, 0.98, 0.02, 0.32))
  group.add(
    build(
      box(0.72, 0.84, 0.6, 0, 0.42, 0, 0xe4e0d5),
      box(0.8, 0.05, 0.68, 0, 0.86, 0, WOOD),
      box(0.6, 0.1, 0.08, 0, 0.92, -0.26, WOOD),
    ),
  )
  const TINT = [0x2f6fb3, 0xb5402f, 0x3f8f5b, 0x6b4d8a, 0xd08a2c],
    PRICE = [189, 214, 246, 268, 311, 4],
    NOTE = ['New!', 'Newer!', 'Now with code', 'Online only*', 'Must be new', 'Buyback']
  let n = 0,
    t = 9
  const title = panel(0.5, 0.68, 384, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    g.fillStyle = `#${new THREE.Color(pick(TINT, n)).getHexString()}`
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#fff'
    g.font = '800 62px Hanken'
    g.textAlign = 'left'
    g.fillText('Intro to', 28, 84)
    g.fillText('the Intro', 28, 150)
    g.font = '600 34px Hanken'
    g.fillText(`${9 + n}th edition`, 28, 214)
    g.fillStyle = '#ffd36a'
    g.beginPath()
    g.arc(w - 96, h - 104, 74, 0, 7)
    g.fill()
    g.fillStyle = '#182329'
    g.textAlign = 'center'
    g.font = '800 27px Hanken'
    wrap(g, NOTE[Math.min(n, 5)], 120).forEach((l, i, a) =>
      g.fillText(l, w - 96, h - 96 + (i - (a.length - 1) / 2) * 30),
    )
  })
  title.rotation.x = -Math.PI / 2
  title.position.set(0.01, 0.297, 0)
  book.add(title)
  const tag = panel(0.42, 0.24, 256, (g, w, h) => {
    g.fillStyle = '#ffe14d'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#182329'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '800 92px Hanken'
    g.fillText(`$${pick(PRICE, n)}`, w / 2, h / 2 + 5)
  })
  group.add(place(tag, 0, 0.58, 0.305))
  const LINES = [
    ['It went up while you were looking.', 'Try not to look.'],
    ['The code is extra.', 'The book is also extra.', 'You need both to do question 14.'],
    ['The whole book is online now.', 'So it’s cheaper?', 'It’s $22 more. For the internet.'],
    ['Can I use last year’s?', 'You can. In last year’s class.'],
    ['We’ll buy it back for $4.', 'You just sold it to me!', 'And it’s been lovely.'],
    ['New edition!', 'What changed?', 'The number on the front.'],
  ]
  return {
    top: 1.45,
    solid: [[0, 0.5]],
    label: () => (n ? 'Check the price again' : 'Check the price of the textbook'),
    busy: () => t < 0.8,
    act() {
      if (t < 0.8) return false
      t = 0
      n = (n + 1) % PRICE.length
      note(1900, 1900, 0.05, { type: 'square', loud: 0.02 })
      note(2500, 2500, 0.16, { loud: 0.05, wait: 0.07 })
    },
    update(dt) {
      if (t > 1) return
      const before = t
      t += dt
      const k = Math.min(1, t / 0.5)
      tag.rotation.x = k < 1 ? k * Math.PI * 2 : 0
      book.position.y = 0.98 + Math.sin(k * Math.PI) * 0.12
      if (before < 0.25 && t >= 0.25) {
        cover.color.set(pick(TINT, n))
        title.redraw()
        tag.redraw()
        tell(...LINES[(n + LINES.length - 1) % LINES.length])
      }
    },
  }
}

// It points somewhere new each time. All of the somewheres are fenced.
function detour({ group, tell }) {
  const fence = (x, z, turn) => {
    const g = mergeGeometries([
      box(2.4, 0.04, 0.04, 0, 1.85, 0, STEEL),
      box(2.4, 0.04, 0.04, 0, 0.12, 0, STEEL),
      ...[-1.18, 0, 1.18].map(a => box(0.04, 1.85, 0.04, a, 0.95, 0, STEEL)),
      box(2.32, 1.62, 0.012, 0, 0.98, 0.02, 0x2b67a8),
      ...[-1.18, 1.18].map(a => box(0.16, 0.12, 0.6, a, 0.06, 0, 0x55595b)),
    ])
    return g.rotateY(turn).translate(x, 0, z)
  }
  group.add(
    build(
      fence(-1.05, -0.75, 0.12),
      fence(1.35, -0.8, -0.16),
      ...[-0.42, 0.42].map(x => box(0.05, 1.15, 0.05, x, 0.57, -0.1, DARK, 0.1)),
      box(0.95, 0.05, 0.05, 0, 0.42, -0.05, DARK),
      ...[-1.15, 1.2].flatMap(x => [
        tube(0.17, 0.035, 0.62, x, 0.03, 0.25, 0xe8641b, 16),
        tube(0.115, 0.085, 0.13, x, 0.27, 0.25, 0xf4f0e4, 16),
        box(0.4, 0.035, 0.4, x, 0.02, 0.25, 0xe8641b),
      ]),
    ),
  )
  const face = panel(1.05, 0.78, 512, (g, w, h) => {
    g.fillStyle = '#f07f1f'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#182329'
    g.lineWidth = 9
    g.strokeRect(14, 14, w - 28, h - 28)
    g.fillStyle = '#182329'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '800 88px Hanken'
    g.fillText('DETOUR', w / 2, 76)
  })
  group.add(place(face, 0, 1.24, 0.012, -0.06), build(box(1.1, 0.83, 0.03, 0, 1.24, -0.012, DARK, -0.06)))
  const s = new THREE.Shape()
  ;[
    [-0.3, 0.055],
    [0.06, 0.055],
    [0.06, 0.14],
    [0.3, 0],
    [0.06, -0.14],
    [0.06, -0.055],
    [-0.3, -0.055],
  ].forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y))
  const arrow = new THREE.Mesh(
    new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }),
    new THREE.MeshStandardMaterial({ color: 0x182329, roughness: 0.5 }),
  )
  group.add(place(arrow, 0, 1.14, 0.022, -0.06))
  const LINES = [
      ['Go left.', 'That’s a fence.', 'It’s a different fence, though.'],
      ['Now it points up.', 'So, it’s official.'],
      ['It’s pointing at another sign.', 'What does that one say?', 'That it’s sorry.'],
      ['It’s pointing at you.', 'You’re part of the project now.'],
      ['Finished by September!', 'It doesn’t say which.'],
    ],
    TURN = [Math.PI, Math.PI / 2, -0.6, -Math.PI / 2, 0.35]
  let t = 9,
    n = 0,
    a = 0,
    b = 0
  return {
    top: 1.75,
    reach: 3.8,
    solid: [
      [-2, 0.3],
      [-1.4, 0.3],
      [-0.8, 0.3],
      [-0.2, 0.3],
      [0.4, 0.3],
      [1, 0.3],
      [1.6, 0.3],
      [2.2, 0.3],
    ],
    label: () => (n ? 'Follow the new detour' : 'Follow the detour'),
    busy: () => t < 1.3,
    act() {
      if (t < 1.3) return false
      t = 0
      a = arrow.rotation.z
      b = pick(TURN, n) + Math.PI * 4
      for (let i = 0; i < 6; i++) note(520, 480, 0.03, { type: 'square', loud: 0.02, wait: i * i * 0.035 })
    },
    update(dt) {
      if (t > 1.4) return
      const before = t
      t += dt
      const k = Math.min(1, t / 1.25)
      arrow.rotation.z = lerp(a % (Math.PI * 2), b, 1 - (1 - k) ** 3)
      if (before < 1.3 && t >= 1.3) {
        arrow.rotation.z = b % (Math.PI * 2)
        tell(...pick(LINES, n++))
      }
    },
  }
}

// It is happy to tell you a time.
function bell({ group, tell }) {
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
    g.fillText('Ring for the time', w / 2, 92, w - 40)
    g.font = '500 34px Hanken'
    g.fillText('(a time)', w / 2, 172)
  })
  group.add(place(plate, 0, 1.12, 0.06, -0.12), build(box(0.44, 0.31, 0.02, 0, 1.12, 0.045, DARK, -0.12)))
  const clock = () => new Date().toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' })
  const LINES = [
    k => [`It rang ${k} times.`, `It’s ${clock()}.`, 'It’s doing its best.'],
    () => ['Each side has a slightly different opinion.', 'Average them.'],
    k => [`${k} bells.`, 'Is that the hour?', 'That’s how many it felt like.'],
    () => ['You’re late.', 'It didn’t say that.', 'It’s a clock tower. It’s all it ever says.'],
  ]
  let t = 99,
    k = 3,
    n = 0
  return {
    top: 1.75,
    reach: 3.8,
    solid: [[0, 0.16]],
    label: () => (n ? 'Ask it again' : 'Ask the clock tower the time'),
    busy: () => t < k * 1.15,
    act() {
      if (t < k * 1.15) return false
      do k = 2 + Math.floor(Math.random() * 4)
      while (k === new Date().getHours() % 12)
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
        tell(...pick(LINES, n++)(k))
        t = 50
      }
    },
  }
}
