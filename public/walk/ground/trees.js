// Trees where UBC's survey says they are, at their measured heights.
// The closest ones are full 3D. The rest are pictures of those same trees, taken when the page loads. In winter leafy trees
// lose their leaves, and when that starts or ends their pictures are taken again.
import { again } from '../engine/again.js'
import * as THREE from 'three'
import { LEVELS } from '../engine/graphics-logic.js'
import { breathe } from '../engine/breathe.js'
import { MATTE } from './grass.js'
import { still } from '../engine/herd.js'
import { blank, ORDER } from './land.js'
import { addTo, projector, seeded as rand } from '../engine/maths.js'
import { store } from '../engine/store.js'
import { leafGlow, treeRow } from './light.js'
import { peek } from './peek-logic.js'
import { CONIFER, isBare, KEY, pick, START, tintOf, TWIG } from './seasons-logic.js'

// What seasons.js needs: the season the trees are painted for, how much detail they have now (the trees line of a graphics
// level), and the number each tree's colour hangs on.
export const treeLook = { season: 'summer', detail: null, repaint: null }
export const seedOf = i => rand(i + 11)
// Paints every tree for a season. Before the trees are up it only remembers which.
export function turnTrees(season) {
  if (season === treeLook.season) return
  treeLook.season = season
  treeLook.repaint?.()
}
// A copy whose colour is above 2.5 in red is not a tint: its leaves go grey, then take the colour that is 3 less. Blossom,
// and fall colour are drawn this way. See FLAT in seasons-logic.js
const DYE = `
#ifdef USE_COLOR
  if (vColor.r > 2.5) diffuseColor.rgb = (dot(diffuseColor.rgb, vec3(.3, .6, .1)) + .5) * (vColor.rgb - 3.) / vColor.rgb;
#endif
`

// Nearly 2 MB, or 0.7 MB with small photos, and only needed once the ground and buildings are up. So it comes by itself, and nothing else waits for it.
let library = null
// small: the same library with its photos at half size.
export const treeLibrary = small =>
  (library ??= again(() =>
    small ? import('/vendor/ez-tree/ez-tree.small.js') : import('/vendor/ez-tree/ez-tree.es.js'),
  ))

// Kinds match treeKind() in scripts/build-campus.mjs.
const KINDS = [
  { preset: 'Ash Medium', height: 13, tint: [0.84, 0.9, 0.66], leaves: 0.75 },
  { preset: 'Ash Small', height: 5.5, tint: [0.9, 0.92, 0.7], leaves: 1 },
  { preset: 'Pine Medium', height: 19, tint: [0.62, 0.78, 0.62], leaves: 1 },
  { preset: 'Aspen Medium', height: 11, tint: [0.95, 1, 0.6], leaves: 1 },
]
// The colour of bark. The full trees and their pictures share it, or a trunk would change as you walk up to it.
const BARK = 0xb9b0a6
// How see-through a point of a leaf can be and still be drawn. Twigs are so thin that they fade out sooner.
const EDGE = 0.45,
  THIN = 0.2
// In winter one leaf in this many stays, as a bare twig.
const FEWER = 4
const ready = async t => {
  for (let i = 0; t && !(t.image?.complete && t.image.naturalWidth) && i < 200; i++)
    await new Promise(r => setTimeout(r, 25))
  return t
}

const WIND = `
  { vec3 at = (instanceMatrix * vec4(transformed, 1.)).xyz;
    float sway = sin(uTime * 1.3 + at.x * .22 + at.z * .17) + .5 * sin(uTime * 3.1 + at.x * 1.1 + at.y);
    transformed.xz += sway * .0035 * uSway * max(0., transformed.y); }`

