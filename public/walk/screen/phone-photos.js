// The Photos app: the yearly photo record of campus, and every photo, clip and note people left.
import { mediaUrl } from '../../api.js'
import { groupByPlace } from '../../lib.js'
import { askAbout, leaveForm } from './leave.js'
import { drawDot } from './map-marks.js'
import { goTo } from './map-places.js'
import { flat, INK, toScreen, trace } from './map-tiles.js'
import { campusMap } from './map-view.js'
import { FEATURED, HELP, VIEWS } from './record-data.js'
import { samplePhoto } from './sample-photo.js'
import {
  coverage,
  coverageLine,
  inYear,
  modelStatus,
  pairOf,
  stoodIn,
  viewNote,
  viewsOf,
  yearsToCompare,
  yearsToShow,
} from './record-logic.js'

const KINDS = [
  ['Outside', 'outside', 'No outside photos', 'Add a photo'],
  ['Inside', 'inside', 'No inside photos', 'Add a photo or clip'],
  ['In their words', 'words', '', 'Write it down'],
]
// What a featured building still needs, in a few words.
function needs({ photographed, missing }) {
  if (!photographed) return 'No photo yet'
  if (missing.length === Object.keys(VIEWS).length) return 'Has a photo with no view selected'
  if (!missing.length) return 'Every view has a photo'
  return `Still needs ${missing.map(k => VIEWS[k].name.toLowerCase()).join(', ')}`
}

