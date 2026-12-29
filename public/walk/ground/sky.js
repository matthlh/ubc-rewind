import * as THREE from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { FAR_WALL, ORDER } from './land.js'
import { skyLook } from './light.js'
import { again, fetchAgain } from '../engine/again.js'

// Web hosts compress by the kind of file, and may not know .hdr. So it is kept compressed, and unpacked here.
async function light() {
  const packed = await fetchAgain('/textures/sky.hdr.gz')
  if (!packed.ok) throw new Error('sky.hdr.gz')
  const url = URL.createObjectURL(await new Response(packed.body.pipeThrough(new DecompressionStream('gzip'))).blob())
  return new HDRLoader()
    .setDataType(THREE.FloatType)
    .loadAsync(url)
    .finally(() => URL.revokeObjectURL(url))
}

// Start fetching these early. They are big.
export const skyPhotos = () =>
  Promise.all([
    again(light),
    again(() =>
      new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY' }).loadAsync('/textures/sky.webp'),
    ),
  ])

// The sky photo, and the light it throws on everything. Also finds the sun in it, and points uSun there.
export async function makeSky({ renderer, scene, camera, uniforms, photos }) {
  const [hdr, photo] = await photos,
    dome = new THREE.Texture(photo)
  // Put the sun light exactly where the sun is in the photo, so shadows agree with the sky.
  const { data, width, height } = hdr.image
  let best = 0,
    at = 0
  for (let i = 0; i < width * height; i++) {
    const v = data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]
    if (v > best) {
      best = v
      at = i
    }
  }
  // The disc itself would add a second, blurry sun to every surface.
  for (let i = 0; i < data.length; i++) if (i % 4 < 3) data[i] = Math.min(data[i], 9)
  // The photo's shade is far bluer than Vancouver's, and turned grey walls lilac.
  for (let i = 0; i < data.length; i += 4) {
    const l = data[i] * 0.3 + data[i + 1] * 0.6 + data[i + 2] * 0.1
    for (let k = 0; k < 3; k++) data[i + k] = (l + (data[i + k] - l) * 0.42) * [1.02, 1.01, 0.97][k]
  }
  const u = ((at % width) + 0.5) / width,
    v = 1 - (Math.floor(at / width) + 0.5) / height
  const theta = (u - 0.5) * Math.PI * 2,
    phi = (v - 0.5) * Math.PI
  const seen = new THREE.Vector3(Math.cos(phi) * Math.cos(theta), Math.sin(phi), Math.cos(phi) * Math.sin(theta))
  // Turn the sky so the sun sits to the southwest, as it does on a Vancouver afternoon.
  const turn = Math.atan2(seen.x, seen.z) - Math.atan2(-0.78, 0.62)
  uniforms.uSun.value.copy(seen).applyAxisAngle(new THREE.Vector3(0, 1, 0), -turn)
  hdr.mapping = THREE.EquirectangularReflectionMapping
  scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(hdr).texture
  hdr.dispose()
  scene.environmentRotation.set(0, -turn, 0)
  scene.environmentIntensity = 1.25
  dome.colorSpace = THREE.SRGBColorSpace
  // It is only ever read at full size.
  dome.generateMipmaps = false
  dome.minFilter = THREE.LinearFilter
  dome.needsUpdate = true
  // The unpacked photo is 38 MB, and the graphics chip has it now.
  renderer.initTexture(dome)
  photo.close()
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(9000, 64, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { map: { value: dome }, turn: { value: turn }, haze: { value: new THREE.Color(0xc3d0da) }, ...skyLook },
      vertexShader:
        'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); ' +
        FAR_WALL +
        ' }',
      fragmentShader: `uniform sampler2D map; uniform float turn; uniform vec3 haze; uniform vec3 tint; uniform vec3 low; varying vec3 d;
      void main(){ vec3 n = normalize(d); float c = cos(turn), s = sin(turn); vec3 r = vec3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z);
        vec2 uv = vec2(atan(r.z, r.x) / 6.2831853 + .5, asin(clamp(r.y, -1., 1.)) / 3.1415927 + .5);
        float v = (uv.y - (1. - 1600. / 3072.)) / (1600. / 3072.);
        vec3 c3 = textureLod(map, vec2(uv.x, clamp(v, .002, 1.)), 0.).rgb;
        c3 = mix(vec3(dot(c3, vec3(.3, .6, .1))), c3, .74) * vec3(1.16, 1.3, 1.25) + .015;
        c3.g += max(0., c3.b - c3.r) * .15; c3.r *= 1. - .12 * smoothstep(0., .25, c3.b - c3.r);
        c3 = mix(haze, c3, smoothstep(-.02, .3, n.y));
        c3 = c3 * tint + low * pow(1. - clamp(n.y, 0., 1.), 5.);
        gl_FragColor = vec4(c3, 1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  sky.renderOrder = ORDER.sky
  sky.onBeforeRender = () => {
    sky.position.copy(camera.position)
    sky.updateMatrixWorld()
  }
  sky.frustumCulled = false
  scene.add(sky)
}
