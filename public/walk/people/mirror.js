// A small picture of a person, with its own light and camera, for the start screen and the wardrobe. Drag it to turn them.
import * as THREE from 'three'

const DRAG = 0.012 // how far they turn, in radians, for each pixel you drag

// canvas: one that is already on the page, or none for a new one. turn: which way they face to begin with, in radians.
export function makeMirror({ canvas, turn = 0 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }),
    room = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(20, 1, 0.1, 30),
    sun = new THREE.DirectionalLight(0xfff1dc, 3),
    mirror = { renderer, room, camera, turn, held: false }
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  sun.position.set(-2.4, 4, -4)
  room.add(sun, new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 2.4))

  let lastX = 0
  const glass = renderer.domElement
  glass.onpointerdown = e => {
    mirror.held = true
    lastX = e.clientX
    glass.setPointerCapture(e.pointerId)
  }
  glass.onpointermove = e => {
    if (!mirror.held) return
    mirror.turn += (e.clientX - lastX) * DRAG
    lastX = e.clientX
  }
  glass.onpointerup = glass.onpointercancel = () => {
    mirror.held = false
  }
  return mirror
}
