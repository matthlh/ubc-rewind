// What a face shows that a person's own body can't tell: whose voice you can hear, and who won rock paper scissors. The rest
// comes from what they are doing, so it is worked out where they move: faces-logic.js has the rules, limbs-motion.js asks it,
// and faces-shape.js has the drawings.
import { beats } from './pairs-logic.js'

const FACING = 1.6 // metres. Two people playing stand a little over one apart
export default function make(game) {
  const showing = [] // everyone with rock, paper or scissors on show
  function look(body) {
    body.userData.won = 0
    if (Number.isInteger(body.userData.pair?.sign)) showing.push(body)
  }
  return {
    update() {
      // Without a server there is no voice. Once you stop hearing people, voice.js no longer keeps track of who is talking.
      const heard = id => Boolean(game.voice?.listening && game.voice.talking(id))
      showing.length = 0
      look(game.body)
      game.body.userData.talking = heard(game.lobby?.id)
      for (const [id, { body }] of game.others.people) {
        look(body)
        body.userData.talking = heard(id)
      }
      for (const { body } of game.crowd) look(body)
      // A body only knows its own hand. The other one is whoever is closest with a hand on show.
      for (const a of showing) {
        let other = null,
          near = FACING ** 2
        for (const b of showing) {
          const d = a === b ? Infinity : a.position.distanceToSquared(b.position)
          if (d < near) [other, near] = [b, d]
        }
        if (other) a.userData.won = beats(a.userData.pair.sign, other.userData.pair.sign)
      }
    },
  }
}
