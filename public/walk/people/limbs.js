// Your own body: seeing it in first person, and striking a pose. emotes.js has the wheel to choose one from.
import { lookingDown } from './down-logic.js'
import { unseen } from './limbs-shape.js'

const LASTS = { wave: 2.6, cheer: 3.4, clap: 4, point: 3, shrug: 1.85, bow: 1.85, flex: 5 },
  STILL = new Set(['bow']),
  SEATED = new Set(['bike', 'scooter', 'board', 'sit', 'pushups', 'lie', 'pet'])
// How far your eyes sit ahead of your neck: back a little on a bike so you can see your hands, forward on a board so your shoulder stays out of the way.
const EYES = { bike: -0.02, board: 0.15 }

export default function make(game) {
  const { THREE, me, body, camera } = game,
    userData = body.userData,
    head = userData.head,
    seen = head.material,
    bones = userData.bones,
    neck = new THREE.Vector3(),
    eye = new THREE.Vector3()
  let mine = '',
    left = 0,
    was = '',
    wasMoving = false,
    moving = false,
    ride = 0

  // Only takes over your pose when nothing else is using it, and only gives back its own.
  function emote(name) {
    if (me.act && me.act !== mine) return false
    if (mine === name) return (stop(), true)
    // You can wave and cheer on the move. Dancing and sitting need you to stand still first.
    if (moving && (!LASTS[name] || STILL.has(name))) return false
    if (name === 'sit') userData.seat = 0
    me.act = mine = name
    left = LASTS[name] ?? Infinity
    wasMoving = moving
    return true
  }
  function stop() {
    if (mine && me.act === mine) me.act = ''
    mine = ''
  }

  game.emote = emote

  return {
    move(dt, { f, s, jump }) {
      moving = Math.hypot(f, s) > 0.1 || me.up > (me.on ?? 0) + 0.05 || jump
      if (mine && ((moving && !wasMoving) || (left -= dt) < 0 || me.act !== mine)) stop()
      wasMoving = moving
    },
    camera(dt) {
      const first = !me.third
      if (me.act !== was) userData.pose((was = me.act))
      body.visible = true
      userData.up = SEATED.has(me.act) ? 0 : Math.max(0, me.up - (me.on ?? 0))
      userData.first = first ? 1 : 0
      userData.slim = camera.aspect < 0.9 ? 0.15 : 0 // on a phone held upright, bring what you hold into view
      userData.hands = Math.min(1, Math.max(0, (me.pitch + 0.8) / 0.5))
      // From the front you look into the camera, which goes down as you look up.
      userData.tilt = first ? 0 : me.front ? -me.pitch * 0.4 : me.pitch
      userData.low = me.low
      // On a ride your hands are on the bars and your eyes go with your head, so there is nothing to calm.
      userData.calm = first && !SEATED.has(me.act) && me.act !== 'pair' ? lookingDown(me.pitch) : 0
      ride += ((SEATED.has(me.act) || me.act === 'pair' ? 1 : 0) - ride) * (1 - Math.exp(-dt * 8))
      if (!first || userData.limp) return
      // Standing, your body sits just behind your eyes, so looking down shows your front. Seated, riding or in an emote for two, your eyes go where your head goes.
      const sin = Math.sin(me.yaw),
        cos = Math.cos(me.yaw),
        down = Math.max(0, -Math.sin(me.pitch)),
        back = (0.15 + 0.07 * down + 0.2 * (me.low || 0)) * (1 - ride) // heads tip forward to look down
      body.updateMatrixWorld(true)
      bones.head.getWorldPosition(neck)
      const ahead = (EYES[me.act] ?? 0.03) + 0.2 * down
      eye.set(neck.x - sin * ahead, neck.y + 0.18, neck.z - cos * ahead)
      camera.position.lerp(eye, ride)
      body.position.x += sin * back
      body.position.z += cos * back
    },
    // After every camera has been placed: hide your head whenever the camera is in or right behind it. It still casts a shadow.
    update() {
      bones.head.getWorldPosition(neck)
      neck.y += 0.18
      head.material = neck.distanceTo(camera.position) < 0.42 ? unseen : seen
    },
  }
}
