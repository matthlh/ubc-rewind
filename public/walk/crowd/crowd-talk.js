// What the students say, and who says what. No page here, so it can be tested without a browser.
// The lines are in crowd-lines.js. This works out what is true of one student right now, keeps the lines that fit, and
// remembers what has been said around you so nobody says it again for a good while.
import { changesOn, sayTime, season, weekday } from './crowd-plan.js'
import { BYE, EXCHANGES, HELLO, LINES, MORE, NAMES, OPEN, PLACE, TIPS } from './crowd-lines.js'
import { chance, compass, mix } from '../engine/maths.js'
import { partOfYear } from './term-dates.js'
export { LINES, NAMES }

// A building's name the way you would say it: "the Hebb Building", "Totem Park Residence".
export function spoken(name) {
  const short = name
    .replace(/^Institute for Computing.*\/ /, '')
    .replace(/\s+(-|\/)\s.*$/, '')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/^The /, 'the ')
    .replace('AMS Student Nest', 'Nest')
    .replace('Walter C. Koerner', 'Koerner')
    .trim()
  return /^the /.test(short) ||
    !/(Building|Centre|Nest|Stadium|Gymnasium|Auditorium|Longhouse|Laborator(y|ies)|Annex|Pavilion|Bookstore)$|^(School|Institute|Chan Centre) /.test(
      short,
    )
    ? short
    : `the ${short}`
}

// Buildings students never name: the ones leaveAlone lists in ubcv.spots.json. test/talk.test.mjs keeps the two the same.
export const UNNAMED = new Set(
  '10109 10235 10386 10378 10381 10382 10383 10384 10016 10105 10128'.split(' ').map(n => `VBL${n}`),
)
// What the letters on someone's clothes say they study.
const STUDIES = {
  engineering: 'engineering',
  science: 'science',
  arts: 'arts',
  sauder: 'commerce',
  forestry: 'forestry',
  kin: 'kinesiology',
  nursing: 'nursing',
  medicine: 'medicine',
  law: 'law',
  education: 'education',
}
export const studies = look =>
  [look?.prints?.front, look?.prints?.back].map(p => STUDIES[p?.design]).find(Boolean) ?? ''

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  WAYS = { Dr: 'Drive', Blvd: 'Boulevard', Rd: 'Road', Ave: 'Avenue', St: 'Street', Pkwy: 'Parkway' }
const round = m => Math.max(10, Math.round(m / 10) * 10)
export const dateOf = day =>
  new Date(day * 864e5).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', timeZone: 'UTC' })
// A stop as people would say it. Its street only if the name is one we can read a street from.
export function stopped(name) {
  const bay = name.match(/^UBC Exchange Bay (\d+)$/)?.[1] ?? '',
    street = /Malll|Westbrook/.test(name) ? '' : (name.match(/^(.+?) \([NESW]B\)/)?.[1] ?? '')
  return {
    exchange: /^UBC Exchange/.test(name),
    bay,
    street: street.replace(/\b(Dr|Blvd|Rd|Ave|St|Pkwy)$/, w => WAYS[w]),
  }
}

/* ---------- What the day is like ---------- */
export function today(t) {
  const day = Math.floor(t / 1440),
    hour = (t - day * 1440) / 60,
    part = partOfYear(day),
    kind = season(day).name,
    main = changesOn(day).filter(c => c.main),
    next = main.find(c => c.at > t),
    last = main.findLast(c => c.at <= t),
    weekend = weekday(day) % 6 === 0,
    taught = part?.kind === 'term' || part?.kind === 'summer'
  let back = ''
  if (!main.length)
    for (let d = day + 1; d < day + 30 && !back; d++)
      if (changesOn(d).length && partOfYear(d)) back = d - day < 7 ? DAYS[weekday(d)] : dateOf(d)
  return {
    t,
    hour,
    back,
    weekend,
    time: sayTime(t),
    day: DAYS[weekday(day)],
    friday: weekday(day) === 5,
    term: kind === 'term' || kind === 'summer',
    exams: kind === 'exams' && part?.kind !== 'over',
    off: !main.length && !weekend,
    part: part?.name ?? '',
    until: part?.name && part.kind !== 'break' ? dateOf(part.to) : '',
    week: !taught ? '' : day - part.from < 7 ? 'first' : part.to - day < 7 ? 'last' : '',
    next: next ? Math.ceil(next.at - t) : 0,
    nextAt: next ? sayTime(next.at) : '',
    // Classes stop ten minutes before the next ones start.
    between: next && last && t - last.at < 10 ? Math.ceil(last.at + 10 - t) : 0,
    starts: last ? sayTime(last.at + 10) : '',
    change: last && t - last.at < 14 ? last.at : 0,
  }
}

