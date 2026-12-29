// Mouths that move while people talk. Everything else about a face comes from what that person is doing, so it is worked out
// where they move: faces-logic.js has the rules, limbs-motion.js asks it, and faces-shape.js has the drawings.
export default function make(game) {
  return {
    update() {
      // Without a server there is no voice. Once you stop hearing people, voice.js no longer keeps track of who is talking.
      const heard = id => Boolean(game.voice?.listening && game.voice.talking(id))
      game.body.userData.talking = heard(game.lobby?.id)
      for (const [id, { body }] of game.others.people) body.userData.talking = heard(id)
    },
  }
}
