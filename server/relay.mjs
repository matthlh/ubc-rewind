// What a browser needs to connect voice to someone else's browser. With no settings at all, voice connects directly and
// only reliably on one network. See docs/HOSTING.md.
import { createHmac } from 'node:crypto'
import { read } from './switches.mjs'

const LASTS = 12 * 3600 // seconds a relay login works
const list = v => (v ?? '').split(/[\s,]+/).filter(Boolean)

// Gives an async function that answers { servers, hidden }. hidden means everything goes through the relay, so people
// never see each other's network address. The function has it too, to say so before anyone turns voice on.
const tell = (hidden, servers) => Object.assign(async () => ({ servers: await servers(), hidden }), { hidden })
// VOICE=friends keeps it to private lobbies, so strangers in a public one never connect to each other.
export function voiceSettings(env = process.env, options) {
  const said = read(env, 'VOICE', ['friends'], options?.warn)
  if (said === 'off') return null
  return Object.assign(ways(env, options), { friends: said === 'friends' })
}
function ways(env, { ask = fetch, now = Date.now } = {}) {
  const stun = list(env.STUN_URLS),
    turn = list(env.TURN_URLS),
    direct = env.VOICE_DIRECT === '1',
    plain = stun.length ? [{ urls: stun }] : []
  if (env.CLOUDFLARE_TURN_KEY && env.CLOUDFLARE_TURN_TOKEN) {
    let have = null,
      until = 0
    return tell(!direct, async () => {
      // One login is shared for an hour, so a crowd turning voice on does not mean a crowd of requests.
      if (now() > until) {
        until = now() + 3600e3
        have = ask(
          `https://rtc.live.cloudflare.com/v1/turn/keys/${env.CLOUDFLARE_TURN_KEY}/credentials/generate-ice-servers`,
          {
            method: 'POST',
            headers: { authorization: `Bearer ${env.CLOUDFLARE_TURN_TOKEN}`, 'content-type': 'application/json' },
            body: JSON.stringify({ ttl: LASTS }),
            signal: AbortSignal.timeout(5000),
          },
        ).then(async r => {
          if (!r.ok) throw new Error(`The voice relay said ${r.status}`)
          return (await r.json()).iceServers
        })
        have.catch(() => (until = 0))
      }
      return [await have].flat()
    })
  }
  if (turn.length && env.TURN_SECRET)
    // The login coturn makes from a shared secret: a time it ends, signed.
    return tell(!direct, async () => {
      const username = String(Math.floor(now() / 1000) + LASTS),
        credential = createHmac('sha1', env.TURN_SECRET).update(username).digest('base64')
      return [...plain, { urls: turn, username, credential }]
    })
  return tell(false, async () => plain)
}
