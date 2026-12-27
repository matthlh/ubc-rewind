// Which key does what. The game is written with its own keys, the ones below in KEYS. A player can swap any of them, so every
// listener asks codeOf(event) which of the game's keys was meant, and every text asks keyName(code) what to call it.
import { store } from './store.js'

const SAVED = 'rewind-swaps'
// The game's own key, the group it is listed under, and what it does. Movement also works with the arrows, which stay put.
export const KEYS = [
  ['KeyW', 'Move', 'Walk forward'],
  ['KeyS', 'Move', 'Walk back'],
  ['KeyA', 'Move', 'Walk left'],
  ['KeyD', 'Move', 'Walk right'],
  ['ShiftLeft', 'Move', 'Run'],
  ['Space', 'Move', 'Jump'],
  ['KeyE', 'Do things', 'Use what is in front of you'],
  ['KeyQ', 'Do things', 'Drop what you hold, or ring a bike bell'],
  ['KeyT', 'Do things', 'Emotes'],
  ['KeyF', 'Do things', 'Push'],
  ['KeyX', 'Do things', 'Flop over'],
  ['Enter', 'People', 'Chat'],
  ['KeyY', 'People', 'Microphone on or off'],
  ['Tab', 'People', 'See who is here'],
  ['KeyI', 'Get around', 'Phone'],
  ['KeyM', 'Get around', 'Map'],
  ['KeyO', 'Get around', 'Achievements'],
  ['KeyV', 'Get around', 'See yourself'],
  ['KeyN', 'Get around', 'Skip to the next class change'],
  ['KeyL', 'Get around', 'Spots'],
  ['KeyG', 'Get around', 'Skip the tour, or quit a race'],
]
const OURS = new Set(KEYS.map(k => k[0]))
// Esc opens the menu, where keys are changed, so it can't be given away. Nor can keys the browser or the system keeps.
export const FIXED = new Set(['Escape', 'MetaLeft', 'MetaRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight'])

// swapped: { game key: the key the player presses for it }. Only what differs is kept.
let swapped = {},
  back = new Map()
const changed = new Set()
function use(next) {
  swapped = Object.fromEntries(
    Object.entries(next ?? {}).filter(([k, v]) => OURS.has(k) && typeof v === 'string' && v !== k && !FIXED.has(v)),
  )
  back = new Map(Object.entries(swapped).map(([k, v]) => [v, k]))
}
use(store.get(SAVED, {}))
const settle = () => {
  store.set(SAVED, swapped)
  for (const f of changed) f()
}

// The key a player presses for one of the game's keys.
export const pressed = code => swapped[code] ?? code
// Which of the game's keys this press means. A key whose job moved elsewhere means nothing until it gets a new one.
export function meant(physical) {
  if (back.has(physical)) return back.get(physical)
  return physical in swapped ? '' : physical
}
export const codeOf = e => meant(e.code)
const NAMES = { ShiftLeft: 'Shift', ShiftRight: 'Right Shift', Escape: 'Esc', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backslash: '\\', Comma: ',', Period: '.', Slash: '/', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', CapsLock: 'Caps Lock' } // prettier-ignore
export const nameOf = physical => NAMES[physical] ?? physical.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Pad ')
// What to call one of the game's keys in a sentence.
export const keyName = code => nameOf(pressed(code))

// Give a job a new key. If another job had it, the two trade places, so nothing is ever left without a key.
export function rebind(code, physical) {
  if (!OURS.has(code) || FIXED.has(physical)) return false
  const other = meant(physical),
    mine = pressed(code),
    next = { ...swapped, [code]: physical }
  if (OURS.has(other) && other !== code) next[other] = mine
  use(next)
  settle()
  return true
}
export function resetKeys() {
  use({})
  settle()
}
export const onKeys = f => {
  changed.add(f)
  return () => changed.delete(f)
}
