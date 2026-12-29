// Drawing on walls and the ground with a marker from items.js. marker-logic.js has the rules, which the server keeps too.
import * as THREE from 'three'
import { Ink, INKS, FULL, LASTS, long, MOST, pack, REACH, refuse, unpack } from './marker-logic.js'

const WIDE = 0.034, // metres
  OFF = 0.03, // off the wall, so the line does not flicker through it
  OFTEN = 0.11 // seconds between pieces, as quick as the server takes them

// Every line on campus is one mesh, so they cost one draw call together. Each instance is a stroke with round ends.
function strokes(uniforms) {
  const g = new THREE.BufferGeometry(),
    at = [],
    end = [],
    tris = []
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI / 2 + (Math.floor(i / 6) + (i % 6) / 5) * Math.PI
    at.push((Math.cos(a) * WIDE) / 2, (Math.sin(a) * WIDE) / 2, 0)
    end.push(i < 6 ? 0.5 : -0.5)
    if (i > 1) tris.push(0, i - 1, i)
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      at.map((_, i) => (i % 3 === 2 ? 1 : 0)),
      3,
    ),
  )
  g.setAttribute('end', new THREE.Float32BufferAttribute(end, 1))
  g.setIndex(tris)
  const room = MOST * 2,
    life = new THREE.InstancedBufferAttribute(new Float32Array(room * 2), 2) // how long it is, and when it was drawn
  g.setAttribute('life', life)
  const look = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.DoubleSide,
  })
  look.onBeforeCompile = s => {
    s.uniforms.uTime = uniforms.uTime
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float end;\nattribute vec2 life;\nuniform float uTime;\nvarying float vLeft;',
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position + vec3(end * life.x, 0.0, 0.0);\nvLeft = clamp((life.y + ${LASTS.toFixed(1)} - uTime) / 45.0, 0.0, 1.0);\nif (vLeft <= 0.0) transformed = vec3(0.0);`,
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLeft;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vLeft * 0.93;')
  }
  const mesh = new THREE.InstancedMesh(g, look, room)
  mesh.setColorAt(0, new THREE.Color())
  mesh.count = 0
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  return { mesh, life, room }
}

export default function make(game) {
  const { scene, me, body, camera, land, walls, state, others, uniforms, phone, canvas, el, $ } = game,
    { mesh, life, room } = strokes(uniforms),
    ink = new Ink(0),
    dir = new THREE.Vector3(),
    x = new THREE.Vector3(),
    y = new THREE.Vector3(),
    z = new THREE.Vector3(),
    m = new THREE.Matrix4(),
    tint = INKS.map(c => new THREE.Color(c)),
    reaching = new Map() // someone else's body: when their arm comes down
  scene.add(mesh)
  let clock = 0,
    down = false,
    trail = [], // points on one surface since the last piece
    face = null, // which way that surface faces: null for the ground
    drawn = false, // has this stroke left anything yet
    owed = 0,
    next = 0, // the instance to write to
    warned = -9,
    newest = -Infinity

  /* ---------- Showing lines ---------- */
  function stroke(a, b, wall, colour, age) {
    x.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const far = x.length()
    if (far < 1e-4) wall === null ? x.set(1, 0, 0) : x.set(Math.cos(wall), 0, -Math.sin(wall))
    else x.divideScalar(far)
    wall === null ? z.set(0, 1, 0) : z.set(Math.sin(wall), 0, Math.cos(wall))
    y.crossVectors(z, x).normalize()
    z.crossVectors(x, y)
    m.makeBasis(x, y, z).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
    mesh.setMatrixAt(next, m)
    mesh.setColorAt(next, tint[colour])
    life.setXY(next, far, uniforms.uTime.value - age)
    next = (next + 1) % room
    mesh.count = Math.max(mesh.count, next || room)
    for (const q of [mesh.instanceMatrix, mesh.instanceColor, life]) q.needsUpdate = true
  }
  function show(n, age = 0) {
    const p = unpack(n)
    if (!p || age > LASTS) return
    // The ground is not flat, so each point sits on its own bit of it.
    if (p.wall === null) for (const q of p.points) q[1] = land.at(q[0], q[2]) + OFF
    stroke(p.points[0], p.points[1], p.wall, p.ink, age)
    stroke(p.points[1], p.points[2], p.wall, p.ink, age)
    newest = Math.max(newest, uniforms.uTime.value - age)
    return p
  }

  /* ---------- Where you point ---------- */
  function aim() {
    if (me.up > 1 && game.indoors?.()) return null // what you draw is kept by where it is on the ground floor
    camera.getWorldDirection(dir)
    const { x: cx, y: cy, z: cz } = camera.position,
      flat = Math.hypot(dir.x, dir.z) || 1e-6,
      ux = dir.x / flat,
      uz = dir.z / flat,
      reach = REACH + Math.hypot(cx - me.pos.x, cz - me.pos.z)
    let hit = null
    const w = walls.look(cx, cz, ux, uz, reach, state.year)
    if (w) {
      const high = cy + (w.t * dir.y) / flat
      if (high < w.b.floor + w.b.height && high > land.at(w.x, w.z) + 0.03)
        hit = { t: w.t, x: w.x + w.w.nx * OFF, y: high, z: w.z + w.w.nz * OFF, wall: Math.atan2(w.w.nx, w.w.nz) }
    }
    const most = hit?.t ?? w?.t ?? reach
    if (dir.y < 0)
      for (let t = 0; t <= most; t += 0.1) {
        const at = q => cy + (q * dir.y) / flat - land.at(cx + ux * q, cz + uz * q)
        if (at(t) > 0) continue
        let a = Math.max(0, t - 0.1),
          b = t
        for (let i = 0; i < 6; i++) at((a + b) / 2) > 0 ? (a = (a + b) / 2) : (b = (a + b) / 2)
        hit = { t: b, x: cx + ux * b, y: land.at(cx + ux * b, cz + uz * b) + OFF, z: cz + uz * b, wall: null }
        break
      }
    if (!hit) return null
    // The E has its own paint.
    for (const l of game.lumps ?? []) {
      const t = (l.x - cx) * ux + (l.z - cz) * uz
      if (t > 0 && t < hit.t + l.low && Math.hypot(cx + ux * t - l.x, cz + uz * t - l.z) < l.low * 0.85) return null
    }
    return hit
  }

  /* ---------- Drawing ---------- */
  const say = text => {
    if (clock - warned < 5) return
    warned = clock
    game.toast(text)
  }
  function send() {
    const a = trail[0],
      c = trail.at(-1)
    if (!a || (trail.length < 2 && drawn)) return
    const n = pack(game.hands.item.ink, face, [a, trail[trail.length >> 1], c]),
      piece = unpack(n),
      no = refuse(piece, me.pos.x, me.pos.z)
    trail = [c]
    if (no) {
      if (no === 'quiet') say('Not here. The space around Indigenous works and houses is left as it is.')
      return
    }
    if (!ink.use(long(piece), clock)) return say('The marker is dry. Give it a moment.')
    drawn = true
    show(n)
    game.tell('draw', n)
    game.award?.('first-drawing')
    game.drew?.(a.x, a.z)
  }
  function start() {
    if (game.hands?.item?.kind !== 'marker' || body.userData.limp || game.busy()) return
    down = true
    drawn = false
    trail = []
  }
  function stop() {
    if (down && game.hands.item) send()
    down = false
    trail = []
  }
  const nib = el('div', { className: 'nib', hidden: true }),
    left = el('div', { className: 'power', hidden: true }, el('i'))
  $('hud').append(nib, left)
  document.addEventListener('pointerdown', e => {
    if (e.button === 0 && e.pointerType === 'mouse' && document.pointerLockElement === canvas) start()
  })
  document.addEventListener('pointerup', e => e.pointerType === 'mouse' && stop())
  addEventListener('blur', stop)
  let button
  if (phone) {
    button = game.button('Draw', () => {})
    button.hidden = true
    button.addEventListener('pointerdown', e => {
      button.setPointerCapture(e.pointerId)
      start()
    })
    for (const t of ['pointerup', 'pointercancel']) button.addEventListener(t, stop)
    button.addEventListener('contextmenu', e => e.preventDefault())
  }
  game.pen = { start, stop }
  // You draw on what is in the middle of the screen, so never with the camera in front of you.
  ;(game.fromBehind ??= []).push(() => game.hands?.item?.kind === 'marker')

  return {
    update(dt) {
      clock += dt
      const item = game.hands?.item,
        ready = item?.kind === 'marker' && state.started && !body.userData.limp
      if (!ready && down) {
        down = false
        trail = []
      }
      body.userData.reaching = down
      const hit = ready ? aim() : null
      if (nib.hidden === Boolean(hit)) nib.hidden = !hit
      if (hit) nib.style.background = INKS[item.ink]
      const low = ready && (down || ink.have(clock) < FULL * 0.5)
      if (left.hidden === low) left.hidden = !low
      if (low) left.firstChild.style.transform = `scaleX(${(ink.have(clock) / FULL).toFixed(3)})`
      if (button && button.hidden === ready) button.hidden = !ready
      if (down) {
        const last = trail.at(-1)
        if (!hit) {
          send()
          trail = []
        } else if (
          !last ||
          hit.wall !== face ||
          Math.hypot(hit.x - trail[0].x, hit.y - trail[0].y, hit.z - trail[0].z) > 2.3
        ) {
          if (last && hit.wall === face) send()
          face = hit.wall
          trail = [hit]
          drawn = false
        } else if (Math.hypot(hit.x - last.x, hit.y - last.y, hit.z - last.z) > 0.012) trail.push(hit)
        if ((owed += dt) > OFTEN && trail.length > 1) {
          owed = 0
          send()
        }
      }
      for (const [b, until] of reaching)
        if (clock > until) {
          b.userData.reaching = false
          reaching.delete(b)
        }
      mesh.visible = uniforms.uTime.value - newest < LASTS
    },
    fresh() {
      trail = []
      next = mesh.count = 0
      newest = -Infinity
    },
    hear(id, { k, n }) {
      if (k === 'draw') {
        show(n)
        const b = others.people.get(id)?.body
        if (b) {
          b.userData.reaching = true
          reaching.set(b, clock + 0.6)
        }
      } else if (k === 'lines') for (let i = 0; i + 6 < n.length; i += 7) show(n.slice(i + 1, i + 7), n[i])
    },
  }
}