export const photosApp = game => ({
  id: 'photos',
  name: 'Photos',
  icon: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 8.5h.01',
  wide: true,
  open(page) {
    const { el, project, memories } = game,
      panel = el('div', { className: 'photos-panel' }),
      map = campusMap(game, { pick, over, people: false, marks: false })
    // all is everything people left. at has only the chosen year, by place. A year of null means all years.
    let all = [],
      at = new Map(),
      pins = [],
      year = game.state.latest,
      open = null, // the id of the building or spot beside the map
      gone = false
    const pictures = new Map()

    /* ---- On the map ---- */
    // The newest outside photo fills a building's shape once it is big enough to see. Until then it is orange.
    function pictureOf(id) {
      if (!pictures.has(id)) {
        const m = at.get(id)?.findLast(m => m.kind === 'outside' && m.mediaType === 'image'),
          img = m && Object.assign(new Image(), { src: mediaUrl(m), onload: map.redraw })
        pictures.set(id, img ?? null)
      }
      const img = pictures.get(id)
      return img?.complete && img.naturalWidth ? img : null
    }
    function over(g, v) {
      g.save()
      g.translate(v.cx, v.cy)
      g.scale(v.scale, v.scale)
      g.translate(-v.x, -v.z)
      g.lineWidth = 2 / map.scale
      g.strokeStyle = '#a84300'
      for (const p of map.places) {
        if (!p.b || !at.has(p.id)) continue
        const [x0, x1, z0, z1] = p.b.box,
          w = x1 - x0,
          h = z1 - z0,
          [sx, sy] = toScreen(v, p.x, p.z),
          far = Math.max(w, h) * v.scale
        if (sx < -far || sy < -far || sx > v.w + far || sy > v.h + far) continue
        g.beginPath()
        for (const poly of p.b.polys) trace(g, flat(poly))
        g.fillStyle = INK.mark
        g.fill('evenodd')
        const img = Math.min(w, h) * map.scale > 34 && pictureOf(p.id)
        if (img) {
          const k = Math.max(w / img.naturalWidth, h / img.naturalHeight),
            iw = img.naturalWidth * k,
            ih = img.naturalHeight * k
          g.save()
          g.clip('evenodd')
          g.drawImage(img, (x0 + x1 - iw) / 2, (z0 + z1 - ih) / 2, iw, ih)
          g.restore()
        }
        g.stroke()
      }
      g.restore()
      for (const p of pins) drawDot(g, ...toScreen(v, p.x, p.z), (6 * v.scale) / map.scale, INK.mark)
    }
    function pick(place, [x, z], near) {
      const pin = pins
        .map(p => ({ p, d: Math.hypot(p.x - x, p.z - z) }))
        .filter(o => o.d < near)
        .sort((a, b) => a.d - b.d)[0]?.p
      visit(pin ?? place)
    }

    /* ---- Beside the map ---- */
    const years = el('select'),
      title = text => el('h3', { textContent: text }),
      hint = text => el('p', { className: 'hint', textContent: text }),
      row = (label, name, act) =>
        el(
          'li',
          {},
          el(
            'button',
            { type: 'button', onclick: act },
            el('b', { textContent: label }),
            el('span', { textContent: name }),
          ),
        ),
      byId = id => pins.find(p => p.id === id) ?? map.places.find(p => p.id === id)
    function fill(...nodes) {
      panel.replaceChildren(...nodes.filter(Boolean))
      panel.scrollTop = 0
    }
    // The years on offer, with the chosen one picked. It stays the same list, so it keeps its place under your hand.
    function yearPicker() {
      const option = (value, textContent) => el('option', { value, textContent })
      years.replaceChildren(
        ...yearsToShow(all, game.state.latest, year).map(y => option(y, y)),
        option('', 'All years'),
      )
      years.value = year ?? ''
      return el('label', { className: 'photos-year' }, 'Year', years)
    }
    years.onchange = () => {
      setYear(years.value ? Number(years.value) : null)
      visit(byId(open))
      years.focus()
    }
    function setYear(y) {
      year = y
      sift()
    }
    // What the chosen year leaves out, so nobody thinks it is gone.
    function elsewhen(count, p) {
      if (!count) return null
      const button = el('button', {
        type: 'button',
        className: 'quiet',
        textContent: `Show ${count} more from other years`,
      })
      button.onclick = () => {
        setYear(null)
        visit(p && byId(p.id))
      }
      return button
    }
    function overview() {
      open = null
      map.select(null)
      const record = coverage(map.places, all, year),
        shown = inYear(all, year),
        recent = [...shown].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4),
        bar = el('i'),
        // On the first day, IKB goes first: it is the one to pick.
        { sample } = game.guide ?? {},
        first = sample && map.places.find(p => p.id === sample.id)
      bar.style.width = `${(record.done / (record.all || 1)) * 100}%`
      fill(
        first &&
          el(
            'ul',
            { className: 'photos-list photos-featured photos-sample' },
            row(first.name, 'IKB. Add the sample photo here.', () => visit(first)),
          ),
        yearPicker(),
        el('p', { className: 'photos-lead', textContent: `${coverageLine(record, year)}.` }),
        el('div', { className: 'photos-meter' }, bar),
        hint('Choose a building to see its photos or add a missing view. Orange places on the map have something.'),
        el(
          'ul',
          { className: 'photos-list photos-featured' },
          ...record.list.map(o => row(o.place.name, needs(o), () => visit(o.place))),
        ),
        recent.length > 0 && title('Just added'),
        recent.length > 0 &&
          el(
            'ul',
            { className: 'photos-list' },
            ...recent.map(m => row(m.year, m.placeName, () => visit(byId(m.placeId)))),
          ),
        elsewhen(all.length - shown.length),
      )
    }
    function visit(p) {
      if (!p) return overview()
      open = p.id
      map.select(p)
      const mine = at.get(p.id) ?? [],
        ever = all.filter(m => m.placeId === p.id),
        featured = FEATURED.includes(p.id),
        top = [
          el('button', { type: 'button', className: 'quiet', textContent: 'All of campus', onclick: overview }),
          el(
            'div',
            { className: 'photos-head' },
            title(p.name),
            el('button', { type: 'button', className: 'photos-go', textContent: 'Go there', onclick: () => walk(p) }),
          ),
        ]
      const { sample } = game.guide ?? {}
      if (sample?.id === p.id) return fill(...top, ...samplePhoto(game, sample))
      if (p.home)
        return fill(...top, el('p', { textContent: 'People live here, so you can’t add anything to this building.' }))
      const sections = KINDS.flatMap(([name, kind, none, act]) => {
        const items = mine.filter(m => m.kind === kind).sort((a, b) => b.year - a.year)
        // Only buildings can be added to from here. A spot someone made has what it has.
        if (!items.length && p.pin) return []
        // The list of views above already asks for the outside of a featured building.
        const asked = featured && kind === 'outside' && viewsOf(mine, year).missing.length > 0
        if (asked && !items.length) return []
        return [
          title(name),
          ...items.map(m => entry(m, p)),
          !p.pin &&
            !asked &&
            el(
              'div',
              { className: 'photos-blank' },
              !items.length &&
                el('p', { textContent: none ? `${none}${year === null ? ' yet' : ` from ${year}`}.` : askAbout(p) }),
              el('button', {
                type: 'button',
                textContent: items.length ? 'Add another' : act,
                onclick: () => add(p, kind),
              }),
            ),
        ]
      })
      fill(
        ...top,
        yearPicker(),
        ...(featured ? record(p, mine) : []),
        p.b?.year && hint(`On campus since ${p.b.year}`),
        ...comparison(ever, featured),
        ...sections,
        elsewhen(ever.length - mine.length, p),
      )
    }
    // Which views of a featured building the year has, which it is missing, and how real its model is.
    function record(p, mine) {
      const { photographed, has, missing, unsorted } = viewsOf(mine, year)
      if (!photographed && !stoodIn(p.b, year)) return [hint(`This building was not here yet in ${year}.`)]
      const model = el(
          'p',
          { className: 'hint' },
          el('b', { textContent: 'The 3D model. ' }),
          `${modelStatus(p.b).text} ${HELP}`,
        ),
        line = ([key, { name }]) =>
          el(
            'li',
            {},
            el('span', { textContent: name }),
            has.includes(key)
              ? el('span', { className: 'hint', textContent: 'Has a photo' })
              : el('button', {
                  type: 'button',
                  className: key === missing[0] ? 'primary' : 'photos-go',
                  textContent: 'Add a photo',
                  ariaLabel: `Add a photo: ${name}`,
                  onclick: () => add(p, 'outside', key),
                }),
          )
      return [
        title(`${has.length} of ${Object.keys(VIEWS).length} views ${year === null ? 'in any year' : `for ${year}`}`),
        el('ul', { className: 'photos-views' }, ...Object.entries(VIEWS).map(line)),
        unsorted > 0 && hint(`${unsorted} more ${unsorted === 1 ? 'photo doesn’t' : 'photos don’t'} say which view.`),
        model,
      ]
    }
    function walk(p) {
      game.closePhone()
      goTo(game, p)
    }
    function entry(m, p) {
      const src = mediaUrl(m)
      return el(
        'figure',
        {},
        m.mediaType === 'image' && el('img', { src, loading: 'lazy', alt: m.body || `${m.placeName}, ${m.year}` }),
        m.mediaType === 'video' && el('video', { src, controls: true, playsInline: true, preload: 'metadata' }),
        el(
          'figcaption',
          {},
          m.body && el('q', { textContent: m.body }),
          el('span', {
            className: 'hint',
            textContent: [m.author || 'Anonymous', m.year, VIEWS[m.view]?.name].filter(Boolean).join(', '),
          }),
          memories.mine(m) &&
            el('button', {
              type: 'button',
              className: 'quiet',
              textContent: 'Take it down',
              onclick: async () => {
                if (!(await memories.takeDown(m))) return
                take(all.filter(o => o.id !== m.id))
                visit(byId(p.id))
              },
            }),
        ),
      )
    }
    // Any two years with a photo of the outside, next to each other.
    function comparison(ever, featured) {
      const known = yearsToCompare(ever)
      if (known.length < 2)
        return featured || known.length
          ? [
              title('Compare two years'),
              hint(
                `To compare years, you need outside photos from two different years. ${known.length ? `So far there is only ${known[0]}.` : 'There are none yet.'}`,
              ),
            ]
          : []
      const picks = [known[0], known.at(-1)],
        body = el('div', { className: 'photos-compare' }),
        lists = picks.map((_, i) =>
          el('select', {
            ariaLabel: i ? 'Second year' : 'First year',
            onchange: e => {
              picks[i] = Number(e.target.value)
              show()
            },
          }),
        )
      function show(sliding = false) {
        lists.forEach((list, i) => {
          list.replaceChildren(
            ...known.map(y => el('option', { value: y, textContent: y, disabled: y === picks[1 - i] })),
          )
          list.value = picks[i]
        })
        const pair = pairOf(ever, ...picks),
          note = viewNote(pair)
        body.replaceChildren(
          ...(sliding ? [slider(pair)] : []),
          el(
            'div',
            { className: 'photos-pair' },
            ...pair.map(m => el('figure', {}, !sliding && picture(m), credit(m))),
          ),
          note ? hint(note) : swap(sliding),
        )
      }
      function swap(sliding) {
        const button = el('button', {
          type: 'button',
          className: 'quiet',
          textContent: sliding ? 'Show side by side' : 'Slide between them',
        })
        button.onclick = () => {
          show(!sliding)
          body.querySelector('button').focus()
        }
        return button
      }
      show()
      return [title('Compare two years'), el('div', { className: 'photos-pair' }, ...lists), body]
    }
    const by = m => `Photo: ${m.author || 'Anonymous'}`,
      credit = m =>
        el(
          'figcaption',
          {},
          el('b', { textContent: m.year }),
          el('span', { className: 'hint', textContent: [VIEWS[m.view]?.name, by(m)].filter(Boolean).join('. ') }),
        ),
      picture = m => el('img', { src: mediaUrl(m), alt: `${m.placeName} in ${m.year}` })
    function slider([then, now]) {
      const front = picture(then),
        slide = el('input', {
          type: 'range',
          min: 0,
          max: 100,
          value: 50,
          ariaLabel: `Slide between ${then.year} and ${now.year}`,
        })
      slide.oninput = () => (front.style.clipPath = `inset(0 ${100 - slide.value}% 0 0)`)
      slide.oninput()
      return el('div', { className: 'photos-slide' }, el('div', {}, picture(now), front), slide)
    }
    function add(p, kind, view) {
      const form = leaveForm(game, {
        place: p,
        kind,
        view,
        year: year ?? game.state.latest,
        ask: askAbout(p),
        done: m => {
          // Someone else's, sent to us live, could already be there.
          take([...all.filter(o => o.id !== m.id), m])
          // The photo may turn out to be from another year than the one you were looking at. Show it either way.
          if (year !== null) setYear(m.year)
          visit(p)
          game.toast(['Saved.', memories.only].filter(Boolean).join(' '))
        },
      })
      fill(
        el('button', { type: 'button', className: 'quiet', textContent: `Back to ${p.name}`, onclick: () => visit(p) }),
        form,
      )
    }
    function take(list) {
      all = [...list].sort((a, b) => a.year - b.year || a.createdAt.localeCompare(b.createdAt))
      sift()
    }
    function sift() {
      at = groupByPlace(inYear(all, year))
      pictures.clear()
      const known = new Set(map.places.map(p => p.id))
      pins = [...at]
        .filter(([id, [m]]) => !known.has(id) && m.lng !== null && m.lat !== null)
        .map(([id, [m]]) => {
          const [x, z] = project(m.lng, m.lat)
          return { id, name: m.placeName, pin: true, facing: m.facing, x, z }
        })
      map.redraw()
    }
    async function load() {
      fill(el('p', { className: 'hint', textContent: 'Loading…' }))
      try {
        const list = await memories.list()
        if (gone) return
        take(list)
        overview()
      } catch {
        if (!gone)
          fill(
            el('p', { textContent: 'Couldn’t load the photos.' }),
            el('button', { type: 'button', textContent: 'Try again', onclick: load }),
          )
      }
    }
    page.classList.add('photos-app')
    page.append(map.node, panel)
    const room = new ResizeObserver(() => {
      const side = panel.offsetWidth < page.offsetWidth * 0.7
      map.pad(side ? panel.offsetWidth : 0, side ? 0 : panel.offsetHeight)
    })
    room.observe(panel)
    room.observe(page)
    load()
    return () => {
      gone = true
      room.disconnect()
    }
  },
})
