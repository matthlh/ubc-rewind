// Somebody walking around the real campus without a browser: the same steps, walls, slopes and edge as glide in you.js.
import * as THREE from 'three'
import { dressBeach } from '../../public/walk/ground/beach.js'
import { Walls } from '../../public/walk/buildings/campus.js'
import { footing, turnBack } from '../../public/walk/ground/edge-logic.js'
import { LANDMARKS } from '../../public/walk/art/landmarks-data.js'
import { offRoads, offStairs } from '../../public/walk/ground/street.js'
import { buildings, land as ground, read } from './campus.mjs'

export function campus() {
  const land = ground(),
    extras = read('ubcv.extras'),
    surveyed = read('ubcv.world').trees.length,
    all = buildings({ extras })
  land.trees = offStairs(land.trees, surveyed, read('ubcv.street'))
  land.trees = offRoads(land.trees, surveyed, read('ubcv.roads').hard)
  const walls = new Walls(all, land.trees),
    herd = { set() {}, changed() {}, data: { instanceColor: { from: [] } } }
  dressBeach({ scene: { add() {} }, herds: { add: () => herd }, land, walls })
  for (const p of LANDMARKS) if (p.solid) walls.block(p.x, p.z, p.solid)
  return { land, walls, buildings: all }
}
export function walker({ land, walls, buildings }, x, z) {
  const me = { pos: new THREE.Vector3(x, 0, z), vx: 0, vz: 0 }
  // One frame at this speed. Says how far you got.
  me.go = (vx, vz, dt = 1 / 30) => {
    me.vx = vx
    me.vz = vz
    turnBack(me.pos.x, me.pos.z, me)
    const before = me.pos.clone(),
      steps = Math.ceil((Math.hypot(me.vx, me.vz) * dt) / 0.2) || 1
    for (let i = 0; i < steps; i++)
      walls.step(me.pos, (me.vx * dt) / steps, (me.vz * dt) / steps, 0.38, buildings, 2026)
    if (!footing(land, before, me.pos)) me.pos.copy(before)
    return Math.hypot(me.pos.x - before.x, me.pos.z - before.z)
  }
  // Straight at a spot. True if you get there.
  me.to = (x, z, near = 0.4, speed = 4) => {
    let left = (Math.hypot(x - me.pos.x, z - me.pos.z) / speed) * 1.8 + 0.4
    while (left > 0) {
      const dx = x - me.pos.x,
        dz = z - me.pos.z,
        d = Math.hypot(dx, dz)
      if (d < near) return true
      const v = Math.min(speed, d * 30)
      me.go((dx / d) * v, (dz / d) * v)
      left -= 1 / 30
    }
    return false
  }
  return me
}
