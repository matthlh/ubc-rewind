// Takes the mouse for looking around, and gives it back. controls.js makes it, and menu.js asks it whether losing the mouse
// was the player asking for the menu.
//
// While the game holds the mouse, the browser keeps Esc for itself: it frees the mouse and may not say a key was pressed. So
// an Esc that is still down when the game takes the mouse frees it straight away, and that looks like a new press.
const AGAIN = 1400, // ms. For about a second after Esc the browser won't give the mouse back, so it is asked twice
  MOMENT = 400 // ms after going back to the game in which losing the mouse is still the old press

// refused() is told when the browser says no. idle() is whether you are walking around, with nothing open over it.
export function makeMouse({ canvas, phone, refused, idle }) {
  let again,
    escDown = false,
    waiting = false, // for Esc to be let go
    second = false, // the last ask was the second one
    freed = false, // the game let go of the mouse itself
    until = 0
  const held = () => document.pointerLockElement === canvas,
    settle = () => (until = performance.now() + MOMENT)
  function ask() {
    if (phone) return
    try {
      canvas.requestPointerLock()?.catch?.(refused)
    } catch {
      refused()
    }
  }
  function take() {
    waiting = second = false
    ask()
  }
  function takeTwice() {
    clearTimeout(again)
    take()
    if (!phone)
      again = setTimeout(() => {
        if (held() || !idle() || !document.hasFocus()) return
        second = true
        ask()
      }, AGAIN)
  }
  // Before anything else hears it, since the menu and the cards keep Esc to themselves.
  addEventListener('keydown', e => e.key === 'Escape' && (escDown = true), true)
  addEventListener(
    'keyup',
    e => {
      if (e.key !== 'Escape') return
      escDown = false
      if (waiting && !held() && idle()) takeTwice()
      waiting = false
    },
    true,
  )
  // Another window hears it being let go.
  addEventListener('blur', () => {
    escDown = false
    if (waiting) refused()
    waiting = false
  })
  document.addEventListener('pointerlockchange', () => {
    if (!held()) return
    freed = false
    if (second) settle()
    second = false
  })
  return {
    held,
    take,
    // Back to the game, once Esc is up.
    back() {
      settle()
      if (escDown && !phone) waiting = true
      else takeTwice()
    },
    // For the game to let go of it. Esc is the only other way to lose it, so this never opens the menu.
    free() {
      clearTimeout(again)
      waiting = second = false
      freed = true
      document.exitPointerLock?.()
    },
    // Whether the mouse that was just lost was let go by the player, on purpose.
    letGo: () => !freed && performance.now() >= until,
  }
}
