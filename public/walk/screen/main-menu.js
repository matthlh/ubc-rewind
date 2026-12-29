// Back to the start screen without loading campus again: you leave your server, everyone there sees you go, and Start brings
// you in again. menu.js shows Main menu when there is a game.mainMenu().
export default function make(game) {
  const { $, el, others, state, body, id } = game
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
  function ask() {
    const answer = (textContent, className, act) =>
      el('button', {
        ...{ type: 'button', textContent, className },
        onclick: () => {
          $('card').close()
          act?.()
        },
      })
    game.card(
      'Close your server?',
      el('p', { textContent: 'You host this private server. Going to the main menu closes it for everyone in it.' }),
      el(
        'div',
        { className: 'people-do' },
        answer('Close it and go', 'primary', go),
        answer('Keep playing', 'people-button'),
      ),
    )
  }
  game.mainMenu = () => {
    if (!state.started) return
    game.closePhone?.()
    game.closeMenu?.()
    // A game server older than the site does not close: it passes the server on to the next player, as leaving always did.
    // So there is nothing to warn about. Only a server that knows 'close' sends the time.
    if (game.lobby?.hosting && game.lobby.now) ask()
    else go()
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
