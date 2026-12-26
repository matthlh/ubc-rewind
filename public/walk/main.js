import * as THREE from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { buildCampus, inside, readBuildings, surfaces, Walls } from './campus.js'
import { Land, layLand, mountains } from './land.js'
import { layFields } from './fields.js'
import { raiseLandmarks } from './landmarks.js'
import { growGrass, plantTrees } from './trees.js'
import { makePerson, Others } from './people.js'
import { Posters } from './posters.js'
import { dressStreets, offStairs, pavers } from './street.js'
import { farSun, takeFarSun } from './sunlight.js'
import { MODS } from './mods.js'
import { api, mediaUrl, SOLO } from '../api.js'
import { photoClues, shrink } from '/upload.js'
import { REWIND } from '/lib.js'

const $ = id => document.getElementById(id)
const THIS_YEAR = new Date().getFullYear(),
  phone = matchMedia('(pointer: coarse)').matches,
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const store = {
  get: (k, d) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d
    } catch {
      return d
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v))
    } catch {}
  },
}
let toastTimer
const toast = text => {
  $('toast').textContent = text
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    $('toast').textContent = ''
  }, 4500)
}
const progress = p => {
  $('bar').style.width = `${Math.round(p * 100)}%`
}

/* ---------- Scene and light ---------- */
const canvas = $('view')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
let ratio = Math.min(devicePixelRatio, phone ? 1.4 : 1.75)
renderer.setPixelRatio(ratio)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.94
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(68, 1, 0.2, 12000)
scene.fog = new THREE.FogExp2(0xb4c5d3, 0.00017)
const uniforms = {
  uYear: { value: THIS_YEAR },
  uTime: { value: 0 },
  uSun: { value: new THREE.Vector3(0.5, 0.6, 0.4) },
  far: farSun(phone),
}
const sun = new THREE.DirectionalLight(0xffedd2, 4.1)
const REACH = phone ? 60 : 105
Object.assign(sun.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: 1, far: 700 })
sun.castShadow = true
sun.shadow.mapSize.setScalar(phone ? 1536 : 4096)
sun.shadow.bias = -0.0004
sun.shadow.normalBias = 0.06
scene.add(sun, sun.target)
// Light bouncing back up off the ground, which the sky photo knows nothing about.
scene.add(new THREE.HemisphereLight(0xe6ecf2, 0x9a8c74, 0.8))

