// The student who shows a new player around: where they stand, and what they do there. Only you see yours, so nothing about
// them is ever sent. They say nothing. guide.js says where they should be and whether to wave.
import { GUIDE } from './guide-cards.js'
import { makePerson, stroll } from '../people/people.js'
import { DOWN, STUMBLE, takeShove } from '../people/shove.js'
import { wrap } from '../engine/maths.js'

const LOOK = 4, // whose face and hair, see style() in limbs-shape.js
  WEARS = '+ubc-hoodie', // as 'hat+outfit', see costumes.js
  SEE = 90, // metres
  CLOSE = 14, // they turn to you from here
  WAVES = [2.6, 1.6], // seconds waving, and seconds not
  WALKS = 1.3, // m/s, back to their place after a high five or a shove
  NEAR = 40, // metres to a new place that they walk to if you are looking
  SEAT = 0.47, // metres, as for the crowd
  REACH = 1.3 // metres from the middle of the bench, from where they go straight to it. It stops anyone who walks into it

export function makeStudent(game) {
  const { THREE, scene, camera, land, walls, buildings, me, state } = game,
    view = new THREE.Frustum(),
    seen = new THREE.Matrix4(),
    ball = new THREE.Sphere(new THREE.Vector3(), 1.3)
  // pairs.js writes the way they should step into wx and wz, in m/s, and turns yaw.
  const pos = { x: 0, y: 0, z: 0, yaw: 0, wx: 0, wz: 0 }
  let body = null,
    stop = null, // where they are, one of STOPS, or null when they are nowhere
    joined = false,
    sitting = false,
    clock = 0,
    steady = 0 // when they have caught themselves after a push
  // The same as anyone in the crowd, so the emotes for two, shoves and thrown balls all work on them. See crowd in mods.js.
  const entry = {
    get body() {
      return body
    },
    name: GUIDE,
    pos,
    shove(vx, vz, power) {
      if (body.userData.limp || !game.ragdoll) return
      if (power < DOWN) {
        if (sitting) return body.userData.startle()
        steady = clock + STUMBLE
        // With no ragdoll to call on, it can only be a stumble.
        return void takeShove({}, body, vx, vz, power, { moved: (x, z) => Object.assign(pos, { x, z }) })
      }
      joined = false
      game.ragdoll(body, { vx, vy: sitting ? 1.9 : 0.5 + power * 1.3, vz }, (x, z) => Object.assign(pos, { x, z }))
    },
    // For pairs.js. They always say yes.
    join(on) {
      if (on && body.userData.limp) return false
      joined = on
      pos.wx = pos.wz = 0
      return true
    },
  }
  function step(dx, dz) {
    walls.step(pos, dx, dz, 0.35, buildings, state.year)
  }
  // Whether you could be looking at them right now.
  function watched() {
    if (!body?.visible) return false
    ball.center.set(pos.x, pos.y + 1, pos.z)
    return view
      .setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      .intersectsSphere(ball)
  }
  function show(on) {
    if (on && !body) {
      body = makePerson(LOOK, false, WEARS)
      scene.add(body)
    }
    if (!body) return
    body.visible = on
    if (on) game.crowd.add(entry)
    else game.crowd.delete(entry)
  }

  return {
    // Metres from you to them, or Infinity when they are out of sight.
    get d() {
      return body?.visible ? Math.hypot(pos.x - me.pos.x, pos.z - me.pos.z) : Infinity
    },
    get free() {
      return !joined && !body?.userData.limp
    },
    // Where they are and how high their head is, for guide.js to put a mark over, or null when they are out of sight.
    get at() {
      return body?.visible ? { x: pos.x, y: pos.y + (sitting ? 1.35 : 1.8), z: pos.z } : null
    },
    // to is where they should be. They are gone from one place and in the other while you look elsewhere. If you are looking and it
    // is close, such as the bench from the E, they walk.
    update(dt, to, waving) {
      clock += dt
      const close = to && stop && Math.hypot(to.x - pos.x, to.z - pos.z) < NEAR,
        // Something may be in the way of the bench, so they need not walk all of it.
        onTheWay = to?.sits && !sitting && Math.hypot(to.x - me.pos.x, to.z - me.pos.z) > 1.5
      if ((to !== stop || onTheWay) && !joined && !body?.userData.limp) {
        if (!watched()) {
          stop = to
          if (to) Object.assign(pos, { x: to.x, z: to.z, yaw: to.yaw })
        } else if (close) stop = to
      }
      const dx = me.pos.x - pos.x,
        dz = me.pos.z - pos.z,
        d = Math.hypot(dx, dz)
      // Not on the start screen: its camera may stand right behind them.
      show(Boolean(stop) && d < SEE && state.started)
      if (!body?.visible || body.userData.limp) return
      let speed = 0,
        yaw = (d < CLOSE && !stop.sits) || waving ? Math.atan2(-dx, -dz) : stop.yaw
      sitting = false
      if (joined) {
        speed = Math.hypot(pos.wx, pos.wz)
        step(pos.wx * dt, pos.wz * dt)
        yaw = pos.yaw
      } else {
        // Not while you stand where they want to be.
        const [hx, hz] = [stop.x - pos.x, stop.z - pos.z],
          far = Math.hypot(hx, hz)
        if (
          clock >= steady &&
          far > (stop.sits ? 0.02 : 0.3) &&
          Math.hypot(stop.x - me.pos.x, stop.z - me.pos.z) > (stop.sits ? 0.7 : 1.5)
        ) {
          speed = WALKS
          const go = Math.min(far, speed * dt) / far
          if (stop.sits && far < REACH) Object.assign(pos, { x: pos.x + hx * go, z: pos.z + hz * go })
          else step(hx * go, hz * go)
          yaw = Math.atan2(-hx, -hz)
        }
        sitting = Boolean(stop.sits) && far <= 0.02
      }
      pos.yaw += wrap(yaw - pos.yaw) * (1 - Math.exp(-dt * 6))
      pos.y = land.at(pos.x, pos.z)
      const [on, off] = WAVES
      body.userData.seat = sitting ? SEAT : 0
      body.userData.pose(joined ? 'pair' : sitting ? 'sit' : waving && !speed && clock % (on + off) < on ? 'wave' : '')
      body.position.set(pos.x, pos.y, pos.z)
      body.rotation.set(0, pos.yaw, 0)
      stroll(body, speed, dt, d * d)
    },
  }
}
