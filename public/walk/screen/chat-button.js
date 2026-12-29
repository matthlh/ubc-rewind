// A Chat button on phones, which have no Enter key to open the chat box. Tapping it opens the box and brings up the
// keyboard. Tapping it again while the box is open closes it without sending, since a phone has no Esc either.
// Like the other touch buttons it is put away while you ride.
export default function make(game) {
  const { $, phone } = game
  if (!phone) return {}
  const talk = $('talk'),
    button = game.button('Chat', () => {
      if (talk.hidden) return game.talk()
      talk.hidden = true
      game.resume()
    })
  button.setAttribute('aria-pressed', false)
  let open = false
  return {
    update() {
      if (open === !talk.hidden) return
      open = !talk.hidden
      button.setAttribute('aria-pressed', open)
    },
  }
}
