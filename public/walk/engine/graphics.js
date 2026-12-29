// The graphics level this browser uses, and changing it while you play. main.js asks for it before anything is drawn.
import { below, isLevel, LEVELS, levelOf, meaning, Pace, retry, Struggle, suits, waits } from './graphics-logic.js'
import { store } from './store.js'

const CHOICE = 'rewind-graphics', // what the player picked: 'auto' or a level
  FOUND = 'rewind-graphics-auto', // the level Auto settled on
  DOWN = 'rewind-graphics-down' // when Auto last stepped down, and how many times it has

// Asks a throwaway canvas, because the real one has to know about smooth edges before it is made.
function chip() {
  const gl = document.createElement('canvas').getContext('webgl2')
  if (!gl) return ''
  const more = gl.getExtension('WEBGL_debug_renderer_info'),
    name = gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return String(name)
}

export function readGraphics(phone, toast) {
  let choice = store.get(CHOICE, 'auto'),
    found = store.get(FOUND, null)
  if (!isLevel(choice)) choice = 'auto'
  const guess = () =>
      suits({ phone, gpu: chip(), memory: navigator.deviceMemory, cores: navigator.hardwareConcurrency }),
    best = isLevel(found) ? retry(found, guess(), store.get(DOWN, null), Date.now()) : guess()
  if (best !== found) store.set(FOUND, (found = best))
  const now = () => (choice === 'auto' ? found : choice),
    opened = levelOf(now(), phone),
    pace = new Pace(),
    struggle = new Struggle()
  const graphics = {
    level: opened, // the numbers in use
    opened, // the ones the game was loaded with
    gap: 1000 / opened.fps,
    changed() {}, // main.js sets this
    // True if this frame should be drawn. calm: a menu is up, so half as many will do.
    due(time, calm) {
      graphics.gap = 1000 / (calm ? 30 : graphics.level.fps)
      return pace.draw(time, graphics.gap)
    },
    // Auto steps down by itself on a computer that can't keep up.
    took(ms) {
      // Browsers slow down a page behind another window, which looks just like a slow computer.
      if (!document.hasFocus()) return struggle.clear()
      if (!struggle.frame(ms, graphics.gap) || choice !== 'auto' || !below(found)) return
      store.set(FOUND, (found = below(found)))
      store.set(DOWN, { at: Date.now(), times: (Number(store.get(DOWN, null)?.times) || 0) + 1 })
      use()
      if (waits(graphics.level, opened))
        toast(`Graphics turned down to ${graphics.level.name}. If it’s still slow, reload the page.`)
    },
    rest: () => struggle.clear(),
  }
  function use() {
    graphics.level = levelOf(now(), phone)
    struggle.clear()
    graphics.changed(graphics.level)
  }
  // The line in Settings.
  graphics.setting = () => ({
    id: 'graphics',
    name: 'Graphics',
    choices: () => [['auto', `Auto (${LEVELS[found].name})`], ...Object.entries(LEVELS).map(([id, l]) => [id, l.name])],
    on: () => choice,
    about: () => meaning(choice, phone),
    set(id) {
      store.set(CHOICE, (choice = id))
      use()
      if (waits(graphics.level, opened)) toast('Some graphics settings take effect when you next open the game.')
    },
  })
  return graphics
}
