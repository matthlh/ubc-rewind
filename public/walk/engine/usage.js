// Counts how the game is used and which errors players hit, and sends them to PostHog. Only a built site with a key does:
// scripts/build-site.mjs writes the tag. What is sent, and what never is, is in usage-logic.js.
import { store } from './store.js'
import { asksNot, CAPTURE, cameFrom, errorOf, eventOf, idAt, keyOf, Once, playOf } from './usage-logic.js'

// Tests load this file with no page. Then there is no tag, so no key, and nothing below is used.
const tag = name => globalThis.document?.querySelector?.(`meta[name="${name}"]`)?.content ?? ''
const key = asksNot(globalThis.navigator) ? '' : keyOf(tag('rewind-counts'))
const fresh = () => idAt(Date.now(), crypto.getRandomValues(new Uint8Array(16)))
// The same browser next week is the same visitor. It is a random id and says nothing about who they are.
const WHO = 'rewind-visitor'
let who = ''
function visitor() {
  if (!who && !(who = store.get(WHO, ''))) store.set(WHO, (who = fresh()))
  return who
}
const visit = key && fresh()

// Goes with every event from then on: the first ones are sent before the game knows the rest. A function is asked each time.
const about = { version: tag('rewind-version'), from: key && cameFrom(document.referrer, location.host) }
// Seconds since the page was opened.
export const since = () => Math.round(performance.now() / 100) / 10

const sent = new Set() // the names of what was counted this visit
export function track(name, props) {
  if (!key) return
  sent.add(name)
  const { origin, host, pathname } = location,
    body = eventOf({ key, who: visitor(), visit, name, props, about, page: { origin, host, pathname }, at: Date.now() })
  // keepalive: the last one is sent as the page closes. As plain text the browser does not ask PostHog's leave first,
  // which a closing page may not wait for. PostHog reads it the same.
  fetch(CAPTURE, {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {})
}

const once = new Once()
// Something went wrong. thrown is whatever was thrown. Say handled: false for one nobody caught.
export function broke(thrown, { at, handled = true } = {}) {
  const props = errorOf(thrown, { at, handled })
  if (once.ok(`${props.$exception_list[0].type}: ${props.$exception_list[0].value}`)) track('$exception', props)
}
if (key) {
  addEventListener('error', e =>
    broke(e.error ?? e.message, { at: { file: e.filename, line: e.lineno, column: e.colno }, handled: false }),
  )
  addEventListener('unhandledrejection', e => broke(e.reason, { handled: false }))
  // Once: a page the browser keeps for the Back button says it twice.
  addEventListener(
    'pagehide',
    () => track('left', { minutes: Math.round(since() / 6) / 10, walked: sent.has('walk started') }),
    {
      once: true,
    },
  )
}

export default function make(game) {
  about.phone = Boolean(game.phone)
  about.graphics = () => game.graphics?.level.name
  // Counted once for each server you are let into, with which kind it is and never its name. Before that, and after the line
  // drops, you walk alone.
  let room = ''
  game.lobby?.changed.add(() => {
    const play = playOf(game.lobby, game.others.ws?.readyState === 1),
      now = play === 'alone' ? '' : game.lobby.room
    if (now && now !== room) track('server joined', { play })
    room = now
  })
  return {}
}
