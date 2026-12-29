// Starts the game server with the settings it is given: npm start.
import { createApp } from './app.mjs'
import { voiceSettings } from './relay.mjs'
import { read } from './switches.mjs'

// Every setting is explained in docs/HOSTING.md.
const { env } = process,
  port = Number(env.PORT || 4173),
  host = env.HOST || '127.0.0.1' // only this computer, unless told otherwise
const app = createApp({
  ...(env.DATA_DIR && { dataDir: env.DATA_DIR }),
  secret: env.ADMIN_SECRET ?? '',
  posts: read(env, 'POSTS') === 'on',
  voice: voiceSettings(env),
  players: {
    ...(env.MAX_PLAYERS && { crowd: Number(env.MAX_PLAYERS) }),
    ...(env.MAX_PER_ADDRESS && { perLine: Number(env.MAX_PER_ADDRESS) }),
    ...(env.SITES && { sites: env.SITES }),
    ...(env.ADDRESS_HEADER && { header: env.ADDRESS_HEADER.toLowerCase() }),
  },
})
app.listen(port, host, () => console.log(`UBC Rewind is at http://localhost:${port}`))
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, async () => {
    await app.stop()
    process.exit()
  })
