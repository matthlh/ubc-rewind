// One body. Apart from people.js, so the start screen can show you before the rest of the game is here.
import * as THREE from 'three'
import { shapePerson } from './limbs-shape.js'
import { makeMotion } from './limbs-motion.js'

// Someone standing with their feet at the origin, facing -z, about 1.8 m tall. `look` is any number, and always gives the same person,
// or a ready-made style like the ones in students.js.
//   userData.walk(speed, dt)  every frame          userData.pose(name)  one of POSES in mods.js. act says which
//   userData.bones            every joint. Rotations are from standing straight; x swings forward and back
//   userData.limp = true      hands the joints to someone else. Set it back to false and the body eases out of it
//   userData.up               metres off the ground   userData.seat  how high the seat is for sit, 0 for the ground
//   userData.pedal            how far round the left pedal is, in radians. 0 is straight ahead, a quarter turn is up. It goes down as you ride
//   userData.plain(true)      a rougher shape in one piece, for people more than a few steps away. false for the full one
//   userData.dress(wear)      puts on a costume from costumes.js, as "hat+outfit". '' for their own clothes
//   userData.become(look)     turns them into someone else, in the same costume
//   userData.style           their own looks: fits, colours and prints, as style() in limbs-shape.js gives them
//   userData.crank = angle    sets the pedals yourself, for coasting. Leave it unset and they turn with speed
//   userData.kick             how far through a push a longboarder is, from 0 to 1. 0 is both feet on the board
//   userData.startle()        looks surprised for a second
//   userData.talking = true   their mouth moves until you set it back to false. faces.js does this from voice chat
//   userData.won              1 or -1 while they show who won rock paper scissors. faces.js sets it
//   userData.face             the eyes, eyebrows and mouth they show now. faces-logic.js picks them, so don't set it
export function makePerson(look = 0, ghost = false, wear = '') {
  const root = new THREE.Group(),
    made = shapePerson(root, look, ghost, wear)
  root.userData.head = made.head
  root.userData.plain = made.plain
  root.userData.dress = made.dress
  root.userData.style = made.style
  makeMotion(root, made)
  root.userData.become = look => root.userData.restyle((root.userData.style = made.become(look)))
  return root
}
