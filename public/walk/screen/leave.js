// The app for leaving a photo, clip or note where you stand, and the form it shares with Photos.
// On its own the form uses the spot in front of you. From Photos it uses a building.
import { MAX_UPLOAD, nearest, PHOTO_FORM } from '../../lib.js'
import { HELP, VIEWS } from './record-data.js'

const TYPES = 'image/*,video/mp4,video/quicktime,video/webm'
const KINDS = [
  ['outside', 'Outside'],
  ['inside', 'Inside'],
  ['words', 'Words only'],
]
const ASK = {
  Academic: 'Which class do you still think about?',
  StudentHousing: 'Who lived down the hall?',
  Athletics: 'Which game do you still talk about?',
  Commons: 'What did you always order?',
  Research: 'What were you trying to work out in here?',
  Administrative: 'What were you lining up for?',
  Services: 'What brought you here?',
}
// Places tied to grief, illness, faith or ceremony get a plain question, not a playful one.
const GENTLE = /residential school|hospital|health|longhouse|chapel|church|memorial|hospice|counsel/i
export const askAbout = p =>
  GENTLE.test(p.name) ? 'What should people know about this place?' : (ASK[p.b?.use] ?? 'What happened here?')

// The wall you are looking at, or the ground in front of you. Null in front of a home.
export function spotAhead({ me, walls, state }) {
  const dx = -Math.sin(me.yaw),
    dz = -Math.cos(me.yaw),
    wall = walls.look(me.pos.x, me.pos.z, dx, dz, 9, state.year)
  if (wall?.b.home) return null
  return wall
    ? { place: wall.b, x: wall.x, z: wall.z, facing: Math.atan2(wall.w.nx, wall.w.nz) }
    : { place: null, x: me.pos.x + dx * 2.4, z: me.pos.z + dz * 2.4, facing: me.yaw }
}
// What still has to be filled in, in words, or an empty string.
export function missing({ kind, file, text, year, ok, latest }) {
  if (kind === 'words' ? !text : kind ? !file : !file && !text)
    return kind === 'words'
      ? 'Write something first.'
      : kind
        ? 'Add a photo or clip.'
        : 'Add a photo or write something first.'
  // Photos are made smaller before they go, so only a clip can be too big.
  if (file && kind !== 'words' && !file.type.startsWith('image/') && file.size > MAX_UPLOAD)
    return 'That clip is over 60 MB. Trim it and try again.'
  if (!Number.isInteger(year) || year < 1900 || year > latest) return `Enter a year from 1900 to ${latest}.`
  return ok ? '' : 'Confirm that you can share this.'
}

