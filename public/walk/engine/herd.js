// Many copies of a few shapes, like lamps, bike racks and trees. Each frame only the copies you can see are sent to the
// graphics chip, and the ones further off use a simpler shape.
import * as THREE from 'three'

// Which things are drawn when. Moving things stay on three's own layer 0.
//   STILL  never moves, so its shadow is only drawn again when the shadow box moves
//   SHADE  the same, but only casts a shadow: the camera does not see it
export const STILL = 1,
  SHADE = 2
export function still(mesh) {
  mesh.layers.set(STILL)
  return fixed(mesh)
}
// Stops three working out where this is every frame.
export function fixed(mesh) {
  mesh.updateMatrix()
  mesh.matrixAutoUpdate = false
  return mesh
}

// What the camera can see: six planes, pointing inwards.
const frustum = new THREE.Frustum(),
  seen = new THREE.Matrix4()
export class View {
  constructor() {
    this.planes = new Float64Array(24)
    this.eye = new THREE.Vector3()
  }
  set(camera) {
    frustum.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    frustum.planes.forEach(({ normal: n, constant }, i) => this.planes.set([n.x, n.y, n.z, constant], i * 4))
    this.eye.setFromMatrixPosition(camera.matrixWorld)
    return this
  }
  has(x, y, z, r) {
    const p = this.planes
    for (let i = 0; i < 24; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -r) return false
    return true
  }
}

const buffer = (length, size) =>
  new THREE.InstancedBufferAttribute(new Float32Array(length * size), size).setUsage(THREE.DynamicDrawUsage)

// One simpler or fuller version of the shape, with a list of the copies it is showing.
class Level {
  constructor(herd, parts, layer) {
    this.herd = herd
    this.picks = new Int32Array(herd.room).fill(-1)
    this.count = this.shown = this.sent = 0
    this.moved = true
    this.data = Object.fromEntries(Object.entries(herd.data).map(([k, d]) => [k, buffer(herd.room, d.size)]))
    this.meshes = parts.map(({ geometry, material, depth, cast = true, receive = true, plain = false }) => {
      const own = new THREE.BufferGeometry()
      own.index = geometry.index
      Object.assign(own.attributes, geometry.attributes)
      const mesh = new THREE.InstancedMesh(own, material, 1)
      for (const k in this.data) {
        if (plain && k === 'instanceColor') continue
        if (k in mesh) mesh[k] = this.data[k]
        else own.setAttribute(k, this.data[k])
      }
      Object.assign(mesh, {
        count: 0,
        visible: false,
        frustumCulled: false,
        receiveShadow: receive,
        castShadow: layer === SHADE && cast,
        boundingSphere: herd.here,
      })
      if (depth) mesh.customDepthMaterial = depth
      mesh.layers.set(layer)
      return fixed(mesh)
    })
  }
  start() {
    this.count = 0
  }
  pick(i) {
    if (this.picks[this.count] !== i) {
      this.picks[this.count] = i
      this.moved = true
    }
    this.count++
  }
  // Send the copies across, but only if they are not the ones already there.
  finish() {
    const n = this.count
    if (this.shown !== n) {
      this.shown = n
      for (const m of this.meshes) {
        m.count = n
        m.visible = n > 0
      }
    }
    if (!n || (!this.moved && n <= this.sent)) return
    this.moved = false
    this.sent = n
    for (const k in this.data) {
      const { size, from } = this.herd.data[k],
        to = this.data[k],
        a = to.array
      for (let i = 0, o = 0; i < n; i++) {
        let f = this.picks[i] * size
        for (let j = 0; j < size; j++) a[o++] = from[f++]
      }
      to.clearUpdateRanges()
      to.addUpdateRange(0, n * size)
      to.needsUpdate = true
    }
  }
}

export class Herd {
  // room: the most copies there can be.  extras: { name: numbers per copy }, more shader attributes, or instanceColor.
  // levels: nearest first, [{ until, parts: [{ geometry, material, depth, cast, receive, plain }] }].
  // plain: this part does not take the copy's colour. Beyond the last level nothing is drawn.
  constructor({ room, extras = {}, levels }) {
    this.room = room
    this.count = 0
    this.data = {}
    for (const [k, size] of Object.entries({ instanceMatrix: 16, ...extras }))
      this.data[k] = { size, from: new Float32Array(room * size) }
    this.balls = new Float32Array(room * 4)
    this.here = new THREE.Sphere()
    this.until = levels.map(l => (l.until ?? Infinity) ** 2)
    this.see = levels.map(l => new Level(this, l.parts, STILL))
    this.cast = levels.map(l => {
      const parts = l.parts.filter(p => p.cast !== false)
      return parts.length ? new Level(this, parts, SHADE) : null
    })
    this.meshes = [...this.see, ...this.cast.filter(Boolean)].flatMap(l => l.meshes)
  }
  // Set copy i. The ball (centre and size) is what gets checked against the view.
  set(i, matrix, x, y, z, r) {
    matrix.toArray(this.data.instanceMatrix.from, i * 16)
    this.balls.set([x, y, z, r], i * 4)
  }
  // Call after changing any copy.
  changed(count = this.count) {
    this.count = count
    for (const l of [...this.see, ...this.cast]) if (l) l.moved = true
  }
  level(d) {
    const u = this.until
    for (let i = 0; i < u.length; i++) if (d < u[i]) return i
    return -1
  }
  look(view) {
    const b = this.balls,
      { x, y, z } = view.eye
    this.here.center.copy(view.eye)
    for (const l of this.see) l.start()
    for (let i = 0, k = 0; i < this.count; i++, k += 4) {
      const dx = b[k] - x,
        dy = b[k + 1] - y,
        dz = b[k + 2] - z,
        l = this.level(dx * dx + dy * dy + dz * dz)
      if (l >= 0 && view.has(b[k], b[k + 1], b[k + 2], b[k + 3])) this.see[l].pick(i)
    }
    for (const l of this.see) l.finish()
  }
  // Pick what casts a shadow within `reach` of (x, z). How simple each one is still depends on how far it is from you.
  shade(x, z, reach, you) {
    const b = this.balls
    for (const l of this.cast) l?.start()
    for (let i = 0, k = 0; i < this.count; i++, k += 4) {
      if (Math.hypot(b[k] - x, b[k + 2] - z) > reach + b[k + 3]) continue
      const dx = b[k] - you.x,
        dy = b[k + 1] - you.y,
        dz = b[k + 2] - you.z,
        l = this.level(dx * dx + dy * dy + dz * dz)
      if (l >= 0) this.cast[l]?.pick(i)
    }
    for (const l of this.cast) l?.finish()
  }
}

// Everything in the scene that wants to know where the camera is just before each picture.
export class Herds {
  constructor(scene, camera) {
    Object.assign(this, { scene, list: [], watchers: [], view: new View() })
    camera.layers.enable(STILL)
    scene.onBeforeRender = (renderer, s, used) => {
      if (used !== camera) return
      this.view.set(camera)
      for (const h of this.list) h.look(this.view)
      for (const w of this.watchers) w(this.view)
    }
  }
  add(options) {
    const h = new Herd(options)
    this.list.push(h)
    this.scene.add(...h.meshes)
    return h
  }
  watch(f) {
    this.watchers.push(f)
  }
  shade(x, z, reach, you) {
    for (const h of this.list) h.shade(x, z, reach, you)
  }
}
