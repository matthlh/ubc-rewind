import * as maplibregl from '/vendor/maplibre/maplibre-gl.mjs'
import { api, mediaUrl, SOLO } from './api.js'
import { photoClues, shrink } from '/upload.js'
import { bounds, centre, groupByPlace, MAX_UPLOAD, nearest, REWIND, ringsOf, thenAndNow } from '/lib.js'

const $ = id => document.getElementById(id)
const THIS_YEAR = new Date().getFullYear()
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const narrow = matchMedia('(max-width: 760px)')

const state = {
  campus: null,
  memories: [],
  byPlace: new Map(),
  byId: new Map(),
  year: THIS_YEAR,
  view: 'campus',
  selected: null,
  first: 1925,
}
// What this browser remembers. Some private windows refuse to, and the map should still open.
const kept = {
  get(key, otherwise) {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? otherwise
    } catch {
      return otherwise
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {}
  },
}
// Proof that a memory is yours, so you can remove it. The walk keeps its own here too, so look again before writing.
let tokens = kept.get('rewind-tokens', {})
function setToken(id, token) {
  tokens = kept.get('rewind-tokens', tokens)
  if (token) tokens[id] = token
  else delete tokens[id]
  kept.set('rewind-tokens', tokens)
}

// el('p', {class: 'x', onclick: f}, 'text', child): text is always inserted as text, never as HTML.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v)
    else if (v !== null && v !== undefined && v !== false) node.setAttribute(k, v === true ? '' : v)
  }
  node.append(...children.filter(c => c !== null && c !== undefined && c !== false))
  return node
}
let toastTimer
function toast(message) {
  $('toast').textContent = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    $('toast').textContent = ''
  }, 5000)
}

/* ---------- Questions that get people talking ---------- */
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
const askAbout = p =>
  GENTLE.test(p.name) ? 'What should people know about this place?' : (ASK[p.use] ?? 'What happened here?')

/* ---------- Map ---------- */
const C = {
  land: '#dde5e7',
  water: '#a9bfca',
  forest: '#b9cabd',
  green: '#c9d8c6',
  road: '#f3f6f6',
  tree: '#93ae97',
  blank: '#f4f6f6',
  home: '#d3dcdf',
  filled: '#ff7a1a',
  fresh: '#48636f',
  line: '#7d9098',
  ink: '#182329',
}
const empty = { type: 'FeatureCollection', features: [] }
const map = new maplibregl.Map({
  container: 'map',
  center: [-123.2525, 49.2655],
  zoom: 15,
  pitch: 55,
  bearing: -28,
  maxPitch: 70,
  minZoom: 12.5,
  maxZoom: 19.5,
  attributionControl: false,
  style: {
    version: 8,
    light: { anchor: 'map', position: [1.3, 215, 35], color: '#ffffff', intensity: 0.32 },
    sources: Object.fromEntries([
      ...['water', 'forest', 'green', 'trees', 'roads', 'pins', 'labels'].map(k => [
        k,
        { type: 'geojson', data: empty },
      ]),
      ['buildings', { type: 'geojson', data: empty, promoteId: 'id' }],
    ]),
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': C.land } },
      { id: 'water', type: 'fill', source: 'water', paint: { 'fill-color': C.water } },
      { id: 'forest', type: 'fill', source: 'forest', paint: { 'fill-color': C.forest } },
      { id: 'green', type: 'fill', source: 'green', paint: { 'fill-color': C.green } },
      {
        id: 'roads',
        type: 'line',
        source: 'roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': C.road,
          'line-width': ['interpolate', ['exponential', 2], ['zoom'], 13, 1.5, 16, 7, 19, 50],
        },
      },
      {
        id: 'trees',
        type: 'circle',
        source: 'trees',
        minzoom: 14.5,
        paint: {
          'circle-color': C.tree,
          'circle-opacity': 0.6,
          'circle-pitch-alignment': 'map',
          'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 14.5, 1, 16, 2.6, 19, 20],
        },
      },
      { id: 'footprints', type: 'fill', source: 'buildings', paint: { 'fill-color': C.blank } },
      {
        id: 'outlines',
        type: 'line',
        source: 'buildings',
        paint: { 'line-color': C.line, 'line-width': 1.4, 'line-dasharray': [2, 1.6] },
      },
      {
        id: 'solid',
        type: 'fill-extrusion',
        source: 'buildings',
        paint: {
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-color': C.blank,
          'fill-extrusion-opacity': 1,
        },
      },
      {
        id: 'pins',
        type: 'circle',
        source: 'pins',
        paint: {
          'circle-color': C.filled,
          'circle-radius': 8,
          'circle-stroke-color': '#fff',
          'circle-stroke-width': 3,
        },
      },
      {
        id: 'labels',
        type: 'symbol',
        source: 'labels',
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Hanken'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 14, 11, 17, 13],
          'text-max-width': 9,
          'symbol-sort-key': ['get', 'rank'],
          'text-padding': 22,
        },
        paint: { 'text-color': C.ink, 'text-halo-color': '#f7f9f9', 'text-halo-width': 1.6 },
      },
    ],
  },
})
map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right')
let credit
const mapReady = new Promise(done => map.once('style.load', done))

