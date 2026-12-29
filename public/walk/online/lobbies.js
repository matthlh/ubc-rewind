// Lobbies: who shares a campus with whom, and who is in charge of a private one. No sockets here, so it can be tested
// by itself. rooms.js does the sending. The server runs this, and so does a browser that hosts a lobby.
//
// A code says what kind it is: p- public, h- private on a server, b- run by someone's browser. 14 letters follow.

import { isAhead } from '../crowd/clock-logic.js'
import { thisYear, yearIn } from './rewind-logic.js'

const SEATS = 100 // people in one lobby
const KEEP = 10 * 60e3 // ms an empty private lobby remembers who was removed or muted
const IDLE = 500 // empty private lobbies remembered at once
const BACK = 5 * 60e3 // ms a host has to come back and still be host
// How long someone new from the same connection as a removed person is turned away, so clearing the browser does not
// let them straight back in. Short, because everyone on campus Wi-Fi can look like one connection.
export const SAME_LINE = 10 * 60e3

// True if this person is the one who was removed, or is new and on the same connection.
export const isSame = (gone, who, now) =>
  gone.uid === who.uid || (gone.net === who.net && who.issued > gone.at && now < gone.at + SAME_LINE)

class Lobby {
  constructor(code, campus, open, seats) {
    Object.assign(this, { code, campus, open, seats })
    this.people = new Map() // id: person, in the order they came
    this.host = 0 // the id of whoever is in charge. Always 0 in a public lobby
    this.locked = false
    this.year = 0 // the year the host turned campus back to, or 0 for today's
    this.ahead = 0 // minutes the host set the time ahead of now, or 0 for now
    this.hushed = new Set() // uid of everyone the host has muted for all
    this.out = [] // { uid, net, at } of everyone the host has removed
    this.known = new Set() // uid of everyone who has been in, so a lock does not keep them out
    this.away = null // the host who left without handing over, and when
    this.emptied = 0
    this.fixed = false // true if it runs in the host's own browser, so nobody else can be host
  }
  get size() {
    return this.people.size
  }
  // What everyone in it may know.
  rules() {
    const hushed = [...this.people.values()].filter(p => this.hushed.has(p.uid)).map(p => p.id)
    return {
      host: this.host,
      locked: this.locked,
      hushed,
      ...(!this.open && { year: this.year || thisYear(), ahead: this.ahead }),
    }
  }
}

