// Which drawn face someone has, worked out from what they are doing. Nobody picks one, and nothing about it is sent to
// anyone: each browser works it out from what it knows about them. So two people can see different faces on someone for a
// moment: blinks have no shared clock, mouths move only if you can hear them, and only you see your own surprise at a ball
// or at running into someone. What the pictures look like is in faces-shape.js.
import { seeded } from '../engine/maths.js'

// Each face is three pictures from faces-shape.js: eyes, eyebrows and a mouth.
export const FACES = {
  neutral: { eyes: 'dots', brows: 'none', mouth: 'flat' },
  happy: { eyes: 'dots', brows: 'none', mouth: 'smile' },
  laughing: { eyes: 'arcs', brows: 'none', mouth: 'laugh' },
  surprised: { eyes: 'wide', brows: 'raised', mouth: 'oh' },
  sad: { eyes: 'dots', brows: 'worried', mouth: 'frown' },
  angry: { eyes: 'dots', brows: 'cross', mouth: 'scowl' },
  dizzy: { eyes: 'crosses', brows: 'none', mouth: 'wavy' },
  wink: { eyes: 'wink', brows: 'none', mouth: 'smirk' },
  asleep: { eyes: 'shut', brows: 'none', mouth: 'flat' },
}
// The face that goes with a pose from POSES in mods.js. Any other pose is neutral, except down: faceFor checks that one first.
export const WHEN = {
  cheer: 'laughing',
  jacks: 'laughing',
  clap: 'happy',
  dance: 'happy',
  wave: 'happy',
  pair: 'happy',
  flex: 'wink',
  push: 'angry',
  lie: 'asleep',
}

// Strongest first. limp: knocked over. startled: seconds of surprise left, after a push that did not knock them over.
// won: 1 or -1 while rock paper scissors shows who won, and 0 for a draw and the rest of the time.
export function faceFor({ limp, startled, act, won }) {
  if (limp || act === 'down') return 'dizzy'
  if (startled > 0) return 'surprised'
  if (act === 'pair' && won) return won > 0 ? 'laughing' : 'sad'
  return Object.hasOwn(WHEN, act) ? WHEN[act] : 'neutral'
}

const EVERY = 4, // seconds from one blink to the next, give or take
  BLINK = 0.14
// t: seconds. seed: anyone's own number, so that a crowd does not blink all together.
export function blinking(t, seed) {
  const n = Math.floor(t / EVERY),
    since = t - n * EVERY - seeded(n, seed) * (EVERY - BLINK)
  return since >= 0 && since < BLINK
}

// The mouth while they talk, a ninth of a second each. A gap is their own mouth, closed.
const TALK = ['say', '', 'oh', 'say', '', 'say', 'oh', '']
export const saying = (mouth, t) =>
  TALK[Math.floor(t * 9) % TALK.length] || (mouth === 'laugh' || mouth === 'oh' ? 'flat' : mouth)

// The three pictures to draw right now. person: what faceFor needs, and talking while you can hear their voice.
export function picture(person, t, seed) {
  const { eyes, brows, mouth } = FACES[faceFor(person)],
    canBlink = eyes === 'dots' || eyes === 'wide'
  return {
    eyes: canBlink && blinking(t, seed) ? 'shut' : eyes,
    brows,
    mouth: person.talking ? saying(mouth, t) : mouth,
  }
}