const standing = p => p.year === null || p.year <= state.year
const seen = id => (state.byPlace.get(id) ?? []).filter(m => m.year <= state.year)

// Picking a place, moving the year and loading all ask for this, often together. Draw once for the lot.
let painting = false
function paint() {
  if (painting) return
  painting = true
  queueMicrotask(() => {
    painting = false
    draw()
  })
}
function draw() {
  const { selected, year } = state
  const flat = state.view === 'fill'
  const filled = [...state.byPlace.keys()].filter(id => seen(id).length)
  const up = ['any', ['==', ['get', 'year'], null], ['<=', ['get', 'year'], year]]
  const colour = [
    'case',
    ['==', ['get', 'id'], selected ?? ''],
    C.ink,
    ['in', ['get', 'id'], ['literal', filled]],
    C.filled,
    ['all', ['!=', ['get', 'year'], null], ['==', ['get', 'year'], year], ['<', year, THIS_YEAR]],
    C.fresh,
    ['get', 'home'],
    C.home,
    C.blank,
  ]
  for (const layer of ['footprints', 'outlines', 'solid', 'labels']) map.setFilter(layer, up)
  map.setPaintProperty('solid', 'fill-extrusion-color', colour)
  map.setPaintProperty('footprints', 'fill-color', colour)
  map.setPaintProperty('footprints', 'fill-opacity', flat ? 1 : 0)
  map.setPaintProperty('outlines', 'line-opacity', flat ? 1 : 0)
  map.setLayoutProperty('solid', 'visibility', flat ? 'none' : 'visible')

  const lost = [...state.byPlace].filter(([id]) => id.startsWith('pin-') && seen(id).length)
  map.getSource('pins').setData({
    type: 'FeatureCollection',
    features: lost.map(([id, [m]]) => ({
      type: 'Feature',
      properties: { id },
      geometry: { type: 'Point', coordinates: [m.lng, m.lat] },
    })),
  })
  drawPhotos(flat)
  drawPrints(flat)
}

const latestPhoto = id =>
  seen(id)
    .filter(m => m.mediaType === 'image')
    .sort((a, b) => (a.kind === 'outside') - (b.kind === 'outside') || a.year - b.year)
    .at(-1)

