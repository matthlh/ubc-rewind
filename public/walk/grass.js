// Grass blades around your feet.
import * as THREE from 'three'
import { mask } from './mask.js'

// Leaves and grass scatter light. Without this the sky glints off them like plastic.
export const MATTE = 'material.specularColor = material.specularColorBlended = vec3(.012); material.specularF90 = .06;'

const rand = n => {
  const v = Math.sin(n * 127.1) * 43758.5453
  return v - Math.floor(v)
}
// Seven blades leaning different ways, five points each.
function tuft() {
  const position = [],
    index = []
  for (let k = 0; k < 7; k++) {
    const a = rand(k) * 6.28,
      d = rand(k + 20) * 0.15,
      h = 0.6 + rand(k + 40) * 0.5,
      w = 0.009,
      lean = (rand(k + 60) - 0.5) * 0.11,
      x = Math.cos(a) * d,
      z = Math.sin(a) * d,
      cx = Math.cos(a * 3) * w,
      cz = Math.sin(a * 3) * w,
      n = k * 5
    position.push(x - cx, 0, z - cz, x + cx, 0, z + cz)
    position.push(
      x + cx * 0.7 + lean * 0.35,
      h * 0.55,
      z + cz * 0.7,
      x - cx * 0.7 + lean * 0.35,
      h * 0.55,
      z - cz * 0.7,
    )
    position.push(x + lean, h, z + lean * 0.5)
    index.push(n, n + 1, n + 2, n, n + 2, n + 3, n + 3, n + 2, n + 4)
  }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setIndex(index)
  return g
}

export function growGrass({ scene, herds, world, land, uniforms, phone, covers = [] }) {
  const lawns = world.soft.filter(s => s[0] === 'lawn').map(s => s.slice(1))
  if (!lawns.length) return { follow() {} }
  // Turf and courts are mapped as lawn too. Nothing grows through them.
  const lawn = mask(lawns, covers),
    R = phone ? 9 : 19,
    step = phone ? 0.4 : 0.27,
    // The lawn is planted in square tiles, each worked out once and kept while you are near.
    side = 10,
    tile = side * step,
    max = Math.ceil((2 * R) / tile + 2) ** 2 * side * side
  const g = tuft(),
    at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage),
    middle = { value: new THREE.Vector2() }
  g.setAttribute('at', at)
  g.instanceCount = 0
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8, color: 0xffffff })
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: uniforms.uTime, uMiddle: middle })
    // at is x, y, z and one random number that decides the turn, height and shade. Tufts shrink towards the edge.
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 at; uniform float uTime; uniform vec2 uMiddle; varying float vH; varying float vShade;',
      )
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position;
      { vH = position.y; float r2 = fract(at.w * 97.3); vShade = .75 + r2 * .5;
        transformed.xz += vH * vH * .1 * vec2(sin(uTime * 1.9 + at.x * .9 + at.z * .4), cos(uTime * 1.4 + at.z));
        transformed *= vec3(1.15, (.055 + r2 * .045) * clamp((${R.toFixed(1)} - distance(at.xz, uMiddle)) / 5., 0., 1.), 1.15);
        float c = cos(at.w * 6.28), n = sin(at.w * 6.28);
        transformed = vec3(c * transformed.x + n * transformed.z, transformed.y, c * transformed.z - n * transformed.x) + at.xyz; }`,
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vH; varying float vShade;')
      .replace(
        '#include <map_fragment>',
        'diffuseColor.rgb *= mix(vec3(.064, .087, .026), vec3(.14, .19, .06), vH) * vShade;',
      )
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${MATTE}`)
      .replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); vec3 nonPerturbedNormal = normal; float faceDirection = 1.;',
      )
  }
  const mesh = new THREE.Mesh(g, material)
  Object.assign(mesh, { frustumCulled: false, receiveShadow: true, visible: false })
  g.boundingSphere = new THREE.Sphere()
  scene.add(mesh)

  const plant = (a, b) => {
    const tufts = []
    let low = Infinity,
      high = -Infinity
    for (let i = a * side; i < (a + 1) * side; i++)
      for (let j = b * side; j < (b + 1) * side; j++) {
        const v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453,
          r1 = v - Math.floor(v),
          x = (i + r1) * step,
          z = (j + ((r1 * 97.3) % 1)) * step
        if (!lawn(x, z)) continue
        const y = land.at(x, z)
        low = Math.min(low, y)
        high = Math.max(high, y)
        tufts.push(x, y, z, r1)
      }
    if (!tufts.length) return null
    return {
      x: (a + 0.5) * tile,
      y: (low + high) / 2,
      z: (b + 0.5) * tile,
      r: tile + (high - low) / 2,
      at: new Float32Array(tufts),
    }
  }
  let tiles = new Map(),
    near = [],
    cell = '',
    sent = []
  herds.watch(view => {
    const seen = near.filter(t => view.has(t.x, t.y, t.z, t.r))
    if (seen.length === sent.length && seen.every((t, i) => t === sent[i])) return
    sent = seen
    let n = 0
    for (const t of seen) {
      at.array.set(t.at, n)
      n += t.at.length
    }
    g.instanceCount = n / 4
    mesh.visible = n > 0
    at.clearUpdateRanges()
    at.addUpdateRange(0, n)
    at.needsUpdate = true
  })
  return {
    follow(x, z) {
      middle.value.set(x, z)
      const i = Math.floor(x / tile),
        j = Math.floor(z / tile)
      if (cell === `${i},${j}`) return
      cell = `${i},${j}`
      const next = new Map(),
        reach = Math.ceil(R / tile)
      for (let a = i - reach; a <= i + reach; a++)
        for (let b = j - reach; b <= j + reach; b++) {
          const k = `${a},${b}`
          next.set(k, tiles.has(k) ? tiles.get(k) : plant(a, b))
        }
      tiles = next
      near = [...tiles.values()].filter(Boolean)
    },
  }
}
