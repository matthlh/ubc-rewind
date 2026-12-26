// Trees where UBC's survey says they are, at their measured heights.
// The closest ones are full 3D. The rest are pictures of those same trees, taken when the page loads.
import * as THREE from 'three'
import { Tree } from '/vendor/ez-tree/ez-tree.es.js'

// Kinds match treeKind() in scripts/build-campus.mjs.
const KINDS = [
  { preset: 'Ash Medium', height: 13, tint: [0.84, 0.9, 0.66], leaves: 0.75 },
  { preset: 'Ash Small', height: 5.5, tint: [0.9, 0.92, 0.7], leaves: 1 },
  { preset: 'Pine Medium', height: 19, tint: [0.62, 0.78, 0.62], leaves: 1 },
  { preset: 'Aspen Medium', height: 11, tint: [0.95, 1, 0.6], leaves: 1 },
]
const rand = n => {
  const v = Math.sin(n * 127.1) * 43758.5453
  return v - Math.floor(v)
}
const ready = async t => {
  for (let i = 0; t && !(t.image?.complete && t.image.naturalWidth) && i < 200; i++)
    await new Promise(r => setTimeout(r, 25))
  return t
}

// Leaves and grass scatter light. Without this the sky glints off them like plastic.
const MATTE = 'material.specularColor = material.specularColorBlended = vec3(.012); material.specularF90 = .06;'
const WIND = `
  { vec3 at = (instanceMatrix * vec4(transformed, 1.)).xyz;
    float sway = sin(uTime * 1.3 + at.x * .22 + at.z * .17) + .5 * sin(uTime * 3.1 + at.x * 1.1 + at.y);
    transformed.xz += sway * .0035 * uSway * max(0., transformed.y); }`