/* Photo map: cut each building's newest photo to the shape of its footprint. */
const tiles = new Map()
async function cutOut(feature, memory) {
  const [w, s, e, n] = bounds(feature.geometry)
  const squash = Math.cos((s * Math.PI) / 180)
  const scale = 640 / Math.max((e - w) * squash, n - s)
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.max(2, Math.round((e - w) * squash * scale)),
    height: Math.max(2, Math.round((n - s) * scale)),
  })
  const ctx = canvas.getContext('2d')
  const photo = new Image()
  photo.src = mediaUrl(memory)
  await photo.decode()
  ctx.beginPath()
  for (const poly of ringsOf(feature.geometry))
    for (const ring of poly) {
      ring.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo']((x - w) * squash * scale, (n - y) * scale))
      ctx.closePath()
    }
  ctx.clip('evenodd')
  const cover = Math.max(canvas.width / photo.naturalWidth, canvas.height / photo.naturalHeight)
  const pw = photo.naturalWidth * cover,
    ph = photo.naturalHeight * cover
  ctx.drawImage(photo, (canvas.width - pw) / 2, (canvas.height - ph) / 2, pw, ph)
  return {
    url: canvas.toDataURL('image/png'),
    coordinates: [
      [w, n],
      [e, n],
      [e, s],
      [w, s],
    ],
  }
}
function dropTile(id) {
  const key = `photo-${id}`
  tiles.delete(id)
  if (map.getLayer(key)) map.removeLayer(key)
  if (map.getSource(key)) map.removeSource(key)
}
function drawPhotos(show) {
  const wanted = new Map()
  if (show)
    for (const id of state.byPlace.keys()) {
      const feature = state.byId.get(id),
        photo = feature && standing(feature.properties) && latestPhoto(id)
      if (photo) wanted.set(id, photo)
    }
  for (const [id, media] of [...tiles]) if (wanted.get(id)?.media !== media) dropTile(id)
  for (const [id, photo] of wanted) {
    if (tiles.has(id)) continue
    tiles.set(id, photo.media)
    cutOut(state.byId.get(id), photo)
      .then(image => {
        if (tiles.get(id) !== photo.media || map.getSource(`photo-${id}`)) return
        map.addSource(`photo-${id}`, { type: 'image', ...image })
        map.addLayer(
          { id: `photo-${id}`, type: 'raster', source: `photo-${id}`, paint: { 'raster-fade-duration': 0 } },
          'outlines',
        )
      })
      .catch(() => tiles.get(id) === photo.media && tiles.delete(id))
  }
}

/* Campus view: small prints float over places that have a photo. */
const prints = new Map() // place: { photo, marker }
function drawPrints(flat) {
  const wanted = new Map()
  if (!flat)
    for (const id of state.byPlace.keys()) {
      const photo = latestPhoto(id),
        feature = state.byId.get(id)
      if (photo && (!feature || standing(feature.properties)) && wanted.size < 80) wanted.set(id, { photo, feature })
    }
  for (const [id, { photo, marker }] of prints)
    if (wanted.get(id)?.photo.id !== photo.id) {
      marker.remove()
      prints.delete(id)
    }
  for (const [id, { photo, feature }] of wanted) {
    if (prints.has(id)) continue
    const node = el(
      'button',
      {
        class: 'print',
        type: 'button',
        'aria-label': `${photo.placeName}, ${photo.year}`,
        onclick: e => {
          e.stopPropagation()
          select(id)
        },
      },
      el('img', { src: mediaUrl(photo), alt: '' }),
    )
    const marker = new maplibregl.Marker({ element: node, anchor: 'bottom', offset: [0, -34] })
      .setLngLat(feature ? centre(feature.geometry) : [photo.lng, photo.lat])
      .addTo(map)
    prints.set(id, { photo, marker })
  }
}

const placeAt = point =>
  map.queryRenderedFeatures(point, { layers: ['pins', state.view === 'fill' ? 'footprints' : 'solid'] })[0]?.properties
    .id
map.on('click', e => {
  if (placing) return finishPlacing([e.lngLat.lng, e.lngLat.lat])
  select(placeAt(e.point) ?? null, false)
})
map.on('mousemove', e => {
  // Looking up what is under the pointer is slow, and pointless while the map is being dragged.
  if (placing || map.isMoving()) return
  map.getCanvas().style.cursor = placeAt(e.point) ? 'pointer' : ''
})

/* ---------- Side panel ---------- */
const placeInfo = id => {
  const f = state.byId.get(id)
  if (f) return { ...f.properties, at: centre(f.geometry) }
  const m = state.byPlace.get(id)?.[0]
  return m && { id, name: m.placeName, year: null, use: 'Lost', lost: true, home: false, at: [m.lng, m.lat] }
}

function select(id, move = true) {
  const place = id && placeInfo(id)
  state.selected = place ? id : null
  if (place && !place.lost && place.year > state.year) setYear(place.year)
  history.replaceState(null, '', `#${state.campus.id}${place ? `/${id}` : ''}`)
  if (place && move)
    map.easeTo({
      center: place.at,
      zoom: Math.max(map.getZoom(), 16.8),
      duration: calm ? 0 : 900,
      padding: narrow.matches ? { bottom: 200 } : { left: 360 },
    })
  renderPanel()
  $('panel').scrollTop = 0
  paint()
}

