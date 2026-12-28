import { test } from 'node:test'
import assert from 'node:assert/strict'
import { changesOn, localTime, nextChange, season } from '../public/walk/crowd/crowd-plan.js'
import { along, classesOn, moment, placeOf, shortDate, shortDay } from '../public/walk/crowd/timebar-logic.js'
import { closedFor, partOfYear, YEAR } from '../public/walk/crowd/term-dates.js'

const on = (y, m, d) => (h, min) => localTime(y, m, d, h, min),
  dayOf = (y, m, d) => localTime(y, m, d) / 1440,
  wed = on(2026, 10, 14),
  thu = on(2026, 10, 15),
  fri = on(2026, 10, 16),
  sat = on(2026, 10, 17)
const says = (t, line, then) => {
  const m = moment(t)
  assert.deepEqual([m.line, m.then], [line, then])
}

test('a Wednesday in term, from midnight to midnight', () => {
  says(wed(0, 0), 'Quiet night', 'Classes start at 8:00 am')
  says(wed(6, 30), 'Before class', 'Classes start at 8:00 am')
  says(wed(7, 35), 'Before class', 'Classes start in 25 min')
  says(wed(8, 0), 'Classes are on', 'Change in 50 min')
  says(wed(14, 18), 'Classes are on', 'Change in 32 min')
  says(wed(14, 50), 'Classes just let out', 'Next class in 10 min')
  says(wed(14, 54), 'Between classes', 'Next class in 6 min')
  says(wed(15, 0), 'Classes are on', 'Change in 50 min')
  says(wed(17, 50), 'Classes just let out', 'Classes back tomorrow')
  says(wed(18, 0), 'Most classes are done', 'Classes back tomorrow')
  says(wed(20, 0), 'Quiet evening', 'Classes back tomorrow')
  says(wed(23, 59), 'Quiet night', 'Classes back tomorrow')
  says(thu(0, 0), 'Quiet night', 'Classes start at 8:00 am')
})

test('Thursdays have longer classes, and labs in between are not called a change', () => {
  says(thu(8, 0), 'Classes are on', 'Change in 80 min')
  says(thu(8, 51), 'Classes are on', 'Change in 29 min')
  says(thu(9, 21), 'Classes just let out', 'Next class in 9 min')
})

test('a weekend, a holiday and a midterm break say when classes are back', () => {
  says(fri(21, 0), 'Quiet evening', 'Classes back Monday')
  says(sat(14, 51), 'Weekend', 'Classes back Monday')
  says(on(2026, 10, 18)(23, 30), 'Weekend', 'Classes back tomorrow')
  says(on(2026, 10, 12)(11, 0), 'Thanksgiving Day', 'Classes back tomorrow')
  says(on(2026, 9, 30)(11, 0), 'National Day for Truth and Reconciliation', '')
  says(on(2026, 11, 10)(11, 0), 'Midterm break', 'Classes back Thursday')
  says(on(2026, 11, 11)(11, 0), 'Remembrance Day', 'Classes back tomorrow')
})

test('the end of one term and the start of the next', () => {
  says(on(2026, 12, 2)(9, 0), 'Last week of classes', 'Change in 50 min')
  says(on(2026, 12, 7)(9, 0), 'Last day of classes', 'Change in 50 min')
  says(on(2026, 12, 8)(9, 0), 'Classes are over', 'Exams start Friday')
  says(on(2026, 12, 12)(14, 51), 'December exams', 'Until Tue, Dec 22')
  says(on(2026, 12, 22)(9, 0), 'December exams', 'Exams end today')
  says(on(2026, 12, 25)(9, 0), 'Christmas Day', 'Classes back Tue, Jan 5')
  says(on(2026, 12, 26)(14, 0), 'Winter break', 'Classes back Tue, Jan 5')
  says(on(2027, 1, 4)(14, 0), 'Winter break', 'Classes back tomorrow')
  says(on(2027, 1, 5)(8, 30), 'First day of term 2', 'Change in 50 min')
  says(on(2027, 1, 7)(8, 30), 'First week of term 2', 'Change in 50 min')
  says(on(2027, 1, 11)(8, 30), 'Classes are on', 'Change in 20 min')
})

test('past the dates we know, it names nothing and promises nothing', () => {
  assert.equal(partOfYear(dayOf(2027, 8, 21)), null)
  says(on(2027, 8, 25)(12, 0), 'No classes today', '')
  says(on(2027, 12, 15)(12, 0), 'Exam period', '')
  says(on(2027, 10, 13)(14, 18), 'Classes are on', 'Change in 32 min')
})

test('a change is close in its last ten minutes only, and N goes where the bar says', () => {
  assert.equal(moment(wed(14, 39)).near, false)
  assert.equal(moment(wed(14, 40)).near, true)
  assert.equal(moment(wed(14, 52)).near, false)
  for (const day of [wed, thu, on(2027, 5, 12), on(2027, 5, 13)])
    for (let m = 0; m < 1440; m += 7) {
      const t = day(0, m),
        left = moment(t).then.match(/^Change in (\d+) min/)
      if (left) assert.equal(nextChange(t).at - t, Number(left[1]))
    }
})

test('the marker only moves forward through a day, and starts over at midnight', () => {
  assert.equal(placeOf(wed(7, 0)), 0)
  assert.equal(placeOf(wed(15, 0)), 0.5)
  assert.equal(placeOf(wed(23, 0)), 1)
  assert.equal(placeOf(wed(23, 59)), 1)
  assert.equal(placeOf(thu(0, 0)), 0)
  let was = 0
  for (let m = 0; m < 1440; m++) {
    const at = placeOf(wed(0, m))
    assert.ok(at >= was && at <= 1)
    was = at
  }
})

test('the track has a stretch for each class, with a gap at every main change', () => {
  const day = dayOf(2026, 10, 14),
    list = classesOn(day)
  assert.equal(list.length, changesOn(day).filter(c => c.main).length)
  assert.deepEqual(list[0], [along(480), along(530)])
  for (let i = 1; i < list.length; i++) assert.ok(list[i][0] > list[i - 1][1])
  assert.deepEqual(classesOn(dayOf(2026, 10, 17)), [])
  assert.deepEqual(classesOn(dayOf(2026, 12, 26)), [])
})

test('the dates have no holes, and holidays on them have no classes', () => {
  for (let d = dayOf(2026, 9, 8); d <= dayOf(2027, 8, 20); d++) {
    assert.ok(partOfYear(d), shortDate(d))
    if (closedFor(d)) assert.equal(season(d).classes, 0, shortDate(d))
  }
  for (const p of YEAR) assert.ok(p.from <= p.to)
  assert.equal(shortDay(dayOf(2026, 12, 26)), 'Sat')
  assert.equal(shortDate(dayOf(2027, 1, 5)), 'Tue, Jan 5')
})
