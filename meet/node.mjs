// The introductions on any computer: node meet/node.mjs. For trying things out, or if you would rather not use Cloudflare.
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { WebSocketServer } from 'ws'
import { addressOf } from '../server/live.mjs'
import { isCode } from '../public/walk/online/codes.js'
import { voiceSettings } from '../server/relay.mjs'
import { allowed, heard, netOf, ROOM } from './room.mjs'

// sites: see allowed in room.mjs. ways: from relay.mjs. header: see live.mjs.
export function createMeet({ sites = '*', ways = null, header } = {}) {
  const lobbies = new Map(), // code: a Set of everyone being introduced there
    wss = new WebSocketServer({ noServer: true, maxPayload: 16384 }),
    app = createServer((req, res) => res.writeHead(404).end('This introduces players of UBC Rewind to each other.\n'))
  app.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {})
    const code = req.url.slice(1)
    if (!isCode(code) || !allowed(req.headers.origin, sites) || lobbies.get(code)?.size >= ROOM) return socket.destroy()
    wss.handleUpgrade(req, socket, head, async ws => {
      if (!lobbies.has(code)) lobbies.set(code, new Set())
      const here = lobbies.get(code),
        me = {
          info: { id: randomUUID().slice(0, 8) },
          keep(info) {
            me.info = info
          },
          send: m => ws.readyState === 1 && ws.send(JSON.stringify(m)),
          close: () => ws.close(),
        }
      here.add(me)
      // One message at a time, in the order they came.
      let turn = netOf(code, addressOf(req, header)).then(async net => {
        me.info.net = net
        me.send({ t: 'ice', ...((await ways?.()) ?? { servers: [], hidden: false }) })
      })
      turn.catch(() => ws.close())
      ws.on('message', data => {
        const raw = String(data)
        if (raw === 'ping') return ws.send('pong')
        turn = turn.then(() => heard(me, raw, { code, all: () => [...here] })).catch(() => ws.close())
      })
      ws.on('error', () => {})
      ws.on('close', () => {
        here.delete(me)
        if (!here.size) lobbies.delete(code)
      })
    })
  })
  app.stop = () => {
    for (const ws of wss.clients) ws.terminate()
    app.close()
  }
  return app
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { env } = process,
    port = Number(env.PORT || 4174)
  createMeet({ sites: env.SITES || '*', ways: voiceSettings(env), header: env.ADDRESS_HEADER?.toLowerCase() }).listen(
    port,
    env.HOST || '127.0.0.1',
    () => console.log(`Introductions are at ws://localhost:${port}`),
  )
}