export class Lobbies {
  // fill: public lobbies are topped up to this many, and the last seats are for people who were invited.
  // sign(text) gives 6 letters only we could have made, and random() 8 nobody can guess.
  constructor({ sign, random, seats = SEATS, fill = Math.ceil(seats * 0.9), now = Date.now }) {
    Object.assign(this, { sign, random, seats, fill, now, all: new Map() })
  }
  // Codes are signed, so an invite still works after the server restarts, and nobody can make up their own.
  #sign(code, campus) {
    return this.sign(`lobby ${campus} ${code}`)
  }
  #code(campus, open) {
    const code = (open ? 'p-' : 'h-') + this.random()
    return code + this.#sign(code, campus)
  }
  #real(code, campus) {
    const sign = this.#sign(code.slice(0, -6), campus),
      sent = code.slice(-6)
    // Every letter is compared, so how long it takes says nothing about where the first wrong one is.
    let wrong = sign.length ^ sent.length
    for (let i = 0; i < sign.length; i++) wrong |= sign.charCodeAt(i) ^ sent.charCodeAt(i)
    return wrong === 0
  }
  #make(campus, open, code = this.#code(campus, open)) {
    const lobby = new Lobby(code, campus, open, this.seats)
    this.all.set(code, lobby)
    return lobby
  }
  // The one lobby of a browser that hosts, under a code it already has.
  own(campus, code) {
    return Object.assign(this.#make(campus, false, code), { fixed: true })
  }
  // The busiest public lobby with room, so people meet. Another opens only when every one is full.
  #busiest(campus) {
    let best = null
    for (const l of this.all.values())
      if (l.open && l.campus === campus && l.size < this.fill && l.size > (best?.size ?? 0)) best = l
    return best ?? this.#make(campus, true)
  }
  // Which lobby someone goes into: { lobby, invited, moved }, or { no: why }.
  // want: make starts a private one, room is a code from a link, and neither means any public lobby.
  find(campus, { make = false, room = '' } = {}, who) {
    this.#forget()
    if (make) return { lobby: this.#make(campus, false), invited: false }
    if (!room) return { lobby: this.#busiest(campus), invited: false }
    if (!/^[phb]-[\w-]{14}$/.test(room)) return { no: 'gone' }
    let lobby = this.all.get(room)
    if (lobby?.campus !== campus) lobby = null
    // A public lobby that is full or gone does not matter much. There is always another.
    if (room.startsWith('p-'))
      return lobby && lobby.size < lobby.seats
        ? { lobby, invited: true }
        : { lobby: this.#busiest(campus), invited: false, moved: true }
    if (!lobby && !this.#real(room, campus)) return { no: 'gone' }
    lobby ??= this.#make(campus, false, room)
    const now = this.now()
    if (lobby.out.some(o => isSame(o, who, now))) return { no: 'kicked' }
    if (lobby.locked && !lobby.known.has(who.uid)) return { no: 'locked' }
    if (lobby.size >= lobby.seats) return { no: 'full' }
    return { lobby, invited: true }
  }
  enter(lobby, person) {
    lobby.people.set(person.id, person)
    if (lobby.open) return
    lobby.known.add(person.uid)
    const { away } = lobby
    if (!lobby.host || (away?.uid === person.uid && this.now() - away.at < BACK)) {
      this.#crown(lobby, person)
      lobby.away = null
    }
  }
  // Nobody can mute or unmute themselves, so a host who was still muted could never speak again.
  #crown(lobby, person) {
    lobby.host = person?.id ?? 0
    if (person) lobby.hushed.delete(person.uid)
  }
  // True if someone else is host now.
  leave(lobby, person) {
    lobby.people.delete(person.id)
    if (!lobby.size) {
      if (lobby.open) this.all.delete(lobby.code)
      else lobby.emptied = this.now()
    }
    if (lobby.host !== person.id) return false
    // The host's own newer connection, if they have one here: a second window, or the line that came back before the
    // server noticed the old one was dead. Otherwise whoever has been here longest, until the host comes back.
    // If they are all gone, the next to come in.
    const same = [...lobby.people.values()].find(p => p.uid === person.uid)
    lobby.away = same ? null : { uid: person.uid, at: this.now() }
    this.#crown(lobby, same ?? lobby.people.values().next().value)
    return lobby.host > 0
  }
  #forget() {
    const now = this.now(),
      empty = [...this.all.values()].filter(l => !l.size && !l.open && !l.fixed).sort((a, b) => a.emptied - b.emptied)
    empty.forEach((l, i) => {
      if (now - l.emptied > KEEP || i < empty.length - IDLE) this.all.delete(l.code)
    })
  }
  // Public lobbies on a campus, busiest first.
  list(campus) {
    return [...this.all.values()]
      .filter(l => l.open && l.campus === campus && l.size)
      .sort((a, b) => b.size - a.size)
      .map(l => ({ room: l.code, people: l.size, seats: l.seats }))
  }

  /* ---------- What a host can do. Each is false if they may not ---------- */
  #runs(lobby, me) {
    return !lobby.open && lobby.host === me.id
  }
  #other(lobby, me, id) {
    const p = this.#runs(lobby, me) && lobby.people.get(id)
    return p && p !== me ? p : null
  }
  lock(lobby, me, on) {
    if (!this.#runs(lobby, me)) return false
    lobby.locked = Boolean(on)
    return true
  }
  // Kept as 0 when it is this year's, so a lobby that lasts past New Year's Eve is not left behind.
  rewind(lobby, me, year) {
    if (!this.#runs(lobby, me) || !Number.isFinite(year)) return false
    const latest = thisYear(this.now()),
      to = yearIn(year, latest)
    lobby.year = to < latest ? to : 0
    return true
  }
  time(lobby, me, ahead) {
    if (!this.#runs(lobby, me) || !isAhead(ahead)) return false
    lobby.ahead = ahead
    return true
  }
  hush(lobby, me, id, on) {
    const p = this.#other(lobby, me, id)
    if (!p) return false
    if (on) lobby.hushed.add(p.uid)
    else lobby.hushed.delete(p.uid)
    return true
  }
  handOver(lobby, me, id) {
    const p = !lobby.fixed && this.#other(lobby, me, id)
    if (!p) return false
    this.#crown(lobby, p)
    lobby.away = null
    return true
  }
  // The person to send away, or null. They cannot come back while the lobby lasts.
  kick(lobby, me, id) {
    const p = this.#other(lobby, me, id)
    // Your own second window can be closed, but that must not keep you out too.
    if (!p || p.uid === me.uid) return p
    lobby.known.delete(p.uid)
    lobby.out.push({ uid: p.uid, net: p.net, at: this.now() })
    return p
  }
}
