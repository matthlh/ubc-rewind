// Keys, mouse and thumbs. Fills game.keys and turns you, and tells movement what you are asking for.
import { codeOf } from './bindings.js'
import { lookHint } from './look-logic.js'
import { JUMP } from '../people/pace.js'
import { VIEWS } from '../people/view-logic.js'

const typing = () => document.activeElement?.matches?.('input, textarea') && document.activeElement.type !== 'range'

// Up off the ground, as Space does. The Jump buttons on a phone (jump.js, and the volleyball pad) use it too. From a bench
// you are not on the ground, so this does nothing there: carry.js jumps you off the top of the E itself.
export function jumpUp(game) {
  if (!game.me.up) game.me.vy = JUMP * (game.cheat.jump ?? 1)
}

// doing: { KeyM: function, ... }, what each key does.
export function listen(game, doing) {
  const { $, canvas, state, me, keys, mods, busy, phone } = game
  const locked = () => document.pointerLockElement === canvas
  // A phone has no V key, so it gets a list in Settings.
  if (phone)
    game.settings?.push({
      name: 'See yourself',
      choices: () => VIEWS,
      on: () => game.view.now,
      set: name => game.view.set(name),
    })
  // Newer browsers also say no through the promise, older ones only with pointerlockerror.
  const refused = lookHint({ doc: document, canvas, phone })
  const grab = () => {
    if (!phone)
      try {
        canvas.requestPointerLock()?.catch?.(refused)
      } catch {
        refused()
      }
  }
  // For a second after Esc the browser won't take the mouse again, so ask twice.
  let again
  const grabBack = () => {
    grab()
    clearTimeout(again)
    if (!phone) again = setTimeout(() => locked() || busy() || typing() || !document.hasFocus() || grab(), 1400)
  }
  addEventListener('keydown', e => {
    if (!state.started || busy() || typing() || e.metaKey || e.ctrlKey) return
    if (e.target.type === 'range' && e.code.startsWith('Arrow')) return
    const code = codeOf(e)
    if (!code) return
    keys.add(code)
    // The space bar also presses whatever button has the keyboard.
    if (code === 'Space' && (e.code !== 'Space' || e.target === document.body || e.target === canvas)) {
      e.preventDefault()
      jumpUp(game)
    }
    if (e.repeat) return
    // Enter opens the chat, and must not also press a button or send the empty box. Other keys must not land in it either.
    if (mods.some(m => m.key?.(code))) return e.preventDefault()
    if (!doing[code]) return
    e.preventDefault()
    doing[code]()
  })
  addEventListener('keyup', e => keys.delete(codeOf(e)))
  addEventListener('blur', () => keys.clear())
  const turn = (dx, dy) => {
    me.yaw -= dx * game.mouse
    me.pitch = Math.max(-1.35, Math.min(1.35, me.pitch - dy * game.mouse))
  }
  document.addEventListener('mousemove', e => {
    if (locked()) turn(e.movementX * 0.0021, e.movementY * 0.0021)
  })
  // Drag to look when the mouse can't be captured, and on touch: left thumb walks, right thumb looks.
  const stick = [0, 0]
  let walkTouch = null
  const drags = new Map()
  canvas.addEventListener('pointerdown', e => {
    if (!state.started || locked()) return
    if (e.pointerType === 'mouse') grab()
    // The browser refuses this while it is locking the mouse, and then it isn't needed.
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {}
    if (e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.45 && walkTouch === null) {
      walkTouch = { id: e.pointerId, x: e.clientX, y: e.clientY }
      Object.assign($('stick').style, { left: `${e.clientX - 56}px`, top: `${e.clientY - 56}px` })
      $('stick').classList.add('on')
    } else drags.set(e.pointerId, [e.clientX, e.clientY])
  })
  canvas.addEventListener('pointermove', e => {
    if (walkTouch?.id === e.pointerId) {
      const dx = e.clientX - walkTouch.x,
        dy = e.clientY - walkTouch.y,
        d = Math.hypot(dx, dy),
        k = Math.min(1, d / 52) / (d || 1)
      stick[0] = dx * k
      stick[1] = dy * k
      $('stick').firstElementChild.style.transform = `translate(${stick[0] * 40}px, ${stick[1] * 40}px)`
    } else if (drags.has(e.pointerId) && !locked()) {
      const [x, y] = drags.get(e.pointerId)
      turn((e.clientX - x) * 0.0045, (e.clientY - y) * 0.0045)
      drags.set(e.pointerId, [e.clientX, e.clientY])
    }
  })
  for (const type of ['pointerup', 'pointercancel'])
    canvas.addEventListener(type, e => {
      if (walkTouch?.id === e.pointerId) {
        walkTouch = null
        stick.fill(0)
        $('stick').classList.remove('on')
        // Back to its corner. See touch.css
        Object.assign($('stick').style, { left: '', top: '' })
        $('stick').firstElementChild.style.transform = ''
      }
      drags.delete(e.pointerId)
    })

  const on = (...k) => k.some(c => keys.has(c))
  return {
    // Back to walking, after a dialog.
    resume() {
      canvas.focus()
      grabBack()
    },
    // f is forward and s is to the right, from -1 to 1.
    wish() {
      const playing = state.started && !busy()
      let f = playing ? on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') - stick[1] : 0,
        s = playing ? on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + stick[0] : 0
      const len = Math.hypot(f, s)
      if (len > 1) {
        f /= len
        s /= len
      }
      return { f, s, run: on('ShiftLeft', 'ShiftRight'), jump: on('Space') }
    },
  }
}