// Opened from inside the walk, the map hands the place back. On its own, it opens the walk there.
function walkTo(place) {
  const spot = !place ? '' : place.lost ? `@${place.at[0]},${place.at[1]}` : place.id
  if (parent !== window) parent.postMessage({ campus: state.campus.id, walkTo: spot }, location.origin)
  else location.href = `/#${state.campus.id}/${spot}`
}

function memoryCard(m) {
  const media =
    m.mediaType === 'image'
      ? el('img', { src: mediaUrl(m), alt: m.body || `${m.placeName} in ${m.year}`, loading: 'lazy' })
      : m.mediaType === 'video'
        ? el('video', { src: mediaUrl(m), controls: true, playsinline: true, preload: 'metadata' })
        : null
  return el(
    'figure',
    { class: 'memory' },
    media &&
      el('div', { class: 'shot' }, media, m.mediaType === 'image' && el('span', { class: 'date' }, String(m.year))),
    m.body && el('blockquote', {}, `“${m.body}”`),
    el(
      'figcaption',
      {},
      el('span', {}, `${m.author || 'Anonymous'}, ${m.year}`),
      tokens[m.id] && el('button', { type: 'button', class: 'quiet', onclick: () => removeMemory(m) }, 'Remove'),
    ),
  )
}

function comparison([then, now]) {
  const box = el(
    'div',
    { class: 'compare' },
    el('img', { src: mediaUrl(then), alt: `${then.placeName} in ${then.year}` }),
    el('img', { src: mediaUrl(now), alt: `${now.placeName} in ${now.year}` }),
    el('span', { class: 'date old' }, String(then.year)),
    el('span', { class: 'date' }, String(now.year)),
    el('input', {
      type: 'range',
      min: 0,
      max: 100,
      value: 50,
      'aria-label': `Compare ${then.year} with ${now.year}`,
      oninput: e => box.style.setProperty('--cut', `${e.target.value}%`),
    }),
  )
  return box
}

const blank = (text, action, kind, place) =>
  el(
    'div',
    { class: 'blank' },
    text,
    el('button', { type: 'button', onclick: () => openForm({ kind, place }) }, action),
  )

function renderPanel() {
  const panel = $('panel')
  const place = state.selected && placeInfo(state.selected)
  if (!place) return panel.replaceChildren(...overview())
  const all = seen(place.id),
    later = (state.byPlace.get(place.id) ?? []).length - all.length
  const nodes = [
    el('button', { type: 'button', class: 'quiet', onclick: () => select(null) }, 'All of campus'),
    el('h2', {}, place.name),
    el('button', { type: 'button', class: 'walk', onclick: () => walkTo(place) }, 'Walk here'),
    el(
      'p',
      { class: 'lede' },
      place.lost
        ? 'Added by someone who remembers it'
        : place.year
          ? `On campus since ${place.year}`
          : 'Opening year not recorded',
    ),
  ]
  if (place.home)
    return panel.replaceChildren(
      ...nodes,
      el('h3', {}, 'Private homes'),
      el('p', {}, 'People live here, so this building stays blank.'),
    )
  const pair = thenAndNow(all)
  if (pair) nodes.push(el('h3', {}, 'Then and now'), comparison(pair))
  const section = (title, kind, text, action) => {
    const items = all.filter(m => m.kind === kind).sort((a, b) => b.year - a.year)
    nodes.push(
      el('h3', {}, title),
      ...items.map(memoryCard),
      ...(items.length ? [] : [blank(text, action, kind, place)]),
    )
  }
  section('Outside', 'outside', 'No photo yet.', 'Add the first one')
  section('Inside', 'inside', 'Nobody has shown the inside.', 'Add a photo or walkthrough clip')
  section('In their words', 'words', askAbout(place), 'Write it down')
  if (later)
    nodes.push(
      el(
        'button',
        {
          type: 'button',
          class: 'quiet',
          onclick: () => {
            setYear(THIS_YEAR)
            renderPanel()
          },
        },
        `${later} more from after ${state.year}`,
      ),
    )
  if (all.length)
    nodes.push(
      el('button', { type: 'button', class: 'primary wide', onclick: () => openForm({ place }) }, 'Add another memory'),
    )
  panel.replaceChildren(...nodes)
}

