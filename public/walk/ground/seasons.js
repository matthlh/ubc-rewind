// The season: blossom in spring, colour and falling leaves in fall, brown in winter. Season in Settings picks one, and Auto
// follows the game's date. game.season is { name, auto }. The rules and every guess are in seasons-logic.js.
import { choices, drift, monthOf, MOST, nearShed, pick, SEASONS, shedMap, SPECK, START } from './seasons-logic.js'
import { peek } from './peek-logic.js'
import { seedOf, treeLook, turnTrees } from './trees.js'

const KEY = 'rewind-season'
// Metres. Specks fall inside a box this big that stays round the camera.
const BOX = [30, 12, 30]

export default function make(game) {
  const { THREE, scene, camera, renderer, uniforms, store } = game
  // ?dev&season=fall picks one for this visit. See peek-logic.js
  let choice = peek().season ?? store.get(KEY, START)
  if (!SEASONS.includes(choice)) choice = 'auto'
  const month = () => (game.clock ? monthOf(game.clock.t) : new Date().getMonth())

  // Petals or leaves, all moved by the graphics chip: each speck falls, sways and comes round again inside the box.
  const seeds = new Float32Array(MOST * 3)
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3))
  const look = {
    uTime: uniforms.uTime,
    uTint: { value: new THREE.Color() },
    uShow: { value: 0 },
    uSize: { value: 600 },
    uBox: { value: new THREE.Vector3(...BOX) },
  }
  const material = new THREE.ShaderMaterial({
    uniforms: look,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float uTime, uShow, uSize; uniform vec3 uBox; varying float vFade;
      void main() {
        float n = position.x * 51.3 + position.z * 17.7;
        vec3 p = position * uBox;
        p.y -= uTime * (.7 + .5 * fract(n));
        p.x += sin(uTime * .9 + n) * .9 + uTime * .3;
        p.z += cos(uTime * .7 + n * 1.7) * .9;
        p = mod(p - cameraPosition, uBox) - uBox * .5;
        // More of the box above your head than under your feet.
        p.y += uBox.y * .3;
        vec4 mv = viewMatrix * vec4(p + cameraPosition, 1.);
        gl_Position = projectionMatrix * mv;
        vFade = uShow * (1. - smoothstep(9., 15., length(p.xz)));
        gl_PointSize = uSize * (.05 + .04 * fract(n * 3.1)) / max(.5, -mv.z);
      }`,
    fragmentShader: `
      uniform vec3 uTint; varying float vFade;
      void main() {
        vec2 c = gl_PointCoord - .5;
        if (vFade < .02 || dot(c, c) > .25) discard;
        gl_FragColor = vec4(uTint, vFade * .9);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const specks = new THREE.Points(geometry, material)
  Object.assign(specks, { frustumCulled: false, visible: false, renderOrder: 5 })
  specks.matrixAutoUpdate = false
  scene.add(specks)

  const trees = game.land?.trees ?? game.world?.trees ?? [],
    sheds = shedMap(trees, seedOf)
  let count = 0,
    want = 0,
    wait = 0

  function apply() {
    game.season = pick(choice, month())
    turnTrees(game.season.name)
    wait = 0
  }
  // Twice a second: has the month turned, how many specks, and is a tree that sheds close by.
  function check() {
    if (game.season.auto && pick(choice, month()).name !== game.season.name) apply()
    const name = game.season.name,
      { x, z } = camera.position,
      tint = SPECK[name]
    count = drift(name, treeLook.detail)
    geometry.setDrawRange(0, count)
    want = count && nearShed(sheds[name], x, z) && !game.indoors?.(x, z) ? 1 : 0
    if (!tint) return
    // Nothing lights the specks, so they dim with the day if another feature says how light it is.
    const light = 0.25 + 0.75 * (game.daylight?.light ?? 1)
    look.uTint.value.setRGB(tint[0] * light, tint[1] * light, tint[2] * light)
    look.uSize.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360))
  }

  game.settings?.push({
    name: 'Season',
    choices: () => choices(month()),
    on: () => choice,
    set(value) {
      store.set(KEY, (choice = value))
      apply()
    },
  })
  apply()

  return {
    update(dt) {
      if ((wait -= dt) <= 0) {
        wait = 0.5
        check()
      }
      const show = look.uShow
      if (show.value !== want) show.value = Math.max(0, Math.min(1, show.value + (want > show.value ? dt : -dt) * 0.7))
      specks.visible = show.value > 0.02
    },
  }
}
