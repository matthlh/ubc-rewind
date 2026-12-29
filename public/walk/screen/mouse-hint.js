// Tells a new player on a computer that a click gives the mouse to the game and Esc takes it back. Said once, then never again.
// Pressing Start usually takes the mouse already, but not if it was pressed before campus was ready.
const SAVED = 'rewind-mouse-told', // not 'rewind-mouse', which is the mouse speed
  SETTLE = 0.5, // seconds the browser gets to hand over the mouse
  STAY = 7 // seconds the line stays when there is nothing to click

export function mouseHint({ $, el, state, store, canvas, phone, busy }) {
  if (phone) return () => {}
  const held = () => document.pointerLockElement === canvas,
    line = el('p', { className: 'mouse-hint', hidden: true })
  $('hud').append(line)
  let settle = SETTLE,
    left = STAY,
    clicking = false, // waiting for the first click
    done = false
  function finish() {
    done = true
    line.hidden = true
    store.set(SAVED, true)
  }
  function begin() {
    clicking = !held()
    // The line of keys says it too, until the mouse is taken. menu.js takes this off again.
    if (clicking) document.body.classList.add('loose')
    if (store.get(SAVED, false)) return finish()
    line.textContent = `${clicking ? 'Click to look around with your mouse.' : 'Move your mouse to look around.'} Press Esc to free your mouse and open the menu.`
    line.hidden = false
  }
  // Any click will do. Where the browser won't hand over the mouse, you drag to look instead.
  canvas.addEventListener('pointerdown', () => !line.hidden && clicking && finish())

  // Every frame.
  return dt => {
    if (done || !state.started || busy()) return
    if (line.hidden) {
      if ((settle -= dt) < 0) begin()
    } else if (clicking ? held() : !held() || (left -= dt) < 0) finish()
  }
}
