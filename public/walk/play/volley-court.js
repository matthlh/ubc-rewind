// What the volleyball court looks like: the ground and its lines, the net, the ball, and the ring where the ball will come down.
import * as THREE from 'three'
import { COURT, MAT, matCorners, NET, RADIUS, toWorld } from './volley-logic.js'
import { clamp } from '../engine/maths.js'
import { box, build, tube } from '../engine/shapes.js'
import { BENCHES } from './volley-team.js'

const GOLD = '#e8b53a',
  BLUE = '#1f4f8f'
const picture = (w, h, draw) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

// The lines, following the ground.
function lines(land) {
  const at = [],
    index = [],
    strip = (u0, w0, u1, w1) => {
      const long = Math.hypot(u1 - u0, w1 - w0),
        n = Math.ceil(long / 0.5),
        pu = (-(w1 - w0) / long) * 0.03,
        pw = ((u1 - u0) / long) * 0.03
      for (let i = 0; i <= n; i++) {
        const u = u0 + ((u1 - u0) * i) / n,
          w = w0 + ((w1 - w0) * i) / n
        for (const s of [1, -1]) {
          const [x, z] = toWorld(u + pu * s, w + pw * s)
          at.push(x - COURT.x, land.at(x, z) + 0.05, z - COURT.z)
        }
        if (i) {
          const k = at.length / 3 - 4
          index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
        }
      }
    },
    { long, wide } = COURT
  strip(-long, -wide, long, -wide)
  strip(-long, wide, long, wide)
  strip(-long, -wide, -long, wide)
  strip(long, -wide, long, wide)
  if (COURT.front) for (const s of [-1, 1]) strip(s * COURT.front, -wide, s * COURT.front, wide)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const mesh = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({ color: 0xf4f2ea, roughness: 0.9, side: THREE.DoubleSide }),
  )
  mesh.receiveShadow = true
  mesh.position.set(COURT.x, 0, COURT.z)
  return mesh
}

// What is under it, following the ground: sand for the beach, and the orange and blue mat of a gym for indoors.
function surface(land, beach) {
  const at = [],
    colors = [],
    index = [],
    c = new THREE.Color(),
    // Straight edges where the colour changes, so no half-coloured squares.
    cuts = (inner, outer) => {
      const list = []
      for (const [from, to] of [
        [-outer, -inner],
        [-inner, inner],
        [inner, outer],
      ]) {
        const n = Math.ceil((to - from) / 0.75)
        for (let i = 0; i < n; i++) list.push([from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n])
      }
      return list
    }
  const square = ([u0, u1], [w0, w1]) => {
    const k = at.length / 3,
      inside = Math.abs(u0 + u1) < COURT.long * 2 && Math.abs(w0 + w1) < COURT.wide * 2
    for (const [u, w] of [
      [u0, w0],
      [u0, w1],
      [u1, w0],
      [u1, w1],
    ]) {
      const [x, z] = toWorld(u, w)
      at.push(x - COURT.x, land.at(x, z) + 0.03, z - COURT.z)
      c.set(beach ? 0xd8c294 : inside ? 0xc9743c : 0x2f5f86)
      // Sand is never one flat colour.
      if (beach) c.multiplyScalar(0.94 + 0.09 * Math.sin(u * 5.1 + w * 2.3) * Math.sin(w * 4.7 - u * 1.9))
      colors.push(c.r, c.g, c.b)
    }
    index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
  }
  const across = cuts(COURT.wide, MAT.wide)
  for (const along of cuts(COURT.long, MAT.long)) for (const part of across) square(along, part)
  // Its sides go down into the ground, so there is no gap to look through.
  c.set(beach ? 0xb39f74 : 0x24496a)
  matCorners().forEach((a, i, all) => {
    const b = all[(i + 1) % 4],
      n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.75)
    for (let j = 0; j <= n; j++) {
      const x = a[0] + ((b[0] - a[0]) * j) / n,
        z = a[1] + ((b[1] - a[1]) * j) / n,
        k = at.length / 3
      for (const y of [0.03, -0.5]) {
        at.push(x - COURT.x, land.at(x, z) + y, z - COURT.z)
        colors.push(c.r, c.g, c.b)
      }
      if (j < n) index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const mesh = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: beach ? 1 : 0.7, side: THREE.DoubleSide }),
  )
  mesh.receiveShadow = true
  mesh.position.set(COURT.x, 0, COURT.z)
  return mesh
}

