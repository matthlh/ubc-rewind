// What the game tells PostHog about how it is used: which events, what goes in one, and what never does. usage.js sends them.
// No names, no chat, no photos, nowhere on campus, and nothing after the # or ? in the address, where the lobby is.

// Where events go. scripts/build-site.mjs lets the page talk to this address, and only when there is a key.
export const HOST = 'https://us.i.posthog.com'
export const CAPTURE = `${HOST}/i/v0/e/`

// A PostHog project key, or '' for anything else. It is public: every visitor's browser sends it.
export const keyOf = text => (/^phc_[A-Za-z0-9]{20,80}$/.test(text) ? text : '')

// A browser that asks not to be followed sends nothing.
export const asksNot = nav => nav?.doNotTrack === '1' || nav?.globalPrivacyControl === true

// Which kind of play, from game.lobby. Before the server has let you in, and after the line drops, you walk alone.
export const playOf = (lobby, connected) => (!connected || !lobby?.id ? 'alone' : lobby.open ? 'public' : 'private')

// The site someone came from, such as 'www.reddit.com'. '' for none, or for our own pages.
export function cameFrom(referrer, host) {
  try {
    const from = new URL(referrer).host
    return from === host ? '' : from
  } catch {
    return ''
  }
}

// An id that sorts by when it was made (a version 7 UUID), which is what PostHog wants for a visit.
// bytes: 16 random ones.
export function idAt(ms, bytes) {
  const b = [...bytes]
  for (let i = 5, t = ms; i >= 0; i--, t = Math.floor(t / 256)) b[i] = t % 256
  b[6] = (b[6] & 0x0f) | 0x70
  b[8] = (b[8] & 0x3f) | 0x80
  const hex = b.map(n => n.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

// What is posted for one event. about goes with every event, and a function in it is asked each time.
// page: { origin, host, pathname } and nothing else of the address.
export function eventOf({ key, who, visit, name, props = {}, about = {}, page, at }) {
  const said = Object.fromEntries(Object.entries(about).map(([k, v]) => [k, typeof v === 'function' ? v() : v]))
  return {
    api_key: key,
    event: name,
    distinct_id: who,
    timestamp: new Date(at).toISOString(),
    properties: {
      ...said,
      ...props,
      $session_id: visit,
      $current_url: page.origin + page.pathname,
      $host: page.host,
      $pathname: page.pathname,
      $lib: 'ubc-rewind',
      $process_person_profile: false, // no profile of anyone is kept
      $geoip_disable: true, // and no town is looked up from their network address
    },
  }
}

// A file's address without what follows ? or #.
const bare = file => String(file ?? '').replace(/[?#].*$/, '')
const frame = (name, file, line, column) => ({
  platform: 'custom',
  lang: 'javascript',
  function: name || '?',
  filename: bare(file),
  lineno: Number(line),
  colno: Number(column),
  in_app: !/\/vendor\//.test(file),
})
// The lines of a stack, as Chrome writes them ("at name (file:1:2)") or Firefox and Safari do ("name@file:1:2").
export function framesOf(stack = '') {
  const frames = []
  for (const line of String(stack).split('\n')) {
    const m = /^\s*at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?\s*$/.exec(line) ?? /^(.*?)@(.+?):(\d+):(\d+)\s*$/.exec(line)
    if (m) frames.push(frame(...m.slice(1)))
  }
  return frames.slice(0, 30)
}
// What an error says, without what it quotes. A browser quotes the text it could not read, which may be someone's words, and
// an address in it may end in a lobby.
export const saidBy = thrown =>
  String(thrown?.message ?? thrown ?? '')
    .replace(/"[^"]*"|'[^']*'|`[^`]*`/g, '…')
    .replace(/([a-z]+:\/\/[^\s?#]*)[?#]\S*/gi, '$1')
    .slice(0, 300)
// What goes with an $exception event. thrown is whatever was thrown, which need not be an Error.
// at: { file, line, column } when the browser said where and there is no stack. handled: the game caught it and carried on.
export function errorOf(thrown, { at, handled = false } = {}) {
  let frames = framesOf(thrown?.stack)
  if (!frames.length && at?.file) frames = [frame('', at.file, at.line, at.column)]
  return {
    $exception_list: [
      {
        type: thrown?.name || 'Error',
        value: saidBy(thrown),
        mechanism: { handled, synthetic: false },
        stacktrace: { type: 'raw', frames },
      },
    ],
    $exception_level: 'error',
  }
}

// One broken thing can throw sixty times a second. Each different error is sent once a visit, and ten at most.
export class Once {
  seen = new Set()
  ok(what) {
    if (this.seen.has(what) || this.seen.size >= 10) return false
    this.seen.add(what)
    return true
  }
}
