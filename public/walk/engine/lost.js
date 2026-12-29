// A device can take the graphics away from a page, for example a phone short of memory while you are in another app. The
// picture then stops. It can't be put back together: sendOnce in land.js lets go of the ground and the buildings once they
// are drawn, to save memory. So this says what happened, and offers the one thing that helps.
export default function make(game) {
  const { canvas, el, renderer } = game
  const say = () =>
    game.card(
      'The picture stopped',
      el('p', { textContent: 'Your device stopped drawing campus. Reload the game to carry on.' }),
      el('button', {
        type: 'button',
        className: 'primary',
        textContent: 'Reload',
        onclick: () => location.reload(),
      }),
    )
  canvas.addEventListener('webglcontextlost', say)
  // It may have happened while campus was loading.
  if (renderer.getContext().isContextLost()) say()
  return {}
}
