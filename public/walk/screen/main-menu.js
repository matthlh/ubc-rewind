// Back to the start screen without loading campus again: you leave your server, everyone there sees you go, and Start brings
// you in again. menu.js shows Main menu when there is a game.mainMenu().
import { leaving } from '../online/leaving.js'

export default function make(game) {
  const { others, state, body, id } = game
  let down = false // you were still lying on the ground when you left

  function go() {
    const { lobby } = game,
      back = lobby && !lobby.open && !lobby.hosting ? lobby.room : ''
    // Put everything down while the others can still be told where it is.
    game.ride?.leave(true)
    game.hands?.home()
    game.cheat.fly = false
    if (lobby?.hosting) others.send({ t: 'close' })
    if (lobby) lobby.leave(true)
    else {
      others.quit()
      for (const mod of game.mods) mod.fresh?.()
    }
    down = Boolean(body.userData.limp)
    game.toStart()
    // A guest's way back in, as if they had just opened the invite. Reloading the page takes them there too.
    if (back) location.hash = `#${id}/~${back}`
  }
  game.mainMenu = () => {
    if (!state.started) return
    game.closePhone?.()
    game.closeMenu?.()
    leaving(game, 'Going to the main menu', go)
  }
  return {
    update() {
      if (state.started) return (down = false)
      // Someone knocked over gets up where they fell, so it is back onto the E after that.
      if (down && !body.userData.limp) {
        down = false
        game.toStart()
      }
      // Trying to reach a full or silent server goes on by itself. Not from here.
      if (others.ws) others.quit()
    },
  }
}
