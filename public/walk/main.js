import * as THREE from 'three'
import { breathe, tired } from './engine/breathe.js'
import { buildCampus, readBuildings, surfaces, Walls } from './buildings/campus.js'
import { codeOf, keyName } from './screen/bindings.js'
import { listen } from './screen/controls.js'
import { shown } from './people/crouch.js'
import { wallPhotos } from './buildings/facade.js'
import { layFields } from './ground/fields.js'
import { readGraphics } from './engine/graphics.js'
import { steps } from './engine/graphics-logic.js'
import { growGrass } from './ground/grass.js'
import { matCorners } from './play/volley-logic.js'
import { Herds, still } from './engine/herd.js'
import { projector } from './engine/maths.js'
import { raiseLandmarks } from './art/landmarks.js'
import { layFloors } from './buildings/inside-logic.js'
import { groundPhotos, Land, layLand, mountains } from './ground/land.js'
import { MODS } from './mods.js'
import { makePanels } from './screen/panels.js'
import { makePerson, Others } from './people/people.js'
import { Posters } from './screen/posters.js'
import { Sharpness } from './engine/sharpness.js'
import { makeSky, skyPhotos } from './ground/sky.js'
import { loading, ready } from './start.js'
import { store } from './engine/store.js'
import { broke } from './engine/usage.js'
import { fetchAgain } from './engine/again.js'
import { dressStreets, offRoads, offStairs, pavers } from './ground/street.js'
import { farSun, NearSun, takeFarSun } from './engine/sunlight.js'
import { plantTrees, treeLibrary } from './ground/trees.js'
import { angleFor, gazeOf } from './people/view-logic.js'
import { makeYou } from './people/you.js'
import { firstLook } from './people/look.js'
import { anyLook, savedLook, saveLook } from './people/look-logic.js'
import { api } from '../api.js'
import { lobbyLine } from './online/tab-list.js'
import { CAMPUSES } from '../lib.js'
import { el } from './engine/page.js'
import { address } from './online/invites.js'
import { FIRST_YEAR, pastYear, thisYear } from './online/rewind-logic.js'

const $ = id => document.getElementById(id)
const THIS_YEAR = thisYear(),
  phone = matchMedia('(pointer: coarse)').matches,
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches
let toastTimer
const toast = text => {
  $('toast').textContent = text
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    $('toast').textContent = ''
  }, 4500)
}

/* ---------- Scene and light ---------- */
const canvas = $('view')
const graphics = readGraphics(phone, toast),
  { smooth, small } = graphics.opened
const renderer = new THREE.WebGLRenderer({ canvas, antialias: smooth, powerPreference: 'high-performance' })
const sharpness = new Sharpness(Math.min(devicePixelRatio, graphics.level.sharp))
renderer.setPixelRatio(sharpness.ratio)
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
  far: farSun(small),
}
const sun = new THREE.DirectionalLight(0xffedd2, 4.1)
Object.assign(sun.shadow.camera, { near: 1, far: 700 })
sun.castShadow = true
sun.shadow.bias = -0.0004
sun.shadow.normalBias = 0.06
scene.add(sun, sun.target)
// Light bouncing back up off the ground, which the sky photo knows nothing about.
scene.add(new THREE.HemisphereLight(0xe6ecf2, 0x9a8c74, 0.8))

/* ---------- Load ---------- */
const [campusId, spotId] = address().split('/')
const id = (CAMPUSES.find(c => c.id === campusId) ?? CAMPUSES[0]).id
const herds = new Herds(scene, camera)
const get = async url => {
  const r = await fetchAgain(url)
  if (!r.ok) throw new Error(url)
  return r.json()
}
// Downloading is most of the wait the first time, so every file that lands moves the bar.
let landed = 0
const files = [
  get(`/campuses/${id}.json`),
  get(`/campuses/${id}.world.json`),
  get(`/campuses/${id}.scan.json`).catch(() => null),
  get(`/campuses/${id}.roofs.json`).catch(() => null),
  get(`/campuses/${id}.street.json`).catch(() => null),
  Land.load(id),
  get(`/campuses/${id}.extras.json`).catch(() => null),
  get(`/campuses/${id}.roads.json`).catch(() => null),
  document.fonts.load('16px Hanken'),
  document.fonts.load('16px Stamp'),
]
// The campus and the sky go first, since nothing can start without them. The rest follows in the order it is needed, while the
// work on what is here goes on. All at once, they would only slow each other down. If one fails, whoever is waiting for it stops, and start.js says so.
const first = Promise.all(files),
  photos = { sky: skyPhotos() }
