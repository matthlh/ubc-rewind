// Yellow and black tape across every door you can't go through. Tape means closed.
import * as THREE from 'three'
import { QUAD } from '../engine/maths.js'
import { sinking } from './campus.js'
import { SIZES } from './doors-logic.js'
import { NEAR, strips, taped } from './tape-logic.js'

const YELLOW = new THREE.Color(0xf7c600),
  BLACK = new THREE.Color(0x15171a),
  OUT = 0.2 // metres in front of the wall, just clear of the handles

function shapeOf(size) {
  const position = [],
    color = [],
    add = (corners, z, { r, g, b }) => {
      for (const i of QUAD) {
        position.push(...corners[i], z)
        color.push(r, g, b)
      }
    }
  strips(size).forEach(({ band, stripes }, i) => {
    const z = OUT + i * 0.012
    add(band, z, YELLOW)
    for (const stripe of stripes) add(stripe, z + 0.004, BLACK)
  })
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  shape.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  shape.computeVertexNormals()
  return shape
}

export default function make({ buildings, herds, uniforms }) {
  const doors = taped(buildings),
    material = sinking(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), uniforms),
    turn = new THREE.Matrix4()
  for (const size of Object.values(SIZES)) {
    const list = doors.filter(d => d.size === size)
    if (!list.length) continue
    const herd = herds.add({
      room: list.length,
      extras: { aYear: 1, aTop: 1 },
      levels: [{ until: NEAR, parts: [{ geometry: shapeOf(size), material, cast: false }] }],
    })
    list.forEach((d, i) => {
      herd.set(i, turn.makeRotationY(Math.atan2(d.nx, d.nz)).setPosition(d.x, d.y, d.z), d.x, d.y + 1.1, d.z, 1.3)
      // It rises with the door when the year changes.
      herd.data.aYear.from[i] = d.year
      herd.data.aTop.from[i] = 5
    })
    herd.changed(list.length)
  }
  return {}
}
