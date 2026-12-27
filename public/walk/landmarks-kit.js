// Small shape helpers for the landmarks. Lengths are in metres. Shapes stand on y = 0 and face +z.
import * as THREE from 'three'

export const TAU = Math.PI * 2
export const rand = n => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}
export const C = {
  rust: [0.17, 0.068, 0.034],
  concrete: [0.42, 0.41, 0.38],
  old: [0.3, 0.29, 0.265],
  bronze: [0.16, 0.115, 0.06],
  green: [0.13, 0.21, 0.17],
  granite: [0.4, 0.39, 0.38],
  marble: [0.78, 0.77, 0.74],
  white: [0.76, 0.75, 0.72],
  cedar: [0.24, 0.13, 0.068],
  wood: [0.2, 0.12, 0.065],
  yellow: [0.72, 0.42, 0.025],
  steel: [0.55, 0.57, 0.58],
  dark: [0.035, 0.037, 0.04],
  shingle: [0.1, 0.075, 0.055],
  paint: [0.62, 0.63, 0.62],
  red: [0.4, 0.045, 0.035],
  brick: [0.3, 0.14, 0.09],
}
export const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z)
export const tube = (top, low, h, x = 0, y = 0, z = 0, n = 16) =>
  new THREE.CylinderGeometry(top, low, h, n).translate(x, y + h / 2, z)
export const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) =>
  new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz).translate(x, y, z)
export const lathe = (profile, n = 24) =>
  new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    n,
  )
export const between = (a, b, r, r2 = r, n = 8) => {
  const p = new THREE.Vector3(...a),
    q = new THREE.Vector3(...b)
  return new THREE.CylinderGeometry(r2, r, p.distanceTo(q), n)
    .applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()),
    )
    .translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
}
export const sweep = (points, r, n = 40, round = 10, closed = false) =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(
      points.map(p => new THREE.Vector3(...p)),
      closed,
    ),
    n,
    r,
    round,
    closed,
  )
// A slab with a drawn outline, standing up.
export const slab = (outline, deep) => {
  const s = new THREE.Shape(outline.map(p => new THREE.Vector2(...p)))
  return new THREE.ExtrudeGeometry(s, {
    depth: deep,
    bevelEnabled: true,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    bevelSegments: 1,
  }).translate(0, 0, -deep / 2)
}
export const twist = (g, amount, h) => {
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const a = (amount * p.getY(i)) / h,
      x = p.getX(i),
      z = p.getZ(i)
    p.setX(i, x * Math.cos(a) - z * Math.sin(a))
    p.setZ(i, x * Math.sin(a) + z * Math.cos(a))
  }
  g.computeVertexNormals()
  return g
}
export const bell = (r, y, x = 0, z = 0) =>
  lathe(
    [
      [r, 0],
      [r * 0.96, r * 0.12],
      [r * 0.8, r * 0.5],
      [r * 0.72, r * 1.1],
      [r * 0.62, r * 1.45],
      [r * 0.3, r * 1.62],
      [0, r * 1.66],
    ],
    28,
  ).translate(x, y, z)