photos.ground = first.then(() => groundPhotos(small))
photos.walls = photos.ground.then(() => wallPhotos(small))
photos.trees = photos.walls.then(() => treeLibrary(small))
for (const p of Object.values(photos)) p.catch(() => {})
loading(0.03, 'Fetching the campus')
for (const f of files) f.then?.(() => loading(0.03 + (0.32 * ++landed) / files.length)).catch(() => {})
const [campus, world, scan, tones, street, land, extras, roads] = await first
const project = projector(world)
const unproject = (x, z) => [world.origin[0] + x / world.scale[0], world.origin[1] - z / world.scale[1]]
loading(0.36, 'Hanging the sky')
await breathe()
await makeSky({ renderer, scene, camera, uniforms, photos: photos.sky })
loading(0.42, 'Laying the ground')
await breathe()
const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
// UBC's files have no roads east of Wesbrook Mall, so those come from OpenStreetMap.
if (roads) world.hard.push(...roads.hard)
if (land.trees) {
  land.trees = offStairs(land.trees, world.trees.length, street)
  await breathe()
  land.trees = offRoads(land.trees, world.trees.length, roads?.hard ?? [])
}
// Buildings UBC's files leave out, and two parkades that are really under a lawn and a garden.
if (extras) {
  campus.buildings.features = [
    ...campus.buildings.features.filter(f => !extras.under.includes(f.properties.id)),
    ...extras.buildings,
  ]
  if (scan) Object.assign(scan, extras.scan)
}
await breathe()
const buildings = readBuildings(campus, world, scan, tones)
layFloors(land, buildings)
for (const b of buildings) b.indoors?.clear(land.trees ?? world.trees)
await breathe()
const walls = new Walls(buildings, land.trees ?? world.trees)
await breathe()
const paving = pavers(world, street)
await breathe()
const layers = surfaces(world, campus, buildings, paving)
await breathe()
// The volleyball court lies in a shallow hole, so the ground never comes up through it.
const court = id === 'ubcv' ? [matCorners(0.1)] : []
const ground = await layLand({
  scene,
  renderer,
  land,
  layers,
  trees: land.trees ?? world.trees,
  uniforms,
  anisotropy,
  small,
  photos: photos.ground,
  holes: court,
})
loading(0.5, 'Putting up the buildings')
await breathe()
const solid = await buildCampus({
  scene,
  renderer,
  photos: photos.walls,
  herds,
  buildings,
  world,
  land,
  uniforms,
  anisotropy,
  progress: k => loading(0.5 + 0.18 * k),
})
loading(0.68, 'Raising the mountains')
await breathe()
// Drawn small and close, so they never fall off the far end of the view.
const peaks = await mountains(land, new THREE.Color(0x9db6cc))
if (peaks) {
  peaks.scale.setScalar(0.15)
  scene.add(peaks)
}
await breathe()
const fields = layFields({ scene, land, walls, fields: extras?.fields, lanes: extras?.lanes })
await breathe()
const landmarks = id === 'ubcv' ? await raiseLandmarks({ scene, land, walls, extras, uniforms, phone }) : null
loading(0.74, 'Growing the trees')
await breathe()
const trees = await plantTrees({
  ...{ scene, herds, renderer, uniforms, world, campus, land, phone, detail: graphics.level.trees },
  progress: k => loading(0.74 + 0.12 * k),
})
loading(0.86, 'Setting out benches and lamps')
await breathe()
await takeFarSun({
  renderer,
  far: uniforms.far,
  sun: uniforms.uSun.value,
  height: land.at(150, 420),
  meshes: [...solid, ...(landmarks?.solid ?? []).map(still), ...trees.far],
})
await breathe()
const plants = await dressStreets({
  scene,
  herds,
  world,
  street,
  land,
  buildings,
  walls,
  uniforms,
  leaf: trees.leaf,
  phone,
})
await breathe()
const grass = growGrass({
  scene,
  herds,
  world,
  land,
  uniforms,
  phone,
  covers: [...fields.covers, ...court.map(c => [c.flat()])],
})
await breathe()
const posters = new Posters(scene, buildings, project, land)
let memories = await (await api(`/api/memories?campus=${id}`)).json()
posters.set(memories)

const shadows = new NearSun({ renderer, scene, sun, ...graphics.level.shadow, uniforms, herds, land })
graphics.changed = level => {
  sharpness.limit(Math.min(devicePixelRatio, level.sharp))
  shadows.resize(level.shadow)
  trees.detail(level.trees)
  resize()
}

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
let look = savedLook(store)
if (look === null) saveLook(store, (look = anyLook()))
const body = makePerson(look)
body.visible = false
scene.add(body)
// The start screen can still change who you are.
firstLook.changed = next => {
  look = others.look = next
  body.userData.become(next)
}

