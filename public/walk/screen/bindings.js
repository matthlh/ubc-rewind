// Which key does what. The game is written with its own keys, the ones below in KEYS. A player can swap any of them, so every
// listener asks codeOf(event) which of the game's keys was meant, and every text asks keyName(code) what to call it.
import { store } from '../engine/store.js'

const SAVED = 'rewind-swaps' // not 'rewind-keys', which is whether the hint line shows
// The game's own key, the group it is listed under, and what it does. Movement also works with the arrows, which stay put.
export const KEYS = [
  ['KeyW', 'Move', 'Walk forward'],
  ['KeyS', 'Move', 'Walk back'],
  ['KeyA', 'Move', 'Walk left'],
  ['KeyD', 'Move', 'Walk right'],
  ['Comma', 'Move', 'Turn left'],
  ['Period', 'Move', 'Turn right'],
  ['ShiftLeft', 'Move', 'Run'],
  ['Space', 'Move', 'Jump'],
  ['KeyC', 'Move', 'Crouch'],
  ['KeyE', 'Actions', 'Use what is in front of you'],
  ['KeyQ', 'Actions', 'Drop what you hold, or ring a bike bell'],
  ['KeyT', 'Actions', 'Emotes'],
  ['KeyF', 'Actions', 'Push'],
  ['KeyX', 'Actions', 'Flop over'],
  ['Enter', 'People', 'Chat'],
  ['KeyY', 'People', 'Microphone on or off'],
  ['Tab', 'People', 'See who is here'],
  ['KeyJ', 'People', 'Connect, once a full campus has room'],
  ['KeyI', 'Get around', 'Phone'],
  ['KeyM', 'Get around', 'Map'],
  ['KeyO', 'Get around', 'Achievements'],
  ['KeyV', 'Get around', 'See yourself from behind, then from the front'],
  ['KeyB', 'Get around', 'Suggest something, or report a bug'],
  ['KeyN', 'Get around', 'Skip to the next class change'],
  ['KeyR', 'Get around', 'Rewind campus alone or as host of a private lobby'],
  ['KeyL', 'Get around', 'Spots'],
  ['KeyG', 'Get around', 'Skip the tour'],
  ['Digit1', 'Volleyball', 'Advanced: set left'],
  ['Digit2', 'Volleyball', 'Advanced: set the middle, and again for 31 or 61'],
  ['Digit3', 'Volleyball', 'Advanced: set right'],
  ['Digit4', 'Volleyball', 'Advanced: set the pipe'],
  ['KeyP', 'Volleyball', 'Your position, Beginner or Advanced, and the teams'],
]
const OURS = new Set(KEYS.map(k => k[0]))
// Esc opens the menu, where keys are changed, so it can't be given away. The arrows always walk, and ` is the developer tools with ?dev.
// Nor can keys the browser or the system keeps, such as F5.
const FIXED = new Set([
  ...['Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backquote', 'ContextMenu', ''],
  ...['MetaLeft', 'MetaRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'Unidentified'],
])
export const canUse = physical => typeof physical === 'string' && !FIXED.has(physical) && !/^F\d+$/.test(physical)

// swapped: { game key: the key the player presses for it }. Only what differs is kept.
let swapped = {},
  back = new Map()
const changed = new Set()
function use(next) {
  swapped = Object.fromEntries(Object.entries(next ?? {}).filter(([k, v]) => OURS.has(k) && v !== k && canUse(v)))
  back = new Map(Object.entries(swapped).map(([k, v]) => [v, k]))
}
use(store.get(SAVED, {}))
const settle = () => {
  store.set(SAVED, swapped)
  nameCaps()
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
export const isOurs = code => OURS.has(code)

// A drawn key. It keeps its name right when keys change, as does any <kbd data-key="KeyE"> in index.html.
export function keyCap(code, node = document.createElement('kbd')) {
  node.dataset.key = code
  node.textContent = code.split(' ').map(keyName).join(' ')
  return node
}
export function nameCaps() {
  for (const node of globalThis.document?.querySelectorAll('kbd[data-key]') ?? []) keyCap(node.dataset.key, node)
}

// Give a job a new key. If another job had it, the two trade places, so nothing is ever left without a key.
export function rebind(code, physical) {
  if (!OURS.has(code) || !canUse(physical)) return false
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