async function grow(kind, uniforms, phone) {
  const tree = new Tree()
  tree.loadPreset(kind.preset)
  const o = tree.options
  for (const k in o.branch.segments)
    o.branch.segments[k] = Math.max(3, Math.min(o.branch.segments[k], k === '0' ? 8 : 4))
  for (const k in o.branch.sections)
    o.branch.sections[k] = Math.max(2, Math.min(o.branch.sections[k], k === '0' ? 8 : 4))
  if (phone) {
    o.leaves.count = Math.ceil(o.leaves.count * 0.6)
    o.leaves.size *= 1.25
  }
  tree.generate()
  const bark = tree.branchesMesh,
    leaf = tree.leavesMesh
  const box = new THREE.Box3()
    .setFromBufferAttribute(bark.geometry.attributes.position)
    .union(new THREE.Box3().setFromBufferAttribute(leaf.geometry.attributes.position))
  const height = box.max.y,
    width = Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z)
  for (const g of [bark.geometry, leaf.geometry]) g.scale(1 / height, 1 / height, 1 / height)
  const [map, barkMap, barkNormal] = await Promise.all([
    ready(leaf.material.map),
    ready(bark.material.map),
    ready(bark.material.normalMap),
  ])
  // Light the crown as one soft volume. Per-leaf normals look like confetti.
  const p = leaf.geometry.attributes.position,
    n = leaf.geometry.attributes.normal,
    shade = new Float32Array(p.count)
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), (p.getY(i) - 0.55) * 0.8, p.getZ(i))
    shade[i] = Math.min(1, 0.38 + (v.length() / (width / height)) * 0.75)
    v.normalize()
    v.y += 0.35
    v.normalize()
    n.setXYZ(i, v.x, v.y, v.z)
  }
  leaf.geometry.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  const leafMaterial = new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 })
  leafMaterial.color.setRGB(...kind.tint)
  const wind = (material, leafy) => {
    material.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uTime: uniforms.uTime, uSun: uniforms.uSun, uSway: { value: 1 } })
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform float uTime; uniform float uSway;${leafy ? 'attribute float shade; varying float vShade;' : ''}`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\n#ifdef USE_INSTANCING\n${WIND}\n#endif\n${leafy ? 'vShade = shade;' : ''}`,
        )
      if (leafy)
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vShade; uniform vec3 uSun;')
          .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vShade;')
          .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${MATTE}`)
          // Leaves are the same from both sides, and glow a little with the sun behind them.
          .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
          .replace(
            '#include <emissivemap_fragment>',
            `vec3 sunV = normalize((viewMatrix * vec4(uSun, 0.)).xyz);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1., 1.05, .5) * .55 * pow(max(0., dot(normalize(-vViewPosition), sunV)), 3.) * vShade;`,
          )
    }
    return material
  }
  const barkMaterial = wind(
    new THREE.MeshStandardMaterial({ map: barkMap, normalMap: barkNormal, roughness: 0.95, color: 0xb9b0a6 }),
    false,
  )
  return {
    bark: bark.geometry,
    leaf: leaf.geometry,
    barkMaterial,
    leafMaterial: wind(leafMaterial, true),
    map,
    barkMap,
    width: width / height,
    kind,
    triangles: (bark.geometry.index.count + leaf.geometry.index.count) / 3,
  }
}

// Take a flat picture of each kind, side by side.
function photograph(renderer, kinds) {
  const size = 1024,
    target = new THREE.WebGLRenderTarget(size * kinds.length, size, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      anisotropy: 4,
    })
  const tone = renderer.toneMapping,
    old = renderer.getClearColor(new THREE.Color()),
    oldAlpha = renderer.getClearAlpha(),
    auto = renderer.autoClear
  renderer.toneMapping = THREE.NoToneMapping
  renderer.setRenderTarget(target)
  renderer.setClearColor(new THREE.Color().setRGB(0.05, 0.07, 0.025), 0)
  renderer.clear()
  renderer.autoClear = false
  kinds.forEach((k, i) => {
    const scene = new THREE.Scene(),
      shot = new THREE.MeshBasicMaterial({
        map: k.map,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        color: k.leafMaterial.color,
      })
    shot.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float shade; varying float vShade;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = shade;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vShade;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vShade;')
    }
    scene.add(
      new THREE.Mesh(k.leaf, shot),
      new THREE.Mesh(k.bark, new THREE.MeshBasicMaterial({ map: k.barkMap, color: 0x8d867e })),
    )
    const w = Math.max(0.5, k.width),
      camera = new THREE.OrthographicCamera(-w, w, 1.01, 0, -5, 5)
    k.half = w
    target.viewport.set(i * size, 0, size, size)
    target.scissor.set(i * size, 0, size, size)
    target.scissorTest = true
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
  })
  renderer.setRenderTarget(null)
  renderer.setClearColor(old, oldAlpha)
  renderer.toneMapping = tone
  renderer.autoClear = auto
  return target.texture
}

export async function plantTrees({ scene, renderer, uniforms, world, campus, land, phone, progress }) {
  const kinds = []
  for (const k of KINDS) {
    kinds.push(await grow(k, uniforms, phone))
    progress(0.62 + kinds.length * 0.07)
    await new Promise(r => setTimeout(r))
  }
  const picture = photograph(renderer, kinds)

  const all = (land.trees ?? world.trees).map(([x, z, h, kind], i) => ({
    x,
    z,
    kind,
    h: h || KINDS[kind].height * (0.7 + 0.6 * rand(i + 3)),
    i,
  }))
  if (!land.trees) all.push(...forest(campus, world, all.length, phone))
  else if (phone) {
    const keep = all.filter((t, i) => i < world.trees.length || i % 2)
    all.length = 0
    all.push(...keep)
  }
  for (const t of all) t.y = land.at(t.x, t.z) - 0.08
  const dummy = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    colour = new THREE.Color()
  const paint = t => {
    // Mostly green, with the odd tree turning early.
    const a = rand(t.i + 11),
      b = rand(t.i * 3 + 5),
      turning = t.kind !== 2 && a > 0.9
    return turning
      ? colour.setRGB(1.5 + b * 0.5, 0.92 + b * 0.2, 0.5)
      : colour.setRGB(0.82 + a * 0.32, 0.85 + b * 0.26, 0.8 + a * 0.2)
  }

  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
  quad.setAttribute(
    'slot',
    new THREE.InstancedBufferAttribute(
      Float32Array.from(all, t => t.kind),
      1,
    ),
  )
  const FACE = facing => `
    vec3 transformed = position;
    vec3 c0 = instanceMatrix[3].xyz, sc = vec3(instanceMatrix[0][0], instanceMatrix[1][1], instanceMatrix[2][2]);
    vec3 look = ${facing}; vec3 right = normalize(vec3(look.z, 0., -look.x) + vec3(1e-4, 0., 0.));
    transformed = vec3(right.x * position.x, position.y, right.z * position.x * sc.x / max(sc.z, 1e-5));`
  const far = new THREE.InstancedMesh(
    quad,
    new THREE.MeshStandardMaterial({ map: picture, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85 }),
    all.length,
  )
  const slots = (s, facing, lit) => {
    Object.assign(s.uniforms, { uSun: uniforms.uSun })
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute float slot; uniform vec3 uSun; varying vec2 vSlot;${lit ? 'varying vec3 vRound;' : ''}`,
      )
      .replace(
        '#include <begin_vertex>',
        `${FACE(facing)}
        vSlot = vec2((slot + uv.x) / ${kinds.length}., uv.y);
        ${lit ? 'vRound = normalize(right * (uv.x - .5) * 2.4 + vec3(0., 1., 0.) * (uv.y - .3) * 1.3 + normalize(vec3(look.x, 0., look.z)) * .75);' : ''}`,
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vSlot;${lit ? 'varying vec3 vRound;' : ''}`)
      .replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vSlot);')
      .replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize((viewMatrix * vec4(vRound, 0.)).xyz); vec3 nonPerturbedNormal = normal; float faceDirection = 1.;',
      )
  }
  far.material.onBeforeCompile = s => {
    slots(s, 'cameraPosition - c0', true)
    s.fragmentShader = s.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      `#include <lights_physical_fragment>\n${MATTE}`,
    )
  }
  far.customDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: picture,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
  })
  far.customDepthMaterial.onBeforeCompile = s => slots(s, 'uSun', false)
  const place = (t, show) => {
    const k = kinds[t.kind],
      s = t.h * k.half * 2
    far.setMatrixAt(t.slot, show ? dummy.makeScale(s, t.h, s).setPosition(t.x, t.y, t.z) : dummy.makeScale(0, 0, 0))
  }
  all.forEach((t, i) => {
    t.slot = i
    place(t, true)
    far.setColorAt(i, paint(t))
  })
  Object.assign(far, { castShadow: true, receiveShadow: false, frustumCulled: false })
  scene.add(far)

  const room = phone ? 14 : 60,
    reach = phone ? 24 : 72
  const close = kinds.map(k =>
    [
      [k.bark, k.barkMaterial],
      [k.leaf, k.leafMaterial],
    ].map(([g, m]) => {
      const mesh = new THREE.InstancedMesh(g, m, room)
      Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false, count: 0 })
      if (m === k.leafMaterial) {
        mesh.setColorAt(0, colour)
        mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
          depthPacking: THREE.RGBADepthPacking,
          map: k.map,
          alphaTest: 0.45,
          side: THREE.DoubleSide,
        })
      }
      scene.add(mesh)
      return mesh
    }),
  )
  let shown = new Set(),
    last = null
  return {
    count: all.length,
    far,
    leaf: kinds[1].map,
    // Swap pictures for full trees as you walk.
    follow(x, z) {
      if (last && Math.hypot(x - last[0], z - last[1]) < 5) return
      last = [x, z]
      const near = []
      for (const t of all) {
        const d = Math.abs(t.x - x) < reach ? Math.hypot(t.x - x, t.z - z) : reach
        if (d < reach) near.push([d, t])
      }
      near.sort((a, b) => a[0] - b[0])
      const next = new Set(),
        used = kinds.map(() => 0)
      for (const [, t] of near) {
        if (used[t.kind] >= room) continue
        const i = used[t.kind]++,
          [bark, leaf] = close[t.kind]
        dummy.compose(
          new THREE.Vector3(t.x, t.y, t.z),
          q.setFromAxisAngle(up, rand(t.i) * 6.28),
          new THREE.Vector3(t.h, t.h, t.h),
        )
        bark.setMatrixAt(i, dummy)
        leaf.setMatrixAt(i, dummy)
        leaf.setColorAt(i, paint(t))
        next.add(t)
      }
      close.forEach((pair, k) =>
        pair.forEach(m => {
          m.count = used[k]
          m.instanceMatrix.needsUpdate = true
          if (m.instanceColor) m.instanceColor.needsUpdate = true
        }),
      )
      for (const t of shown) if (!next.has(t)) place(t, true)
      for (const t of next) if (!shown.has(t)) place(t, false)
      far.instanceMatrix.needsUpdate = true
      shown = next
    },
  }
}