// Along the side line, for whoever is waiting.
function benches(land) {
  return BENCHES.map(({ u, w }) => {
    const [x, z] = toWorld(u, w),
      mesh = build(
        ...[-0.16, 0, 0.16].map(d => box(2, 0.045, 0.14, 0, 0.45, d, 0x7a5a3c)),
        ...[-0.8, 0.8].map(d => box(0.06, 0.45, 0.42, d, 0.22, 0, 0x1d2023)),
      )
    mesh.position.set(x, land.at(x, z) + 0.03, z)
    mesh.rotation.y = COURT.turn + Math.PI / 2
    return mesh
  })
}

// Turned so that across the court is its own x and along it is z.
function net(low) {
  const group = new THREE.Group(),
    wide = NET.half * 2,
    tall = NET.top - NET.low,
    mesh = picture(1024, 128, (c, w, h) => {
      c.strokeStyle = '#191c1e'
      c.lineWidth = 1.6
      const s = h / (tall * 10)
      c.beginPath()
      for (let x = 0; x <= w; x += s) (c.moveTo(x, 0), c.lineTo(x, h))
      for (let y = 0; y <= h; y += s) (c.moveTo(0, y), c.lineTo(w, y))
      c.stroke()
      c.fillStyle = '#f5f3ec'
      c.fillRect(0, 0, w, h * 0.075)
      c.fillRect(0, h * 0.95, w, h)
      c.fillRect(0, 0, w * 0.006, h)
      c.fillRect(w * 0.994, 0, w, h)
    }),
    sheet = new THREE.Mesh(
      new THREE.PlaneGeometry(wide, tall, 48, 6),
      new THREE.MeshStandardMaterial({ map: mesh, transparent: true, side: THREE.DoubleSide, roughness: 0.9 }),
    )
  sheet.position.y = (NET.top + NET.low) / 2
  const posts = build(
    ...[-1, 1].flatMap(s => {
      const x = s * NET.pole,
        cord = y => box(NET.pole - NET.half, 0.012, 0.012, (s * (NET.pole + NET.half)) / 2, y, 0, 0xe9e6dc)
      return [
        tube(NET.thick, NET.thick, NET.top + 0.1 - low[s], x, low[s], 0, 0x2a3236, 12),
        tube(NET.thick + 0.035, NET.thick + 0.035, 1.5, x, low[s] + 0.25, 0, 0x1f4f8f, 12),
        cord(NET.top - 0.02),
        cord(NET.low + 0.02),
      ]
    }),
  )
  group.add(posts, sheet)
  const still = sheet.geometry.attributes.position.array.slice()
  let hit = 0,
    pace = 0,
    at = 0,
    high = 0
  return {
    group,
    // A ball ran into it at w, y metres up, at v metres a second (which way by its sign).
    push(w, y, v) {
      at = w
      high = y - (NET.top + NET.low) / 2
      pace += clamp(v * 0.22, -4, 4)
    },
    update(dt) {
      if (Math.abs(hit) + Math.abs(pace) < 0.002) return
      for (let left = Math.min(dt, 0.05); left > 0; left -= 0.01) {
        const s = Math.min(left, 0.01)
        pace += (-hit * 170 - pace * 7) * s
        hit += pace * s
      }
      const p = sheet.geometry.attributes.position
      for (let i = 0; i < p.count; i++) {
        const x = still[i * 3],
          y = still[i * 3 + 1],
          edge = 1 - (Math.abs(x) / NET.half) ** 4,
          far = Math.hypot((x - at) * 0.8, y - high)
        p.array[i * 3 + 2] = hit * edge * Math.exp(-far * far * 1.6)
      }
      p.needsUpdate = true
    },
  }
}