async function grow(kind, uniforms, phone) {
  const { Tree } = await treeLibrary()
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
  // Remember how each branch is built, to make a simpler one from the same points.
  const branches = [],
    index = tree.generateBranchIndices
  tree.generateBranchIndices = function (first, b) {
    branches.push({ first, rings: b.sectionCount, sides: b.segmentCount })
    return index.call(this, first, b)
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
  // Every two crossed cards, 8 points, are one leaf.
  const thin = thinner(leaf.geometry, 8)
  const leafMaterial = new THREE.MeshStandardMaterial({ map, alphaTest: EDGE, side: THREE.DoubleSide, roughness: 0.8 })
  leafMaterial.color.setRGB(...kind.tint)
  const wind = (material, leafy) => {
    material.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uTime: uniforms.uTime, uSun: uniforms.uSun, uSway: { value: 1 }, uGlow: leafGlow })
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
          .replace(
            '#include <common>',
            '#include <common>\nvarying float vShade; uniform vec3 uSun; uniform float uGlow;',
          )
          .replace('#include <map_fragment>', `#include <map_fragment>${DYE}diffuseColor.rgb *= vShade;`)
          .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${MATTE}`)
          // Leaves are the same from both sides, and glow a little with the sun behind them.
          .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
          .replace(
            '#include <emissivemap_fragment>',
            `vec3 sunV = normalize((viewMatrix * vec4(uSun, 0.)).xyz);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1., 1.05, .5) * .55 * uGlow * pow(max(0., dot(normalize(-vViewPosition), sunV)), 3.) * vShade;`,
          )
    }
    return material
  }
  const barkMaterial = wind(
    new THREE.MeshStandardMaterial({ map: barkMap, normalMap: barkNormal, roughness: 0.95, color: BARK }),
    false,
  )
  return {
    bark: bark.geometry,
    leaf: leaf.geometry,
    farBark: straighter(bark.geometry, branches),
    farLeaf: thin,
    barkMaterial,
    leafMaterial: wind(leafMaterial, true),
    // What the shadow of its leaves is drawn with.
    depth: new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map,
      alphaTest: EDGE,
      side: THREE.DoubleSide,
    }),
    // The leaves it has in summer and in winter, for the full shape and the simpler one.
    summer: [leaf.geometry.index, thin.index],
    winter: [fewer(leaf.geometry.index), fewer(thin.index)],
    bare: false,
    map,
    barkMap,
    width: width / height,
    kind,
  }
}

// Every fourth leaf, by the 12 corners of its two crossed cards.
function fewer(index) {
  const keep = []
  for (let i = 0; i < index.count; i += 12 * FEWER) for (let k = 0; k < 12; k++) keep.push(index.getX(i + k))
  return new THREE.BufferAttribute(new Uint32Array(keep), 1)
}
// A bare twig that forks as it grows up from the bottom, in white. It stands where a leaf would.
let twig = null
function twigs() {
  if (twig) return twig
  const size = 256,
    c = Object.assign(document.createElement('canvas'), { width: size, height: size }),
    ctx = c.getContext('2d')
  // White you can't see, so that the edges don't go black in the smaller versions.
  ctx.fillStyle = 'rgba(255,255,255,.004)'
  ctx.fillRect(0, 0, size, size)
  ctx.strokeStyle = '#fff'
  ctx.lineCap = 'round'
  let n = 0
  const branch = (x, y, angle, long, wide) => {
    const steps = 4
    for (let i = 1; i <= steps; i++) {
      const to = [x + (Math.sin(angle) * long) / steps, y - (Math.cos(angle) * long) / steps]
      ctx.lineWidth = wide * (1 - (i / steps) * 0.35)
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(...to)
      ctx.stroke()
      ;[x, y] = to
      angle += (rand(++n) - 0.5) * 0.3
      if (wide > 2.2) branch(x, y, angle + (i % 2 ? 1 : -1) * (0.5 + rand(++n) * 0.4), long * 0.5, wide * 0.65)
    }
  }
  branch(size / 2, size, 0, size * 0.88, 6)
  twig = new THREE.CanvasTexture(c)
  twig.colorSpace = THREE.SRGBColorSpace
  return twig
}
// Puts every kind in leaf or bare, whichever the season says. Gives the ones that changed.
function dress(kinds) {
  return kinds.filter((k, i) => {
    const bare = isBare(treeLook.season, i)
    if (bare === k.bare) return false
    k.bare = bare
    for (const m of [k.leafMaterial, k.depth])
      Object.assign(m, { map: bare ? twigs() : k.map, alphaTest: bare ? THIN : EDGE })
    k.leafMaterial.color.setRGB(...(bare ? TWIG : k.kind.tint))
    ;[k.leaf, k.farLeaf].forEach((g, j) => g.setIndex((bare ? k.winter : k.summer)[j]))
    return true
  })
}

// Half the leaves, each drawn bigger. From 30 m away nobody can tell.
function thinner(g, points) {
  const keep = [],
    n = g.attributes.position.count,
    out = new THREE.BufferGeometry()
  for (let i = 0; i < n; i += points * 2) for (let k = 0; k < points; k++) keep.push(i + k)
  for (const [name, a] of Object.entries(g.attributes)) {
    const to = new THREE.BufferAttribute(new Float32Array(keep.length * a.itemSize), a.itemSize)
    keep.forEach((from, i) => {
      for (let c = 0; c < a.itemSize; c++) to.setComponent(i, c, from < n ? a.getComponent(from, c) : 0)
    })
    out.setAttribute(name, to)
  }
  const p = out.attributes.position,
    mid = new THREE.Vector3(),
    v = new THREE.Vector3()
  for (let i = 0; i < p.count; i += points) {
    mid.set(0, 0, 0)
    for (let k = 0; k < points; k++) mid.add(v.fromBufferAttribute(p, i + k))
    mid.divideScalar(points)
    for (let k = 0; k < points; k++) {
      v.fromBufferAttribute(p, i + k)
        .sub(mid)
        .multiplyScalar(1.36)
        .add(mid)
      p.setXYZ(i + k, v.x, v.y, v.z)
    }
  }
  const index = []
  for (let i = 0; i < p.count; i += 4) index.push(i, i + 1, i + 2, i, i + 2, i + 3)
  return out.setIndex(index)
}
// The same branches with every second ring of points left out.
function straighter(g, branches) {
  const index = []
  for (const { first, rings, sides } of branches) {
    const row = sides + 1
    for (let r = 0; r < rings; r += 2) {
      const a = first + r * row,
        b = first + Math.min(rings, r + 2) * row
      for (let s = 0; s < sides; s++) index.push(a + s, b + s, a + s + 1, a + s + 1, b + s, b + s + 1)
    }
  }
  const out = new THREE.BufferGeometry()
  Object.assign(out.attributes, g.attributes)
  return out.setIndex(index)
}

// Room for a flat picture of each kind, side by side.
const SIDE = 1024
const album = (renderer, kinds) =>
  blank(renderer, SIDE * kinds.length, SIDE, { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 })
// Take the pictures of these kinds, over the ones that were there.
function photograph(renderer, all, kinds, some) {
  const target = new THREE.WebGLRenderTarget(SIDE, SIDE, { colorSpace: THREE.SRGBColorSpace })
  const tone = renderer.toneMapping,
    old = renderer.getClearColor(new THREE.Color()),
    oldAlpha = renderer.getClearAlpha(),
    auto = renderer.autoClear
  renderer.toneMapping = THREE.NoToneMapping
  renderer.setClearColor(new THREE.Color().setRGB(0.05, 0.07, 0.025), 0)
  renderer.autoClear = true
  some.forEach((k, i) => {
    const scene = new THREE.Scene(),
      { map, alphaTest, color } = k.leafMaterial,
      shot = new THREE.MeshBasicMaterial({ map, alphaTest, color, side: THREE.DoubleSide })
    shot.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float shade; varying float vShade;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = shade;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vShade;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vShade;')
    }
    const wood = new THREE.MeshBasicMaterial({ map: k.barkMap, color: BARK })
    // Bare, it is the simpler shape, which is what the picture takes over from.
    scene.add(new THREE.Mesh(k.bare ? k.farLeaf : k.leaf, shot), new THREE.Mesh(k.bark, wood))
    const w = Math.max(0.5, k.width),
      camera = new THREE.OrthographicCamera(-w, w, 1.01, 0, -5, 5)
    k.half = w
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    // The smaller versions are made once, after the last one.
    all.mipmapsAutoUpdate = i === some.length - 1
    renderer.copyTextureToTexture(target.texture, all, null, new THREE.Vector2(kinds.indexOf(k) * SIDE, 0))
    shot.dispose()
    wood.dispose()
  })
  renderer.setRenderTarget(null)
  renderer.setClearColor(old, oldAlpha)
  renderer.toneMapping = tone
  renderer.autoClear = auto
  target.dispose()
}

export async function plantTrees({ scene, herds, renderer, uniforms, world, campus, land, phone, detail, progress }) {
  const kinds = []
  for (const k of KINDS) {
    kinds.push(await grow(k, uniforms, phone))
    progress((kinds.length / KINDS.length) * 0.7)
    await breathe()
  }
  // seasons.js comes later and says for sure, but the far shadows are drawn before that.
  treeLook.season = pick(peek().season ?? store.get(KEY, START), new Date().getMonth()).name
  dress(kinds)
  const picture = album(renderer, kinds)
  photograph(renderer, picture, kinds, kinds)
  treeRow.value = picture
  await breathe()

  let all = (land.trees ?? world.trees).map(([x, z, h, kind], i) => ({
    x,
    z,
    kind,
    h: h || KINDS[kind].height * (0.7 + 0.6 * rand(i + 3)),
    i,
  }))
  if (!land.trees) all.push(...forest(campus, world, all.length, phone))
  else if (phone) all = all.filter((t, i) => i < world.trees.length || i % 2)
  for (const t of all) t.y = land.at(t.x, t.z) - 0.08

  await breathe()
  const cards = plantCards({ scene, all, kinds, picture, uniforms })
  progress(0.85)
  await breathe()
  const close = plantClose({ herds, all, kinds, detail })
  treeLook.repaint = () => {
    const changed = dress(kinds)
    if (changed.length) photograph(renderer, picture, kinds, changed)
    cards.paint()
    close.repaint()
  }
  return {
    count: all.length,
    far: cards.meshes,
    leaf: kinds[1].map,
    // How many full trees there are around you, and how full. See graphics-logic.js
    detail: close.detail,
    // Swap pictures for full trees as you walk. True if anything changed.
    follow(x, z) {
      const swap = close.follow(x, z)
      if (!swap) return false
      for (const t of swap.gone) cards.show(t, true)
      for (const t of swap.come) cards.show(t, false)
      return true
    },
  }
}

const tint = new THREE.Color(),
  rgb = [0, 0, 0]
// Mostly green in summer, with the odd tree turning early. The other seasons are in tintOf, in seasons-logic.js
const paint = t => tint.fromArray(tintOf(treeLook.season, t.kind, seedOf(t.i), rand(t.i * 3 + 5), rgb))
function squares(all, size) {
  const cells = new Map()
  for (const t of all) {
    const k = `${Math.floor(t.x / size)},${Math.floor(t.z / size)}`
    addTo(cells, k, t)
  }
  return cells
}

// Every tree as a flat picture that turns to face you, in big squares so the ones behind you are not drawn.
function plantCards({ scene, all, kinds, picture, uniforms }) {
  const FACE = facing => `
    vec3 transformed = position;
    vec3 c0 = instanceMatrix[3].xyz, sc = vec3(instanceMatrix[0][0], instanceMatrix[1][1], instanceMatrix[2][2]);
    vec3 look = ${facing}; vec3 right = normalize(vec3(look.z, 0., -look.x) + vec3(1e-4, 0., 0.));
    transformed = vec3(right.x * position.x, position.y, right.z * position.x * sc.x / max(sc.z, 1e-5));`
  // From far off bare branches are thinner than a point of the picture. They would be gone, or black from the nothing behind
  // them, so they count for more and get their own colour back.
  const bare = { value: 1 },
    BARE = `
      bool thin = uBare > 0. && floor(vSlot.x * ${kinds.length}.) != ${CONIFER}.;
      vec4 tree = texture2D(map, vSlot, thin ? -1.5 : 0.);
      if (thin) tree = vec4(tree.rgb / max(tree.a, .05), tree.a * uBare);
      diffuseColor *= tree;`,
    count = () => (bare.value = kinds.some(k => k.bare) ? 1.1 : 0)
  count()
  const slots = (s, facing, lit) => {
    Object.assign(s.uniforms, { uSun: uniforms.uSun, uBare: bare })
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
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uBare; varying vec2 vSlot;${lit ? 'varying vec3 vRound;' : ''}`,
      )
      // The shadow's own material has no colours, so it is left alone.
      .replace('#include <map_fragment>', `${BARE}${lit ? DYE : ''}`)
      .replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize((viewMatrix * vec4(vRound, 0.)).xyz); vec3 nonPerturbedNormal = normal; float faceDirection = 1.;',
      )
  }
  const look = { map: picture, alphaTest: 0.4, side: THREE.DoubleSide },
    material = new THREE.MeshStandardMaterial({ ...look, roughness: 0.85 }),
    depth = new THREE.MeshDepthMaterial({ ...look, depthPacking: THREE.RGBADepthPacking })
  material.onBeforeCompile = s => {
    slots(s, 'cameraPosition - c0', true)
    s.fragmentShader = s.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      `#include <lights_physical_fragment>\n${MATTE}`,
    )
  }
  depth.onBeforeCompile = s => slots(s, 'uSun', false)

  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0),
    m = new THREE.Matrix4(),
    place = (t, shown) => {
      const wide = t.h * kinds[t.kind].half * 2
      t.card.setMatrixAt(t.slot, shown ? m.makeScale(wide, t.h, wide).setPosition(t.x, t.y, t.z) : m.makeScale(0, 0, 0))
    }
  const meshes = [...squares(all, 200).values()].map(list => {
    const g = quad.clone(),
      mesh = new THREE.InstancedMesh(g, material, list.length),
      box = new THREE.Box3(),
      v = new THREE.Vector3()
    g.setAttribute(
      'slot',
      new THREE.InstancedBufferAttribute(
        Float32Array.from(list, t => t.kind),
        1,
      ),
    )
    list.forEach((t, i) => {
      Object.assign(t, { card: mesh, slot: i })
      place(t, true)
      mesh.setColorAt(i, paint(t))
      const r = t.h * kinds[t.kind].half
      box.expandByPoint(v.set(t.x - r, t.y, t.z - r)).expandByPoint(v.set(t.x + r, t.y + t.h, t.z + r))
    })
    mesh.boundingSphere = box.getBoundingSphere(new THREE.Sphere())
    Object.assign(mesh, { castShadow: true, customDepthMaterial: depth, renderOrder: ORDER.trees })
    scene.add(still(mesh))
    return mesh
  })
  return {
    meshes,
    // Every tree again, after the season changed.
    paint() {
      count()
      for (const t of all) t.card.setColorAt(t.slot, paint(t))
      for (const mesh of meshes) mesh.instanceColor.needsUpdate = true
    },
    show(t, shown) {
      place(t, shown)
      t.card.instanceMatrix.addUpdateRange(t.slot * 16, 16)
      t.card.instanceMatrix.needsUpdate = true
    },
  }
}

