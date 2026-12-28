// A server of our own on a free port, with an empty data folder. Both go when the test does.
import { mkdtemp, rm } from 'node:fs/promises'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import WebSocket from 'ws'
import { createApp } from '../../server/app.mjs'

export async function serve(t, options) {
  const dir = await mkdtemp(join(tmpdir(), 'rewind-')),
    app = createApp({ ...options, dataDir: dir })
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(async () => {
    await app.stop()
    await rm(dir, { recursive: true })
  })
  const { port } = app.address(),
    base = `http://127.0.0.1:${port}`
  return { app, dir, port, base, player: options => player(port, base, options) }
}

export const wait = ms => new Promise(done => setTimeout(done, ms))
export async function until(check, what = 'that', tries = 150) {
  for (let i = 0; i < tries; i++) {
    const got = check()
    if (got) return got
    await wait(20)
  }
  throw new Error(`waited too long for ${what}`)
}

// Someone walking around. got is everything they have heard. from: their network address, if the server reads the header.
async function player(port, origin, { hi = true, from, ...who } = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/live`, { origin, headers: from && { 'x-forwarded-for': from } }),
    got = [],
    send = m => ws.send(typeof m === 'string' ? m : JSON.stringify(m))
  ws.on('message', m => got.push(JSON.parse(m)))
  ws.on('error', () => {})
  await once(ws, 'open')
  if (hi) send({ t: 'hi', campus: 'ubcv', name: '', look: 5, ...who })
  return { ws, got, send, heard: t => until(() => got.find(m => m.t === t), `"${t}"`) }
}

export function form(fields, file) {
  const data = new FormData()
  for (const [k, v] of Object.entries({ campus: 'ubcv', kind: 'outside', year: 1999, permission: 'yes', ...fields }))
    data.set(k, String(v))
  if (file) data.set('file', file, 'x')
  return data
}