/* ---------- Who says what ---------- */
export class Voices {
  // places: building properties, as Plan takes them. gap: how many seconds before anything may be said again.
  constructor(plan, places, { gap = 900, random = Math.random } = {}) {
    Object.assign(this, { plan, gap, random })
    this.byId = new Map(places.map(p => [p.id, p]))
    this.said = new Map() // the words, and when
    this.used = new Map() // which line or place it was, and when
    this.known = new Map()
  }
  // One building, as far as anyone will talk about it.
  building(source) {
    if (!source) return null
    let b = this.known.get(source.id)
    if (!b) {
      const p = this.byId.get(source.id) ?? {},
        lived = /StudentHousing|Commons/.test(p.use),
        named = !UNNAMED.has(source.id) && (lived || !/Housing/.test(p.use)),
        whole = !/ [-/] /.test(source.name) // one wing’s floors would be wrong for the rest
      b = {
        name: named ? spoken(source.name) : '',
        floors: named && whole ? (p.floors ?? 0) : 0,
        teach: source.teach > 0 && source.rooms && !source.home && !source.hub,
        hub: source.hub > 0,
        library: /Library|Learning Centre/.test(source.name),
        res: source.home > 0,
      }
      this.known.set(source.id, b)
    }
    return b
  }
  // Everything that is true of one person: see the top of crowd-lines.js.
  //   day     from today()      doing  'walk', 'sit', 'talk' or 'queue'     size  how many are together
  //   places  what you have not found yet, near you     look  what they wear     again  you have talked before
  facts(person, { day, doing, size = person.group?.size ?? 1, places = [], look = null, again = false }) {
    const { plan } = this,
      { net } = plan,
      group = person.group,
      door = d => (d >= 0 ? plan.sources.find(s => s.doors.includes(d)) : null),
      goal = person.stop >= 0 ? null : door(person.goal),
      halt = person.stop >= 0 ? plan.halts[person.stop] : null,
      node = halt?.node ?? net.doors[person.goal]?.node,
      left = this.building(door(group?.door ?? -1)),
      roll = chance(mix(person.look, person.id, 7))
    let to = null
    if (goal) {
      const far = net.walk(person.a, node)?.metres ?? 0
      to = {
        ...this.building(goal),
        metres: round(far),
        minutes: Math.max(1, Math.round(far / 60 / Math.min(1.5, group?.pace ?? 1.35))),
      }
    }
    // On the way to a class: they set off around a class change, for somewhere with classrooms, and it is not over yet.
    const off = group ? group.start - day.change : 99,
      heading = Boolean(doing !== 'queue' && day.between && to?.name && to.teach && off > -4 && off < 7)
    let near = null,
      least = 40
    for (const s of plan.sources) {
      if (UNNAMED.has(s.id) || Math.abs(s.x - person.x) > 60 || Math.abs(s.z - person.z) > 60) continue
      const b = this.building(s)
      if (!b.name) continue
      for (const k of s.doors) {
        const dx = net.doors[k].x - person.x,
          dz = net.doors[k].z - person.z,
          d = Math.hypot(dx, dz)
        if (d < least) {
          least = d
          near = { ...b, way: compass(dx, dz) }
        }
      }
    }
    const self = {
      year: 1 + Math.floor(roll() * 4),
      left: Math.floor(roll() * 3),
      early: roll() < 0.3,
      lunch: roll() < 0.5,
      campus: to?.res ? true : halt ? false : roll() < 0.4,
    }
    if (heading) self.left ||= 1
    else if (!day.exams && (halt || (to?.res && day.hour >= 16))) self.left = 0
    return {
      ...day,
      name: person.called,
      doing,
      size,
      again,
      to,
      from: left?.name && left.name !== to?.name ? left : null,
      bus: halt ? stopped(halt.name) : null,
      near: near && near.name !== to?.name ? near : null,
      places,
      place: null,
      class: heading,
      hurry: Boolean(group?.hurry),
      phone: person.pose === 'phone',
      in: studies(look),
      self,
    }
  }
  /* ----- remembering ----- */
  ago(map, key, now) {
    return map.has(key) ? now - map.get(key) : Infinity
  }
  tell(text, id, now) {
    this.said.set(text, now)
    if (id) this.used.set(id, now)
    if (this.said.size > 600) for (const [k, at] of this.said) if (now - at > this.gap) this.said.delete(k)
  }
  // Any of a list, but those nobody has used lately go first.
  freshest(list, age, random = this.random) {
    if (list.length < 2) return list[0]
    const unused = list.filter(x => age(x) > this.gap),
      from = unused.length ? unused : list.sort((a, b) => age(b) - age(a)).slice(0, Math.ceil(list.length / 4))
    return from[Math.floor(random() * from.length)]
  }
  // One line of a kind that fits. Nothing at all if everything that fits has been said, unless there has to be one.
  choose(kind, list, f, now, topics, must = false, random = this.random) {
    const all = list
        .filter(([, when, , topic]) => !(topic && topics?.has(topic)) && when(f))
        .map(([id, , say, topic]) => ({ id: `${kind}-${id}`, topic, text: say(f) })),
      fresh = all.filter(x => ![x.text].flat().some(s => this.ago(this.said, s, now) < this.gap)),
      got = fresh.length
        ? this.freshest(fresh, x => this.ago(this.used, x.id, now), random)
        : must
          ? all.sort((a, b) => this.ago(this.said, b.text, now) - this.ago(this.said, a.text, now))[0]
          : null
    if (!got) return ''
    if (got.topic) topics?.add(got.topic)
    this.used.set(got.id, now)
    for (const s of [got.text].flat()) this.tell(s, '', now)
    return got.text
  }
  /* ----- talking ----- */
  // What someone tells you, one line each time you press E.
  chat(f, now) {
    const topics = new Set(),
      hello = this.choose('hello', HELLO, f, now, topics, true),
      // They have told you what they are up to if you talked before, so then it is something else.
      open = (f.again && this.choose('more', MORE, f, now, topics)) || this.choose('open', OPEN, f, now, topics, true),
      roll = this.random(),
      lines = [`${hello} ${open}`],
      place = this.freshest(f.places.slice(), p => this.ago(this.used, `place-${p.name}`, now)),
      pointed = place && this.random() < 0.7
    if (pointed) this.used.set(`place-${place.name}`, now)
    const tip = () => this.choose('place', pointed ? PLACE : TIPS, { ...f, place }, now, topics),
      more = () => this.choose('more', MORE, f, now, topics)
    if (roll < 0.25) lines.push(tip() || more())
    else if (roll < 0.45) lines.push(more() || tip())
    else if (roll < 0.75) lines.push(more(), tip())
    else lines.push(tip(), more())
    lines.push(this.choose('bye', BYE, f, now, topics))
    return lines.filter(Boolean)
  }
  // One of the short things people say when you bump into them.
  // random: the same for everyone who hears it.
  react(kind, now, random) {
    const list = LINES[kind]
    if (!list?.length) return undefined
    const text = this.freshest(list.slice(), s => this.ago(this.said, s, now), random)
    this.tell(text, '', now)
    return text
  }
  // A few words between two friends, or nothing.
  exchange(f, now, random) {
    return this.choose('two', EXCHANGES, f, now, null, false, random) || null
  }
}