function overview() {
  const open = state.campus.buildings.features.map(f => f.properties).filter(p => !p.home)
  const done = open.filter(p => state.byPlace.has(p.id)).length
  const blanks = open
    .filter(p => !state.byPlace.has(p.id) && p.year && p.year <= state.year)
    .sort((a, b) => a.year - b.year || b.area - a.area)
  const recent = state.memories
    .filter(m => m.year <= state.year)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 4)
  const row = (label, name, id) =>
    el(
      'li',
      {},
      el('button', { type: 'button', onclick: () => select(id) }, el('b', {}, String(label)), el('span', {}, name)),
    )
  return [
    el('h2', {}, 'This campus is blank until you fill it in'),
    el('p', { class: 'lede' }, 'Pick a building and add a photo, a clip from inside, or a story from any year.'),
    el('div', { class: 'meter' }, el('i', { style: `width:${(done / open.length) * 100}%` })),
    el('p', { class: 'count' }, `${done} of ${open.length} places filled`),
    el('input', {
      class: 'search',
      list: 'places',
      placeholder: 'Find a building',
      'aria-label': 'Find a building',
      onchange: e => {
        const f = findPlace(e.target.value)
        if (f) select(f.properties.id)
      },
    }),
    ...(recent.length
      ? [
          el('h3', {}, 'Just added'),
          el('ul', { class: 'list' }, ...recent.map(m => row(m.year, m.placeName, m.placeId))),
        ]
      : []),
    ...(blanks.length
      ? [
          el('h3', {}, 'Oldest places still blank'),
          el('ul', { class: 'list' }, ...blanks.slice(0, 5).map(p => row(p.year, p.name, p.id))),
        ]
      : []),
  ]
}

async function removeMemory(m) {
  if (!confirm('Remove this memory? This cannot be undone.')) return
  const res = await api(`/api/memories/${m.id}`, {
    method: 'DELETE',
    headers: { 'x-memory-token': tokens[m.id] },
  }).catch(() => null)
  if (!res?.ok) return toast('It was not removed. Try again.')
  setToken(m.id, null)
  await loadMemories()
  if (!placeInfo(m.placeId)) state.selected = null
  refresh()
  toast('Removed')
}

/* ---------- Year ---------- */
function setYear(year) {
  state.year = Math.min(THIS_YEAR, Math.max(state.first, Math.round(year)))
  $('slider').value = state.year
  $('year').textContent = state.year
  const count = state.campus.buildings.features.filter(f => f.properties.year && f.properties.year <= state.year).length
  const dated = state.campus.buildings.features.filter(f => f.properties.year).length
  $('standing').textContent =
    state.year === THIS_YEAR ? 'Drag to go back in time' : `${count} of today’s ${dated} dated buildings were here`
  document.querySelectorAll('#bars [data-y]').forEach(b => b.classList.toggle('on', Number(b.dataset.y) <= state.year))
  const back = state.year > state.first
  $('rewind').classList.toggle('forward', !back)
  if (!playing) $('rewind').querySelector('span').textContent = back ? 'Rewind' : 'Play'
  paint()
}

function drawBars() {
  const from = state.first,
    span = THIS_YEAR - from + 1,
    n = new Map()
  for (const { properties: p } of state.campus.buildings.features)
    if (p.year) {
      const y = Math.max(from, p.year)
      n.set(y, (n.get(y) ?? 0) + 1)
    }
  const top = Math.max(...n.values()),
    NS = 'http://www.w3.org/2000/svg',
    svg = $('bars')
  svg.setAttribute('viewBox', `0 0 ${span} 32`)
  const rect = attrs => {
    const r = document.createElementNS(NS, 'rect')
    for (const k in attrs) r.setAttribute(k, attrs[k])
    return r
  }
  const withMemory = new Set(state.memories.map(m => Math.max(from, m.year)))
  svg.replaceChildren(
    ...[...n].map(([y, c]) => {
      const h = 3 + (c / top) * 22
      return rect({ x: y - from + 0.12, y: 32 - h, width: 0.76, height: h, 'data-y': y })
    }),
    ...[...withMemory].map(y => rect({ x: y - from + 0.12, y: 0, width: 0.76, height: 4, class: 'm' })),
  )
}

