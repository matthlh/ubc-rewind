// Safety between strangers: who someone is from one visit to the next, who they have muted or blocked, what they
// reported, and who has to stay out of public lobbies for a while. Everything here is decided on the server.
// Suggestions are kept here too, since the same person reads them and the same limits apply.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { isSame } from './lobbies.mjs'
import { homeOf } from '../public/walk/online/codes.js'
import { WHY } from '../public/walk/online/rooms.js'

export { WHY }

const MIN = 60e3,
  HOUR = 60 * MIN,
  DAY = 24 * HOUR
// When several people report the same person, that person has to leave public lobbies for a while. All of these make it
// hard for a small group to use that against someone:
export const RULES = {
  stay: 3 * MIN, // a report only counts from someone who has been in the lobby this long
  fresh: 30 * MIN, // and only together with others from the last half hour
  few: 4, // at least this many
  many: 6, // and at most this many are needed,
  per: 15, // one for every 15 people in the lobby
  spent: 6 * HOUR, // whoever helped remove someone does not count towards another removal for this long
  out: [15 * MIN, HOUR, DAY], // the first, second and any later time in a week
}
const LIMIT = { uid: 5, net: 20 } // reports an hour from one person, and from one connection
const IDEAS = { uid: 5, net: 20 } // suggestions an hour, the same way
const KEEP = 90 * DAY // how long a report is kept
const KEEP_IDEAS = 365 * DAY
const SHUT = 300 // people one person can mute or block

// How many separate people these are. Sharing a browser, a connection or an invite makes two of them one.
export function separate(votes) {
  const groups = []
  for (const v of votes) {
    const marks = new Set([`u${v.uid}`, `n${v.net}`, ...(v.group ? [`g${v.group}`] : [])]),
      same = groups.filter(g => [...marks].some(m => g.has(m)))
    for (const g of same) {
      for (const m of g) marks.add(m)
      groups.splice(groups.indexOf(g), 1)
    }
    groups.push(marks)
  }
  return groups.length
}
export const needed = size => Math.min(RULES.many, Math.max(RULES.few, Math.ceil(size / RULES.per)))