// place: { id, name } to add to one place, or left out for the spot in front of you. view and year are filled in already, if
// given. done(memory) runs once it is saved.
export function leaveForm(game, { place, kind: first = 'outside', view: wanted = '', year: when, ask = '', done }) {
  const { el, state, unproject, memories } = game,
    spot = place ? null : spotAhead(game)
  if (!place && game.indoors?.())
    return el(
      'div',
      { className: 'leave' },
      el('p', { textContent: 'Nothing can be left indoors yet. Step outside and try again.' }),
    )
  if (!place && !spot)
    return el(
      'div',
      { className: 'leave' },
      el('p', {
        textContent:
          'You can’t leave anything on a residential building. Turn toward another building or a spot outdoors and try again.',
      }),
    )
  let file = null,
    url = null,
    to = place ?? spot.place
  const input = el('input', { type: 'file', accept: TYPES }),
    preview = el('div', { className: 'leave-preview', hidden: true }),
    words = el('span', { textContent: place ? 'Add a photo or clip' : 'Add a photo or clip of this spot (optional)' }),
    drop = el('label', { className: 'drop' }, input, words, preview),
    hint = el('p', {
      className: 'hint',
      textContent: 'Your photo’s location is removed before it is saved.',
    }),
    elsewhere = el('button', { type: 'button', className: 'quiet', hidden: true }),
    text = el('textarea', { rows: 3, maxLength: 600, placeholder: ask }),
    year = el('input', {
      inputMode: 'numeric',
      maxLength: 4,
      autocomplete: 'off',
      value: when ?? Math.round(state.year),
    }),
    author = el('input', { maxLength: 60, placeholder: 'Anonymous', autocomplete: 'off' }),
    title = el('input', { maxLength: 80, autocomplete: 'off', placeholder: near() }),
    ok = el('input', { type: 'checkbox' }),
    error = el('p', { className: 'error', role: 'alert' }),
    submit = el('button', { className: 'primary', textContent: 'Put it here' }),
    where = el('p', { className: 'leave-where' })
  function near() {
    return `Near ${game.nearestBuilding()?.name ?? game.campus.name}`.slice(0, 80)
  }
  const field = (name, node) => el('label', {}, name, node)
  const kinds =
    place &&
    el(
      'fieldset',
      { className: 'leave-kinds' },
      el('legend', { textContent: 'What are you adding?' }),
      ...KINDS.map(([value, name]) =>
        el(
          'label',
          {},
          el('input', { type: 'radio', name: 'kind', value, checked: value === first, onchange: sync }),
          el('span', { textContent: name }),
        ),
      ),
    )
  const view = el(
      'select',
      { onchange: guide },
      el('option', { value: '', textContent: 'Not sure' }),
      ...Object.entries(VIEWS).map(([value, { name }]) => el('option', { value, textContent: name })),
    ),
    stand = el('p', { className: 'hint' }),
    views = place && el('div', { className: 'leave-view' }, field('Which view is it?', view), stand)
  view.value = wanted
  function guide() {
    stand.textContent = VIEWS[view.value]?.stand ?? 'If you know the view, choose it. It helps us compare years.'
  }
  // Said before the button, so nobody finds out who can see it after sharing.
  const helps = el('span', { textContent: ` ${HELP}` }),
    toUs =
      memories.only &&
      PHOTO_FORM &&
      el(
        'span',
        {},
        ' To help, send your photo to us as well with ',
        el('a', { href: PHOTO_FORM, target: '_blank', rel: 'noopener', textContent: 'our photo form' }),
        '. It opens in a new tab and needs a Google account.',
      ),
    audience = el('p', { className: 'leave-seen' }, el('b', { textContent: memories.seenBy }), helps, toUs)
  const kind = () => kinds?.querySelector(':checked').value
  function sync() {
    drop.hidden = hint.hidden = helps.hidden = kind() === 'words'
    if (toUs) toUs.hidden = helps.hidden
    if (views) views.hidden = kind() !== 'outside'
  }
  function say() {
    where.textContent = place
      ? `For ${place.name}.`
      : to && to === spot.place
        ? `It will hang on ${to.name}, right where you’re looking.`
        : to
          ? `It will hang by the door of ${to.name}.`
          : 'It will stand on the spot in front of you.'
    named.hidden = Boolean(to)
  }
  const named = field('Name this spot', title)
  function setFile(f) {
    if (url) URL.revokeObjectURL(url)
    file = f
    url = f ? URL.createObjectURL(f) : null
    preview.hidden = !f
    words.hidden = Boolean(f)
    preview.replaceChildren(
      ...(f
        ? [
            f.type.startsWith('image/')
              ? el('img', { src: url, alt: '' })
              : el('video', { src: url, muted: true, playsInline: true }),
          ]
        : []),
    )
  }
  async function choose(f) {
    if (!f) return
    error.textContent = ''
    elsewhere.hidden = true
    if (!/^(image|video)\//.test(f.type)) return (error.textContent = 'Use a photo, or an MP4, MOV or WebM clip.')
    setFile(f)
    const photo = f.type.startsWith('image/')
    hint.textContent = photo
      ? 'Your photo’s location is removed before it is saved.'
      : 'Clips may include the location where you filmed them. They are saved as they are.' +
        (place ? ' Only photos count toward the yearly record.' : '')
    if (!photo) return
    // The year and place are read here, to save typing. Neither is sent.
    const { photoClues } = await import('../../upload.js'),
      clue = await photoClues(f)
    if (file !== f) return
    if (clue.year) year.value = clue.year
    const b =
      !place &&
      clue.at &&
      nearest(
        game.campus.buildings.features.filter(x => !x.properties.home),
        clue.at,
      )?.properties
    if (!b || b.id === to?.id) return
    elsewhere.textContent = `Taken at ${b.name}? Put it there`
    elsewhere.hidden = false
    elsewhere.onclick = () => {
      to = b
      elsewhere.hidden = true
      say()
    }
  }
  input.onchange = () => choose(input.files[0])
  for (const type of ['dragover', 'dragleave', 'drop'])
    drop.addEventListener(type, e => {
      e.preventDefault()
      drop.classList.toggle('over', type === 'dragover')
      if (type === 'drop') choose(e.dataTransfer.files[0])
    })
  async function send(e) {
    e.preventDefault()
    const k = kind(),
      body = text.value.trim(),
      taken = Number(year.value)
    error.textContent = missing({ kind: k, file, text: body, year: taken, ok: ok.checked, latest: state.latest })
    if (error.textContent) return
    const sent = k === 'words' ? null : file,
      fields = { kind: k ?? (sent ? 'outside' : 'words'), year: taken, body, author: author.value }
    if (place && k === 'outside') fields.view = view.value
    if (to) fields.placeId = to.id
    else fields.placeName = title.value.trim() || near()
    if (!place && to === spot.place) {
      const [lng, lat] = unproject(spot.x, spot.z)
      Object.assign(fields, { lng: lng.toFixed(7), lat: lat.toFixed(7), facing: spot.facing.toFixed(3) })
    }
    submit.disabled = true
    submit.textContent = 'Saving…'
    try {
      const m = await memories.leave(fields, sent)
      setFile(null)
      done(m)
    } catch (err) {
      error.textContent = err.message
    } finally {
      submit.disabled = false
      submit.textContent = 'Put it here'
    }
  }
  say()
  guide()
  sync()
  return el(
    'form',
    { className: 'leave', noValidate: true, onsubmit: send },
    where,
    kinds,
    views,
    drop,
    hint,
    elsewhere,
    named,
    field('What happened here?', text),
    el('div', { className: 'pair' }, field('Year taken', year), field('Credit (optional)', author)),
    el('p', { className: 'hint', textContent: 'The credit is shown with it. Leave it blank to stay anonymous.' }),
    el('label', { className: 'check' }, ok, ' I have permission to share this from anyone shown in it'),
    audience,
    error,
    submit,
  )
}

export const leaveApp = game => ({
  id: 'leave',
  name: 'Leave something',
  icon: 'M5 4h14v10l-5 6H5zM19 14h-5v6M8.5 8.5h7M8.5 12h4',
  open(page) {
    page.append(
      leaveForm(game, {
        done: () => {
          game.closePhone()
          game.toast(`It’s here now. ${game.memories.only || 'Anyone who walks by can find it.'}`)
        },
      }),
    )
  },
})
