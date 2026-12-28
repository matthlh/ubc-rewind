// A lobby that runs in its host's browser. The rules are the same ones the server uses. What is missing is a server's
// memory: mutes and blocks last as long as the lobby does, and there is nobody to send a report to.
import { Lobbies } from './lobbies.js'
import { Props } from './props.js'
import { makeRooms } from './rooms.js'

export const SEATS = 10 // people in one lobby. The host's own connection sends everything to all of them

export class Keeper {
  constructor(now = Date.now) {
    Object.assign(this, { now, seen: new Map(), closed: new Map(), last: 0 })
  }
  // pass is who they say they are here, from codes.js. It cannot be guessed, and is no use in any other lobby.
  meet(pass, net) {
    const uid = typeof pass === 'string' && /^[\w-]{24}$/.test(pass) ? pass : crypto.randomUUID()
    if (!this.seen.has(uid)) this.seen.set(uid, this.now())
    return { uid, issued: this.seen.get(uid), net, pass: uid }
  }
  out() {
    return 0
  }
  shuts(uid) {
    return [...(this.closed.get(uid)?.values() ?? [])]
  }
  shut(uid, whom, kind, name) {
    if (!this.closed.has(uid)) this.closed.set(uid, new Map())
    this.closed.get(uid).set(whom, { id: ++this.last, whom, kind, name })
  }
  open(uid, whom) {
    this.closed.get(uid)?.delete(whom)
  }
  openOne(uid, id) {
    const whom = this.shuts(uid).find(s => s.id === id)?.whom
    if (whom) this.open(uid, whom)
    return whom
  }
  report() {
    return { no: 'nobody' }
  }
}

// campus and code: which lobby. voice and paths: see rooms.js and props.js. The first to connect is the host.
export function keepLobby({ campus, code, voice, paths, seats = SEATS, ...options }) {
  const lobbies = new Lobbies({ sign: () => '', random: () => '', seats })
  lobbies.own(campus, code)
  return makeRooms({
    campuses: { [campus]: true },
    lobbies,
    safety: new Keeper(),
    props: new Props(undefined, paths),
    voice,
    only: code,
    ...options,
  })
}
