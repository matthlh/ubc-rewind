// People too far off to need a full body. All of them are one draw call: a simple figure whose legs and arms swing in the
// vertex shader. The same figures cast everyone's shadows, near people included, so shadows cost one more draw and no more.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { farLight } from './sunlight.js'

export const ROWS = 64
const TINTS = 8,
  JACKET = 0,
  SKIN = 1,
  HAIR = 2,
  TROUSERS = 3,
  SHOE = 4,
  BAG = 5,
  SLEEVE = 6,
  SHIN = 7

function figure() {
  const parts = []
  const add = (g, bone, tint, x = 0, y = 0, z = 0) => {
    g = g.index ? g.toNonIndexed() : g
    g.translate(x, y, z)
    g.deleteAttribute('uv')
    const n = g.attributes.position.count,
      a = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) {
      a[i * 2] = bone
      a[i * 2 + 1] = tint
    }
    g.setAttribute('aPart', new THREE.BufferAttribute(a, 2))
    parts.push(g)
  }
  const torso = [
    [0.001, 0.9],
    [0.16, 0.93],
    [0.16, 1.08],
    [0.178, 1.25],
    [0.195, 1.38],
    [0.17, 1.46],
    [0.062, 1.53],
  ].map(p => new THREE.Vector2(...p))
  add(new THREE.LatheGeometry(torso, 9).scale(1.12, 1, 0.72), 0, JACKET)
  add(new THREE.CylinderGeometry(0.155, 0.15, 0.2, 8).scale(1, 1, 0.72), 0, TROUSERS, 0, 0.87)
  add(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 6), 0, SKIN, 0, 1.55)
  add(new THREE.SphereGeometry(0.115, 9, 7).scale(0.92, 1.16, 1), 0, SKIN, 0, 1.68)
  add(
    new THREE.SphereGeometry(0.128, 9, 5, 0, 6.2832, 0, 1.75).scale(0.95, 1.1, 1.05).rotateX(0.35),
    0,
    HAIR,
    0,
    1.7,
    0.012,
  )
  add(new THREE.BoxGeometry(0.28, 0.4, 0.14), 0, BAG, 0, 1.24, 0.19)
  for (const [k, x] of [
    [0, -1],
    [1, 1],
  ]) {
    add(new THREE.CylinderGeometry(0.058, 0.05, 0.34, 6), 1 + k * 2, JACKET, 0.215 * x, 1.27)
    add(new THREE.CylinderGeometry(0.047, 0.038, 0.28, 6), 2 + k * 2, SLEEVE, 0.215 * x, 0.98)
    add(new THREE.SphereGeometry(0.045, 6, 4), 2 + k * 2, SKIN, 0.215 * x, 0.78)
    add(new THREE.CylinderGeometry(0.082, 0.068, 0.44, 7), 5 + k * 2, TROUSERS, 0.085 * x, 0.66)
    add(new THREE.CylinderGeometry(0.066, 0.052, 0.4, 7), 6 + k * 2, SHIN, 0.085 * x, 0.25)
    add(new THREE.BoxGeometry(0.1, 0.08, 0.26), 6 + k * 2, SHOE, 0.085 * x, 0.04, -0.05)
  }
  return mergeGeometries(parts)
}

const POSE = `
  attribute vec2 aPart; attribute vec4 aAt; attribute vec4 aGo; attribute vec2 aMore;
  uniform float uTime;
  vec3 swing(vec3 p, float y, float a){ float c = cos(a), s = sin(a); p.y -= y; return vec3(p.x, p.y * c - p.z * s + y, p.y * s + p.z * c); }
  vec3 spin(vec3 n, float a){ float c = cos(a), s = sin(a); return vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c); }
  // aAt: place and heading. aGo: where in the step, how big a step, height, what they are doing (1 sit, 2 talk, 3 phone).
  void person(inout vec3 p, inout vec3 n){
    float b = aPart.x, a = aGo.y, s = sin(aGo.x), act = aGo.w, bend = 0., hinge = 0., root = 0., hip = 0.;
    if (b > .5) {
      bool leg = b > 4.5; float i = leg ? b - 5. : b - 1., k = i < 1.5 ? 1. : -1.; bool lower = mod(i, 2.) > .5;
      if (leg) { hip = .87; hinge = .45; root = s * a * k; bend = -max(0., -cos(aGo.x) * k) * a * 1.5; if (act > .5 && act < 1.5) { root = 1.48; bend = -1.42; } }
      else {
        hip = 1.43; hinge = 1.11; root = -s * a * .8 * k; bend = .15 + a * .7;
        if (act > .5 && act < 1.5) { root = .5; bend = .75; }
        else if (act > 1.5 && act < 2.5) { float w = uTime * 2.6 + aGo.x * 7. + k; root = .28 + .2 * sin(w); bend = 1.05 + .5 * sin(w * 1.3 + 1.); }
        else if (act > 2.5 && k < 0.) { root = .55; bend = 1.65; }
      }
      if (lower) { p = swing(p, hinge, bend); n = spin(n, bend); }
      p = swing(p, hip, root); n = spin(n, root);
    }
    if (aPart.y > 4.5 && aPart.y < 5.5) p = mix(vec3(0., 1.2, 0.), p, fract(aMore.x) < .25 ? 1. : 0.);
    if (act > .5 && act < 1.5) p.y -= .4;
    p.y += abs(cos(aGo.x)) * a * .05;
    p *= aGo.z;
    float c = cos(aAt.w), e = sin(aAt.w);
    p = vec3(p.x * c + p.z * e, p.y, p.z * c - p.x * e) + aAt.xyz; n = vec3(n.x * c + n.z * e, n.y, n.z * c - n.x * e);
  }`

