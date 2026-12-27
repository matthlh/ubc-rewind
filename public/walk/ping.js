// How long a message takes to someone and back. The lobby asks everyone now and then (rooms.js), and whoever carries the
// messages sends the question: live.mjs in a frame browsers answer by themselves, direct.js as a small message.
export const EVERY = 3000 // ms between questions
const PATIENCE = 12000 // ms to wait for an answer before asking again
const KEPT = 5 // the last few times. The middle one counts, so a single hiccup changes nothing
export const MOST = 9999

export class Ping {
  ms = null // null until the first answer. Someone with an older version of the game may never give one
  #n = 0
  #at = -Infinity
  #last = []
  // What to send now, or 0 for nothing. A number nobody can guess, so nobody can answer before they are asked.
  ask(now) {
    const waited = now - this.#at
    if (waited < EVERY) return 0
    if (this.#n) {
      // Still no answer, so it takes at least this long. Only for someone who has answered before.
      if (this.ms !== null) this.#keep(waited)
      if (waited < PATIENCE) return 0
    }
    this.#at = now
    return (this.#n = 1 + Math.floor(Math.random() * 1e9))
  }
  back(n, now) {
    if (!this.#n || n !== this.#n) return
    this.#n = 0
    this.#keep(now - this.#at)
  }
  #keep(ms) {
    this.#last = [...this.#last, Math.min(MOST, Math.max(1, Math.round(ms)))].slice(-KEPT)
    this.ms = this.#last.toSorted((a, b) => a - b)[(this.#last.length - 1) >> 1]
  }
}