/* ---------- Year ---------- */
const state = {
  year: THIS_YEAR,
  latest: THIS_YEAR,
  started: false,
  near: null,
  aim: null,
}
function setYear(y) {
  state.year = Math.max(FIRST_YEAR, Math.min(THIS_YEAR, y))
}

/* ---------- What every part of the walk shares. See mods.js ---------- */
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
const mods = []
const game = {
  THREE,
  scene,
  herds,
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
  courts: fields.hoops ?? [],
  me,
  body,
  state,
  keys: new Set(),
  others,
  posters,
  phone,
  graphics,
  calm,
  store,
  project,
  unproject,
  toast,
  el,
  $,
  busy: () => $('card').open || $('phone').open || $('menu').open,
  button(text, act) {
    const b = el('button', { type: 'button', textContent: text, onclick: act })
    $('acts').append(b)
    return b
  },
  setYear,
  crowd: new Set(),
  ragdoll: null,
  mods,
  hotkeys: [],
  settings: [graphics.setting()],
  mouse: 1,
  // Which of the game's keys a press means, and what to call one: players can change them. See bindings.js
  codeOf,
  keyName,
  cheat: {},
}
const you = makeYou(game)
Object.assign(game, {
  glide: you.glide,
  nearestBuilding: you.nearestBuilding,
  arrive: spot => you.arrive(spot),
  view: you.view,
})
const panels = makePanels(game)
Object.assign(game, { card: panels.card, closesOn: panels.closesOn, invite: panels.invite, talk: panels.openTalk })
const controls = listen(game, {
  KeyV: you.view.next,
  KeyE: panels.openNear,
  Enter: panels.openTalk,
  KeyI: () => $('phone-button').click(),
  KeyB: () => game.report?.(),
})
// A card can close with the phone still up. Then the phone keeps the mouse.
game.resume = () => game.busy() || !state.started || controls.resume()

you.arrive(spotId)

function enter() {
  document.body.classList.remove('intro')
  $('start').hidden = true
  $('hud').hidden = false
  state.started = true
  game.begin?.()
  $('name').blur()
  game.guide?.welcome()
  game.resume()
  others.join(id, $('name').value.trim(), others.look ?? look)
}

// Back to the start screen, standing on the E as you look now. main-menu.js leaves the server first.
game.toStart = () => {
  state.started = false
  game.freeMouse()
  document.activeElement?.blur()
  game.keys.clear()
  $('talk').hidden = $('hud').hidden = true
  $('start').hidden = false
  $('start').scrollTop = 0
  document.body.classList.add('intro')
  firstLook.back()
  me.act = ''
  me.speed = me.vx = me.vz = 0
  you.arrive()
  $('go').focus({ preventScroll: true })
}

