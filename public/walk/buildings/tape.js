// Yellow and black tape across every door you can't go through, and two traffic cones at the main doors of large buildings.
// Both mean closed. The cones are only for looks: you can't pick them up, and you walk through them.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { QUAD } from '../engine/maths.js'
import { KINDS } from '../play/items-logic.js'
import { cone } from '../play/items.js'
import { sinking } from './campus.js'
import { SIZES } from './doors-logic.js'
import { conesAt, NEAR, strip, taped } from './tape-logic.js'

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
    },
    { band, stripes } = strip(size)
  add(band, OUT, YELLOW)
  for (const stripe of stripes) add(stripe, OUT + 0.004, BLACK)
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  shape.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  shape.computeVertexNormals()
  return shape
}

export default function make({ buildings, herds, uniforms, land }) {
  const doors = taped(buildings),
    material = sinking(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), uniforms),
    turn = new THREE.Matrix4(),
    // Copies of one shape, each { x, y, z, turn, year }. They rise with the building when the year changes.
    put = (geometry, list, middle, radius) => {
      if (!list.length) return
      const herd = herds.add({
        room: list.length,
        extras: { aYear: 1, aTop: 1 },
        levels: [{ until: NEAR, parts: [{ geometry, material, cast: false }] }],
      })
      list.forEach((d, i) => {
        herd.set(i, turn.makeRotationY(d.turn).setPosition(d.x, d.y, d.z), d.x, d.y + middle, d.z, radius)
        herd.data.aYear.from[i] = d.year
        herd.data.aTop.from[i] = 5
      })
      herd.changed(list.length)
    },
    facing = d => Math.atan2(d.nx, d.nz)
  for (const size of Object.values(SIZES))
    put(
      shapeOf(size),
      doors.filter(d => d.size === size).map(d => ({ ...d, turn: facing(d) })),
      1.1,
      1.3,
    )
  put(
    mergeGeometries(cone()).translate(0, KINDS.cone.r, 0),
    doors
      .filter(d => d.cones)
      .flatMap(d => conesAt(d, buildings).map(([x, z]) => ({ x, y: land.at(x, z), z, turn: facing(d), year: d.year }))),
    0.24,
    0.4,
  )
  return {}
}