async function makeSky() {
  const [hdr, dome] = await Promise.all([
    new HDRLoader().setDataType(THREE.FloatType).loadAsync('/textures/sky.hdr'),
    new THREE.TextureLoader().loadAsync('/textures/sky.webp'),
  ])
  // Put the sun light exactly where the sun is in the photo, so shadows agree with the sky.
  const { data, width, height } = hdr.image
  let best = 0,
    at = 0
  for (let i = 0; i < width * height; i++) {
    const v = data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]
    if (v > best) {
      best = v
      at = i
    }
  }
  // The disc itself would add a second, blurry sun to every surface.
  for (let i = 0; i < data.length; i++) if (i % 4 < 3) data[i] = Math.min(data[i], 9)
  // The photo's shade is far bluer than Vancouver's, and turned grey walls lilac.
  for (let i = 0; i < data.length; i += 4) {
    const l = data[i] * 0.3 + data[i + 1] * 0.6 + data[i + 2] * 0.1
    for (let k = 0; k < 3; k++) data[i + k] = (l + (data[i + k] - l) * 0.42) * [1.02, 1.01, 0.97][k]
  }
  const u = ((at % width) + 0.5) / width,
    v = 1 - (Math.floor(at / width) + 0.5) / height
  const theta = (u - 0.5) * Math.PI * 2,
    phi = (v - 0.5) * Math.PI
  const seen = new THREE.Vector3(Math.cos(phi) * Math.cos(theta), Math.sin(phi), Math.cos(phi) * Math.sin(theta))
  // Turn the sky so the sun sits to the southwest, as it does on a Vancouver afternoon.
  const turn = Math.atan2(seen.x, seen.z) - Math.atan2(-0.78, 0.62)
  uniforms.uSun.value.copy(seen).applyAxisAngle(new THREE.Vector3(0, 1, 0), -turn)
  hdr.mapping = THREE.EquirectangularReflectionMapping
  scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(hdr).texture
  scene.environmentRotation.set(0, -turn, 0)
  scene.environmentIntensity = 1.25
  dome.colorSpace = THREE.SRGBColorSpace
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(9000, 64, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { map: { value: dome }, turn: { value: turn }, haze: { value: new THREE.Color(0xc3d0da) } },
      vertexShader:
        'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D map; uniform float turn; uniform vec3 haze; varying vec3 d;
      void main(){ vec3 n = normalize(d); float c = cos(turn), s = sin(turn); vec3 r = vec3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z);
        vec2 uv = vec2(atan(r.z, r.x) / 6.2831853 + .5, asin(clamp(r.y, -1., 1.)) / 3.1415927 + .5);
        float v = (uv.y - (1. - 1600. / 3072.)) / (1600. / 3072.);
        vec3 c3 = textureLod(map, vec2(uv.x, clamp(v, .002, 1.)), 0.).rgb;
        c3 = mix(vec3(dot(c3, vec3(.3, .6, .1))), c3, .74) * vec3(1.16, 1.3, 1.25) + .015;
        c3.g += max(0., c3.b - c3.r) * .15; c3.r *= 1. - .12 * smoothstep(0., .25, c3.b - c3.r);
        c3 = mix(haze, c3, smoothstep(-.02, .3, n.y));
        gl_FragColor = vec4(c3, 1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  sky.renderOrder = -100
  sky.onBeforeRender = () => {
    sky.position.copy(camera.position)
    sky.updateMatrixWorld()
  }
  sky.frustumCulled = false
  scene.add(sky)
}

/* ---------- Load ---------- */
const [campusId, spotId] = decodeURIComponent(location.hash.slice(1)).split('/')
const id = /^[a-z]{2,10}$/.test(campusId) ? campusId : 'ubcv'
const get = async url => {
  const r = await fetch(url)
  if (!r.ok) throw new Error(url)
  return r.json()
}
const [campus, world, scan, tones, street, land, extras] = await Promise.all([
  get(`/campuses/${id}.json`),
  get(`/campuses/${id}.world.json`),
  get(`/campuses/${id}.scan.json`).catch(() => null),
  get(`/campuses/${id}.roofs.json`).catch(() => null),
  get(`/campuses/${id}.street.json`).catch(() => null),
  Land.load(id),
  get(`/campuses/${id}.extras.json`).catch(() => null),
  document.fonts.load('16px Hanken'),
  document.fonts.load('16px Stamp'),
]).catch(e => {
  $('go').textContent = 'Campus did not load. Reload to try again.'
  throw e
})
const project = (lng, lat) => [(lng - world.origin[0]) * world.scale[0], (world.origin[1] - lat) * world.scale[1]]
const unproject = (x, z) => [world.origin[0] + x / world.scale[0], world.origin[1] - z / world.scale[1]]
progress(0.1)
await makeSky()
progress(0.25)
const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
if (land.trees) land.trees = offStairs(land.trees, world.trees.length, street)
// Buildings UBC's files leave out, and two parkades that are really under a lawn and a garden.
if (extras) {
  campus.buildings.features = [
    ...campus.buildings.features.filter(f => !extras.under.includes(f.properties.id)),
    ...extras.buildings,
  ]
  if (scan) Object.assign(scan, extras.scan)
}
const buildings = readBuildings(campus, world, scan, tones),
  walls = new Walls(buildings, land.trees ?? world.trees)
const ground = await layLand({
  scene,
  renderer,
  land,
  layers: surfaces(world, campus, buildings, pavers(world, street)),
  trees: land.trees ?? world.trees,
  uniforms,
  anisotropy,
  phone,
})
const solid = await buildCampus({ scene, buildings, world, land, uniforms, anisotropy, progress })
// Drawn small and close, so they never fall off the far end of the view.
const peaks = mountains(land, new THREE.Color(0x9db6cc))
if (peaks) {
  peaks.scale.setScalar(0.15)
  peaks.renderOrder = -90
  peaks.material.depthWrite = false
  scene.add(peaks)
}
const fields = layFields({ scene, land, walls, fields: extras?.fields, lanes: extras?.lanes })
const landmarks = id === 'ubcv' ? raiseLandmarks({ scene, land, walls, extras, uniforms, phone }) : null
const trees = await plantTrees({ scene, renderer, uniforms, world, campus, land, phone, progress })
takeFarSun({
  renderer,
  far: uniforms.far,
  sun: uniforms.uSun.value,
  height: land.at(150, 420),
  meshes: [...solid, ...(landmarks?.solid ?? []), trees.far],
})
const plants = dressStreets({ scene, world, street, land, buildings, walls, uniforms, leaf: trees.leaf, phone })
const grass = growGrass({ scene, world, land, uniforms, phone, covers: fields.covers })
const posters = new Posters(scene, buildings, project, land)
let memories = await (await api(`/api/memories?campus=${id}`)).json()
posters.set(memories)

/* ---------- You ---------- */
const me = {
  pos: new THREE.Vector3(),
  vy: 0,
  yaw: 0,
  pitch: 0,
  speed: 0,
  act: '',
  third: false,
  vx: 0,
  vz: 0,
  bob: 0,
  up: 0,
}
let look = store.get('rewind-look', null)
if (look === null) store.set('rewind-look', (look = Math.floor(Math.random() * 99999)))
const body = makePerson(look)
body.visible = false
scene.add(body)

function arrive(spot) {
  const at = /^@(-?[\d.]+),(-?[\d.]+)(?:,(-?[\d.]+))?/.exec(spot ?? ''),
    b = buildings.find(b => b.id === spot)
  let x,
    z,
    yaw,
    pitch = 0
  if (at) {
    ;[x, z] = project(Number(at[1]), Number(at[2]))
    yaw = Number(at[3] ?? 0)
  } else if (b) {
    const d = b.doors.find(d => d.main) ?? b.doors[0],
      w = d?.wall ?? [...b.walls].sort((p, q) => q.len - p.len)[0]
    const px = d?.x ?? (w.a.x + w.b.x) / 2,
      pz = d?.z ?? (w.a.y + w.b.y) / 2,
      nx = w.nx,
      nz = w.nz
    // Step back far enough to take the building in, but not through the one opposite.
    let back = Math.min(26, 8 + b.height)
    const blocked = walls.look(px + nx * 0.5, pz + nz * 0.5, nx, nz, back, THIS_YEAR)
    if (blocked) back = Math.max(2, blocked.t * 0.7)
    x = px + nx * back
    z = pz + nz * back
    yaw = Math.atan2(nx, nz)
  } else if (id === 'ubcv') {
    x = -135
    z = -205
    yaw = -1.57
    pitch = 0.1
  } else {
    const c = buildings.reduce((a, b) => (b.area > a.area ? b : a))
    return arrive(c.id)
  }
  me.pos.set(x, 0, z)
  me.yaw = yaw
  me.pitch = pitch
  me.vy = me.up = 0
  walls.eject(me.pos, buildings, state.year)
  walls.step(me.pos, 0, 0, 0.45, buildings, state.year)
  me.pos.y = land.at(me.pos.x, me.pos.z)
}

/* ---------- Year ---------- */
const state = {
  year: THIS_YEAR,
  first: Math.min(...buildings.map(b => b.year).filter(Boolean)),
  playing: 0,
  started: false,
  near: null,
  aim: null,
}
Object.assign($('slider'), { min: state.first, max: THIS_YEAR })
function setYear(y) {
  state.year = Math.max(state.first, Math.min(THIS_YEAR, y))
  $('slider').value = $('year').textContent = Math.round(state.year)
  $('rewind').classList.toggle('forward', state.year <= state.first)
  $('rewind').setAttribute('aria-label', state.year <= state.first ? 'Play back to today' : 'Rewind campus')
}
const rewind = () => {
  state.playing = state.playing ? 0 : state.year > state.first ? -1 : 1
  if (calm && state.playing) {
    setYear(state.playing < 0 ? state.first : THIS_YEAR)
    state.playing = 0
  }
}
$('tape').hidden = $('rewind-key').hidden = !REWIND
$('rewind').onclick = rewind
$('slider').oninput = e => {
  state.playing = 0
  setYear(Number(e.target.value))
}
setYear(THIS_YEAR)
arrive(spotId)

/* ---------- Controls ---------- */
const keys = new Set(),
  typing = () => document.activeElement?.matches?.('input, textarea') && document.activeElement.type !== 'range'
const busy = () => $('card').open || $('post').open || !$('map').hidden
const locked = () => document.pointerLockElement === canvas
const grab = () => {
  if (!phone)
    try {
      canvas.requestPointerLock()?.catch?.(() => {})
    } catch {}
}
addEventListener('keydown', e => {
  if (!state.started || busy() || typing() || e.metaKey || e.ctrlKey) return
  if (e.target.type === 'range' && e.code.startsWith('Arrow')) return
  keys.add(e.code)
  if (e.code === 'Space' && (e.target === document.body || e.target === canvas)) {
    e.preventDefault()
    if (!me.up) me.vy = 4.3 * (game.cheat.jump ?? 1)
  }
  if (e.repeat) return
  if (mods.some(m => m.key?.(e.code))) return
  if (e.code === 'KeyV') me.third = !me.third
  if (REWIND && e.code === 'KeyR') rewind()
  if (e.code === 'KeyM') openMap()
  if (e.code === 'KeyE') openNear()
  if (e.code === 'KeyF') {
    e.preventDefault()
    openPost()
  }
  if (e.code === 'KeyT') {
    e.preventDefault()
    $('talk').hidden = false
    $('say').focus()
  }
})
addEventListener('keyup', e => keys.delete(e.code))
addEventListener('blur', () => keys.clear())
const turn = (dx, dy) => {
  me.yaw -= dx
  me.pitch = Math.max(-1.35, Math.min(1.35, me.pitch - dy))
}
document.addEventListener('mousemove', e => {
  if (locked()) turn(e.movementX * 0.0021, e.movementY * 0.0021)
})
// Drag to look when the mouse can't be captured, and on touch: left thumb walks, right thumb looks.
let walkTouch = null,
  stick = [0, 0]
const drags = new Map()
canvas.addEventListener('pointerdown', e => {
  if (!state.started || locked()) return
  if (e.pointerType === 'mouse') grab()
  // The browser refuses this while it is locking the mouse, and then it isn't needed.
  try {
    canvas.setPointerCapture(e.pointerId)
  } catch {}
  if (e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.45 && walkTouch === null) {
    walkTouch = { id: e.pointerId, x: e.clientX, y: e.clientY }
    Object.assign($('stick').style, { left: `${e.clientX - 56}px`, top: `${e.clientY - 56}px` })
    $('stick').classList.add('on')
  } else drags.set(e.pointerId, [e.clientX, e.clientY])
})
canvas.addEventListener('pointermove', e => {
  if (walkTouch?.id === e.pointerId) {
    const dx = e.clientX - walkTouch.x,
      dy = e.clientY - walkTouch.y,
      d = Math.hypot(dx, dy),
      k = Math.min(1, d / 52) / (d || 1)
    stick = [dx * k, dy * k]
    $('stick').firstElementChild.style.transform = `translate(${stick[0] * 40}px, ${stick[1] * 40}px)`
  } else if (drags.has(e.pointerId) && !locked()) {
    const [x, y] = drags.get(e.pointerId)
    turn((e.clientX - x) * 0.0045, (e.clientY - y) * 0.0045)
    drags.set(e.pointerId, [e.clientX, e.clientY])
  }
})
for (const type of ['pointerup', 'pointercancel'])
  canvas.addEventListener(type, e => {
    if (walkTouch?.id === e.pointerId) {
      walkTouch = null
      stick = [0, 0]
      $('stick').classList.remove('on')
      $('stick').firstElementChild.style.transform = ''
    }
    drags.delete(e.pointerId)
  })

function move(dt) {
  const on = (...k) => k.some(c => keys.has(c)),
    playing = state.started && !busy()
  let f = playing ? on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') - stick[1] : 0,
    s = playing ? on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + stick[0] : 0
  const len = Math.hypot(f, s)
  if (len > 1) {
    f /= len
    s /= len
  }
  if (mods.some(m => m.move?.(dt, { f, s, run: on('ShiftLeft', 'ShiftRight'), jump: on('Space') }))) return
  const pace = (on('ShiftLeft', 'ShiftRight') ? 7.2 : phone && len > 0.95 ? 4.6 : 2.6) * (game.cheat.speed ?? 1),
    sin = Math.sin(me.yaw),
    cos = Math.cos(me.yaw),
    k = 1 - Math.exp(-dt * 10)
  me.vx += ((-sin * f + cos * s) * pace - me.vx) * k
  me.vz += ((-cos * f - sin * s) * pace - me.vz) * k
  glide(dt)
}
// Moves you by your speed, around walls and trunks, and stops at cliffs and the sea.
function glide(dt) {
  const before = me.pos.clone(),
    steps = Math.ceil((Math.hypot(me.vx, me.vz) * dt) / 0.2) || 1
  for (let i = 0; i < steps; i++)
    walls.step(me.pos, (me.vx * dt) / steps, (me.vz * dt) / steps, 0.38, buildings, state.year)
  // Cliffs and the sea are where campus ends.
  const rise = land.at(me.pos.x, me.pos.z) - land.at(before.x, before.z),
    went = Math.hypot(me.pos.x - before.x, me.pos.z - before.z)
  if (went > 0.001 && (Math.abs(rise) / went > 1.5 || land.at(me.pos.x, me.pos.z) < 1)) {
    me.pos.x = before.x
    me.pos.z = before.z
    me.vx *= 0.3
    me.vz *= 0.3
  }
  if (me.vy || me.up > 0) {
    me.vy -= 12 * dt
    me.up = Math.max(0, me.up + me.vy * dt)
    if (!me.up) me.vy = 0
  }
  me.pos.y = land.at(me.pos.x, me.pos.z) + me.up
  me.speed = Math.hypot(me.pos.x - before.x, me.pos.z - before.z) / Math.max(dt, 0.001)
}
function frameCamera(dt) {
  me.bob += me.speed * dt
  const bob = calm ? 0 : Math.sin(me.bob * 3.4) * 0.022 * Math.min(1, me.speed / 2.6),
    eye = me.pos.y + 1.66 + bob
  camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ')
  if (me.third) {
    const d = new THREE.Vector3(0, 0, 1).applyEuler(camera.rotation),
      hit = walls.look(me.pos.x, me.pos.z, d.x, d.z, 4, state.year),
      back = Math.min(3.4, hit ? hit.t - 0.3 : 9)
    camera.position.set(
      me.pos.x + d.x * back + Math.cos(me.yaw) * 0.45,
      Math.max(land.at(me.pos.x + d.x * back, me.pos.z + d.z * back) + 0.3, eye + 0.15 + d.y * back),
      me.pos.z + d.z * back - Math.sin(me.yaw) * 0.45,
    )
  } else camera.position.set(me.pos.x, eye, me.pos.z)
  body.visible = me.third
  body.position.copy(me.pos)
  body.rotation.y = me.yaw
  body.userData.walk(me.speed, dt)
  for (const m of mods) m.camera?.(dt)
}

/* ---------- Things people left ---------- */
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props)
  n.append(...kids.filter(Boolean))
  return n
}
const tokens = store.get('rewind-tokens', {})
const resume = () => {
  canvas.focus()
  grab()
}
function openNear() {
  if (state.offer) return state.offer.act()
  const m = state.near?.m
  if (!m) return
  document.exitPointerLock?.()
  const src = mediaUrl(m),
    mine = tokens[m.id]
  $('card').replaceChildren(
    el(
      'div',
      {},
      el(
        'header',
        {},
        el('h2', { textContent: m.placeName }),
        el('button', { className: 'quiet', textContent: 'Close', onclick: () => $('card').close() }),
      ),
      m.mediaType === 'image' && el('img', { src, alt: m.body || `${m.placeName}, ${m.year}` }),
      m.mediaType === 'video' && el('video', { src, controls: true, playsInline: true }),
      m.body && el('blockquote', { textContent: `“${m.body}”` }),
      el('p', { className: 'hint', textContent: `${m.author || 'Anonymous'}, ${m.year}` }),
      mine &&
        el('button', {
          className: 'quiet',
          textContent: 'Take it down',
          onclick: async () => {
            if (!confirm('Take this down? This cannot be undone.')) return
            const r = await api(`/api/memories/${m.id}`, {
              method: 'DELETE',
              headers: { 'x-memory-token': mine },
            }).catch(() => null)
            if (!r?.ok) return toast('It is still up. Try again.')
            posters.remove(m.id)
            delete tokens[m.id]
            store.set('rewind-tokens', tokens)
            $('card').close()
            toast('Taken down')
          },
        }),
    ),
  )
  $('card').showModal()
}
let draft = null
function openPost() {
  document.exitPointerLock?.()
  const dx = -Math.sin(me.yaw),
    dz = -Math.cos(me.yaw),
    wall = walls.look(me.pos.x, me.pos.z, dx, dz, 9, state.year)
  if (wall?.b.home) return toast('People live here. Pick another spot.')
  $('post-form').reset()
  setFile(null)
  draft = wall
    ? { place: wall.b, x: wall.x, z: wall.z, facing: Math.atan2(wall.w.nx, wall.w.nz) }
    : { place: null, x: me.pos.x + dx * 2.4, z: me.pos.z + dz * 2.4, facing: me.yaw }
  $('spot').textContent = wall
    ? `It will hang on ${wall.b.name}, right where you’re looking.`
    : 'It will stand on the spot in front of you.'
  $('when').value = Math.round(state.year)
  $('author').value = store.get('rewind-name', '')
  $('error').textContent = ''
  $('post').showModal()
}
function setFile(file) {
  if (draft?.url) URL.revokeObjectURL(draft.url)
  if (draft) {
    draft.file = file
    draft.url = file ? URL.createObjectURL(file) : null
  }
  $('preview').hidden = !file
  $('drop-text').hidden = Boolean(file)
  if (file) $('preview').src = draft.url
}
$('file').onchange = async e => {
  const f = e.target.files[0]
  if (!f) return
  if (!f.type.startsWith('image/')) {
    $('error').textContent = 'Use a photo. Clips can be added from the map.'
    return
  }
  setFile(f)
  const { year } = await photoClues(f)
  if (year && draft.file === f) $('when').value = year
}
$('post-form').onsubmit = async e => {
  e.preventDefault()
  const fail = t => {
      $('error').textContent = t
    },
    year = Number($('when').value),
    text = $('body').value.trim()
  if (!draft.file && !text) return fail('Add a photo or write something first.')
  if (!Number.isInteger(year) || year < 1900 || year > THIS_YEAR) return fail(`Enter a year from 1900 to ${THIS_YEAR}.`)
  if (!$('ok').checked) return fail('Confirm that you can share this.')
  fail('')
  $('submit').disabled = true
  try {
    const [lng, lat] = unproject(draft.x, draft.z),
      data = new FormData()
    const fields = {
      campus: id,
      kind: draft.file ? 'outside' : 'words',
      year,
      body: text,
      author: $('author').value,
      permission: 'yes',
      lng: lng.toFixed(7),
      lat: lat.toFixed(7),
      facing: draft.facing.toFixed(3),
      ...(draft.place
        ? { placeId: draft.place.id }
        : { placeName: `Near ${nearestBuilding()?.name ?? campus.name}`.slice(0, 80) }),
    }
    for (const k in fields) data.set(k, fields[k])
    if (draft.file) data.set('file', await shrink(draft.file), 'photo')
    const r = await api('/api/memories', { method: 'POST', body: data }).catch(() => {
        throw new Error('Could not reach the server. Your words are still here, so try again.')
      }),
      out = await r.json()
    if (!r.ok) throw new Error(out.error)
    tokens[out.memory.id] = out.token
    store.set('rewind-tokens', tokens)
    posters.add(out.memory)
    $('post').close()
    toast(
      SOLO
        ? 'It’s here now. Only you can see it, because this version saves to your browser.'
        : 'It’s here now. Anyone who walks by can find it.',
    )
  } catch (err) {
    fail(err.message)
  } finally {
    $('submit').disabled = false
  }
}
document.querySelectorAll('[data-close]').forEach(b => {
  b.onclick = () => b.closest('dialog').close()
})
for (const d of ['card', 'post']) {
  $(d).addEventListener('close', () => {
    $('card').querySelector('video')?.pause()
    keys.clear()
    resume()
  })
}
$('prompt').onclick = openNear
$('leave').onclick = openPost
$('map-button').onclick = openMap