function resize() {
  renderer.setPixelRatio(sharpness.ratio)
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.fov = angleFor(innerWidth, innerHeight)
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
resize()

others.onDo = (id, m) => {
  for (const mod of mods) mod.hear?.(id, m)
}
loading(0.92, 'Waking up the students')
for (const make of MODS) {
  await breathe()
  try {
    mods.push(await make(game))
  } catch (e) {
    console.error('A feature did not load', e)
    broke(e)
  }
}

/* ---------- Every frame ---------- */
const clocks = buildings.filter(b => b.extras)
const stats = (window.__walk = {
  fps: 0,
  graphics,
  get ratio() {
    return sharpness.ratio
  },
  me,
  state,
  renderer,
  setYear,
  arrive: you.arrive,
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
// Writing to the page costs time even when nothing changed.
const written = new Map()
function write(id, text) {
  if (written.get(id) === text) return
  written.set(id, text)
  $(id).textContent = text
}
let last = performance.now(),
  slow = 16,
  sent = 0,
  told = 0
function tick(now) {
  requestAnimationFrame(tick)
  const resting = !state.started || $('menu').open
  if (!graphics.due(now, resting)) return
  const raw = now - last,
    { times, dt } = steps(raw)
  last = now
  // Slow machine: draw fewer pixels before anything else gives.
  if (raw < 150) slow = slow * 0.97 + raw * 0.03 // longer gaps mean the tab was in the background
  stats.fps = 1000 / slow
  if (resting) graphics.rest()
  else if (document.visibilityState === 'visible') {
    if (sharpness.frame(raw, now, graphics.gap)) resize()
    graphics.took(raw)
  }

  for (let i = 0; i < times; i++) play(dt * (game.cheat.time ?? 1), now)
  followYou()
  state.near = posters.follow(me.pos.x, me.pos.z, -Math.sin(me.yaw), -Math.cos(me.yaw), Math.round(state.year))
  if (state.started) {
    offer()
    if (now - sent > 100) {
      sent = now
      others.send({ t: 'at', x: me.pos.x, y: me.up, z: me.pos.z, r: me.yaw, a: shown(me) })
    }
  }
  if (now - told > 400) {
    told = now
    tell()
  }
  renderer.render(scene, camera)
}
// Everything that moves, dt seconds on.
function play(dt, now) {
  uniforms.uTime.value += dt
  uniforms.uYear.value += (state.year - uniforms.uYear.value) * (1 - Math.exp(-dt * 6))
  for (const b of clocks) b.extras.visible = b.year <= state.year
  if (!state.started && !calm) me.yaw += Math.sin(now / 9000) * dt * 0.012
  you.move(dt, controls.wish())
  you.frameCamera(dt)
  peaks?.position.copy(camera.position).multiplyScalar(0.85)
  others.update(dt, me.pos)
  for (const m of mods) m.update?.(dt, now)
}
// The ground, trees and grass near you are drawn in more detail, so they change as you walk.
function followYou() {
  const { x, z } = me.pos,
    t = performance.now()
  ground.follow(x, z)
  grass.follow(x, z)
  // Not both in one frame: each is a little work.
  if (trees.follow(x, z) || plants.follow(x, z)) shadows.stale = true
  shadows.follow({ pos: me.pos, yaw: gazeOf(me) })
  stats.swap = Math.max(stats.swap ?? 0, performance.now() - t)
}
// Whatever you can use is offered first, nearest first. Then things people left.
function offer() {
  let best = null
  for (const m of mods) {
    const o = m.offer?.()
    if (o && !(best && best.d <= o.d)) best = o
  }
  state.offer = best
  const near = state.near?.m,
    hide = !(best || near) || game.busy()
  if ($('prompt').hidden !== hide) $('prompt').hidden = hide
  if (best) write('prompt', `${phone ? '' : `${keyName('KeyE')}  `}${best.text}`)
  else if (near)
    write(
      'prompt',
      `${phone ? 'Look closer' : `${keyName('KeyE')}  Look closer`}: ${near.author || 'someone'}, ${near.year}`,
    )
}
// Where you are and who is here, a few times a second.
function tell() {
  // Until every building is back up, one may have risen where you stand.
  if (uniforms.uYear.value < THIS_YEAR - 0.01) walls.eject(me.pos, buildings, state.year)
  posters.name(me.pos.x, me.pos.z, state.year)
  const mark = landmarks?.near(me.pos.x, me.pos.z),
    b = mark ? null : you.nearestBuilding()
  write('place', mark?.name ?? b?.name ?? (game.region?.() || campus.name))
  // The bar at the top says it, unless it is off or a game has its place.
  const past = !game.timeShown && pastYear(state)
  write('about', [past && `Campus in ${past}`, mark?.by, b?.year && `Since ${b.year}`].filter(Boolean).join('. '))
  write('company', state.started ? here() : '')
}
function here() {
  if (game.queue?.text) return '' // queue.js writes its own
  return company === null ? 'Reconnecting' : lobbyLine(game.lobby, company + 1)
}
others.loadGhosts(id).catch(() => {})
// Get the graphics card ready before the first picture is drawn, or that picture holds the page up.
loading(0.96, 'Turning on the lights')
await breathe()
const pictures = new Set()
scene.traverse(o => {
  for (const m of [o.material].flat())
    for (const v of [...Object.values(m ?? {}), ...Object.values(m?.uniforms ?? {}).map(u => u?.value)])
      if (v?.isTexture) pictures.add(v)
})
for (const t of pictures) {
  if (tired()) await breathe()
  if (t.image && !t.isRenderTargetTexture) renderer.initTexture(t)
}
await breathe()
renderer.compile(scene, camera)
// three's own compileAsync only waits for the newest version of each material, and several here have more than one.
for (let i = 0; i < 400 && renderer.info.programs.some(p => !p.isReady()); i++)
  await new Promise(r => setTimeout(r, 10))
await breathe()
// The first time a thing is drawn costs far more than every time after. So the first picture is put together one kind of thing
// at a time, and the campus appears behind the start screen bit by bit.
you.frameCamera(0)
followYou()
const kinds = new Map()
scene.traverse(o => {
  if (!o.material || !o.visible) return
  const kind = [o.material].flat()[0]
  kinds.set(kind, [...(kinds.get(kind) ?? []), o])
})
for (const list of kinds.values()) for (const o of list) o.visible = false
for (const list of kinds.values()) {
  for (const o of list) o.visible = true
  renderer.render(scene, camera)
  await breathe()
}
requestAnimationFrame(now => {
  last = now
  tick(now)
  ready(enter)
})