export class Far {
  constructor({ scene, uniforms, most, shadows }) {
    this.most = most
    const g = (this.geometry = new THREE.InstancedBufferGeometry()),
      base = figure()
    for (const k of ['position', 'normal', 'aPart']) g.setAttribute(k, base.attributes[k])
    this.triangles = base.attributes.position.count / 3
    const attr = n => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(most * n), n)
      a.setUsage(THREE.DynamicDrawUsage)
      return a
    }
    g.setAttribute('aAt', (this.at = attr(4)))
    g.setAttribute('aGo', (this.go = attr(4)))
    g.setAttribute('aMore', (this.more = attr(2)))
    g.instanceCount = 0
    this.colours = new Float32Array(ROWS * TINTS * 4).fill(0.3)
    this.map = new THREE.DataTexture(this.colours, TINTS, ROWS, THREE.RGBAFormat, THREE.FloatType)
    this.map.needsUpdate = true
    const material = new THREE.MeshStandardMaterial({ roughness: 0.85 }),
      u = { uTime: uniforms.uTime, uLooks: { value: this.map } }
    material.onBeforeCompile = s => {
      Object.assign(s.uniforms, u)
      farLight(s, uniforms, 'vW', 'vec3(0., 1., 0.)')
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\n${POSE}\nuniform highp sampler2D uLooks; varying vec3 vTint; varying float vFade; varying vec3 vW;`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          'vec3 objectNormal = normal, placed = position; person(placed, objectNormal); vTint = texelFetch(uLooks, ivec2(int(aPart.y + .5), int(aMore.x)), 0).rgb; vFade = aMore.y; vW = placed;',
        )
        .replace('#include <begin_vertex>', 'vec3 transformed = placed;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying float vFade; varying vec3 vW;')
        .replace(
          '#include <color_fragment>',
          'if (vFade < .99 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) > vFade) discard;\ndiffuseColor.rgb = vTint;',
        )
    }
    const mesh = (this.mesh = new THREE.Mesh(g, material))
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.castShadow = shadows
    const depth = (mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }))
    // Drawn a touch thin, so nobody's shadow falls on their own front.
    depth.onBeforeCompile = s => {
      Object.assign(s.uniforms, u)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${POSE}`)
        .replace(
          '#include <begin_vertex>',
          'vec3 transformed = position - normal * .014, turned = normal; person(transformed, turned);',
        )
    }
    // The first `far` figures are seen. The rest stand in for full bodies, and only their shadows show.
    this.far = this.all = 0
    mesh.onBeforeShadow = () => {
      g.instanceCount = this.all
    }
    mesh.onAfterShadow = () => {
      g.instanceCount = this.far
    }
    scene.add(mesh)

    // A soft dark patch where feet meet the ground.
    const f = (this.feet = new THREE.InstancedBufferGeometry())
    f.setAttribute('position', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).attributes.position)
    f.setIndex([0, 2, 1, 2, 3, 1])
    f.setAttribute('aAt', this.at)
    f.setAttribute('aMore', this.more)
    f.setAttribute('aTilt', (this.tilt = attr(2)))
    f.instanceCount = 0
    const patch = (this.patch = new THREE.Mesh(
      f,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -6,
        vertexShader:
          'attribute vec4 aAt; attribute vec2 aMore; attribute vec2 aTilt; varying vec2 q; varying float k; void main(){ q = position.xz * 2.; k = aMore.y; vec3 p = position * vec3(.92, 1., .92); p.y = dot(p.xz, aTilt) + .025; gl_Position = projectionMatrix * viewMatrix * vec4(p + aAt.xyz, 1.); }',
        fragmentShader: `varying vec2 q; varying float k; void main(){ float d = 1. - min(1., length(q)); gl_FragColor = vec4(.03, .035, .04, d * d * ${shadows ? '.5' : '.75'} * k); }`,
      }),
    ))
    patch.frustumCulled = false
    patch.renderOrder = -3
    scene.add(patch)
  }
  set(i, p, y, row, fade, act) {
    const a = this.at.array,
      g = this.go.array,
      m = this.more.array,
      t = this.tilt.array,
      k = i * 4
    a[k] = p.x
    a[k + 1] = y
    a[k + 2] = p.z
    a[k + 3] = p.yaw
    g[k] = p.phase % 6.2831853
    g[k + 1] = Math.min(0.75, p.speed * 0.24)
    g[k + 2] = p.tall * this.tall[row]
    g[k + 3] = act
    m[i * 2] = row + (this.bags[row] ? 0.1 : 0.6)
    m[i * 2 + 1] = fade
    t[i * 2] = p.gx
    t[i * 2 + 1] = p.gz
  }
  bags = new Uint8Array(ROWS) // who carries one
  tall = new Float32Array(ROWS).fill(1)
  done(far, all) {
    this.far = far
    this.all = all
    this.geometry.instanceCount = far
    this.feet.instanceCount = all
    this.mesh.visible = this.patch.visible = all > 0
    for (const a of [this.at, this.go, this.more, this.tilt]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, all * a.itemSize)
      a.needsUpdate = true
    }
  }
  // Read the colours off a full body, so the same person is recognisable from any distance, whatever clothes people.js gives them.
  dress(row, body) {
    const spots = [
      [0, 0.17, 1.08, 1.4, -1, -0.05],
      [0, 0.09, 1.6, 1.72, -1, -0.07],
      [0, 0.12, 1.79, 2, -1, 1],
      [0.03, 0.16, 0.5, 0.78, -1, 1],
      [0.03, 0.2, 0, 0.06, -1, 1],
      [0, 0.13, 1.1, 1.4, 0.19, 1],
      [0.17, 0.4, 0.88, 1.06, -1, 1],
      [0.03, 0.17, 0.14, 0.36, -1, 1],
    ]
    const votes = spots.map(() => new Map()),
      v = new THREE.Vector3(),
      into = new THREE.Matrix4()
    body.updateWorldMatrix(true, true)
    into.copy(body.matrixWorld).invert()
    body.traverse(m => {
      const pos = m.isMesh && m.visible && m.geometry.attributes.position
      if (!pos) return
      // Bodies from limbs-shape.js keep their colours after the bones, and each corner says which one it wears.
      const { tint } = m.geometry.attributes,
        kept = tint && m.skeleton?.boneMatrices,
        base = kept && m.skeleton.bones.length * 16
      const colour = m.geometry.attributes.color,
        list = [m.material].flat(),
        step = Math.max(1, Math.floor(pos.count / 500))
      for (let i = 0; i < pos.count; i += step) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).applyMatrix4(into)
        const x = Math.abs(v.x),
          c = list[0].color
        for (let s = 0; s < spots.length; s++) {
          const [x0, x1, y0, y1, z0, z1] = spots[s]
          if (x < x0 || x > x1 || v.y < y0 || v.y > y1 || v.z < z0 || v.z > z1) continue
          const rgb = kept
              ? [0, 1, 2].map(k => kept[base + Math.round(tint.getX(i)) * 4 + k] * tint.getY(i))
              : [0, 1, 2].map(
                  k =>
                    (c ? (c.getComponent?.(k) ?? [c.r, c.g, c.b][k]) : 1) *
                    (colour && list[0].vertexColors ? colour.getComponent(i, k) : 1),
                ),
            key = rgb.map(n => n.toFixed(2)).join()
          const e = votes[s].get(key) ?? { n: 0, rgb }
          e.n++
          votes[s].set(key, e)
        }
      }
    })
    const best = votes.map(m => [...m.values()].sort((a, b) => b.n - a.n)[0]?.rgb)
    const or = [
      [0.06, 0.1, 0.2],
      [0.55, 0.35, 0.22],
      best[1] ?? [0.05, 0.04, 0.03],
      [0.05, 0.06, 0.08],
      [0.6, 0.58, 0.54],
      best[0],
      best[0],
      best[3],
    ]
    this.bags[row] = best[5] ? 1 : 0
    this.tall[row] = body.userData.bones?.all?.scale.y ?? 1
    for (let s = 0; s < TINTS; s++) this.colours.set(best[s] ?? or[s] ?? [0.1, 0.1, 0.12], (row * TINTS + s) * 4)
    this.map.needsUpdate = true
  }
}
