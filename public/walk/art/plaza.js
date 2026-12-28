// University Boulevard's two water features: the Martha Piper Fountain, and the stormwater terraces that step down the hill
// east of it. Where everything goes is in plaza-logic.js.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { MATTE } from '../ground/grass.js'
import { still } from '../engine/herd.js'
import { box, rand, TAU } from './landmarks-kit.js'
import { worn } from './landmarks.js'
import { letter, line } from './letters.js'
import * as P from './plaza-logic.js'

const NOISE = `float hh(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float nn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + 1.), f.x), f.y); }`

export default function make(game) {
  if (game.id !== 'ubcv') return {}
  const { scene, land, walls, uniforms, phone, herds } = game
  const heaps = { stone: [], steel: [], timber: [] }
  // g is on the plan: x is right, z is down.
  const add = (look, g, colour) => {
    const p = g.index ? g.toNonIndexed() : g
    p.deleteAttribute('uv')
    const c = new Float32Array(p.attributes.position.count * 3)
    for (let i = 0; i < c.length; i += 3) c.set(colour, i)
    p.setAttribute('color', new THREE.BufferAttribute(c, 3))
    p.rotateY(P.TURN).translate(P.MIDDLE.x, 0, P.MIDDLE.z)
    heaps[look].push(p)
  }
  // Dark water. shallow is how much of the floor shows, and foam an optional picture of where it is white.
  const water = ({ foam = null, calm = 1 } = {}) => {
    const m = new THREE.MeshStandardMaterial({ color: 0x0d1517, roughness: 0.12, metalness: 0, envMapIntensity: 0.42 })
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uTime: uniforms.uTime, tFoam: { value: foam } })
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (modelMatrix * vec4(position, 1.)).xyz;')
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vP; uniform float uTime; uniform sampler2D tFoam;\n${NOISE}
          float ripple(vec2 p){ return nn(p * 2.1 + uTime * .7) + .6 * nn(p * 4.7 - uTime * 1.1) + .3 * nn(p * 11. + uTime * 1.9); }`,
        )
        .replace(
          '#include <color_fragment>',
          foam
            ? `#include <color_fragment>
          vec2 fp = (vP.xz - vec2(${P.MIDDLE.x}, ${P.MIDDLE.z})) / ${(P.POOL * 2).toFixed(2)} + .5;
          float white = texture2D(tFoam, vec2(fp.x, 1. - fp.y)).r; white = smoothstep(.25, .75, white * (.55 + .9 * nn(vP.xz * 7. + vec2(uTime * 1.3, -uTime))));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .77, .78), white);`
            : `#include <color_fragment>\nfloat white = 0.; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .07, .045), .55 * nn(vP.xz * .9));`,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .8, white);')
        // Trees and buildings are all around it, and the reflection here is only sky, so hold it back at low angles.
        .replace(
          '#include <lights_physical_fragment>',
          '#include <lights_physical_fragment>\nmaterial.specularF90 = .32;',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `{ float k = ${(0.075 * calm).toFixed(3)} / (1. + length(vP - cameraPosition) * .05); vec2 e = vec2(.04, 0.); float a = ripple(vP.xz);
          normal = normalize((viewMatrix * vec4(normalize(vec3((a - ripple(vP.xz + e.xy)) * k, e.x, (a - ripple(vP.xz + e.yx)) * k)), 0.)).xyz); }`,
        )
    }
    return m
  }
  const lay = (g, material) => {
    const mesh = new THREE.Mesh(g, material)
    mesh.receiveShadow = true
    scene.add(still(mesh))
    return mesh
  }
  fountain()
  terraces()
  const looks = {
    stone: worn(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 })),
    steel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.75 }),
    timber: worn(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })),
  }
  for (const k in heaps) {
    const mesh = lay(mergeGeometries(heaps[k]), looks[k])
    mesh.castShadow = true
    mesh.name = `plaza ${k}`
  }
  return {}

  function fountain() {
    const y = land.at(P.MIDDLE.x, P.MIDDLE.z),
      full = Math.PI * 2
    // A solid curve: a rectangle, r0 to r1 and low to high, swept from one angle to another.
    const curve = (r0, r1, low, high, from, to, n = 48) => {
      const shape = [
          [r0, low],
          [r1, low],
          [r1, high],
          [r0, high],
        ],
        at = [],
        point = ([r, h], a) => [Math.sin(a) * r, y + h, -Math.cos(a) * r]
      const quad = (a, b, c, d) => at.push(...a, ...b, ...c, ...a, ...c, ...d)
      for (let i = 0; i < n; i++) {
        const a = from + ((to - from) * i) / n,
          b = from + ((to - from) * (i + 1)) / n
        for (let k = 0; k < 4; k++) {
          const p = shape[k],
            q = shape[(k + 1) % 4]
          quad(point(p, a), point(q, a), point(q, b), point(p, b))
        }
      }
      for (const [a, flip] of [
        [from, true],
        [to, false],
      ]) {
        const f = shape.map(p => point(p, a))
        if (flip) f.reverse()
        quad(...f)
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
      g.computeVertexNormals()
      return g
    }
    const [open, shut] = P.GAP,
      pale = [0.4, 0.39, 0.36],
      wet = [0.13, 0.13, 0.125]
    // The seat: a concrete wall set back under a wooden top, with a concrete edge by the water.
    add('stone', curve(P.POOL, P.RIM - 0.12, -0.5, P.SEAT - 0.06, shut, open + full, 150), pale)
    add('stone', curve(P.POOL, P.POOL + 0.42, P.SEAT - 0.06, P.SEAT, shut, open + full, 150), pale)
    add('stone', curve(P.POOL, P.LIP, -0.5, P.WATER + 0.004, open, shut, 60), wet)
    add('stone', curve(P.LIP, P.LIP + 0.75, -0.3, 0.02, open, shut, 60), [0.24, 0.235, 0.22])
    const slats = (r0, r1, high, from, to) => {
      const n = Math.round(((to - from) * r1) / 0.145),
        wide = ((to - from) * r1) / n - 0.018
      for (let i = 0; i < n; i++) {
        const a = from + ((to - from) * (i + 0.5)) / n,
          shade = 0.8 + rand(i * 1.7 + from) * 0.45
        add(
          'timber',
          box(wide * 0.95, 0.045, r1 - r0, 0, y + high - 0.045, -(r0 + r1) / 2).rotateY(-a),
          [0.27, 0.19, 0.14].map(v => v * shade),
        )
      }
    }
    slats(P.POOL + 0.44, P.RIM, P.SEAT, shut, open + full)
    const b = P.BENCH
    add('stone', curve(b.near, b.far, -0.3, b.high, b.from, b.mid, 16), pale)
    add('stone', curve(b.near + 0.1, b.far - 0.1, -0.3, b.high - 0.05, b.mid, b.to, 16), pale)
    slats(b.near, b.far, b.high, b.mid, b.to)

    // The ring: a round channel sunk into the pool.
    const ring = P.RING,
      hole = (r, h, colour) =>
        add(
          'stone',
          new THREE.CylinderGeometry(r, r, 0.4, 64, 1, true).translate(ring.right, y + P.WATER + h - 0.2, ring.down),
          colour,
        )
    const lip = (r0, r1) =>
      add(
        'stone',
        new THREE.RingGeometry(r0, r1, 64).rotateX(-Math.PI / 2).translate(ring.right, y + P.WATER + 0.012, ring.down),
        [0.3, 0.3, 0.285],
      )
    hole(ring.r - ring.wide, 0.012, [0.24, 0.24, 0.23])
    // Seen from the inside.
    const far = new THREE.CylinderGeometry(ring.r, ring.r, 0.4, 64, 1, true)
    far.scale(-1, 1, 1)
    add('stone', far.translate(ring.right, y + P.WATER - 0.188, ring.down), [0.2, 0.2, 0.19])
    lip(ring.r - 0.03, ring.r + 0.09)
    lip(ring.r - ring.wide - 0.09, ring.r - ring.wide + 0.01)
    add(
      'stone',
      new THREE.CircleGeometry(ring.r, 48).rotateX(-Math.PI / 2).translate(ring.right, y + P.WATER - 0.33, ring.down),
      [0.02, 0.022, 0.023],
    )

    // The name, in steel letters on short legs, standing in the water and read from outside.
    const { list } = line(P.NAME.text)
    for (const { c, at } of list) {
      // Read from outside, the line runs the other way around the circle.
      const a = P.NAME.middle - (at * P.NAME.high) / P.NAME.r,
        put = g => g.rotateY(Math.PI - a).translate(Math.sin(a) * P.NAME.r, y + P.WATER, -Math.cos(a) * P.NAME.r)
      add('steel', put(letter(c, P.NAME.high, 0.07).translate(0, 0.07, 0)), [0.36, 0.38, 0.39])
      add('steel', put(box(0.05, 0.12, 0.05, 0, -0.02, 0)), [0.16, 0.17, 0.17])
    }
    // Cut into the outside of the wall, on the south side.
    for (const { c, at } of line('MARTHA PIPER PLAZA').list) {
      const high = 0.13,
        r = P.RIM - 0.12,
        a = Math.PI - (at * high * 1.25) / r
      add(
        'stone',
        letter(c, high, 0.012)
          .rotateY(Math.PI - a)
          .translate(Math.sin(a) * r, y + 0.24, -Math.cos(a) * r),
        [0.05, 0.05, 0.05],
      )
    }

    // Foam where the jets land, painted once.
    const size = 512,
      canvas = Object.assign(document.createElement('canvas'), { width: size, height: size }),
      g = canvas.getContext('2d')
    g.fillStyle = '#000'
    g.fillRect(0, 0, size, size)
    g.globalCompositeOperation = 'lighter'
    const k = size / (P.POOL * 2),
      jets = P.JETS.map(j => ({ ...j, at: P.out(j.right, j.down) }))
    for (const j of jets) {
      const px = (j.at[0] - P.MIDDLE.x) * k + size / 2,
        pz = (j.at[1] - P.MIDDLE.z) * k + size / 2,
        r = (0.55 + j.high * 0.25) * k,
        glow = g.createRadialGradient(px, pz, 0, px, pz, r)
      glow.addColorStop(0, '#fff')
      glow.addColorStop(0.35, '#999')
      glow.addColorStop(1, '#000')
      g.fillStyle = glow
      g.fillRect(px - r, pz - r, r * 2, r * 2)
    }
    const flat = new THREE.Shape().absarc(0, 0, P.POOL + 0.02, 0, full)
    // ShapeGeometry is drawn standing up, so down on the plan is -y here.
    flat.holes.push(new THREE.Path().absarc(ring.right, -ring.down, ring.r, 0, full, true))
    const surface = mergeGeometries([
      new THREE.ShapeGeometry(flat, 64),
      new THREE.CircleGeometry(ring.r - ring.wide, 40).translate(ring.right, -ring.down, 0),
    ])
      .rotateX(-Math.PI / 2)
      .rotateY(P.TURN)
      .translate(P.MIDDLE.x, y + P.WATER, P.MIDDLE.z)
    lay(surface, water({ foam: new THREE.CanvasTexture(canvas) })).name = 'fountain'
    spray(jets, y + P.WATER)

    for (const [x, z, r, high] of P.rimPosts()) walls.block(x, z, r, land.at(x, z) + high)
    ;(game.perches ??= []).push((x, z) => {
      const high = P.rimAt(x, z)
      return high ? y + high : undefined
    })
  }

  // Thick white jets, boiling upwards, with loose drops around the top of each.
  function spray(jets, y) {
    const column = new THREE.LatheGeometry(
        [
          [0.2, -0.03],
          [0.16, 0.06],
          [0.14, 0.22],
          [0.13, 0.42],
          [0.12, 0.6],
          [0.1, 0.78],
          [0.065, 0.92],
          [0, 1],
        ].map(([r, h]) => new THREE.Vector2(r, h)),
        phone ? 7 : 12,
      ),
      material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 })
    material.onBeforeCompile = s => {
      s.uniforms.uTime = uniforms.uTime
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform float uTime; varying vec3 vJ; varying float vS;\n${NOISE}`,
        )
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = position; vS = instanceMatrix[3].x * 3.7 + instanceMatrix[3].z; float tall = instanceMatrix[1].y;
          vJ = vec3(atan(position.z, position.x), position.y * tall, position.y);
          float boil = nn(vec2(sin(vJ.x) * 1.6 + vS, vJ.y * 9. - uTime * 6.)) + .5 * nn(vec2(cos(vJ.x) * 3. - vS, vJ.y * 19. - uTime * 10.));
          transformed.xz *= .72 + boil * .38 * (.6 + vJ.z * .9); transformed.xz += (vec2(nn(vec2(vS, uTime * 1.6)), nn(vec2(uTime * 1.4, vS))) - .5) * .13 * vJ.z * vJ.z;
          transformed.y *= .86 + .2 * nn(vec2(uTime * 2.3, vS * 1.3));`,
        )
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform float uTime; varying vec3 vJ; varying float vS;\n${NOISE}`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          { float s = nn(vec2(sin(vJ.x) * 4. + vS, vJ.y * 9. - uTime * 8.)) * .6 + nn(vec2(cos(vJ.x) * 9. + vS, vJ.y * 22. - uTime * 13.)) * .4;
            if (s < .3 * smoothstep(.45, 1., vJ.z)) discard; diffuseColor.rgb = mix(vec3(.5, .56, .59), vec3(.95, .97, .98), smoothstep(.2, .6, s)); }`,
        )
    }
    const mesh = new THREE.InstancedMesh(column, material, jets.length),
      m = new THREE.Matrix4()
    jets.forEach((j, i) => {
      const wide = 0.95 + j.high * 0.22
      m.makeScale(wide, j.high * (0.92 + rand(i * 3.1) * 0.2), wide).setPosition(j.at[0], y, j.at[1])
      mesh.setMatrixAt(i, m)
    })
    mesh.computeBoundingSphere()
    mesh.receiveShadow = true
    mesh.name = 'jets'
    scene.add(still(mesh))

    const each = phone ? 8 : 26,
      at = [],
      more = []
    jets.forEach((j, i) => {
      for (let k = 0; k < each; k++) {
        const r = rand(i * 31 + k)
        at.push(j.at[0], y + j.high * 0.35, j.at[1])
        more.push(j.high * (0.4 + r * 0.45), rand(k * 3 + i), rand(k * 5 + 11 + i) * TAU)
      }
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
    g.setAttribute('more', new THREE.Float32BufferAttribute(more, 3))
    g.boundingSphere = mesh.boundingSphere.clone()
    const drops = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: uniforms.uTime },
        vertexShader:
          'attribute vec3 more; uniform float uTime; varying float a; void main(){ float up = sqrt(19.6 * more.x), life = up / 4.9 * 1.25, t = fract(uTime / life + more.y) * life; vec3 p = position; p.y += up * t - 4.9 * t * t; p.xz += vec2(sin(more.z), cos(more.z)) * t * (.25 + .4 * fract(more.y * 7.3)); vec4 v = modelViewMatrix * vec4(p, 1.); a = .8 * smoothstep(0., .1, t) * (1. - smoothstep(50., 90., -v.z)); gl_PointSize = clamp(22. / -v.z, 1., 6.); gl_Position = projectionMatrix * v; }',
        fragmentShader:
          'varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; gl_FragColor = vec4(.9, .94, .96, a * (1. - d * d)); }',
      }),
    )
    drops.name = 'spray'
    scene.add(drops)
  }

  function terraces() {
    const T = P.TERRACE,
      pale = [0.4, 0.39, 0.365],
      wide = T.bank - T.pools,
      level = P.levels((x, z) => land.at(x, z)),
      surfaces = []
    // A block on the plan between two heights.
    const block = (a, b, c, d, low, high, colour) =>
      add('stone', box(b - a, high - low, d - c, (a + b) / 2, low, (c + d) / 2), colour)
    let i = 0
    for (const run of P.RUNS)
      run.forEach(({ from, to }, n) => {
        const y = level[i++],
          mid = (from + to) / 2
        surfaces.push(
          new THREE.PlaneGeometry(to - from, wide)
            .rotateX(-Math.PI / 2)
            .translate(mid, y, (T.pools + T.bank) / 2)
            .rotateY(P.TURN)
            .translate(P.MIDDLE.x, 0, P.MIDDLE.z),
        )
        // The low wall that holds each pool back. The top one of a run closes it off uphill as well.
        const next = run[n + 1] ? level[i] : y - 0.5
        block(to - 0.16, to + 0.16, T.pools, T.bank + 0.5, next - 0.4, y + 0.07, [0.27, 0.265, 0.25])
        if (!n) block(from - 0.16, from + 0.16, T.pools, T.bank + 0.5, y - 0.4, y + 0.07, pale)
        block(from, to, T.bank - 0.05, T.bank + 0.4, y - 0.6, y + 0.06, [0.06, 0.05, 0.035])
        // Seats along the promenade, with a gap at every step.
        const [x, z] = P.out(mid, T.north - 0.5),
          top = Math.max(land.at(x, z) + 0.45, y + 0.2),
          seat = (T.north + T.pools) / 2,
          [sx, sz] = P.out(mid, seat)
        block(from + 0.2, to - 0.2, T.north, T.pools + 0.05, y - 0.6, top, pale)
        block(from - 0.2, from + 0.2, T.north + 0.25, T.pools + 0.05, y - 0.6, top - 0.2, [0.3, 0.295, 0.28])
        for (let k = -2; k <= 2; k++) {
          const [px, pz] = P.out(mid + k * 1.2, seat)
          walls.block(px, pz, 0.42, top)
        }
        const under = land.at(sx, sz)
        walls.tops.add({
          ...{ x: sx, z: sz, turn: P.TURN },
          ...{
            wide: (to - from) / 2 - 0.2,
            long: (T.pools - T.north) / 2,
            high: (a, b) => {
              const [tx, tz] = [sx + a * Math.cos(P.TURN) + b * Math.sin(P.TURN), sz - a * Math.sin(P.TURN) + b * Math.cos(P.TURN)] // prettier-ignore
              return top - (land.at(tx, tz) ?? under)
            },
          },
        })
        // A low kerb along the south side.
        const [kx, kz] = P.out(mid, T.south)
        block(from + 0.05, to - 0.05, T.south - 0.35, T.south, land.at(kx, kz) - 0.6, land.at(kx, kz) + 0.22, pale)
      })
    lay(mergeGeometries(surfaces), water({ calm: 0.22 })).name = 'terraces'
    grasses()
  }

  // Tall grasses in every planted basin, and reeds standing in the pools.
  function grasses() {
    const basins = (game.world.pools ?? []).filter(p => p[0] === 'planted').map(p => p[1]),
      gap = phone ? 1.05 : 0.6,
      list = []
    for (const ring of basins) {
      const xs = ring.filter((_, i) => !(i % 2)),
        zs = ring.filter((_, i) => i % 2)
      for (let x = Math.min(...xs); x < Math.max(...xs); x += gap)
        for (let z = Math.min(...zs); z < Math.max(...zs); z += gap) {
          const r = rand(x * 3.17 + z * 7.31),
            px = x + r * gap,
            pz = z + rand(r * 91) * gap
          if (!within(ring, px, pz)) continue
          const [, down] = P.plan(px, pz),
            wet = P.inPool(px, pz),
            step = P.STEPS.some(s => { const u = P.plan(px, pz)[0]; return u > s.from - 9 && u < s.to + 9 }) // prettier-ignore
          // Along the seats and the kerb there is only concrete. In the pools, reeds keep to patches at the edges.
          if (step && down > -8 && down < 8) {
            if (down < P.TERRACE.pools + 0.15 || down > P.TERRACE.south - 0.5) continue
            if (wet && (down > -2.6 || Math.sin(P.plan(px, pz)[0] * 0.9) < -0.1)) continue
            if (Math.hypot(px - 100, pz - 13.5) < 1) continue
          }
          list.push({ x: px, z: pz, r, wet })
        }
    }
    const clump = blades => {
      const at = [],
        tint = []
      for (let k = 0; k < blades; k++) {
        const a = rand(k + 3) * TAU,
          d = rand(k + 20) * 0.16,
          h = 0.7 + rand(k + 40) * 0.42,
          lean = 0.12 + rand(k + 60) * 0.4,
          w = 0.014 * Math.sqrt(26 / blades),
          [s, c] = [Math.sin(a), Math.cos(a)],
          p = (t, side) => [
            s * (d + lean * t * t) + c * side * w * (1 - t * 0.55),
            h * t * (1 - 0.16 * t * lean),
            c * (d + lean * t * t) - s * side * w * (1 - t * 0.55),
          ],
          rows = [0, 0.4, 0.75, 1]
        for (let i = 1; i < 4; i++) {
          const [u, v] = [rows[i - 1], rows[i]]
          for (const [t, side] of [
            [u, -1],
            [u, 1],
            [v, 1],
            [u, -1],
            [v, 1],
            [v, -1],
          ]) {
            // prettier-ignore
            at.push(...p(t, side))
            // Darker at the foot, with pale seed heads at the top.
            const l = 0.35 + t * 0.75 + (t === 1 ? 0.35 : 0)
            tint.push(l, l * (t === 1 ? 0.93 : 1), l * (t === 1 ? 0.85 : 1))
          }
        }
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
      g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3))
      g.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute(
          at.map((_, i) => (i % 3 === 1 ? 1 : 0)),
          3,
        ),
      )
      return g
    }
    const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85, vertexColors: true })
    material.onBeforeCompile = s => {
      s.uniforms.uTime = uniforms.uTime
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ntransformed.xz += position.y * position.y * .09 * vec2(sin(uTime * 1.5 + instanceMatrix[3].x * .5 + position.z), cos(uTime * 1.2 + instanceMatrix[3].z * .6));',
        )
      // Lit as if it faced up, or half of every clump would be black.
      s.fragmentShader = s.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); vec3 nonPerturbedNormal = normal; float faceDirection = 1.;',
      )
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>\n${MATTE}`,
      )
    }
    const herd = herds.add({
      room: list.length,
      extras: { instanceColor: 3 },
      levels: [
        { until: phone ? 14 : 32, parts: [{ geometry: clump(phone ? 14 : 26), material, cast: !phone }] },
        { until: phone ? 60 : 190, parts: [{ geometry: clump(phone ? 6 : 9), material, cast: false }] },
      ],
    })
    const m = new THREE.Matrix4(),
      STRAW = [0.2, 0.125, 0.05],
      GREEN = [0.085, 0.105, 0.03]
    list.forEach(({ x, z, r, wet }, i) => {
      const tall = wet ? 0.45 + r * 0.35 : 0.85 + r * 0.6,
        wide = wet ? 0.75 : 1 + r * 0.45,
        k = wet ? 0.25 : Math.min(1, Math.max(0, Math.sin(x * 0.21 + z * 0.13) * 0.5 + 0.55 + (r - 0.5) * 0.5)),
        y = land.at(x, z) - 0.04
      m.makeRotationY(r * 40)
        .scale(new THREE.Vector3(wide, tall, wide))
        .setPosition(x, y, z)
      herd.set(i, m, x, y + tall / 2, z, 1)
      herd.data.instanceColor.from.set(
        GREEN.map((v, j) => (v + (STRAW[j] - v) * k) * (0.8 + r * 0.4)),
        i * 3,
      )
    })
    herd.changed(list.length)
  }
}

function within(ring, x, z) {
  let hit = false
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2)
    if (ring[i + 1] > z !== ring[j + 1] > z && x < ((ring[j] - ring[i]) * (z - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) hit = !hit // prettier-ignore
  return hit
}
