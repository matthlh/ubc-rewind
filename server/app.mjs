// The game server: what it answers at each address. index.mjs starts it.
import { timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { makeFiles } from './files.mjs'
import { locate, Problem, receive } from './http.mjs'
import { addressOf, goLive, welcome } from './live.mjs'
import { hash, makeMemories } from './memories.mjs'
import { voiceSettings } from './relay.mjs'
import { Safety } from './reports.mjs'
import { rules, VENDOR } from './site.mjs'
import { readSuggestion, TOO_LONG } from '../public/walk/screen/suggest-logic.js'

const root = fileURLToPath(new URL('..', import.meta.url))

// players: settings for live.mjs, such as crowd, the most connections at once.
// secret: what opens the reports. Without one of 16 letters or more, nobody can read them over the web.
// posts: false stops people leaving photos and notes, so strangers can be let in before there is a review queue.
export function createApp({
  dataDir = join(root, 'data'),
  players = {},
  secret = '',
  voice = voiceSettings({}),
  posts = true,
  safety: limits = {},
} = {}) {
  const mediaDir = join(dataDir, 'media')
  mkdirSync(mediaDir, { recursive: true })
  const db = new DatabaseSync(join(dataDir, 'rewind.db'))
  const safety = new Safety(db, limits)

  const sources = JSON.parse(readFileSync(join(root, 'campuses/sources.json'), 'utf8'))
  const campuses = Object.entries(sources).map(([id, s]) => ({ id, name: s.name, short: s.short }))
  const places = Object.fromEntries(
    campuses.map(({ id }) => {
      const file = JSON.parse(readFileSync(join(root, `public/campuses/${id}.json`), 'utf8'))
      return [id, new Map(file.buildings.features.map(f => [f.properties.id, f.properties]))]
    }),
  )
  const memories = makeMemories({
    db,
    places,
    mediaDir,
    open: posts,
    onAdd: (campus, memory) => live.tell(campus, { t: 'memory', memory }),
  })
  const { sendFile, sendJson } = makeFiles({ forever: mediaDir })

  /* ---------- Reports, for whoever runs the site ---------- */
  function mayRead(req) {
    if (secret.length < 16) throw new Problem(404, 'Not found')
    const sent = Buffer.from(hash(String(req.headers.authorization ?? '').replace(/^Bearer /, '')))
    if (!timingSafeEqual(sent, Buffer.from(hash(secret)))) throw new Problem(401, 'That is not the secret.')
  }
  async function judge(req, id) {
    let asked
    try {
      asked = JSON.parse(await receive(req, () => true, 1000))
    } catch {}
    if (!['done', 'remove', 'lift', 'unfair'].includes(asked?.act)) throw new Problem(400, 'Say what to do.')
    const got = safety.judge(id, asked.act, asked.hours)
    if (!got) throw new Problem(404, 'That report is gone.')
    if (got.until) live.sendOut(got.uid, got.until)
  }

  // What a player wrote in the box in the game. The pass is what the browser shows when it joins: see Safety.meet.
  async function suggest(req) {
    if (!welcome(req, players.sites)) throw new Problem(403, 'Send suggestions from the game.')
    const body = await receive(req, () => true, 8000, TOO_LONG)
    let sent
    try {
      sent = JSON.parse(body)
    } catch {}
    const { ok, no } = readSuggestion(sent)
    if (no) throw new Problem(400, no)
    if (!safety.suggest(safety.meet(sent.pass, addressOf(req, players.header)), ok))
      throw new Problem(429, 'That’s a lot of suggestions. Try again in an hour.')
  }

  const policy = `${rules(readFileSync(join(root, 'public/index.html'), 'utf8'))}; frame-ancestors 'self'`
  const server = createServer(async (req, res) => {
    res.setHeader('x-content-type-options', 'nosniff')
    res.setHeader('referrer-policy', 'same-origin')
    res.setHeader('cross-origin-resource-policy', 'same-origin')
    res.setHeader('content-security-policy', policy)
    const json = (status, value) =>
      res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value))
    try {
      const { path, query } = locate(req.url)
      // What a page on another of our sites may ask for. See SITES in docs/HOSTING.md.
      if (['/api/lobbies', '/api/health', '/api/suggestions'].includes(path)) {
        res.setHeader('vary', 'origin')
        if (welcome(req, players.sites)) res.setHeader('access-control-allow-origin', req.headers.origin)
      }
      if (path === '/api/campuses' && req.method === 'GET') return json(200, campuses)
      if (path === '/api/memories' && req.method === 'GET')
        return await sendJson(req, res, memories.list(query.get('campus') ?? ''))
      if (path === '/api/memories' && req.method === 'POST') return json(201, await memories.add(req))
      if (path === '/api/trails' && req.method === 'GET')
        return await sendJson(req, res, memories.trails(query.get('campus') ?? ''))
      if (path === '/api/lobbies' && req.method === 'GET') return json(200, live.lobbies(query.get('campus') ?? ''))
      if (path === '/api/health' && req.method === 'GET') {
        res.setHeader('cache-control', 'no-store')
        // suggestions: kept for older copies of the game, which asked before showing the box.
        return json(200, { ok: true, people: live.size, full: live.full, suggestions: true })
      }
      if (path === '/api/suggestions') {
        res.setHeader('cache-control', 'no-store')
        if (req.method === 'POST') {
          await suggest(req)
          return json(201, { ok: true })
        }
        if (req.method === 'GET') {
          mayRead(req)
          return json(200, safety.suggestions())
        }
      }
      const report = /^\/api\/reports(?:\/(\d{1,12}))?$/.exec(path)
      if (report) {
        res.setHeader('cache-control', 'no-store')
        mayRead(req)
        if (!report[1] && req.method === 'GET') return json(200, safety.list(query.get('all') === 'yes'))
        if (report[1] && req.method === 'POST') {
          await judge(req, Number(report[1]))
          return json(200, { ok: true })
        }
      }
      const one = /^\/api\/memories\/([\w-]+)$/.exec(path)
      if (one && req.method === 'DELETE') {
        await memories.remove(one[1], String(req.headers['x-memory-token'] ?? ''))
        return json(200, { ok: true })
      }
      if (!['GET', 'HEAD'].includes(req.method)) throw new Problem(405, 'Not allowed')
      if (path.startsWith('/media/')) return await sendFile(req, res, mediaDir, path.slice(7))
      const [, name, rest] = /^\/vendor\/([^/]+)\/(.+)$/.exec(path) ?? []
      if (Object.hasOwn(VENDOR, name)) return await sendFile(req, res, join(root, VENDOR[name]), rest)
      return await sendFile(req, res, join(root, 'public'), path === '/' ? 'index.html' : path)
    } catch (error) {
      if (res.headersSent) return res.destroy()
      if (error instanceof Problem) return json(error.status, { error: error.message })
      console.error(error)
      json(500, { error: 'Something went wrong. Try again.' })
    }
  })
  const live = goLive(server, { ...players, campuses: places, safety, voice, onWalk: memories.keepWalk })
  const daily = setInterval(() => safety.tidy(), 24 * 3600e3)
  daily.unref()
  server.once('close', () => {
    live.stop()
    clearInterval(daily)
    db.close()
  })
  // Open connections would keep close() waiting for ever, so let everyone go first.
  let stopping
  server.stop = () =>
    (stopping ??= new Promise(done => {
      live.stop()
      server.close(done)
      server.closeAllConnections()
    }))
  return server
}