let playing = null
$('tape').hidden = !REWIND
function stop() {
  clearInterval(playing)
  playing = null
  setYear(state.year)
  renderPanel()
}
$('rewind').onclick = () => {
  if (playing) return stop()
  const step = state.year > state.first ? -1 : 1,
    end = step < 0 ? state.first : THIS_YEAR
  if (calm) {
    setYear(end)
    return renderPanel()
  }
  playing = setInterval(() => {
    setYear(state.year + step)
    if (state.year === end) stop()
  }, 80)
  $('rewind').querySelector('span').textContent = 'Pause'
}
$('slider').oninput = e => {
  if (playing) stop()
  setYear(Number(e.target.value))
}
$('slider').onchange = renderPanel

/* ---------- Views ---------- */
document.querySelectorAll('[data-view]').forEach(b => {
  b.onclick = () => {
    state.view = b.dataset.view
    document.querySelectorAll('[data-view]').forEach(o => o.setAttribute('aria-pressed', o === b))
    const flat = state.view === 'fill'
    const { center, zoom, pitch, bearing } = state.campus.view
    // With nothing selected, pull back so the whole photo map is in frame.
    map.easeTo({
      pitch: flat ? 0 : pitch,
      bearing: flat ? 0 : bearing,
      duration: calm ? 0 : 900,
      ...(state.selected ? {} : { center, zoom: flat ? zoom - 0.7 : zoom }),
    })
    paint()
  }
})

/* ---------- Adding a memory ---------- */
let draft = {},
  placing = false
const kind = () => document.querySelector('[name=kind]:checked').value
const findPlace = name =>
  state.campus.buildings.features.find(
    f => !f.properties.home && f.properties.name.toLowerCase() === name.trim().toLowerCase(),
  )

function syncForm() {
  const words = kind() === 'words',
    lost = $('lost').checked
  $('file-row').hidden = words
  $('lost-row').hidden = !lost
  $('place').placeholder = lost ? 'What was it called?' : 'Start typing a building'
  lost ? $('place').removeAttribute('list') : $('place').setAttribute('list', 'places')
  $('body-label').querySelector('.opt').hidden = words
  const f = findPlace($('place').value)
  $('body').placeholder = f ? askAbout(f.properties) : 'What happened here?'
  $('picked').textContent = draft.at ? 'Spot marked' : ''
  $('pick').textContent = draft.at ? 'Move it' : 'Show where on the map'
}
function openForm({ kind: k, place } = {}) {
  if (playing) stop()
  $('form').reset()
  setFile(null)
  draft = { pin: place?.lost ? place : null }
  if (k) document.querySelector(`[name=kind][value=${k}]`).checked = true
  $('place').value = place?.name ?? ''
  $('place-row').hidden = Boolean(draft.pin)
  $('when').value = state.year < THIS_YEAR ? state.year : ''
  $('author').value = kept.get('rewind-author', '')
  $('error').textContent = ''
  $('form-title').textContent = draft.pin ? `Add to ${place.name}` : 'Add a memory'
  syncForm()
  $('dialog').showModal()
}
function setFile(file) {
  if (draft.preview) URL.revokeObjectURL(draft.preview)
  draft.file = file
  draft.preview = file ? URL.createObjectURL(file) : null
  const video = file?.type.startsWith('video/')
  $('preview').hidden = !file || video
  $('preview-video').hidden = !video
  $('drop-text').hidden = Boolean(file)
  if (file) $(video ? 'preview-video' : 'preview').src = draft.preview
}
async function chooseFile(file) {
  if (!file) return
  $('error').textContent = ''
  if (!/^(image|video)\//.test(file.type)) {
    $('error').textContent = 'Use a photo, or an MP4, MOV or WebM clip.'
    return
  }
  setFile(file)
  $('file-hint').textContent = 'Photos are stripped of location data before they upload. Clips are not.'
  if (!file.type.startsWith('image/')) return
  // Read the date and place on this device, to save typing. Neither is sent.
  const { year, at } = await photoClues(file)
  if (draft.file !== file) return
  const found = []
  if (year) {
    $('when').value = year
    found.push('year')
  }
  if (at && !$('place').value && !draft.pin) {
    const f = nearest(
      state.campus.buildings.features.filter(x => !x.properties.home),
      at,
    )
    if (f) {
      $('place').value = f.properties.name
      found.push('building')
      syncForm()
    }
  }
  if (found.length)
    $('file-hint').textContent =
      `We guessed the ${found.join(' and ')} from the photo. Check it, since a scan carries the date it was scanned. Location data is removed before upload.`
}
$('walk').onclick = () => walkTo()
$('add').onclick = () =>
  openForm({ place: state.selected && !placeInfo(state.selected).home ? placeInfo(state.selected) : undefined })
