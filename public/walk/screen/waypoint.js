// Showing the way to one place: a thin column of light over it, how far it is under the name of where you are, and a mark
// that minimap.js and map-view.js draw. Only you see it. It goes when you get there.
import * as THREE from 'three'
import { quiet } from '../art/quiet.js'
import { arrived, distance, reachable, sayFar } from './waypoint-logic.js'

const HIGH = 140,
  COLOUR = 0xff7a1a

export default function makeWaypoint(game) {
  const { scene, land, me, state, buildings, el, $, toast } = game,
    text = el('p', { className: 'way', hidden: true })
  $('place').parentElement.append(text)

  const material = opacity =>
      new THREE.MeshBasicMaterial({
        color: COLOUR,
        transparent: true,
        opacity,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, HIGH, 8, 1, true).translate(0, HIGH / 2, 0), material(0.5)),
    tip = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 4).rotateX(Math.PI).translate(0, 0.45, 0), material(0.95)),
    mark = new THREE.Group()
  mark.add(beam, tip)
  mark.visible = false
  scene.add(mark)

  let wait = 0,
    wrote = ''
  const way = {
    at: null,
    set({ x, z, name }) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return
      const spot = reachable({ x, z }, buildings)
      way.at = { ...spot, name: name || 'There' }
      mark.position.set(spot.x, land.at(spot.x, spot.z), spot.z)
      // Nothing is put up beside Indigenous works. The map and the distance still lead there.
      mark.visible = !quiet(spot.x, spot.z)
      wait = 0
    },
    clear() {
      way.at = null
      mark.visible = false
      text.hidden = true
      wrote = ''
    },
  }
  game.waypoint = way

  return {
    update(dt) {
      if (!way.at || !state.started) return
      if (mark.visible) {
        // As wide on the screen from far off as from close by, and fainter when you are nearly there.
        const far = distance(me.pos, way.at),
          wide = Math.max(0.12, Math.min(7, far * 0.0035)),
          size = Math.max(1, Math.min(10, far * 0.02))
        beam.scale.set(wide, 1, wide)
        beam.material.opacity = Math.min(0.5, 0.12 + far * 0.004)
        tip.scale.setScalar(size)
        tip.position.y = 2.6 + size * 0.4
      }
      if ((wait -= dt) > 0) return
      wait = 0.25
      if (arrived(me.pos, way.at)) {
        toast(`${way.at.name} is right here.`)
        return way.clear()
      }
      const now = `${way.at.name}: ${sayFar(distance(me.pos, way.at))}`
      if (now === wrote) return
      text.textContent = wrote = now
      text.hidden = false
    },
  }
}
