// The university year at UBC Vancouver, September 2026 to August 2027. Dates are for most faculties, read on 2026-12-26 from
// https://vancouver.calendar.ubc.ca/academic-year-202627/all-months
// Outside these dates crowd-plan.js works out something close for the crowd, and the time bar names nothing.
// Next year: add the new calendar's rows here.
const on = s => Date.parse(s) / 864e5 // whole days since 1970, as in crowd-plan.js

// First day, last day, what kind of days they are, and what to call them. Midterm breaks come before the term they sit in.
// 'over' is the few days after classes end and before exams start.
export const YEAR = [
  ['2026-11-09', '2026-11-11', 'break', 'Midterm break'],
  ['2026-09-08', '2026-12-07', 'term', 'term 1'],
  ['2026-12-08', '2026-12-10', 'over'],
  ['2026-12-11', '2026-12-22', 'exams', 'December exams'],
  ['2026-12-23', '2027-01-04', 'break', 'Winter break'],
  ['2027-02-15', '2027-02-19', 'break', 'Midterm break'],
  ['2027-01-05', '2027-04-12', 'term', 'term 2'],
  ['2027-04-13', '2027-04-15', 'over'],
  ['2027-04-16', '2027-04-27', 'exams', 'April exams'],
  ['2027-04-28', '2027-05-09', 'break', 'Between terms'],
  ['2027-05-10', '2027-06-17', 'summer', 'summer term 1'],
  ['2027-06-18', '2027-06-20', 'over'],
  ['2027-06-21', '2027-06-25', 'exams', 'June exams'],
  ['2027-06-26', '2027-07-04', 'break', 'Between terms'],
  ['2027-07-05', '2027-08-12', 'summer', 'summer term 2'],
  ['2027-08-13', '2027-08-15', 'over'],
  ['2027-08-16', '2027-08-20', 'exams', 'August exams'],
].map(([from, to, kind, name = '']) => ({ from: on(from), to: on(to), kind, name }))

// Days the calendar lists as "University closed". Boxing Day in lieu is left out: it is inside the winter break.
const CLOSED = new Map(
  [
    ['2026-09-30', 'National Day for Truth and Reconciliation'],
    ['2026-10-12', 'Thanksgiving Day'],
    ['2026-11-11', 'Remembrance Day'],
    ['2026-12-25', 'Christmas Day'],
    ['2027-01-01', 'New Year’s Day'],
    ['2027-02-15', 'Family Day'],
    ['2027-03-26', 'Good Friday'],
    ['2027-03-29', 'Easter Monday'],
    ['2027-05-24', 'Victoria Day'],
    ['2027-07-01', 'Canada Day'],
    ['2027-08-02', 'British Columbia Day'],
  ].map(([day, name]) => [on(day), name]),
)

// Both take a day number and give null for a day we have no word on.
export const partOfYear = day => YEAR.find(p => day >= p.from && day <= p.to) ?? null
export const closedFor = day => CLOSED.get(day) ?? null
