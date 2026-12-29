// A host who leaves for the main menu or for a public server closes their own, so they are asked first.

// A game server older than the site does not close: it passes the server on to the next player, as leaving always did.
// So there is nothing to warn about. Only a server that knows 'close' sends the time.
export const closes = lobby => Boolean(lobby?.hosting && lobby.now)

// Runs go() at once, or for a host only if they say so. what is where they are going, as the start of a sentence.
export function leaving(game, what, go) {
  if (!closes(game.lobby)) return go()
  const { $, el } = game,
    answer = (textContent, className, act, more) =>
      el('button', {
        ...{ type: 'button', textContent, className, ...more },
        onclick: () => {
          $('card').close()
          act?.()
        },
      })
  game.card(
    { title: 'Close your server?', corner: false },
    el('p', { textContent: `You host this private server. ${what} closes it for everyone in it.` }),
    el(
      'div',
      { className: 'people-do' },
      answer('Close it and go', 'primary', go),
      // Enter keeps the server.
      answer('Keep playing', 'people-button', null, { autofocus: true }),
    ),
  )
}