// Six faces of three strips each, as volleyballs are made.
function ball() {
  const skin = picture(512, 256, (c, w, h) => {
      const img = c.createImageData(w, h),
        rgb = [BLUE, '#f3f0e6', GOLD].map(v => [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)))
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const a = (x / w) * Math.PI * 2,
            b = (y / h) * Math.PI,
            d = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)],
            big = d.map(Math.abs),
            k = big.indexOf(Math.max(...big)),
            across = d[(k + 1) % 3] / big[k],
            along = d[(k + 2) % 3] / big[k],
            strip = clamp(Math.floor((across + 1) * 1.5), 0, 2),
            seam = Math.min(Math.abs(Math.abs(across) - 1 / 3), 1 - Math.abs(across), 1 - Math.abs(along)) < 0.022,
            [r, g, bl] = rgb[strip === 1 ? 1 : (strip / 2 + k) % 2 ? 2 : 0],
            dark = seam ? 0.55 : 1
          img.data.set([r * dark, g * dark, bl * dark, 255], (y * w + x) * 4)
        }
      c.putImageData(img, 0, 0)
    }),
    mesh = new THREE.Mesh(
      new THREE.SphereGeometry(RADIUS, 24, 16),
      new THREE.MeshStandardMaterial({ map: skin, roughness: 0.6 }),
    )
  mesh.castShadow = true
  return mesh
}

// Where to be, and a second ring that closes on it as the ball comes down.
function rings() {
  const look = () =>
      new THREE.MeshBasicMaterial({
        ...{ color: 0xffffff, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide },
        ...{ polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 },
      }),
    ring = (r, thick) => new THREE.Mesh(new THREE.RingGeometry(r - thick, r, 48).rotateX(-Math.PI / 2), look()),
    inner = ring(0.36, 0.07),
    outer = ring(1, 0.045),
    group = new THREE.Group()
  group.add(inner, outer)
  group.visible = false
  // Thin and faint: where you stand.
  const spot = ring(0.5, 0.03)
  spot.visible = false
  spot.material.opacity = 0.55
  return {
    group,
    spot: {
      mesh: spot,
      show(x, y, z) {
        spot.visible = true
        spot.position.set(x, y + 0.06, z)
      },
      hide() {
        spot.visible = false
      },
    },
    // t: seconds until it is there. mine: it is yours to play. now: press.
    show(x, y, z, t, mine, now) {
      group.visible = true
      group.position.set(x, y + 0.06, z)
      outer.scale.setScalar(0.38 + clamp(t, 0, 2) * 0.75)
      outer.visible = mine
      for (const m of [inner, outer]) {
        m.material.color.set(now ? 0xffc42e : 0xffffff)
        m.material.opacity = mine ? (now ? 1 : 0.85) : 0.3
      }
    },
    hide() {
      group.visible = false
    },
  }
}

export function drawCourt(land, floor) {
  const group = new THREE.Group(),
    foot = s => {
      const [x, z] = toWorld(0, s * NET.pole)
      return land.at(x, z) - floor - 0.05
    },
    mesh = net({ [-1]: foot(-1), 1: foot(1) })
  mesh.group.position.set(COURT.x, floor, COURT.z)
  mesh.group.rotation.y = COURT.turn
  const parts = { group, net: mesh, ball: ball(), ring: rings(), lay }
  parts.spot = parts.ring.spot
  parts.spare = parts.ball.clone() // for the two who pepper
  let under = []
  // Draws the court for the game that is being played.
  function lay() {
    for (const m of under) {
      m.removeFromParent()
      m.geometry.dispose()
      m.material.dispose()
    }
    under = [surface(land, !COURT.front), lines(land)]
    group.add(...under)
  }
  lay()
  group.add(mesh.group, parts.ball, parts.spare, parts.ring.group, parts.spot.mesh, ...benches(land))
  return parts
}
