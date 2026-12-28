// Lobbies on a server, where codes are signed with a key only it has. The rules are in public/walk/online/lobbies.js.
import { createHmac, randomBytes } from 'node:crypto'
import { Lobbies as Rules } from '../public/walk/online/lobbies.js'

export { isSame, SAME_LINE } from '../public/walk/online/lobbies.js'
export class Lobbies extends Rules {
  constructor({ key, ...options }) {
    super({
      sign: text => createHmac('sha256', key).update(text).digest('base64url').slice(0, 6),
      random: () => randomBytes(6).toString('base64url'),
      ...options,
    })
  }
}