// The full trees around you.
function plantClose({ herds, all, kinds, detail }) {
  const { room: most, reach: furthest } = LEVELS.high.trees,
    cells = squares(all, furthest),
    herd = kinds.map(k => {
      const level = (bark, leaf, until) => ({
        until,
        parts: [
          { geometry: bark, material: k.barkMaterial, plain: true },
          { geometry: leaf, material: k.leafMaterial, depth: k.depth },
        ],
      })
      return herds.add({
        room: most,
        extras: { instanceColor: 3 },
        levels: [level(k.bark, k.leaf, detail.full), level(k.farBark, k.farLeaf)],
      })
    })
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    at = new THREE.Vector3(),
    size = new THREE.Vector3()
  let shown = new Set(),
    last = null,
    stale = false,
    { room, reach } = detail
  treeLook.detail = detail
  return {
    // The next follow() colours the full trees again, wherever you stand.
    repaint() {
      // Every level draws with its own copy of the shape, so the leaves are changed there too.
      herd.forEach((h, i) => {
        const { leaf, farLeaf } = kinds[i]
        for (const levels of [h.see, h.cast])
          levels.forEach((l, j) => l.meshes[1].geometry.setIndex([leaf, farLeaf][j].index))
      })
      last = null
      stale = true
    },
    detail(d) {
      treeLook.detail = d
      ;({ room, reach } = d)
      for (const h of herd) h.until[0] = d.full ** 2
      last = null
    },
    follow(x, z) {
      if (last && Math.hypot(x - last[0], z - last[1]) < 5) return null
      last = [x, z]
      const near = [],
        i = Math.floor(x / furthest),
        j = Math.floor(z / furthest)
      for (let a = i - 1; a <= i + 1; a++)
        for (let b = j - 1; b <= j + 1; b++)
          for (const t of cells.get(`${a},${b}`) ?? []) {
            const d = Math.hypot(t.x - x, t.z - z)
            if (d < reach) near.push([d, t])
          }
      near.sort((a, b) => a[0] - b[0])
      const next = new Set(),
        used = kinds.map(() => 0)
      for (const [, t] of near) {
        if (used[t.kind] >= room) continue
        const n = used[t.kind]++,
          h = herd[t.kind]
        m.compose(at.set(t.x, t.y, t.z), q.setFromAxisAngle(up, rand(t.i) * 6.28), size.setScalar(t.h))
        h.set(n, m, t.x, t.y + t.h / 2, t.z, t.h * Math.hypot(0.52, kinds[t.kind].width))
        paint(t).toArray(h.data.instanceColor.from, n * 3)
        next.add(t)
      }
      const come = [...next].filter(t => !shown.has(t)),
        gone = [...shown].filter(t => !next.has(t))
      if (!come.length && !gone.length && !stale) return null
      stale = false
      herd.forEach((h, k) => h.changed(used[k]))
      shown = next
      return { come, gone }
    },
  }
}

// Pacific Spirit Park wraps campus. The survey stops at its edge, so fill it in.
function forest(campus, world, from, phone) {
  const shapes = campus.forest.features
  if (!shapes.length) return []
  const project = projector(world),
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
        ring.forEach((corner, i) => {
          const [x, z] = project(...corner)
          ctx[i ? 'lineTo' : 'moveTo']((x + half) / cell, (z + half) / cell)
        })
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