/* ---------- Map, invites, talking ---------- */
function openMap() {
  document.exitPointerLock?.()
  keys.clear()
  $('map').append(el('iframe', { src: `/map.html#${id}`, title: 'Campus map' }))
  $('map').hidden = false
}
function closeMap() {
  $('map').querySelector('iframe')?.remove()
  $('map').hidden = true
  resume()
  api(`/api/memories?campus=${id}`)
    .then(r => r.json())
    .then(list => posters.set(list))
    .catch(() => {})
}
addEventListener('message', e => {
  if (e.origin === location.origin && typeof e.data?.walkTo === 'string') {
    if (e.data.campus !== id) {
      location.hash = `${e.data.campus}/${e.data.walkTo}`
      return
    }
    closeMap()
    if (e.data.walkTo) {
      setYear(THIS_YEAR)
      arrive(e.data.walkTo)
    }
  }
})
// An invite opened in this same tab.
addEventListener('hashchange', () => {
  const [c, spot] = decodeURIComponent(location.hash.slice(1)).split('/')
  if (c !== id) location.reload()
  else if (spot) {
    setYear(THIS_YEAR)
    arrive(spot)
  }
})
$('invite').onclick = async () => {
  const [lng, lat] = unproject(me.pos.x, me.pos.z),
    link = `${location.origin}${location.pathname}#${id}/@${lng.toFixed(6)},${lat.toFixed(6)},${me.yaw.toFixed(2)}`
  history.replaceState(null, '', link)
  try {
    await navigator.clipboard.writeText(link)
    toast('Link copied. It opens right where you’re standing.')
  } catch {
    toast('The link to this spot is in the address bar.')
  }
}
$('talk').onsubmit = e => {
  e.preventDefault()
  const t = $('say').value.trim()
  if (t) {
    others.send({ t: 'say', text: t })
    toast(`You: ${t}`)
  }
  $('say').value = ''
  $('talk').hidden = true
  resume()
}
$('say').onkeydown = e => {
  if (e.key === 'Escape') {
    $('talk').hidden = true
    resume()
  }
}
let company = 0
const others = new Others(scene, {
  land,
  onCount: n => {
    company = n
  },
  onMemory: m => {
    posters.add(m)
    toast(`Someone just left something at ${m.placeName}`)
  },
})

