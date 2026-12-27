// What people say when you bump, block or startle them. Plain reactions only.
// Real things students said belong on the boards in ubcv.spots.json, as posts with their own credit.
export const LINES = {
  bump: ['Oh, sorry!', 'Whoa, sorry.', 'Hey, watch it!', 'Careful!'],
  blocked: ['Excuse me.', 'Can I get past?', 'Sorry, just getting by.'],
  runby: ['Careful!', 'Slow down!'],
  stumble: ['Hey!', 'Watch it!', 'What was that for?'],
  up: ['Ow.', 'I’m okay.', 'What was that for?'],
  witness: ['Are you okay?', 'Did you see that?'],
  dodge: ['Whoa!', 'Bike!', 'Watch out!'],
}
export const NAMES =
  'Aisha Amir Anika Arjun Ben Bianca Caleb Carmen Chloe Daniel Devon Diego Elena Emeka Ethan Farah Felix Grace Hana Harpreet Hugo Imani Isla Jae Jasmine Jordan Kai Kiran Leila Leo Lucas Mai Marcus Maya Mei Mina Nadia Noah Nora Omar Paige Priya Quinn Ravi Rosa Sam Sana Sofia Tariq Theo Tina Uma Victor Wei Yasmin Yuki Zara Zoe'.split(
    ' ',
  )

/* ---------- Talking to someone ---------- */
// A building's name the way you would say it: "the Hebb Building", "Totem Park Residence".
export function spoken(name) {
  const short = name
    .replace(/\s+(-|\/)\s.*$/, '')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/^The /, 'the ')
    .replace('AMS Student Nest', 'Nest')
    .trim()
  return /^the /.test(short) ||
    !/(Building|Centre|Nest|Stadium|Gymnasium|Auditorium|Longhouse|Laborator(y|ies)|Annex|Pavilion)$/.test(short)
    ? short
    : `the ${short}`
}
const TIPS = [
  'There is a board of games to play beside the E.',
  'You can take any scooter or bike you find on a rack.',
  'You can jump up on the benches, and on the parked cars.',
  'You can ride the 99 through campus.',
  'You can race a bike down Main Mall. The start is by the E.',
]
// What someone tells you, one line each time you press E. Everything in it is true of the campus you are in, and nobody
// makes jokes: real things students said belong on the boards.
//   name    who they are         doing  'sit', 'talk', 'queue' or 'walk'
//   going   the building they are heading for, or '' for the bus
//   place   { name, far, way } somewhere near that you have not found yet, or null
//   change  when classes next let out, in words, or ''
//   seed    a number that stays theirs
export function chatter({ name, doing, going, place, change, seed = 0 }) {
  const about = {
    sit: 'I’m just sitting down for a bit.',
    talk: 'We’re just catching up.',
    queue: 'I’m waiting for the bus.',
    walk: going ? `I’m on my way to ${spoken(going)}.` : 'I’m on my way to the bus.',
  }[doing]
  const know = []
  if (place) know.push(`Have you been to ${place.name}? It’s about ${place.far} metres ${place.way} of here.`)
  if (change && seed % 2) know.push(`Classes let out at ${change}. It gets busy then.`)
  know.push(TIPS[seed % TIPS.length])
  return [`Hi, I’m ${name}. ${about}`, know[0], know.at(-1), 'See you around.'].filter(
    (s, i, l) => s && l.indexOf(s) === i,
  )
}
