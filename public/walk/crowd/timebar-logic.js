// What the time bar says and where its marker is. No page here, so it can be tested without a browser.
// Everything comes from the same class changes that move the students, and from UBC's own dates in term-dates.js.
import { changesOn, sayTime, season, weekday } from './crowd-plan.js'
import { closedFor, partOfYear } from './term-dates.js'

// The track runs from 7 in the morning to 11 at night.
const OPENS = 7 * 60,
  SHUTS = 23 * 60,
  FIRST_CLASS = 8 * 60,
  BREAK = 10 // classes stop ten minutes before the next ones start
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const along = minutes => Math.max(0, Math.min(1, (minutes - OPENS) / (SHUTS - OPENS)))
export const placeOf = t => along(((t % 1440) + 1440) % 1440)

export const shortDay = day => DAYS[weekday(day)].slice(0, 3)
export function shortDate(day) {
  const d = new Date(day * 864e5)
  return `${shortDay(day)}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
}
const soon = (day, from) => (day - from === 1 ? 'tomorrow' : day - from < 7 ? DAYS[weekday(day)] : shortDate(day))

const mainOn = day => changesOn(day).filter(c => c.main)
// Each stretch of classes, as [start, end] along the track. The gaps between them are the class changes.
export function classesOn(day) {
  let from = FIRST_CLASS
  return mainOn(day).map(c => {
    const at = c.at - day * 1440,
      block = [along(from), along(at)]
    from = at + BREAK
    return block
  })
}

// When classes come back, or nothing if that is past the dates we know.
function back(day) {
  for (let d = day + 1; d < day + 30; d++)
    if (changesOn(d).length) return partOfYear(d) ? `Classes back ${soon(d, day)}` : ''
  return ''
}
// The first and last days of classes are worth a mention.
function special(day, part) {
  if (part?.kind !== 'term' && part?.kind !== 'summer') return ''
  if (day === part.from) return `First day of ${part.name}`
  if (day === part.to) return 'Last day of classes'
  if (day - part.from < 7 && weekday(day) > weekday(part.from)) return `First week of ${part.name}`
  return part.to - day < 7 ? 'Last week of classes' : ''
}
const minutes = n => `${Math.max(1, Math.ceil(n))} min`

// { line: what is happening, then: what comes next or '', near: true when a class change is close }
export function moment(t) {
  const day = Math.floor(t / 1440),
    now = t - day * 1440,
    part = partOfYear(day),
    say = (line, then = '', near = false) => ({ line, then, near }),
    list = mainOn(day)

  if (!list.length) {
    const closed = closedFor(day)
    // Its full name is long, and needs nothing beside it.
    if (closed) return say(closed, closed.length > 30 ? '' : back(day))
    if (part?.kind === 'exams')
      return say(part.name, day === part.to ? 'Exams end today' : `Until ${soon(part.to, day)}`)
    if (part?.kind === 'over') return say('Classes are over', `Exams start ${soon(part.to + 1, day)}`)
    if (part?.kind === 'break') return say(part.name, back(day))
    if (weekday(day) % 6 === 0) return say('Weekend', back(day))
    return say({ exams: 'Exam period', holiday: 'Holiday' }[season(day).name] ?? 'No classes today', back(day))
  }

  const last = list.findLast(c => c.at <= t),
    next = list.find(c => c.at > t),
    ago = last ? t - last.at : Infinity
  if (ago < 4) return say('Classes just let out', next ? `Next class in ${minutes(BREAK - ago)}` : back(day))
  if (!next)
    return say(now >= SHUTS ? 'Quiet night' : now >= 20 * 60 ? 'Quiet evening' : 'Most classes are done', back(day))
  if (ago < BREAK) return say('Between classes', `Next class in ${minutes(BREAK - ago)}`)
  if (now < FIRST_CLASS) {
    const wait = FIRST_CLASS - now
    return say(
      now < 5 * 60 ? 'Quiet night' : special(day, part) || 'Before class',
      wait > 60 ? `Classes start at ${sayTime(FIRST_CLASS)}` : `Classes start in ${minutes(wait)}`,
    )
  }
  return say(special(day, part) || 'Classes are on', `Change in ${minutes(next.at - t)}`, next.at - t <= 10)
}