$('close-form').onclick = () => $('dialog').close()
$('file').onchange = e => chooseFile(e.target.files[0])
for (const type of ['dragover', 'dragleave', 'drop'])
  $('drop').addEventListener(type, e => {
    e.preventDefault()
    $('drop').classList.toggle('over', type === 'dragover')
    if (type === 'drop') chooseFile(e.dataTransfer.files[0])
  })
document.querySelectorAll('[name=kind]').forEach(r => {
  r.onchange = syncForm
})
$('place').oninput = $('lost').onchange = syncForm

$('pick').onclick = () => {
  placing = true
  $('dialog').close()
  $('placing').hidden = false
  document.body.classList.add('is-placing')
  map.getCanvas().style.cursor = 'crosshair'
}
function finishPlacing(at) {
  if (at) draft.at = at
  placing = false
  $('placing').hidden = true
  document.body.classList.remove('is-placing')
  map.getCanvas().style.cursor = ''
  syncForm()
  $('dialog').showModal()
}
$('cancel-placing').onclick = () => finishPlacing()

$('form').onsubmit = async e => {
  e.preventDefault()
  const fail = (message, id) => {
    $('error').textContent = message
    if (id) $(id).focus()
  }
  const words = kind() === 'words',
    lost = $('lost').checked && !draft.pin
  const place = findPlace($('place').value),
    year = Number($('when').value)
  if (!words && !draft.file) return fail('Add a photo or clip, or switch to words only.', 'file')
  // Photos are made smaller before they go, so only a clip can be too big.
  if (!words && !draft.file.type.startsWith('image/') && draft.file.size > MAX_UPLOAD)
    return fail('That file is over 60 MB. Trim the clip and try again.', 'file')
  if (!draft.pin && !lost && !place)
    return fail('Pick a building from the list, or tick the box if it’s gone.', 'place')
  if (lost && !$('place').value.trim()) return fail('Name the place.', 'place')
  if (lost && !draft.at) return fail('Show where it was on the map.', 'pick')
  if (!Number.isInteger(year) || year < 1900 || year > THIS_YEAR)
    return fail(`Enter a year from 1900 to ${THIS_YEAR}.`, 'when')
  if (words && !$('body').value.trim()) return fail('Write the memory first.', 'body')
  if (!$('permission').checked) return fail('Confirm that you can share this.', 'permission')
  fail('')
  $('submit').disabled = true
  $('submit').textContent = 'Adding…'
  try {
    const data = new FormData()
    const fields = {
      campus: state.campus.id,
      kind: kind(),
      year,
      body: $('body').value,
      author: $('author').value,
      permission: 'yes',
    }
    if (draft.pin) fields.placeId = draft.pin.id
    else if (lost) Object.assign(fields, { placeName: $('place').value, lng: draft.at[0], lat: draft.at[1] })
    else fields.placeId = place.properties.id
    for (const k in fields) data.set(k, fields[k])
    if (!words) data.set('file', draft.file.type.startsWith('image/') ? await shrink(draft.file) : draft.file, 'upload')
    const res = await api('/api/memories', { method: 'POST', body: data }).catch(() => {
      throw new Error('Could not reach the server. Your form is still here, so try again.')
    })
    const out = await res.json()
    if (!res.ok) throw new Error(out.error)
    setToken(out.memory.id, out.token)
    kept.set('rewind-author', $('author').value)
    $('dialog').close()
    await loadMemories()
    if (out.memory.year > state.year) setYear(out.memory.year)
    refresh()
    select(out.memory.placeId)
    toast(`${out.memory.placeName}, ${out.memory.year} is on the map${SOLO ? ', saved in this browser only' : ''}`)
  } catch (error) {
    fail(error.message)
  } finally {
    $('submit').disabled = false
    $('submit').textContent = 'Add to the map'
  }
}

