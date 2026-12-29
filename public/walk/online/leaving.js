// A host who leaves for the main menu or for a public server closes their own, so they are asked first.

// A game server older than the site does not close: it passes the server on to the next player, as leaving always did.
// So there is nothing to warn about. Only a server that knows 'close' sends the time.
export const closes = lobby => Boolean(lobby?.hosting && lobby.now)

// What the Private server page offers besides the servers in its list. Someone who hosts one has no use for another, and
// starting it would leave the link they sent leading nowhere.
export const offers = (lobby, others) => ({
  join: (!lobby.open || !lobby.room) && !others,
  start: !lobby.hosting && !(lobby.open && lobby.room),
})

// To a public server, by its code or any with room.
export const goPublic = (game, room) =>
  leaving(game, 'Joining a public server', () => {
    if (closes(game.lobby)) game.others.send({ t: 'close' })
    for (const d of document.querySelectorAll('dialog[open]')) d.close()
    game.lobby.go(room)
  })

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
