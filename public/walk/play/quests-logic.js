// Quests: one goal at a time, in order, for someone who wants something to do. No drawing here, so it can be tested without a
// browser. quests.js shows them on the card of the first day, says what you did, and finds where each light leads.
//   hears   what tells that it is done: an achievement's id, or one of the others that quests.js listens for
//   say     as in guide-cards.js: what to do, and one more line that helps
import { distance } from '../screen/waypoint-logic.js'

export const QUESTS = [
  {
    id: 'carry-e',
    hears: 'carried-e',
    say: ({ phone, key }) => [
      'Carry off the E.',
      phone
        ? 'Walk close, then tap Lift the E. Carry it at least 10 metres. By yourself, three students come to help.'
        : `Walk close and press ${key('KeyE')} to lift it. Carry it at least 10 metres. By yourself, three students come to help.`,
    ],
  },
  {
    id: 'ride-99',
    hears: 'ride-99',
    say: ({ phone, key }) => [
      'Ride the 99.',
      phone
        ? 'Wait at UBC Exchange. When the bus stops, walk close and tap Get on the 99.'
        : `Wait at UBC Exchange. When the bus stops, walk close and press ${key('KeyE')}.`,
    ],
  },
  {
    id: 'wreck-beach',
    hears: 'found-wreck-beach',
    say: () => ['Walk to Wreck Beach.', 'Take the stairs down to the sand.'],
  },
  {
    id: 'basket',
    hears: 'basket',
    say: ({ phone }) => [
      'Score a basket.',
      phone
        ? 'Pick up a basketball and face a hoop. Hold Throw, then let go.'
        : 'Pick up a basketball and face a hoop. Hold the mouse button, then let go.',
    ],
  },
  {
    id: 'read-board',
    hears: 'read-board',
    say: ({ phone, key }) => [
      'Read an r/UBC board.',
      phone ? 'Walk close, then tap Read the posts.' : `Walk close and press ${key('KeyE')} to read the posts.`,
    ],
  },
  {
    id: 'add-photo',
    hears: 'add-photo',
    last: true,
    say: () => ['Add a photo of a building that has none.', 'In Photos, pick a building marked No photo yet.'],
  },
]
export const OPEN = 'Open Photos' // the button on the last one
const SAVED = 'rewind-quests',
  TICKED = 1.15 // seconds a finished card stays, as in guide-logic.js

export class Quests {
  constructor(store) {
    this.store = store
    const saved = store.get(SAVED, null),
      done = Array.isArray(saved?.done) ? saved.done : []
    this.done = new Set(QUESTS.map(q => q.id).filter(id => done.includes(id)))
    this.on = saved?.on === true && this.done.size < QUESTS.length
    this.next()
  }
  save() {
    this.store.set(SAVED, { on: this.on, done: [...this.done] })
  }
  // quest is the one whose card is up. It stays there while it is ticked off.
  next() {
    this.quest = (this.on && QUESTS.find(q => !this.done.has(q.id))) || null
    Object.assign(this, { told: false, left: TICKED })
  }
  // How many are not done or skipped yet.
  get undone() {
    return QUESTS.length - this.done.size
  }
  get ticking() {
    return Boolean(this.quest) && this.done.has(this.quest.id)
  }
  // Carries on where you stopped, or from the top once you have been through them all.
  start() {
    if (this.on) return
    if (this.done.size === QUESTS.length) this.done.clear()
    this.on = true
    this.next()
    this.save()
  }
  stop() {
    this.on = false
    this.next()
    this.save()
  }
  // Something was done. True if it is what the card asks for.
  hear(what) {
    const quest = this.on && QUESTS.find(q => q.hears === what)
    if (!quest || this.done.has(quest.id)) return false
    this.done.add(quest.id)
    this.save()
    return quest === this.quest
  }
  // On to the next one, 'next', or 'over' after the last.
  leave() {
    this.next()
    if (this.quest) return 'next'
    this.stop()
    return 'over'
  }
  skip() {
    if (!this.quest) return ''
    this.done.add(this.quest.id)
    this.save()
    return this.leave()
  }
  // dt seconds on. 'ticked' once you can see that it is done, then what leave() says, or ''. busy is whether something covers
  // the card.
  step(busy, dt) {
    if (busy || !this.ticking) return ''
    if (!this.told) return ((this.told = true), 'ticked')
    return (this.left -= dt) >= 0 ? '' : this.leave()
  }
}

// Whether a quest may have the card. The first day goes first, and a game needs the room.
export const mayShow = ({ on, guide, started, playing }) => on && started && !guide && !playing

// Whether m is the first photo of a building from outside for its year. list is everything that is up, with or without m.
const outside = m => m.kind === 'outside' && m.mediaType === 'image'
export const firstOf = (m, list) =>
  Boolean(m.placeId) &&
  outside(m) &&
  !list.some(o => o.id !== m.id && o.placeId === m.placeId && o.year === m.year && outside(o))

// The one closest to you, or null.
export const nearestTo = (me, list) =>
  list.reduce((best, o) => (best && distance(me, best) <= distance(me, o) ? best : o), null)