export class Safety {
  constructor(db, { now = Date.now, rules = {} } = {}) {
    Object.assign(this, { db, now, rules: { ...RULES, ...rules }, votes: new Map(), spent: new Map() })
    db.exec(`CREATE TABLE IF NOT EXISTS kept (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY, at INTEGER NOT NULL, by_id TEXT NOT NULL, by_name TEXT NOT NULL, about_id TEXT NOT NULL,
      about_name TEXT NOT NULL, why TEXT NOT NULL, words TEXT NOT NULL, lines TEXT NOT NULL, lobby TEXT NOT NULL,
      counted INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS reports_by_about ON reports (about_id, at);
    CREATE TABLE IF NOT EXISTS removals (
      uid TEXT PRIMARY KEY, net TEXT NOT NULL, at INTEGER NOT NULL, until INTEGER NOT NULL, times INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS distrusted (uid TEXT PRIMARY KEY, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS shut (
      id INTEGER PRIMARY KEY, uid TEXT NOT NULL, whom TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL,
      at INTEGER NOT NULL, UNIQUE (uid, whom)
    );
    CREATE TABLE IF NOT EXISTS suggestions (
      id INTEGER PRIMARY KEY, at INTEGER NOT NULL, text TEXT NOT NULL, place TEXT NOT NULL, x INTEGER, z INTEGER
    );`)
    db.prepare('INSERT OR IGNORE INTO kept VALUES (?, ?)').run('key', randomBytes(32).toString('hex'))
    this.key = Buffer.from(db.prepare('SELECT v FROM kept WHERE k = ?').get('key').v, 'hex')
    const q = text => db.prepare(text)
    this.sql = {
      add: q(`INSERT INTO reports (at, by_id, by_name, about_id, about_name, why, words, lines, lobby, counted)
        VALUES (?,?,?,?,?,?,?,?,?,?)`),
      again: q('SELECT 1 FROM reports WHERE by_id = ? AND about_id = ? AND at > ? LIMIT 1'),
      list: q(`SELECT r.*, x.until, x.times FROM reports r LEFT JOIN removals x ON x.uid = r.about_id
        WHERE r.done <= ? ORDER BY r.id DESC LIMIT 200`),
      one: q('SELECT * FROM reports WHERE id = ?'),
      done: q('UPDATE reports SET done = 1 WHERE id = ?'),
      voters: q('SELECT DISTINCT by_id FROM reports WHERE about_id = ? AND counted = 1 AND at > ?'),
      distrust: q('INSERT OR IGNORE INTO distrusted VALUES (?, ?)'),
      distrusted: q('SELECT 1 FROM distrusted WHERE uid = ?'),
      out: q('SELECT * FROM removals WHERE uid = ?'),
      near: q('SELECT * FROM removals WHERE net = ? AND until > ?'),
      remove: q('INSERT OR REPLACE INTO removals VALUES (?,?,?,?,?)'),
      lift: q('DELETE FROM removals WHERE uid = ?'),
      shut: q(`INSERT INTO shut (uid, whom, kind, name, at) VALUES (?,?,?,?,?)
        ON CONFLICT (uid, whom) DO UPDATE SET kind = excluded.kind, name = excluded.name, at = excluded.at`),
      open: q('DELETE FROM shut WHERE uid = ? AND whom = ?'),
      openOne: q('DELETE FROM shut WHERE uid = ? AND id = ? RETURNING whom'),
      shuts: q('SELECT id, whom, kind, name FROM shut WHERE uid = ? ORDER BY id'),
      suggest: q('INSERT INTO suggestions (at, text, place, x, z) VALUES (?,?,?,?,?)'),
      suggestions: q('SELECT * FROM suggestions ORDER BY id DESC LIMIT 500'),
      trim: q(
        'DELETE FROM shut WHERE uid = ?1 AND id <= (SELECT id FROM shut WHERE uid = ?1 ORDER BY id DESC LIMIT 1 OFFSET ?2)',
      ),
    }
    this.tidy()
  }
  // What is old goes. Called once a day.
  tidy() {
    const now = this.now()
    this.db.prepare('DELETE FROM reports WHERE at < ?').run(now - KEEP)
    this.db.prepare('DELETE FROM suggestions WHERE at < ?').run(now - KEEP_IDEAS)
    this.db.prepare('DELETE FROM removals WHERE until < ? AND at < ?').run(now, now - 7 * DAY)
    this.db.prepare('DELETE FROM shut WHERE at < ?').run(now - 365 * DAY)
    for (const [k, t] of this.spent) if (t < now) this.spent.delete(k)
    for (const [k, v] of this.votes) if (!v.some(x => now - x.at < this.rules.fresh)) this.votes.delete(k)
  }

