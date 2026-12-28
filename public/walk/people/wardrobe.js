// Your wardrobe, in the Esc menu and on your phone: get a new look, try on hats and outfits, see how to get the rest, and find the ones that stand around campus.
// What there is lives in costumes.js. What you have done to get them is kept by achievements.js.
import { howTo, owns } from '../play/achievements.js'
import { COSTUMES, HATS, OUTFITS, readWear, wearOf } from './costumes.js'
import { makePerson } from './people.js'
import { compass } from '../play/spots.js'

const WORN = 'rewind-wear',
  REACH = 2.6,
  SEE = 90

export default function make(game) {
  const { THREE, scene, land, me, body, others, store, el, $, calm, phone } = game
  const mine = c => owns(game.progress, c)

  /* ---------- What you have on ---------- */
  let worn = readWear(store.get(WORN, '')),
    telling,
    tellingLook
  // Whatever you no longer have (cleared progress, or an edited save) stays in the wardrobe.
  for (const k of ['hat', 'outfit']) if (worn[k] && !mine(worn[k])) worn[k] = null
  const now = () => wearOf(worn.hat, worn.outfit)
  function put(next) {
    worn = next
    const wear = now()
    store.set(WORN, wear)
    body.userData.dress(wear)
    others.wear = wear
    if (wear) game.award?.('dressed-up')
    // Going through the rack tells everyone once, about what you settled on.
    clearTimeout(telling)
    telling = setTimeout(() => others.send({ t: 'wear', wear }), 500)
  }
  others.wear = now()
  if (others.wear) body.userData.dress(others.wear)
  // Someone else at random, in the same costume. Looks are a number, and style() in limbs-shape.js says who that is.
  function newLook() {
    const old = store.get('rewind-look', 0)
    let look = old
    while (look === old) look = Math.floor(Math.random() * 99999)
    store.set('rewind-look', look)
    others.look = look
    for (const who of [body, mirror.person]) who.userData.become(look)
    // Pressing it many times tells everyone once, about who you settled on.
    clearTimeout(tellingLook)
    tellingLook = setTimeout(() => others.send({ t: 'look', look }), 500)
  }
  const slotOf = c => (HATS.includes(c) ? 'hat' : 'outfit')

  /* ---------- Seeing yourself ---------- */
  // Its own small renderer, made the first time you open this and kept, drawing only while the page is on screen.
  let mirror = null
  function makeMirror() {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }),
      room = new THREE.Scene(),
      camera = new THREE.PerspectiveCamera(20, 1, 0.1, 20),
      sun = new THREE.DirectionalLight(0xfff1dc, 3),
      person = makePerson(store.get('rewind-look', 0)),
      model = makePerson('dummy')
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    sun.position.set(-2.4, 4, -4)
    room.add(sun, new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 2.4), person, model)
    model.visible = false
    const canvas = renderer.domElement
    canvas.className = 'mirror'
    canvas.setAttribute('role', 'img')
    let turn = 0.35,
      held = null
    canvas.onpointerdown = e => {
      held = e.clientX
      canvas.setPointerCapture(e.pointerId)
    }
    canvas.onpointermove = e => {
      if (held === null) return
      turn += (e.clientX - held) * 0.012
      held = e.clientX
    }
    canvas.onpointerup = canvas.onpointercancel = () => {
      held = null
    }
    function draw(who, w, h, high, from, fov) {
      const old = renderer.getSize(new THREE.Vector2())
      if (old.x !== w || old.y !== h) renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.fov = fov
      camera.position.set(0, high + 0.35, -from)
      camera.lookAt(0, high, 0)
      camera.updateProjectionMatrix()
      person.visible = who === person
      model.visible = who === model
      renderer.render(room, camera)
    }
    model.userData.walk(0, 0.016)
    return {
      canvas,
      person,
      // A small picture of one thing, on a shop dummy.
      snap(c, into) {
        const hat = slotOf(c) === 'hat',
          size = 72
        model.userData.dress(hat ? wearOf(c) : wearOf(null, c))
        model.rotation.y = 0.45
        draw(model, size, size, hat ? 1.705 : 0.94, 6, hat ? 5 : 19.5)
        const k = renderer.getPixelRatio()
        Object.assign(into, { width: size * k, height: size * k })
        into.getContext('2d').drawImage(canvas, 0, 0)
      },
      show(dt) {
        if (held === null && !calm) turn += dt * 0.4
        person.rotation.y = turn
        person.userData.walk(0, dt)
        const { clientWidth: w, clientHeight: h } = canvas
        if (w && h) draw(person, w, h, 0.95, 6.2, 20)
      },
    }
  }

  /* ---------- The page ---------- */
  const pictures = new Map()
  let trying = null // something you don't have yet, on the mirror only
  function page(into) {
    mirror ??= makeMirror()
    trying = null
    const say = el('p', { className: 'try' })
    say.setAttribute('aria-live', 'polite')
    const buttons = new Map()
    const button = c => {
      let picture = pictures.get(c.id)
      if (!picture) pictures.set(c.id, (picture = el('canvas', { width: 1, height: 1 })))
      const b = el(
        'button',
        { type: 'button', onclick: () => pick(c) },
        picture,
        el('span', { textContent: c.name }),
        !mine(c) && el('small', { textContent: 'Locked' }),
      )
      buttons.set(c, b)
      return b
    }
    function pick(c) {
      const slot = slotOf(c)
      if (mine(c)) {
        trying = null
        put({ ...worn, [slot]: worn[slot] === c ? null : c })
      } else trying = trying === c ? null : c
      show()
    }
    function show() {
      const seen = trying ? { ...worn, [slotOf(trying)]: trying } : worn
      // A costume with a hood would hide the hat you are trying.
      if (trying && slotOf(trying) === 'hat' && seen.outfit?.hood) seen.outfit = null
      mirror.person.userData.dress(wearOf(seen.hat, seen.outfit))
      for (const [c, b] of buttons) {
        const on = worn[slotOf(c)] === c
        b.setAttribute('aria-pressed', String(on))
        b.classList.toggle('locked', !mine(c))
        b.classList.toggle('trying', trying === c)
      }
      const names = [worn.hat, worn.outfit].filter(Boolean).map(c => c.name)
      mirror.canvas.setAttribute('aria-label', `You, wearing ${names.join(' and ') || 'your own clothes'}`)
      say.replaceChildren(
        ...(trying
          ? [el('strong', { textContent: trying.name }), hint(trying)]
          : [
              worn.outfit?.hood && worn.hat
                ? `The ${worn.outfit.name.toLowerCase()} covers your hat.`
                : names.length
                  ? `Wearing: ${names.join(', ')}. Pick it again to take it off.`
                  : 'Pick something to put it on. Locked things can be tried on here.',
            ]),
      )
    }
    const rack = (name, list) =>
      el(
        'section',
        {},
        el('h3', { textContent: `${name} (${list.filter(mine).length} of ${list.length})` }),
        el('div', { className: 'rack' }, ...list.map(button)),
      )
    into.replaceChildren(
      el(
        'div',
        { className: 'wardrobe' },
        el(
          'div',
          { className: 'you' },
          mirror.canvas,
          el('button', { type: 'button', className: 'new-look', textContent: 'New look', onclick: newLook }),
          say,
        ),
        el('div', { className: 'racks' }, rack('Hats', HATS), rack('Outfits', OUTFITS)),
      ),
    )
    show()
  }
  function hint(c) {
    const how = `${howTo(c)}.`
    if (!c.at || game.id !== 'ubcv') return how
    const dx = c.at[0] - me.pos.x,
      dz = c.at[1] - me.pos.z,
      d = Math.max(10, Math.round(Math.hypot(dx, dz) / 10) * 10)
    return `${how} It’s ${d} m ${compass(dx, dz)} of you.`
  }
  function open(first = 'wardrobe') {
    const into = el('div')
    const tabs = [
      ['wardrobe', 'Wardrobe', page],
      ['achievements', 'Achievements', game.achievements],
    ]
      .filter(([, , fill]) => fill)
      .map(([id, name, fill]) => {
        const b = el('button', { type: 'button', textContent: name, onclick: () => choose() })
        const choose = () => {
          for (const t of tabs) t.b.setAttribute('aria-pressed', String(t.b === b))
          const card = into.closest('dialog')
          if (card) card.scrollTop = 0
          fill(into)
        }
        return { id, b, choose }
      })
    game.card('Your things', el('div', { className: 'tabs' }, ...tabs.map(t => t.b)), into)
    ;(tabs.find(t => t.id === first) ?? tabs[0]).choose()
  }
  ;(game.apps ??= []).unshift({
    id: 'wardrobe',
    name: 'Wardrobe',
    icon: 'M8.5 4L3 7l2 4 2-1v10h10V10l2 1 2-4-5.5-3a3.6 3.6 0 0 1-7 0z',
    open: page,
  })

  /* ---------- Standing around campus ---------- */
  // Each waits on a shop dummy, facing you as you come. It is gone once you have it.
  const waiting =
    game.id === 'ubcv'
      ? COSTUMES.filter(c => c.at && !mine(c)).map(c => ({ c, x: c.at[0], z: c.at[1], d: Infinity, dummy: null }))
      : []
  let wait = 0,
    near = null
  const offered = { text: '', d: 0, act: take }
  function take() {
    if (!near) return
    const { c, dummy } = near
    game.count?.('finds', 1, c.id)
    scene.remove(dummy)
    waiting.splice(waiting.indexOf(near), 1)
    near = null
    put({ ...worn, [slotOf(c)]: c })
    game.toast(`You found ${c.name}. ${phone ? 'It’s in your wardrobe' : 'Your wardrobe is in the Esc menu'}`)
  }
  function look() {
    near = null
    for (const w of waiting) {
      w.d = Math.hypot(w.x - me.pos.x, w.z - me.pos.z)
      if (w.d < SEE && !w.dummy) {
        w.dummy = makePerson('dummy', false, slotOf(w.c) === 'hat' ? wearOf(w.c) : wearOf(null, w.c))
        w.dummy.position.set(w.x, land.at(w.x, w.z), w.z)
        w.dummy.userData.walk(0, 0.016)
        w.dummy.rotation.y = Math.atan2(w.x - me.pos.x, w.z - me.pos.z)
        scene.add(w.dummy)
      }
      if (!w.dummy) continue
      w.dummy.visible = w.d < SEE
      if (w.dummy.visible) w.dummy.userData.plain(w.d > 12)
      if (w.d < REACH && !(near?.d < w.d)) near = w
    }
  }

  return {
    open,
    key(code) {
      if (code !== 'KeyO') return
      open('achievements')
      game.closesOn('KeyO')
      return true
    },
    offer() {
      if (!near) return null
      offered.text = `Take the ${near.c.name.toLowerCase()}`
      offered.d = near.d
      return offered
    },
    update(dt) {
      if ((wait -= dt) <= 0) {
        wait = 0.2
        look()
      }
      if (!mirror?.canvas.isConnected) return
      const next = COSTUMES.find(c => pictures.get(c.id)?.width === 1)
      if (next) mirror.snap(next, pictures.get(next.id))
      mirror.show(dt)
    },
  }
}
