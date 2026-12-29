// The Photos app: every photo, clip and note people left, and which places are still blank.
import { mediaUrl } from '../../api.js'
import { groupByPlace, thenAndNow } from '../../lib.js'
import { askAbout, leaveForm } from './leave.js'
import { drawDot } from './map-marks.js'
import { goTo } from './map-places.js'
import { flat, INK, toScreen, trace } from './map-tiles.js'
import { campusMap } from './map-view.js'

const KINDS = [
  ['Outside', 'outside', 'No photo yet.', 'Add the first one'],
  ['Inside', 'inside', 'Nobody has shown the inside.', 'Add a photo or clip'],
  ['In their words', 'words', '', 'Write it down'],
]
// How much of campus is filled in, the newest things, and the oldest places nobody has added to.
export function progress(places, memories) {
  const has = groupByPlace(memories),
    open = places.filter(p => p.b && !p.home)
  return {
    all: open.length,
    done: open.filter(p => has.has(p.id)).length,
    recent: [...memories].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4),
    blank: open
      .filter(p => !has.has(p.id) && p.b.year)
      .sort((a, b) => a.b.year - b.b.year || b.size - a.size)
      .slice(0, 5),
  }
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
    let all = [],
      at = new Map(),
      pins = [],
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
    const title = text => el('h3', { textContent: text }),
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
    function overview() {
      map.select(null)
      const { all: total, done, recent, blank } = progress(map.places, all),
        bar = el('i')
      bar.style.width = `${(done / total) * 100}%`
      fill(
        el('p', {
          className: 'photos-lead',
          textContent:
            'Tap a building to see its photos and notes or add your own. Buildings with photos or notes appear in orange.',
        }),
        el('div', { className: 'photos-meter' }, bar),
        el('p', { className: 'hint', textContent: `${done} of ${total} buildings with photos or notes` }),
        recent.length > 0 && title('Just added'),
        recent.length > 0 &&
          el(
            'ul',
            { className: 'photos-list' },
            ...recent.map(m => row(m.year, m.placeName, () => visit(byId(m.placeId)))),
          ),
        blank.length > 0 && title('Oldest buildings without photos or notes'),
        blank.length > 0 &&
          el('ul', { className: 'photos-list' }, ...blank.map(p => row(p.b.year, p.name, () => visit(p)))),
      )
    }
    function visit(p) {
      if (!p) return overview()
      map.select(p)
      const mine = at.get(p.id) ?? [],
        top = [
          el('button', { type: 'button', className: 'quiet', textContent: 'All of campus', onclick: overview }),
          el(
            'div',
            { className: 'photos-head' },
            title(p.name),
            el('button', { type: 'button', className: 'photos-go', textContent: 'Go there', onclick: () => walk(p) }),
          ),
        ]
      if (p.home)
        return fill(...top, el('p', { textContent: 'People live here, so you can’t add anything to this building.' }))
      const pair = thenAndNow(mine),
        sections = KINDS.flatMap(([name, kind, none, act]) => {
          const items = mine.filter(m => m.kind === kind).sort((a, b) => b.year - a.year)
          // Only buildings can be added to from here. A spot someone made has what it has.
          if (!items.length && p.pin) return []
          return [
            title(name),
            ...items.map(m => entry(m, p)),
            !p.pin &&
              el(
                'div',
                { className: 'photos-blank' },
                !items.length && el('p', { textContent: none || askAbout(p) }),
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
        p.b?.year && el('p', { className: 'hint', textContent: `On campus since ${p.b.year}` }),
        pair && title('Then and now'),
        pair && compare(pair),
        ...sections,
      )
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
          el('span', { className: 'hint', textContent: `${m.author || 'Anonymous'}, ${m.year}` }),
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
    function compare([then, now]) {
      const front = el('img', { src: mediaUrl(then), alt: `${then.placeName} in ${then.year}` }),
        slide = el('input', {
          type: 'range',
          min: 0,
          max: 100,
          value: 50,
          ariaLabel: `Slide between ${then.year} and ${now.year}`,
        })
      slide.oninput = () => (front.style.clipPath = `inset(0 ${100 - slide.value}% 0 0)`)
      slide.oninput()
      return el(
        'div',
        { className: 'photos-compare' },
        el('div', {}, el('img', { src: mediaUrl(now), alt: `${now.placeName} in ${now.year}` }), front),
        slide,
        el('p', {}, el('b', { textContent: then.year }), el('b', { textContent: now.year })),
      )
    }
    function add(p, kind) {
      const form = leaveForm(game, {
        place: p,
        kind,
        ask: askAbout(p),
        done: m => {
          // Someone else's, sent to us live, could already be there.
          take([...all.filter(o => o.id !== m.id), m])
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
      at = groupByPlace(all)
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
