// Who you are, on the start screen. It comes long before the campus does, so there is something to do while that loads.
// Once the campus is there you stand on the E instead, and start-view.js calls leave().
import * as THREE from 'three'
import { clearing } from '../screen/start-view-logic.js'
import { store } from '../engine/store.js'
import { readWear, wearOf } from './costumes.js'
import { firstLook } from './look.js'
import { makePerson } from './person.js'

const $ = id => document.getElementById(id)
const GAP = 1000 / 30 // ms between pictures. The campus needs the rest of the time
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

const random = () => Math.floor(Math.random() * 99999)
let look = store.get('rewind-look', null)
if (look === null) store.set('rewind-look', (look = random()))
const before = []
let person = null
function become(next) {
  look = next
  store.set('rewind-look', look)
  person?.userData.become(look)
  firstLook.changed?.(look)
  $('look-back').disabled = !before.length
}
$('look-new').onclick = () => {
  before.push(look)
  let next = look
  while (next === look) next = random()
  become(next)
}
$('look-back').onclick = () => before.length && become(before.pop())

function show() {
  const canvas = $('first-look'),
    card = $('start'),
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }),
    room = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(20, 1, 0.1, 30),
    sun = new THREE.DirectionalLight(0xfff1dc, 3)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  sun.position.set(-2.4, 4, -4)
  person = makePerson(look)
  const worn = readWear(store.get('rewind-wear', ''))
  person.userData.dress(wearOf(worn.hat, worn.outfit))
  room.add(sun, new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 2.4), person)

  // The part of the screen the card leaves free, the same part the E gets later.
  function fit() {
    const box = card.getBoundingClientRect(),
      beside = clearing(box, innerWidth, innerHeight).tall === 1,
      left = beside ? box.right : 0,
      w = innerWidth - left,
      h = beside ? innerHeight : box.top
    Object.assign(canvas.style, { left: `${left}px`, top: 0, width: `${w}px`, height: `${h}px` })
    renderer.setSize(w, h, false)
    // With little room above the card, head to waist says more than all of you very small.
    const near = h < 240
    camera.position.set(0, near ? 1.45 : 1.3, near ? -3.1 : -7.5)
    camera.lookAt(0, near ? 1.36 : 0.95, 0)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  // The card changes height as things on it come and go.
  const watch = new ResizeObserver(fit)
  watch.observe(card)
  addEventListener('resize', fit)

  let turn = 0.3,
    held = null,
    last = 0,
    going = 0
  canvas.onpointerdown = e => {
    held = e.clientX
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = e => {
    if (held === null) return
    turn += (e.clientX - held) * 0.012
    held = e.clientX
  }
  canvas.onpointerup = canvas.onpointercancel = () => {
    held = null
  }
  firstLook.leave = () => {
    going ||= performance.now()
    canvas.classList.remove('on')
  }
  function frame(now) {
    if ($('start').hidden || (going && now - going > 600)) {
      // Gives the graphics memory back: the campus needs it.
      watch.disconnect()
      removeEventListener('resize', fit)
      person = null
      firstLook.leave = () => {}
      canvas.remove()
      renderer.dispose()
      renderer.forceContextLoss()
      return
    }
    requestAnimationFrame(frame)
    if (now - last < GAP - 2) return
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    person.rotation.y = turn + (calm ? 0 : Math.sin(now / 2600) * 0.35)
    person.userData.walk(0, dt)
    renderer.render(room, camera)
  }
  fit()
  $('looks').hidden = false
  canvas.classList.add('on')
  requestAnimationFrame(frame)
}
// What is printed on clothes is drawn once for everyone, so its letters have to be here first.
// Not awaited, or the campus would wait for it too.
Promise.allSettled(['16px Hanken', '16px Stamp'].map(f => document.fonts.load(f))).then(() => {
  if ($('start').hidden) return $('first-look').remove()
  try {
    show()
  } catch (e) {
    // No picture then, and nothing to choose by. The wardrobe still has New look.
    console.error('Your picture did not load', e)
    $('first-look').remove()
  }
})
