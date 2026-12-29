// You: where you stand, how you move, and where the camera goes.
import * as THREE from 'three'
import { footing, turnBack } from '../ground/edge-logic.js'
import { HOME, TALL } from '../play/carry-logic.js'
import { toCourt } from '../play/volley-logic.js'
import { inReach } from '../play/volley-team.js'
import { JOG, RUN, WALK } from './pace.js'
import { bobStep, eyeBob, facing, makeView, SINK } from './view-logic.js'

const GRAB = 1.1 // metres above your feet you can pull yourself up in a jump
export function makeYou(game) {
  const { me, body, camera, buildings, walls, land, state, project, mods, id, phone, calm } = game
  function arrive(spot) {
    const at = /^@(-?[\d.]+),(-?[\d.]+)(?:,(-?[\d.]+))?/.exec(spot ?? ''),
      b = buildings.find(b => b.id === spot)
    let x,
      z,
      yaw,
      pitch = 0
    if (at) {
      ;[x, z] = project(Number(at[1]), Number(at[2]))
      yaw = Number(at[3] ?? 0)
    } else if (b) {
      const d = b.doors.find(d => d.main) ?? b.doors[0],
        w = d?.wall ?? [...b.walls].sort((p, q) => q.len - p.len)[0]
      const px = d?.x ?? (w.a.x + w.b.x) / 2,
        pz = d?.z ?? (w.a.y + w.b.y) / 2,
        nx = w.nx,
        nz = w.nz
      // Step back far enough to take the building in, but not through the one opposite.
      let back = Math.min(26, 8 + b.height)
      const blocked = walls.look(px + nx * 0.5, pz + nz * 0.5, nx, nz, back, state.latest)
      if (blocked) back = Math.max(2, blocked.t * 0.7)
      x = px + nx * back
      z = pz + nz * back
      yaw = Math.atan2(nx, nz)
    } else if (id === 'ubcv') {
      // On top of the engineers' E, for the picture behind the start screen. begin() in carry.js puts you in front of it.
      const e = game.cairn ?? HOME
      me.pos.set(e.x, land.at(e.x, e.z) + TALL, e.z)
      Object.assign(me, { yaw: 2.6, pitch: -0.08, vy: 0, up: TALL, on: TALL })
      return
    } else {
      const c = buildings.reduce((a, b) => (b.area > a.area ? b : a))
      return arrive(c.id)
    }
    me.pos.set(x, 0, z)
    me.yaw = yaw
    me.pitch = pitch
    me.vy = me.up = me.on = 0
    walls.eject(me.pos, buildings, state.year)
    walls.step(me.pos, 0, 0, 0.45, buildings, state.year)
    me.pos.y = land.at(me.pos.x, me.pos.z)
  }

  function move(dt, wish) {
    const { f, s, run } = wish
    if (mods.some(m => m.move?.(dt, wish))) return
    const upright = run ? RUN : phone && Math.hypot(f, s) > 0.95 ? JOG : WALK,
      // Benches and car roofs are small, so you go slower up there, or you would run straight off the far side.
      quick = me.on > 0 ? upright / 1.5 : upright,
      pace = (quick + (1.5 - quick) * (me.low || 0)) * (game.cheat.speed ?? 1),
      sin = Math.sin(me.yaw),
      cos = Math.cos(me.yaw),
      k = 1 - Math.exp(-dt * 10)
    me.vx += ((-sin * f + cos * s) * pace - me.vx) * k
    me.vz += ((-cos * f - sin * s) * pace - me.vz) * k
    glide(dt)
  }
  // The height of whatever is under your feet: the ground, or the top of something you got up on. me.on is how far that is
  // off the ground. Each of game.perches is a function (x, z) that gives the height of its top there, or nothing.
  // reach is how far above your feet a top may be and still be a step up.
  const tops = (x, z) => {
    const high = walls.tops.at(x, z)
    return high ? land.at(x, z) + high : -Infinity
  }
  ;(game.perches ??= []).push(tops)
  let from = 0 // how high you were standing when you last jumped or fell
  function standOn(x, z, feet, reach) {
    let best = land.at(x, z)
    for (const top of game.perches ?? []) {
      const y = top(x, z)
      if (y > best && y < feet + reach) best = y
    }
    return best
  }
  // Moves you by your speed, around walls and trunks, and stops at cliffs and in deep water. Past the edge of the map it fades.
  function glide(dt) {
    if (id === 'ubcv') turnBack(me.pos.x, me.pos.z, me)
    const wet = Math.max(0, Math.min(1, (0.62 - land.at(me.pos.x, me.pos.z)) / 0.3))
    if (wet) {
      const k = Math.min(1, (3.4 - 2 * wet) / (Math.hypot(me.vx, me.vz) || 1))
      me.vx *= k
      me.vz *= k
    }
    const before = me.pos.clone(),
      steps = Math.ceil((Math.hypot(me.vx, me.vz) * dt) / 0.2) || 1
    for (let i = 0; i < steps; i++)
      walls.step(me.pos, (me.vx * dt) / steps, (me.vz * dt) / steps, 0.38, buildings, state.year)
    // Cliffs and the sea are where campus ends.
    if (!footing(land, before, me.pos)) {
      me.pos.x = before.x
      me.pos.z = before.z
      me.vx *= 0.3
      me.vz *= 0.3
    }
    const ground = land.at(me.pos.x, me.pos.z)
    const air = me.vy !== 0 || me.up > me.on + 0.01,
      // On the ground you step up a little. In the air, once a jump slows, you can get your hands on whatever is close.
      reach = !air ? 0.35 : me.vy < 1.5 ? GRAB : 0.02,
      top = standOn(me.pos.x, me.pos.z, before.y, reach) - ground
    if (air && top > me.up + 0.02) {
      // Pulling yourself up. Still in the air as far as anyone else can tell.
      me.up = Math.min(top, me.up + 4 * dt)
      me.on = me.up === top ? top : 0
      me.vy = me.on ? 0 : -0.01
    } else {
      me.on = top
      // Going down stairs your feet stay on them.
      if (air || me.up > top + 0.2) {
        // At the middle speed of the frame, so that a jump is as high at any frame rate.
        me.up = Math.max(me.on, me.up + (me.vy - 6 * dt) * dt)
        me.vy -= 12 * dt
        // Hop up at a walk and you land on the first thing you reach. At a run you go over it.
        if (me.vy > 0 && me.on > from + 0.2 && Math.hypot(me.vx, me.vz) < 6) {
          me.up = me.on
          me.vx = me.vz = 0
        }
        if (me.up === me.on) me.vy = 0
      } else me.up = me.on
    }
    if (me.up === me.on) from = me.on
    me.pos.y = ground + me.up
    me.speed = Math.hypot(me.pos.x - before.x, me.pos.z - before.z) / Math.max(dt, 0.001)
  }
  // True while the view from the front won't do. See fromBehind in mods.js.
  const holds = (game.fromBehind ??= [])
  // volley.js keeps who plays in folk, which is old news once you have left the court.
  holds.push(() => {
    const v = game.volley
    return Boolean(v) && v.S.phase !== 'idle' && v.folk.some(p => p.me) && inReach(toCourt(me.pos.x, me.pos.z))
  })
  const view = makeView(me, () => holds.some(held => held()))
  let round = null // how far to the side the camera in front of you has gone, to keep out of a wall, or null with no such camera
  let sunk = 0 // how far down it has gone with you

  // The camera has some width, so it looks along three lines. Indoors the walls are the room's own.
  const room = inn => (dx, dz, most) =>
    Math.min(
      ...[-0.25, 0, 0.25].map(k => {
        const x = me.pos.x + dz * k,
          z = me.pos.z - dx * k
        return inn
          ? inn.sight(x, z, dx, dz, most + 0.3, me.pos.y)
          : (walls.look(x, z, dx, dz, most + 0.3, state.year)?.t ?? most + 0.3)
      }),
    ) - 0.3
  function frontCamera(dt, eye) {
    const ease = rate => (round === null ? 1 : 1 - Math.exp(-dt * rate))
    sunk += ((SINK[me.act] ?? 0) - sunk) * ease(4)
    const inn = game.indoors?.()?.indoors,
      seen = facing({
        at: { x: me.pos.x, y: eye - 0.2 - sunk, z: me.pos.z },
        yaw: me.yaw,
        pitch: me.pitch,
        room: room(inn),
        low: (x, z) => land.at(x, z, me.pos.y + 1.6) + 0.3, // stairs behind you are higher than your feet
        high: (x, z) => inn?.headroom(x, z, me.pos.y) ?? Infinity,
        was: round ?? 0,
        ease: ease(9),
      })
    round = seen.round
    me.gaze = seen.yaw
    camera.position.set(seen.x, seen.y, seen.z)
    camera.rotation.set(seen.pitch, seen.yaw, 0, 'YXZ')
  }
  function frameCamera(dt) {
    view.settle()
    if (!me.front) round = null
    me.bob += bobStep(me.speed, dt)
    const bob = eyeBob({ walked: me.bob, speed: me.speed, seen: me.third, calm }),
      eye = me.pos.y + 1.66 - 0.56 * (me.low || 0) + bob
    camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ')
    if (me.front) frontCamera(dt, eye)
    else if (me.third) {
      const d = new THREE.Vector3(0, 0, 1).applyEuler(camera.rotation),
        hit = walls.look(me.pos.x, me.pos.z, d.x, d.z, 4, state.year),
        back = Math.min(3.4, hit ? hit.t - 0.3 : 9)
      camera.position.set(
        me.pos.x + d.x * back + Math.cos(me.yaw) * 0.45,
        Math.max(land.at(me.pos.x + d.x * back, me.pos.z + d.z * back) + 0.3, eye + 0.15 + d.y * back),
        me.pos.z + d.z * back - Math.sin(me.yaw) * 0.45,
      )
    } else camera.position.set(me.pos.x, eye, me.pos.z)
    body.visible = me.third
    body.position.copy(me.pos)
    body.rotation.y = me.yaw
    body.userData.walk(me.speed, dt)
    for (const m of mods) m.camera?.(dt)
  }

  function nearestBuilding(at = me.pos, yaw = me.yaw) {
    const within = buildings.find(b => b.year <= state.year && b.indoors?.open(at.x, at.z))
    if (within) return within
    let best = null,
      far = 70
    const ox = at.x - Math.sin(yaw) * 8,
      oz = at.z - Math.cos(yaw) * 8
    for (const b of buildings) {
      if (b.year > state.year) continue
      // Skip the ones whose box is too far off for any wall to win.
      const [x0, x1, z0, z1] = b.box,
        most = far + Math.hypot(x1 - x0, z1 - z0) / 2
      if (ox < x0 - most || ox > x1 + most || oz < z0 - most || oz > z1 + most) continue
      for (const w of b.walls) {
        const d = Math.hypot((w.a.x + w.b.x) / 2 - ox, (w.a.y + w.b.y) / 2 - oz) - w.len / 2
        if (d < far) {
          far = d
          best = b
        }
      }
    }
    return best
  }
  return { arrive, move, glide, frameCamera, nearestBuilding, view }
}
