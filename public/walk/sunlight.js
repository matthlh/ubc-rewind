// Sharp shadows are only worked out close to you. For everything further off, one picture of the whole
// campus is taken from where the sun is, once, and used from then on.
import * as THREE from 'three'

const HALF = 1500,
  AT = [150, 420]
export function farSun(phone) {
  const size = phone ? 2048 : 4096,
    depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType)
  depth.compareFunction = THREE.LessEqualCompare
  depth.minFilter = depth.magFilter = THREE.LinearFilter
  const target = new THREE.WebGLRenderTarget(size, size, { depthTexture: depth })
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

export function takeFarSun({ renderer, far, sun, height, meshes }) {
  const camera = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 10, 5200),
    centre = new THREE.Vector3(AT[0], height, AT[1])
  camera.position.copy(centre).addScaledVector(sun, 2600)
  camera.lookAt(centre)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
  far.uFarAt.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const scene = new THREE.Scene(),
    old = renderer.shadowMap.autoUpdate,
    home = meshes.map(m => [m, m.material, m.parent, m.customDepthMaterial])
  for (const [m, , , depth] of home) {
    m.material = depth
    scene.add(m)
  }
  renderer.shadowMap.autoUpdate = false
  renderer.setRenderTarget(far.target)
  renderer.clear()
  renderer.render(scene, camera)
  renderer.setRenderTarget(null)
  renderer.shadowMap.autoUpdate = old
  for (const [m, material, parent] of home) {
    m.material = material
    parent.add(m)
  }
}
