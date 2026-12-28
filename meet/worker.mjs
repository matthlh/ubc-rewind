// The introductions on Cloudflare Workers. Each lobby is one Durable Object, which sleeps, and costs nothing, while nobody is
// joining. Settings are in wrangler.jsonc. How to put it online is in docs/HOSTING.md.
import { DurableObject } from 'cloudflare:workers'
import { isCode } from '../public/walk/online/codes.js'
import { voiceSettings } from '../server/relay.mjs'
import { allowed, heard, netOf, ROOM } from './room.mjs'

let ways // shared by everyone this copy of the worker looks after, so a relay login is not asked for each time
const wrap = ws => ({
  ws,
  get info() {
    return ws.deserializeAttachment() ?? {}
  },
  keep: info => ws.serializeAttachment(info),
  send(m) {
    try {
      ws.send(JSON.stringify(m))
    } catch {} // they have just left
  },
  close() {
    try {
      ws.close(1000)
    } catch {}
  },
})

export class Meeting extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    // Answered without waking up.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }
  async fetch(request) {
    const code = new URL(request.url).pathname.slice(1)
    if (this.ctx.getWebSockets().length >= ROOM) return new Response('Busy', { status: 503 })
    const { 0: theirs, 1: ours } = new WebSocketPair(),
      info = {
        id: crypto.randomUUID().slice(0, 8),
        code,
        net: await netOf(code, request.headers.get('cf-connecting-ip') ?? ''),
      }
    this.ctx.acceptWebSocket(ours)
    const me = wrap(ours)
    me.keep(info)
    ways ??= voiceSettings(this.env)
    const { servers, hidden } = await (ways?.() ?? { servers: [], hidden: false })
    me.send({ t: 'ice', servers, hidden })
    return new Response(null, { status: 101, webSocket: theirs })
  }
  async webSocketMessage(ws, raw) {
    const me = wrap(ws),
      all = () => this.ctx.getWebSockets().map(w => (w === ws ? me : wrap(w)))
    await heard(me, raw, { code: me.info.code, all })
  }
  webSocketError() {}
}

export default {
  async fetch(request, env) {
    const code = new URL(request.url).pathname.slice(1)
    if (!isCode(code) || request.headers.get('upgrade') !== 'websocket')
      return new Response('This introduces players of UBC Rewind to each other. There is nothing to see here.\n', {
        status: 404,
      })
    if (!allowed(request.headers.get('origin'), env.SITES)) return new Response('Not allowed', { status: 403 })
    return env.LOBBIES.get(env.LOBBIES.idFromName(code)).fetch(request)
  },
}
