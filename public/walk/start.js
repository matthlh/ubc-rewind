// The start screen. It is a small file of its own, so it works from the first moment, long before the campus has arrived.
import { ALONE, MEET, SOLO } from '../api.js'
import { feedbackFrom, PHOTO_FORM } from '../lib.js'
import { failure } from './start-logic.js'
import { invited, roomOf } from './online/invites.js'
import { keeps, played, startsItself, visit } from './screen/first-visit-logic.js'
import { updatedOf, versionIn } from './screen/updated-logic.js'
import { store } from './engine/store.js'
import { broke, since, track } from './engine/usage.js'

const $ = id => document.getElementById(id)
let go = null,
  waiting = false
const label = () => (go ? 'Start walking' : waiting ? 'Starting as soon as it’s ready…' : 'Start when it’s ready')
const relabel = () => {
  $('go').textContent = label()
}

// A new player gets a card before they walk, and then a first day unless they came to join a friend. guide.js runs both. All of
// this is settled here, before Start saves anything that would make them look like someone who has played.
Object.assign(visit, { first: !played(store.get), day: startsItself(store.get, roomOf(location.hash)) })
addEventListener('hashchange', () => (visit.day &&= !roomOf(location.hash)))
track('site opened', { first: visit.first, invited: Boolean(roomOf(location.hash)) })
if (store.get('rewind-kept', null) === null) store.set('rewind-kept', keeps(store.get))
$('name').value ||= store.get('rewind-name', '')
const hook = 'Carry off the E and ride the 99 with friends, or rewind campus to 1911.',
  photos = PHOTO_FORM ? 'Photos you send us help make campus look right.' : '',
  kept = 'Notes you leave are saved in this browser.'
const pitch = (...lines) => {
  $('pitch').textContent = lines.filter(Boolean).join(' ')
}
if (ALONE) {
  $('name').hidden = document.querySelector('label[for=name]').hidden = true
  pitch('Carry off the E and ride the 99, or rewind campus to 1911.', photos, 'This version is just you.', kept)
} else if (MEET) pitch(hook, 'Walk by yourself, or host a server and send friends the link.', photos, kept)
else pitch(hook, photos, SOLO && kept)
// When the game was last updated, in the corner. Nothing on a copy that was never built.
$('updated').textContent = updatedOf(versionIn(document))
$('updated').hidden = !$('updated').textContent
// Said at once, so nobody who presses Start early joins a friend without having seen what that means.
if (invited()) pitch(invited())
$('enter').onsubmit = e => {
  e.preventDefault()
  store.set('rewind-name', $('name').value.trim())
  if (go) return go()
  // Pressed early: go in by itself when the campus is there. Press again to change your mind.
  waiting = !waiting
  relabel()
}
// index.html sends Start switched off, so a press before this file has run does nothing, rather than reload the page.
$('go').disabled = false
relabel()
// A link to one of our forms, right under Start. Nothing if there is no such form.
const formLink = (textContent, href) =>
  href &&
  $('enter').after(
    Object.assign(document.createElement('a'), {
      className: 'send-photo',
      ...{ href, textContent, target: '_blank', rel: 'noopener' },
    }),
  )
formLink('Send a photo of UBC', PHOTO_FORM)

// done is from 0 to 1, and what says what is happening now. The bar never goes back.
let far = 0
export function loading(done, what) {
  far = Math.max(far, done)
  $('bar').style.transform = `scaleX(${far})`
  $('load').setAttribute('aria-valuenow', Math.round(far * 100))
  $('percent').textContent = `${Math.round(far * 100)}%`
  if (what) $('loading').textContent = what
}
function failed(why) {
  $('load').hidden = true
  $('go').disabled = true
  $('go').textContent = failure(document)
  // The button for this is part of the walk, which never opens now.
  formLink('Suggestions and bugs', feedbackFrom('Start screen'))
  broke(why)
  track('campus failed', { seconds: since() })
}
// The page starts main.js by itself. This only asks how that went, so a bar that stopped is never all you see.
import('./main.js').catch(e => go || failed(e))
// Everything is there. enter starts the walk.
export function ready(enter) {
  loading(1)
  track('campus loaded', { seconds: since() })
  // seconds is how long they waited, so only the first Start of a visit has it.
  let again = false
  go = () => {
    track('walk started', again ? { again } : { seconds: since() })
    again = true
    enter()
  }
  $('load').hidden = true
  document.body.classList.remove('loading')
  relabel()
  if (waiting) go()
}