// Pacific Spirit Park wraps campus. The survey stops at its edge, so fill it in.
function forest(campus, world, from, phone) {
  const shapes = campus.forest.features
  if (!shapes.length) return []
  const [lng, lat] = world.origin,
    [mx, mz] = world.scale,
    half = 1900,
    cell = 4
  const canvas = Object.assign(document.createElement('canvas'), {
      width: (half * 2) / cell,
      height: (half * 2) / cell,
    }),
    ctx = canvas.getContext('2d', { willReadFrequently: true })
  for (const { geometry: g } of shapes)
    for (const poly of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) {
      ctx.beginPath()
      for (const ring of poly) {
        ring.forEach(([x, y], i) =>
          ctx[i ? 'lineTo' : 'moveTo'](((x - lng) * mx + half) / cell, ((lat - y) * mz + half) / cell),
        )
        ctx.closePath()
      }
      ctx.fill('evenodd')
    }
  const mask = ctx.getImageData(0, 0, canvas.width, canvas.height).data,
    out = [],
    step = phone ? 14 : 9.5
  for (let x = -half; x < half; x += step)
    for (let z = -half; z < half; z += step) {
      const n = x * 1.31 + z * 7.77,
        px = x + rand(n) * step,
        pz = z + rand(n + 1) * step
      const i = Math.floor((px + half) / cell),
        j = Math.floor((pz + half) / cell)
      if (i < 0 || j < 0 || i >= canvas.width || j >= canvas.width || !mask[(j * canvas.width + i) * 4 + 3]) continue
      const kind = rand(n + 2) > 0.3 ? 2 : 0
      out.push({
        x: px,
        z: pz,
        kind,
        h: kind === 2 ? 22 + rand(n + 3) * 18 : 14 + rand(n + 3) * 10,
        i: from + out.length,
      })
    }
  return out
}

