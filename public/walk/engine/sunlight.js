// Sharp shadows are only worked out close to you. For everything further off, one picture of the whole
// campus is taken from where the sun is, once, and used from then on.
import * as THREE from 'three'
import { breathe } from './breathe.js'
import { SHADE, STILL } from './herd.js'

// A layer nothing but the lights is on.
const BLIND = 31
const HALF = 1500,
  AT = [150, 420]
export function farSun(small) {
  const size = small ? 2048 : 4096,
    depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType)
  depth.compareFunction = THREE.LessEqualCompare
  depth.minFilter = depth.magFilter = THREE.LinearFilter
  // Nothing reads the colour, so keep it as small as it goes.
  const target = new THREE.WebGLRenderTarget(size, size, { depthTexture: depth, format: THREE.RedFormat })
  return {
    target,
    uFar: { value: depth },
    uFarAt: { value: new THREE.Matrix4() },
    uClose: { value: new THREE.Vector3(0, 0, 1) },
  }
}

// Call from a material's onBeforeCompile. `at` and `up` are the point and direction being lit, in GLSL.
export function farLight(s, uniforms, at, up) {
  const f = uniforms.far
  if (!f) return
  Object.assign(s.uniforms, { uFar: f.uFar, uFarAt: f.uFarAt, uClose: f.uClose, uSunAt: uniforms.uSun })
  s.fragmentShader = s.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      uniform highp sampler2DShadow uFar; uniform mat4 uFarAt; uniform vec3 uClose; uniform vec3 uSunAt;
      float farShade(vec3 p, vec3 n){
        float k = smoothstep(uClose.z * .8, uClose.z * .97, distance(p.xz, uClose.xy));
        if (k <= 0.) return 1.;
        vec3 c = (uFarAt * vec4(p + n * .9 + uSunAt * .7, 1.)).xyz * .5 + .5;
        if (min(c.x, c.y) < 0. || max(c.x, c.y) > 1.) return 1.;
        float e = .7 / float(textureSize(uFar, 0).x);
        float l = texture(uFar, c + vec3(-e, -e, 0.)) + texture(uFar, c + vec3(e, -e, 0.)) + texture(uFar, c + vec3(-e, e, 0.)) + texture(uFar, c + vec3(e, e, 0.));
        return mix(1., l * .25, k); }`,
    )
    .replace(
      '#include <lights_fragment_begin>',
      THREE.ShaderChunk.lights_fragment_begin.replace(
        'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap',
        `directLight.color *= farShade(${at}, ${up}); directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap`,
      ),
    )
}

export async function takeFarSun({ renderer, far, sun, height, meshes }) {
  const camera = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 10, 5200),
    centre = new THREE.Vector3(AT[0], height, AT[1])
  camera.position.copy(centre).addScaledVector(sun, 2600)
  camera.lookAt(centre)
  camera.layers.enable(STILL)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
  far.uFarAt.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const scene = new THREE.Scene(),
    old = renderer.shadowMap.autoUpdate,
    home = meshes.map(m => [m, m.material, m.parent, m.customDepthMaterial])
  // A few at a time, all into the same picture, because the first time anything is drawn it has to be sent to the graphics card.
  const auto = renderer.autoClear
  for (let i = 0; i < home.length; i += 24) {
    await breathe()
    const few = home.slice(i, i + 24)
    for (const [m, , , depth] of few) {
      m.material = depth
      scene.add(m)
    }
    renderer.shadowMap.autoUpdate = false
    renderer.autoClear = false
    renderer.setRenderTarget(far.target)
    if (!i) renderer.clear()
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.autoClear = auto
    renderer.shadowMap.autoUpdate = old
    for (const [m, material, parent] of few) {
      m.material = material
      parent.add(m)
    }
  }
}

/* ---------- Sharp shadows around you ---------- */
// Nearly everything that casts a shadow never moves, and neither does the sun. So the still things are drawn into a shadow map
// once and kept, and each frame starts from a copy of that with only the people and bikes drawn on top.
// The box around you jumps along in big steps. Every jump means drawing the still things again.
export class NearSun {
  constructor({ renderer, scene, sun, size, reach, slack, uniforms, herds, land }) {
    Object.assign(this, { renderer, scene, sun, uniforms, herds, land })
    this.at = new THREE.Vector3(NaN, 0, 0)
    this.year = NaN
    this.resize({ size, reach, slack })
    // Sees the lights and nothing else, so the kept map can be drawn without drawing the campus.
    this.blind = new THREE.PerspectiveCamera()
    this.blind.layers.set(BLIND)
    this.spare = new THREE.WebGLRenderTarget(1, 1)
    scene.traverse(o => o.isLight && o.layers.enable(BLIND))
    const wipe = renderer.clear
    renderer.clear = (...what) => {
      if (renderer.getRenderTarget() !== this.moving) return wipe.apply(renderer, what)
      renderer.copyTextureToTexture(this.kept.depthTexture, this.moving.depthTexture)
      renderer.setRenderTarget(this.moving)
    }
  }
  // size is in pixels. reach is half the width of the box, and slack how far it may lag behind you, in metres.
  resize({ size: wanted, reach, slack }) {
    const { sun, renderer } = this,
      size = Math.min(wanted, renderer.capabilities.maxTextureSize),
      map = () => {
        const depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType)
        depth.compareFunction = THREE.LessEqualCompare
        depth.minFilter = depth.magFilter = THREE.LinearFilter
        // Nothing reads the colour, so keep it as small as it goes.
        return new THREE.WebGLRenderTarget(size, size, { depthTexture: depth, format: THREE.RedFormat })
      }
    for (const old of [this.moving, this.kept]) {
      old?.depthTexture.dispose()
      old?.dispose()
    }
    Object.assign(this, { reach, slack, texel: (reach * 2) / size, moving: map(), kept: map(), stale: true })
    this.at.x = NaN
    sun.shadow.mapSize.setScalar(size)
    sun.shadow.map = this.moving
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach })
    // three only does this itself when it makes the map.
    sun.shadow.camera.updateProjectionMatrix()
  }
  // you: { pos, yaw }. Most of the box goes in front of you.
  follow({ pos, yaw }) {
    const { at, reach, slack, uniforms } = this,
      x = pos.x - Math.sin(yaw) * reach * 0.55,
      z = pos.z - Math.cos(yaw) * reach * 0.55
    // The sharp part ends short of the box, by as much as the box may lag behind, so its edge glides along with you.
    // With shadows switched off, the far ones start further away than the campus goes.
    uniforms.far.uClose.value.set(x, z, this.sun.shadow.intensity ? reach - slack : 1e6)
    const sinking = !(Math.abs(this.year - uniforms.uYear.value) < 0.002),
      strayed = !(Math.hypot(x - at.x, z - at.z) < slack)
    if (!this.sun.castShadow || !(this.stale || sinking || strayed)) return
    this.stale = false
    this.year = uniforms.uYear.value
    if (strayed) this.aim(x, z)
    this.herds.shade(at.x, at.z, reach * 1.2, pos)
    this.keep()
  }
  // Whole texels, measured across the sun's view, or shadow edges crawl.
  aim(x, z) {
    const { at, sun, texel } = this,
      s = this.uniforms.uSun.value
    at.set(x, this.land.at(x, z), z)
    const right = new THREE.Vector3(s.z, 0, -s.x).normalize(),
      up = new THREE.Vector3().crossVectors(s, right)
    for (const a of [right, up]) at.addScaledVector(a, Math.round(at.dot(a) / texel) * texel - at.dot(a))
    sun.target.position.copy(at)
    sun.position.copy(at).addScaledVector(s, 320)
  }
  keep() {
    const { renderer, scene, blind } = this,
      shadow = this.sun.shadow
    shadow.map = this.kept
    shadow.camera.layers.set(STILL)
    shadow.camera.layers.enable(SHADE)
    renderer.setRenderTarget(this.spare)
    renderer.render(scene, blind)
    renderer.setRenderTarget(null)
    shadow.map = this.moving
    // From here on, only what moves.
    shadow.camera.layers.set(0)
    shadow.camera.layers.enable(BLIND)
  }
}