  /* ---------- Who someone is ---------- */
  #sign(text) {
    return createHmac('sha256', this.key).update(text).digest('base64url').slice(0, 20)
  }
  // The browser keeps a signed pass and shows it next time. It says nothing about who they are, only that they are the
  // same browser as before, and since when. Without a good one they are new.
  meet(pass, address) {
    const [uid, since, sign] = typeof pass === 'string' && pass.length < 80 ? pass.split('.') : [],
      real = Buffer.from(this.#sign(`pass ${uid}.${since}`)),
      sent = Buffer.from(sign ?? ''),
      net = this.net(address)
    if (real.length === sent.length && timingSafeEqual(real, sent))
      return { uid, issued: Number.parseInt(since, 36), net, pass }
    const fresh = `${randomBytes(12).toString('base64url')}.${this.now().toString(36)}`
    return {
      uid: fresh.split('.')[0],
      issued: this.now(),
      net,
      pass: `${fresh}.${this.#sign(`pass ${fresh}`)}`,
    }
  }
  // A network address, scrambled, so it can be compared but not read. One home has a whole /64 of IPv6 addresses.
  net(address = '') {
    return this.#sign(`net ${homeOf(address)}`)
  }

  /* ---------- Muting and blocking, for one person ---------- */
  shut(uid, whom, kind, name) {
    this.sql.shut.run(uid, whom, kind, name, this.now())
    this.sql.trim.run(uid, SHUT)
  }
  open(uid, whom) {
    this.sql.open.run(uid, whom)
  }
  // By its place in the list, for someone who is not here now.
  openOne(uid, id) {
    return this.sql.openOne.get(uid, id)?.whom
  }
  shuts(uid) {
    return this.sql.shuts.all(uid)
  }

  /* ---------- Reports ---------- */
  // by and about are { uid, net, name }. counts is false if the report is only for reading, such as from a private lobby.
  // Gives { ok }, { no: why }, or { ok, until } if this was the one that sent them out.
  report({ by, about, why, words = '', lines = [], lobby, size, counts, group }) {
    const now = this.now(),
      { rules } = this
    if (by.uid === about.uid) return { no: 'self' }
    if (this.sql.again.get(by.uid, about.uid, now - DAY)) return { no: 'again' }
    if (this.#busy(`u${by.uid}`, LIMIT.uid) || this.#busy(`n${by.net}`, LIMIT.net)) return { no: 'slow' }
    const used = [`u${by.uid}`, `n${by.net}`].some(k => this.spent.get(k) > now),
      vote = Boolean(counts && !used && !this.sql.distrusted.get(by.uid))
    this.sql.add.run(
      now,
      by.uid,
      by.name,
      about.uid,
      about.name,
      WHY.includes(why) ? why : 'other',
      words,
      JSON.stringify(lines),
      lobby,
      Number(vote),
    )
    if (!vote || this.out(about)) return { ok: true }
    const votes = (this.votes.get(about.uid) ?? []).filter(v => now - v.at < rules.fresh)
    votes.push({ uid: by.uid, net: by.net, group, at: now })
    this.votes.set(about.uid, votes)
    if (separate(votes) < needed(size)) return { ok: true }
    this.votes.delete(about.uid)
    for (const v of votes) for (const k of [`u${v.uid}`, `n${v.net}`]) this.spent.set(k, now + rules.spent)
    return { ok: true, until: this.remove(about) }
  }

  /* ---------- Suggestions ---------- */
  // Who sent one is only used to count, and is not kept. idea comes from readSuggestion. False if they sent too many.
  suggest({ uid, net }, { text, place, x, z }) {
    if (this.#busy(`idea u${uid}`, IDEAS.uid) || this.#busy(`idea n${net}`, IDEAS.net)) return false
    this.sql.suggest.run(this.now(), text, place, x, z)
    return true
  }
  suggestions() {
    return this.sql.suggestions.all()
  }

  // Whether k already did this as often as it may in an hour. If not, this time is counted.
  #recent = new Map()
  #busy(k, most) {
    const now = this.now(),
      times = (this.#recent.get(k) ?? []).filter(t => now - t < HOUR)
    if (times.length >= most) return true
    this.#recent.set(k, [...times, now])
    if (this.#recent.size > 5000) this.#recent.delete(this.#recent.keys().next().value)
    return false
  }
  // Out of public lobbies. Without a length it depends on how often it has happened this week.
  remove({ uid, net = '' }, length) {
    const now = this.now(),
      old = this.sql.out.get(uid),
      times = old && now - old.at < 7 * DAY ? old.times + 1 : 1,
      until = now + (length ?? this.rules.out[Math.min(times, this.rules.out.length) - 1])
    this.sql.remove.run(uid, net, now, until, times)
    return until
  }
  // When they may come back, or 0 if they are not out.
  out(who) {
    const now = this.now(),
      own = this.sql.out.get(who.uid)
    if (own?.until > now) return own.until
    return this.sql.near.all(who.net, now).find(r => isSame(r, who, now))?.until ?? 0
  }

  /* ---------- For whoever runs the site ---------- */
  list(all) {
    const now = this.now()
    return this.sql.list.all(all ? 1 : 0).map(r => ({
      id: r.id,
      at: r.at,
      by: { id: r.by_id.slice(0, 6), name: r.by_name },
      about: { id: r.about_id.slice(0, 6), name: r.about_name },
      why: r.why,
      words: r.words,
      lines: JSON.parse(r.lines),
      lobby: r.lobby,
      counted: Boolean(r.counted),
      done: Boolean(r.done),
      until: r.until > now ? r.until : 0,
      times: r.times ?? 0,
    }))
  }
  // act: done, remove (for so many hours), lift, or unfair. Unfair lets the person back in, and the people whose
  // reports counted against them never count again. Gives { uid, until } if someone has to go now.
  judge(id, act, hours = 24) {
    const r = this.sql.one.get(id)
    if (!r) return null
    if (act === 'remove') {
      const length = Math.min(Math.max(Number(hours) || 24, 1), 24 * 365) * HOUR
      this.sql.done.run(id)
      return { uid: r.about_id, until: this.remove({ uid: r.about_id }, length) }
    }
    if (act === 'lift' || act === 'unfair') this.sql.lift.run(r.about_id)
    if (act === 'unfair') {
      for (const v of this.sql.voters.all(r.about_id, r.at - DAY)) this.sql.distrust.run(v.by_id, this.now())
      this.votes.delete(r.about_id)
    }
    if (act !== 'lift') this.sql.done.run(id)
    return {}
  }
}