/* ---------- Grass blades around your feet ---------- */
export function growGrass({ scene, world, land, uniforms, phone, covers = [] }) {
  const lawns = world.soft.filter(s => s[0] === 'lawn')
  if (!lawns.length) return { follow() {} }
  const half = 1700,
    canvas = Object.assign(document.createElement('canvas'), { width: half * 2, height: half * 2 }),
    ctx = canvas.getContext('2d', { willReadFrequently: true })
  for (const [, ...rings] of lawns) {
    ctx.beginPath()
    for (const r of rings) {
      for (let i = 0; i < r.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](r[i] + half, r[i + 1] + half)
      ctx.closePath()
    }
    ctx.fill('evenodd')
  }
  // Turf and courts are mapped as lawn too. Nothing grows through them.
  ctx.globalCompositeOperation = 'destination-out'
  for (const rings of covers) {
    ctx.beginPath()
    for (const r of rings) {
      for (let i = 0; i < r.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](r[i] + half, r[i + 1] + half)
      ctx.closePath()
    }
    ctx.fill('evenodd')
  }
  const rgba = ctx.getImageData(0, 0, half * 2, half * 2).data,
    mask = new Uint8Array(rgba.length / 4)
  for (let i = 0; i < mask.length; i++) mask[i] = rgba[i * 4 + 3]
  const blades = []
  for (let k = 0; k < 7; k++) {
    const a = rand(k) * 6.28,
      d = rand(k + 20) * 0.15,
      h = 0.6 + rand(k + 40) * 0.5,
      w = 0.009,
      lean = (rand(k + 60) - 0.5) * 0.11,
      x = Math.cos(a) * d,
      z = Math.sin(a) * d,
      cx = Math.cos(a * 3) * w,
      cz = Math.sin(a * 3) * w
    const l = [x - cx, 0, z - cz],
      r = [x + cx, 0, z + cz],
      l2 = [x - cx * 0.7 + lean * 0.35, h * 0.55, z - cz * 0.7],
      r2 = [x + cx * 0.7 + lean * 0.35, h * 0.55, z + cz * 0.7],
      tip = [x + lean, h, z + lean * 0.5]
    blades.push(...l, ...r, ...r2, ...l, ...r2, ...l2, ...l2, ...r2, ...tip)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3))
  g.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      Float32Array.from(blades, (_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  )
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8, color: 0xffffff })
  material.onBeforeCompile = s => {
    s.uniforms.uTime = uniforms.uTime
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; varying float vH;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vH = position.y; { vec3 at = instanceMatrix[3].xyz; transformed.xz += vH * vH * .1 * vec2(sin(uTime * 1.9 + at.x * .9 + at.z * .4), cos(uTime * 1.4 + at.z)); }`,
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vH;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= mix(vec3(.064, .087, .026), vec3(.14, .19, .06), vH);')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${MATTE}`)
      .replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); vec3 nonPerturbedNormal = normal; float faceDirection = 1.;',
      )
  }
  const R = phone ? 9 : 19,
    step = phone ? 0.4 : 0.27,
    max = Math.ceil((Math.PI * R * R) / (step * step))
  const mesh = new THREE.InstancedMesh(g, material, max),
    m = new THREE.Matrix4()
  mesh.setColorAt(0, new THREE.Color())
  Object.assign(mesh, { frustumCulled: false, receiveShadow: true, count: 0 })
  scene.add(mesh)
  let last = null
  const c = new THREE.Color()
  return {
    follow(x, z) {
      if (last && Math.hypot(x - last[0], z - last[1]) < 1.5) return
      last = [x, z]
      let n = 0
      for (let i = Math.floor((x - R) / step); i < (x + R) / step; i++)
        for (let j = Math.floor((z - R) / step); j < (z + R) / step; j++) {
          const a = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453,
            r1 = a - Math.floor(a),
            r2 = (r1 * 97.3) % 1,
            px = (i + r1) * step,
            pz = (j + r2) * step,
            d = Math.hypot(px - x, pz - z)
          if (d > R || n >= max || mask[Math.floor(pz + half) * half * 2 + Math.floor(px + half)] < 250) continue
          const s = (0.055 + r2 * 0.045) * Math.min(1, (R - d) / 5)
          m.makeRotationY(r1 * 6.28)
            .scale(new THREE.Vector3(1.15, s, 1.15))
            .setPosition(px, land.at(px, pz), pz)
          mesh.setMatrixAt(n, m)
          mesh.setColorAt(n++, c.setScalar(0.75 + r2 * 0.5))
        }
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor.needsUpdate = true
    },
  }
}