$('name').value = store.get('rewind-name', '')
if (SOLO) {
  $('name').hidden = document.querySelector('label[for=name]').hidden = true
  $('pitch').textContent =
    'Walk around campus. This version is just you, and notes you leave are saved in this browser.'
}
$('enter').onsubmit = e => {
  e.preventDefault()
  store.set('rewind-name', $('name').value.trim())
  document.body.classList.remove('intro')
  $('start').hidden = true
  $('hud').hidden = false
  state.started = true
  $('name').blur()
  resume()
  others.join(id, $('name').value.trim(), look)
  if (!phone)
    setTimeout(() => {
      $('keys').hidden = true
    }, 25000)
}

/* ---------- Every frame ---------- */
function nearestBuilding() {
  let best = null,
    far = 70
  const ox = me.pos.x - Math.sin(me.yaw) * 8,
    oz = me.pos.z - Math.cos(me.yaw) * 8
  for (const b of buildings)
    if (b.year <= state.year)
      for (const w of b.walls) {
        const d = Math.hypot((w.a.x + w.b.x) / 2 - ox, (w.a.y + w.b.y) / 2 - oz) - w.len / 2
        if (d < far) {
          far = d
          best = b
        }
      }
  return best
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.fov = innerWidth < innerHeight ? 78 : 66
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
resize()
const clocks = buildings.filter(b => b.extras)

/* ---------- Mods: features that live in their own files. See mods.js ---------- */
const mods = []
function button(text, act) {
  const b = el('button', { type: 'button', textContent: text, onclick: act })
  $('acts').append(b)
  return b
}
const game = {
  THREE,
  scene,
  camera,
  renderer,
  canvas,
  uniforms,
  id,
  campus,
  world,
  street,
  land,
  walls,
  buildings,
  landmarks,
  me,
  body,
  state,
  keys,
  others,
  posters,
  phone,
  calm,
  store,
  project,
  unproject,
  toast,
  el,
  $,
  busy,
  glide,
  nearestBuilding,
  button,
  card,
  crowd: new Set(),
  ragdoll: null,
  mods,
  cheat: {},
  arrive: spot => arrive(spot),
}
// Shows a card with your own content in it. Closing it puts you back in the walk.
function card(title, ...content) {
  document.exitPointerLock?.()
  $('card').replaceChildren(
    el(
      'div',
      {},
      el(
        'header',
        {},
        el('h2', { textContent: title }),
        el('button', { className: 'quiet', textContent: 'Close', onclick: () => $('card').close() }),
      ),
      ...content,
    ),
  )
  if (!$('card').open) $('card').showModal()
}
others.onDo = (id, m) => {
  for (const mod of mods) mod.hear?.(id, m)
}
for (const make of MODS) {
  try {
    mods.push(await make(game))
  } catch (e) {
    console.error('A feature did not load', e)
  }
}
let last = performance.now(),
  slow = 0,
  sent = 0,
  told = 0
const stats = (window.__walk = {
  fps: 0,
  ratio,
  me,
  state,
  renderer,
  setYear,
  arrive,
  posters,
  others,
  camera,
  sun,
  buildings,
  land,
  ground,
  game,
  render: () => renderer.render(scene, camera),
})
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000) * (game.cheat.time ?? 1),
    raw = now - last
  last = now
  uniforms.uTime.value += dt
  if (state.playing) {
    setYear(state.year + state.playing * dt * 13)
    if (state.year <= state.first || state.year >= THIS_YEAR) state.playing = 0
  }
  uniforms.uYear.value += (state.year - uniforms.uYear.value) * (1 - Math.exp(-dt * 6))
  for (const b of clocks) b.extras.visible = b.year <= state.year
  if (!state.started && !calm) me.yaw += Math.sin(now / 9000) * dt * 0.012
  move(dt)
  frameCamera(dt)
  // Move the shadow box with you in whole texels, or shadow edges crawl.
  const texel = (REACH * 2) / sun.shadow.mapSize.x,
    s = uniforms.uSun.value,
    cx = Math.round((me.pos.x - Math.sin(me.yaw) * REACH * 0.55) / texel / 8) * texel * 8,
    cz = Math.round((me.pos.z - Math.cos(me.yaw) * REACH * 0.55) / texel / 8) * texel * 8
  const cy = Math.round(me.pos.y / 4) * 4
  sun.target.position.set(cx, cy, cz)
  sun.position.set(cx + s.x * 320, cy + s.y * 320, cz + s.z * 320)
  uniforms.far.uClose.value.set(cx, cz, REACH)
  peaks?.position.copy(camera.position).multiplyScalar(0.85)
  const t0 = performance.now()
  ground.follow(me.pos.x, me.pos.z)
  trees.follow(me.pos.x, me.pos.z)
  grass.follow(me.pos.x, me.pos.z)
  plants.follow(me.pos.x, me.pos.z)
  stats.swap = Math.max(stats.swap ?? 0, performance.now() - t0)
  others.update(dt, me.pos)
  for (const m of mods) m.update?.(dt, now)
  state.near = posters.follow(me.pos.x, me.pos.z, -Math.sin(me.yaw), -Math.cos(me.yaw), Math.round(state.year))
  if (state.started) {
    // Whatever you can use is offered first, nearest first. Then things people left.
    state.offer =
      mods
        .map(m => m.offer?.())
        .filter(Boolean)
        .sort((a, b) => a.d - b.d)[0] ?? null
    $('prompt').hidden = !(state.offer || state.near) || busy()
    if (state.offer) $('prompt').textContent = `${phone ? '' : 'E  '}${state.offer.text}`
    else if (state.near)
      $('prompt').textContent =
        `${phone ? 'Look closer' : 'E  Look closer'}: ${state.near.m.author || 'someone'}, ${state.near.m.year}`
    if (now - sent > 100) {
      sent = now
      others.send({ t: 'at', x: me.pos.x, y: me.up, z: me.pos.z, r: me.yaw, a: me.act })
    }
  }
  if (now - told > 400) {
    told = now
    if (state.playing > 0 || state.year < THIS_YEAR) walls.eject(me.pos, buildings, state.year)
    posters.name(me.pos.x, me.pos.z, state.year)
    const mark = landmarks?.near(me.pos.x, me.pos.z),
      b = mark ? null : nearestBuilding()
    $('place').textContent = mark?.name ?? b?.name ?? campus.name
    $('about').textContent = [
      mark?.by ?? '',
      b?.year ? `Since ${b.year}` : '',
      state.started
        ? company === null
          ? 'Reconnecting'
          : company
            ? `${company} other${company > 1 ? 's' : ''} here now`
            : SOLO
              ? ''
              : 'Just you right now'
        : '',
    ]
      .filter(Boolean)
      .join('. ')
  }
  renderer.render(scene, camera)
  // Slow machine: draw fewer pixels before anything else gives.
  if (raw < 150) slow = slow * 0.97 + raw * 0.03 // longer gaps mean the tab was in the background
  stats.fps = 1000 / slow
  if (slow > 27 && ratio > 0.7 && now - stats.changed > 3000 && document.visibilityState === 'visible') {
    ratio = stats.ratio = Math.max(0.7, ratio * 0.82)
    renderer.setPixelRatio(ratio)
    resize()
    stats.changed = now
  }
  requestAnimationFrame(tick)
}
stats.changed = performance.now()
progress(1)
others.loadGhosts(id).catch(() => {})
requestAnimationFrame(tick)
$('go').disabled = false
$('go').textContent = 'Start walking'
$('bar').parentElement.hidden = true
