// The page for reading reports and suggestions, at /reports.html. The secret stays in this tab's memory and is never saved.
import { el } from './walk/engine/page.js'

const $ = id => document.getElementById(id)
const WHY = {
  harassment: 'Bothering or threatening someone',
  hate: 'Hate or slurs',
  sexual: 'Sexual messages',
  voice: 'Something they said out loud',
  spam: 'Spam',
  other: 'Something else',
}
const when = t => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
const called = p => `${p.name || 'No name'} (${p.id})`

async function ask(path, body) {
  const res = await fetch(`/api/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${$('secret').value}` },
    body: body && JSON.stringify(body),
  })
  if (res.ok) return res.json()
  if (res.status === 404 && !body)
    throw new Error('Reports are switched off here. Set ADMIN_SECRET to at least 16 characters and restart the server.')
  throw new Error((await res.json().catch(() => ({}))).error ?? 'That did not work. Try again.')
}

function draw(r) {
  const act = (text, body, sure) =>
    el('button', {
      type: 'button',
      textContent: text,
      onclick: async () => {
        if (sure && !confirm(sure)) return
        try {
          await ask(`reports/${r.id}`, body)
          await load()
        } catch (error) {
          $('note').textContent = error.message
        }
      },
    })
  return el(
    'article',
    { className: r.done ? 'done' : '' },
    el('h2', { textContent: `${called(r.about)}: ${WHY[r.why] ?? r.why}` }),
    el('p', { className: 'soft', textContent: `${when(r.at)}, reported by ${called(r.by)}` }),
    r.words && el('p', { textContent: r.words }),
    r.until && el('p', { className: 'about', textContent: `Out of public servers until ${when(r.until)}` }),
    r.lines.length &&
      el(
        'ul',
        {},
        ...r.lines.map(l =>
          el('li', { className: l.them ? 'about' : '', textContent: `${l.name || 'No name'}: ${l.text}` }),
        ),
      ),
    el(
      'div',
      { className: 'do' },
      !r.done && act('Dealt with', { act: 'done' }),
      act('Remove for a day', { act: 'remove', hours: 24 }),
      act('Remove for 30 days', { act: 'remove', hours: 720 }),
      r.until && act('Let them back in', { act: 'lift' }),
      !r.done &&
        act(
          'Unfair report',
          { act: 'unfair' },
          'Let them back in, and stop counting reports from everyone who reported them today?',
        ),
    ),
  )
}
const drawIdea = ({ at, text, place, x, z }) =>
  el(
    'article',
    {},
    el('p', { className: 'words', textContent: text }),
    el('p', {
      className: 'soft',
      textContent: [when(at), place && `near ${place}`, x !== null && z !== null && `(${x}, ${z})`]
        .filter(Boolean)
        .join(', '),
    }),
  )
let ideas = false // whether suggestions are showing, rather than reports
async function load() {
  const now = ideas,
    all = await ask(now ? 'suggestions' : `reports${$('all').checked ? '?all=yes' : ''}`)
  // The other one was asked for while this was on its way.
  if (now !== ideas) return
  $('open').hidden = true
  $('which').hidden = false
  $('old').hidden = ideas
  $('note').textContent = all.length ? '' : ideas ? 'No suggestions yet.' : 'Nothing to look at.'
  $('list').replaceChildren(...all.map(ideas ? drawIdea : draw))
}
const tryLoad = () => load().catch(error => ($('note').textContent = error.message))
$('open').onsubmit = e => {
  e.preventDefault()
  tryLoad()
}
$('all').onchange = tryLoad
for (const [id, on] of Object.entries({ 'show-reports': false, 'show-suggestions': true }))
  $(id).onclick = () => {
    ideas = on
    $('show-reports').setAttribute('aria-pressed', !on)
    $('show-suggestions').setAttribute('aria-pressed', on)
    tryLoad()
  }