/* ---------- Loading ---------- */
async function loadMemories() {
  const { id } = state.campus,
    res = await api(`/api/memories?campus=${id}`)
  if (!res.ok) throw new Error('memories')
  const list = await res.json()
  if (state.campus.id !== id) return
  state.memories = list
  state.byPlace = groupByPlace(state.memories)
}
function refresh() {
  drawBars()
  setYear(state.year)
  renderPanel()
}

const getFile = async name => {
  const res = await fetch(`/campuses/${name}.json`)
  if (!res.ok) throw new Error(name)
  return res.json()
}
let loading = 0
async function loadCampus(id, selected) {
  if (playing) stop()
  const mine = ++loading
  const [campus, drawn] = await Promise.all([getFile(id), getFile(`${id}.map`), mapReady])
  // Someone picked another campus while this one was on its way.
  if (mine !== loading) return
  for (const key of [...tiles.keys()]) dropTile(key)
  state.campus = campus
  state.selected = null
  state.byId = new Map(campus.buildings.features.map(f => [f.properties.id, f]))
  await loadMemories()
  if (mine !== loading) return
  const years = campus.buildings.features.map(f => f.properties.year).filter(Boolean)
  // Start at the oldest building still standing.
  state.first = Math.min(...years)
  state.year = THIS_YEAR
  Object.assign($('slider'), { min: state.first, max: THIS_YEAR })
  $('from').textContent = state.first
  $('to').textContent = THIS_YEAR
  for (const k of ['forest', 'buildings']) map.getSource(k).setData(campus[k])
  for (const k of ['water', 'green', 'roads']) map.getSource(k).setData(drawn[k])
  map
    .getSource('trees')
    .setData({ type: 'Feature', properties: {}, geometry: { type: 'MultiPoint', coordinates: drawn.trees } })
  map.getSource('labels').setData({
    type: 'FeatureCollection',
    features: campus.buildings.features
      .filter(f => !f.properties.home)
      .map(f => ({
        type: 'Feature',
        properties: { name: f.properties.name, year: f.properties.year, rank: -f.properties.area },
        geometry: { type: 'Point', coordinates: centre(f.geometry) },
      })),
  })
  $('places').replaceChildren(
    ...campus.buildings.features.filter(f => !f.properties.home).map(f => el('option', { value: f.properties.name })),
  )
  if (credit) map.removeControl(credit)
  map.addControl(
    (credit = new maplibregl.AttributionControl({
      compact: narrow.matches,
      customAttribution: `${campus.credit}. Unofficial, not affiliated with UBC.`,
    })),
    'bottom-right',
  )
  const flat = state.view === 'fill'
  map.jumpTo({
    ...campus.view,
    ...(flat ? { pitch: 0, bearing: 0 } : {}),
    padding: narrow.matches ? { bottom: 200 } : { left: 360 },
  })
  $('campus').value = id
  refresh()
  select(selected ?? null)
}

try {
  const list = await (await api('/api/campuses')).json()
  $('campus').append(...list.map(c => el('option', { value: c.id }, c.short)))
  $('campus').onchange = e => loadCampus(e.target.value).catch(() => toast('That campus did not load. Try again.'))
  await document.fonts.load('16px Hanken')
  const [id, place] = location.hash.slice(1).split('/')
  await loadCampus(list.some(c => c.id === id) ? id : list[0].id, place)
} catch (error) {
  console.error(error)
  $('panel').replaceChildren(
    el('h2', {}, 'The map did not load'),
    el('p', { class: 'lede' }, 'Check that the server is running, then reload.'),
  )
}
