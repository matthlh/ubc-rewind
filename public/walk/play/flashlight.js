// Your flashlight. L turns it on and off, at any hour and indoors too, and everyone in your lobby sees the beam.
// What it lights is worked out in ground/lamps.js. This says where the beams are and draws the haze you see in them.
import { keyCap } from '../screen/bindings.js'
import { BEAMS, setBeam, setBeams } from '../ground/lamps.js'
import { aimed, dark, held, seen } from './flashlight-logic.js'

// The haze is this long and this wide at its end, in metres. The light goes further.
const LONG = 9,
  WIDE = 2.1,
  MOST = 12
// Where other people point is not sent, only which way they face. Most people point a little down.
const DOWN = -0.13

export default function make(game) {
  const { THREE, scene, camera, me, others, phone, el, $ } = game,
    lit = new Set() // ids of the others who have theirs on
  let on = false,
    owed = 0, // seconds until everyone is told again
    was = null

  /* ---------- The haze in a beam ---------- */
  const glow = { value: 1 },
    shape = new THREE.ConeGeometry(WIDE, LONG, 20, 1, true).translate(0, -LONG / 2, 0).rotateX(Math.PI / 2)
  const haze = new THREE.InstancedMesh(
    shape,
    new THREE.ShaderMaterial({
      ...{ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true },
      blending: THREE.AdditiveBlending,
      uniforms: { uGlow: glow },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying float vFar;
        void main(){ mat4 m = modelViewMatrix * instanceMatrix; vec4 p = m * vec4(position, 1.);
          vN = mat3(m) * normal; vV = -p.xyz; vFar = -position.z / ${LONG.toFixed(1)}; gl_Position = projectionMatrix * p; }`,
      // Brightest at the hand, and soft at the sides, where you look through less of it.
      fragmentShader: `varying vec3 vN; varying vec3 vV; varying float vFar; uniform float uGlow;
        void main(){ float through = abs(dot(normalize(vN), normalize(vV))), fade = 1. - vFar;
          gl_FragColor = vec4(vec3(1., .93, .78) * uGlow * pow(through, 1.6) * fade * fade * (.22 + 1.2 * exp(-vFar * 16.)), 1.); }`,
    }),
    MOST,
  )
  haze.frustumCulled = false
  haze.count = 0
  scene.add(haze)
  const turn = new THREE.Quaternion(),
    ahead = new THREE.Vector3(0, 0, -1),
    way = new THREE.Vector3(),
    spot = new THREE.Vector3(),
    size = new THREE.Vector3(1, 1, 1),
    m = new THREE.Matrix4()
  function draw(at, to) {
    if (haze.count >= MOST) return
    turn.setFromUnitVectors(ahead, way.set(...to))
    haze.setMatrixAt(haze.count++, m.compose(spot.set(...at), turn, size))
  }

  /* ---------- On and off ---------- */
  const tell = () => game.tell?.('light', [on ? 1 : 0])
  function toggle() {
    on = !on
    button?.setAttribute('aria-pressed', on)
    tell()
  }
  const button = phone ? game.button('Flashlight', toggle) : null
  if (button) {
    button.hidden = true
    button.setAttribute('aria-pressed', false)
  }
  // In the line of keys at the bottom, before Esc. Only when it is dark.
  const hint = el('span', { hidden: true }, keyCap('KeyL'), ' flashlight ')
  $('keys')?.insertBefore(hint, $('keys').querySelector('kbd:last-of-type'))
  // Whoever arrives has not heard that yours is on. Many can arrive at once, so everyone is told one time, a moment later.
  others.ears?.push(message => {
    if (message.t === 'who') owed ||= 1
    if (message.t === 'bye') lit.delete(message.id)
  })

  return {
    key(code) {
      if (code !== 'KeyL') return
      toggle()
      return true
    },
    hear(id, message) {
      if (message.k !== 'light') return
      if (message.n?.[0]) lit.add(id)
      else lit.delete(id)
    },
    fresh() {
      lit.clear()
      owed = 1
    },
    update(dt) {
      if (owed > 0 && (owed -= dt) <= 0) {
        owed = 0
        if (on) tell()
      }
      const night = dark(game.daylight)
      if (night !== was) hint.hidden = !(was = night)
      // Still there by day while it is on, or you could not turn it off.
      if (button && button.hidden === (night || on)) button.hidden = !(night || on)

      let real = 0
      haze.count = 0
      if (on) {
        const to = aimed(me.yaw, me.pitch)
        if (me.third) {
          const at = held(me.pos.x, me.pos.y, me.pos.z, me.yaw)
          draw(at, to)
          setBeam(real++, at, to)
        } else {
          // From just beside your eyes, so it lands where you look.
          const { x, y, z } = camera.position
          setBeam(real++, [x + Math.cos(me.yaw) * 0.2, y - 0.25, z - Math.sin(me.yaw) * 0.2], to)
        }
      }
      if (lit.size) {
        const most = real + (game.graphics?.level.name === 'Low' ? 1 : BEAMS - 1)
        for (const p of seen(lit, others.people, me.pos, MOST - 1)) {
          const { x, y, z } = p.body.position,
            yaw = p.body.rotation.y,
            at = held(x, y, z, yaw),
            to = aimed(yaw, DOWN)
          draw(at, to)
          if (real < most) setBeam(real++, at, to)
        }
      }
      setBeams(real)
      if (haze.count) {
        haze.instanceMatrix.needsUpdate = true
        // By day you hardly see it.
        glow.value = 1 - 0.85 * (game.daylight?.light ?? 1)
      }
    },
  }
}
