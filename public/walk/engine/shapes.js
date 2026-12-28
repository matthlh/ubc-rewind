// Simple coloured shapes to build things from. Sizes are in metres. build() joins any number of them into one mesh, so a
// whole object is one draw call.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const painted = (g, colour) => {
  const c = new THREE.Color(colour),
    n = g.attributes.position.count,
    a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g.index ? g.toNonIndexed() : g
}
export const box = (w, h, d, x, y, z, c, tilt = 0) => {
  const g = new THREE.BoxGeometry(w, h, d)
  if (tilt) g.rotateX(tilt)
  return painted(g.translate(x, y, z), c)
}
export const tube = (r0, r1, h, x, y, z, c, sides = 14) =>
  painted(new THREE.CylinderGeometry(r1, r0, h, sides).translate(x, y + h / 2, z), c)
export const ball = (r, sx, sy, sz, x, y, z, c) =>
  painted(new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz).translate(x, y, z), c)

// For shapes that come in linear colours, [red, green, blue]: no picture on them, and every triangle has its own corners.
export const coloured = (g, colour) => {
  const loose = g.index ? g.toNonIndexed() : g,
    colours = new Float32Array(loose.attributes.position.count * 3)
  loose.deleteAttribute('uv')
  for (let i = 0; i < colours.length; i += 3) colours.set(colour, i)
  loose.setAttribute('color', new THREE.BufferAttribute(colours, 3))
  return loose
}
// Paint lying on the ground: triangles facing up, drawn over whatever is under them. order: which goes first where two overlap.
// lift: how far to pull it towards you, so it never flickers with the ground.
export function groundPaint({ position, color, roughness, opacity, lift, order }) {
  const g = new THREE.BufferGeometry(),
    up = new Float32Array(position.length)
  for (let i = 1; i < up.length; i += 3) up[i] = 1
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(up, 3))
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness,
    side: THREE.DoubleSide,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -lift,
    polygonOffsetUnits: -lift * 2,
  })
  return Object.assign(new THREE.Mesh(g, material), { receiveShadow: true, renderOrder: order })
}

let solidLook
export const solid = () =>
  (solidLook ??= new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.05,
    side: THREE.DoubleSide,
  }))
export const build = (...parts) =>
  Object.assign(new THREE.Mesh(mergeGeometries(parts), solid()), { castShadow: true, receiveShadow: true })
