// Players over WebSockets. What they may do and hear is in public/walk/online/rooms.js.
import { WebSocketServer } from 'ws'
import { Lobbies } from './lobbies.mjs'
import { Props } from './props.mjs'
import { makeRooms, PULSE } from '../public/walk/online/rooms.js'

const CROWD = 600 // connections at once
const PER_LINE = 200 // connections at once from one network address. A whole residence can share one
const STEP = 1000 // ms between the points of a trail

// The visitor's network address. header is where a proxy in front puts it, such as x-forwarded-for. Leave it out if there
// is none. The last address in it is the one our own proxy wrote. Anything before that came from the visitor.
export const addressOf = (req, header) =>
  (header &&
    String(req.headers[header] ?? '')
      .split(',')
      .at(-1)
      .trim()) ||
  req.socket.remoteAddress ||
  ''

// Only pages from this same site, or from one of sites, may connect: a list such as "https://a.example, https://b.example".
export function welcome({ headers: { origin, host } }, sites = '') {
  if (!origin || !URL.canParse(origin)) return false
  return new URL(origin).host === host || sites.split(/[\s,]+/).includes(origin)
}

// safety: a Safety from reports.mjs. voice: from relay.mjs, or null for no voice.
export function goLive(server, { campuses, safety, voice = null, onWalk, ...options }) {
  const { crowd = CROWD, perLine = PER_LINE, step = STEP, header, sites, seats, fill, hello, chat } = options
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 }),
    lobbies = new Lobbies({ key: safety.key, seats, fill, now: safety.now }),
    rooms = makeRooms({ campuses, lobbies, safety, props: new Props(), voice, onWalk, hello, chat }),
    lines = new Map() // how many connections each network address has

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {})
    if (req.url !== '/live' || !welcome(req, sites) || wss.clients.size >= crowd) return socket.destroy()
    const address = addressOf(req, header)
    if ((lines.get(address) ?? 0) >= perLine) return socket.destroy()
    wss.handleUpgrade(req, socket, head, ws => {
      lines.set(address, (lines.get(address) ?? 0) + 1)
      const line = rooms.connect(ws, address)
      ws.alive = true
      // Browsers answer these by themselves, even while the page is busy.
      ws.probe = n => ws.ping(String(n))
      ws.on('pong', data => {
        ws.alive = true
        line.pong(Number(data))
      })
      ws.on('error', () => {})
      ws.on('message', line.hear)
      ws.on('close', () => {
        const left = lines.get(address) - 1
        if (left) lines.set(address, left)
        else lines.delete(address)
        line.gone()
      })
    })
  })

  function check() {
    for (const ws of wss.clients) {
      if (!ws.alive) ws.terminate()
      else {
        ws.alive = false
        ws.ping()
      }
    }
  }
  const timers = [setInterval(rooms.round, PULSE), setInterval(rooms.breadcrumbs, step), setInterval(check, 20000)]
  let stopped = false
  return {
    tell: rooms.tell,
    sendOut: rooms.sendOut,
    lobbies: campus => lobbies.list(campus),
    // No room for one more connection.
    get full() {
      return wss.clients.size >= crowd
    },
    get size() {
      return rooms.size
    },
    stop() {
      if (stopped) return
      stopped = true
      timers.forEach(clearInterval)
      // Keep the walks of everyone still here, while there is somewhere to put them.
      rooms.empty()
      for (const ws of wss.clients) ws.terminate()
      wss.close()
    },
  }
}
