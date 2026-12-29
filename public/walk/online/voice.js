// Talking to people near you. You hear them once you have said yes, or at once if there is a relay. Your own microphone goes
// on and off with a key. The sound goes from browser to browser, or through a relay if the server has one. The server only
// passes on the messages that connect two people, and only when both have voice on.
import { ALONE, MEET } from '../../api.js'
import { length } from '../engine/maths.js'
import { gazeOf } from '../people/view-logic.js'
import { asks, wants } from './voice-logic.js'

// How loud someone is. Outdoors, sound halves (-6 dB) each time the distance doubles, and good proximity chat does the same.
// Within FULL you hear all of it: that is a normal distance to stand and talk. From there, 4 m is half, 8 m a quarter, and
// 20 m, the back row of a lecture hall, a tenth, which you can still follow if it is quiet. Real sound never quite ends, but
// lines to people have to, so the last stretch from EASE to REACH fades to nothing. At REACH it would only be 1/16 anyway, so
// nobody is heard stopping, and people along Main Mall are many separate conversations.
const FULL = 2,
  EASE = 20,
  REACH = 32,
  CALL = 36, // metres at which a line is made, a little early so it is ready when they can be heard
  DROP = 44, // and how far someone goes before it is closed, so walking on the edge does not flicker
  MOST = 6, // lines you ask for
  ROOM = 9, // lines you hold at all, since others may ask for you
  AGAIN = 5000, // ms before trying the same person again. Doubles each time it fails
  WALL = 3 // a building in the way makes someone as quiet as if they stood this many times further off again

// metres to loudness, from 0 to 1.
export function loudAt(d) {
  const k = Math.max(0, Math.min(1, (REACH - d) / (REACH - EASE)))
  return (FULL / Math.max(FULL, d)) * k * k * (3 - 2 * k)
}
// Someone as you hear them. x is to your right and z behind you. d: metres. loud: 0 to 1. clear: the highest pitch that
// gets through, in Hz. Air, your own head and buildings all take the high sounds first. wall: 0 to 1, how much is in the way.
export function hearAt(me, yaw, at, wall = 0) {
  const dx = at.x - me.x,
    dz = at.z - me.z,
    d = Math.hypot(dx, dz, (at.y ?? 0) - (me.y ?? 0)),
    sin = Math.sin(yaw),
    cos = Math.cos(yaw),
    x = dx * cos - dz * sin,
    z = dx * sin + dz * cos,
    behind = Math.max(0, z / Math.max(d, FULL)) // someone right beside you is not behind you
  return {
    ...{ x, z, d },
    loud: loudAt(d) / (1 + WALL * wall),
    clear: 18000 * 3 ** (-Math.min(d, REACH) / REACH) * (1 - 0.4 * behind) * 0.1 ** wall,
  }
}
// How much of a building stands between you and them, from 0 to 1. Three looks, so it grows as you walk round a corner.
export function between(walls, me, at, year) {
  const dx = at.x - me.x,
    dz = at.z - me.z,
    d = length(dx, dz)
  if (d < 1) return 0
  let hit = 0
  for (const side of [-1.2, 0, 1.2]) {
    const x = dx - (dz / d) * side,
      z = dz + (dx / d) * side,
      far = length(x, z)
    if (walls.look(me.x, me.z, x / far, z / far, far, year)) hit++
  }
  return hit / 3
}
// Who to have a line to: the few you would hear best. People you already have a line to stay a little longer.
// list: [{ id, d, linked, wall, mic }], d in metres. With their microphone on, they count as three times nearer.
export function choose(list, most = MOST) {
  const rank = p => (p.d * (1 + WALL * (p.wall ?? 0))) / (p.mic ? 3 : 1) - (p.linked ? 4 : 0)
  return list
    .filter(p => p.d < (p.linked ? DROP : CALL))
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, most)
    .map(p => p.id)
}

const AWAY = 5000, // ms the microphone stays on while another window has the keyboard
  KEEP = 10000, // ms the browser holds the microphone after you turn it off
  VOICED = 0.01 // how loud counts as talking

export default function make(game) {
  if (ALONE || !globalThis.RTCPeerConnection) return {}
  const { THREE, $, el, me, others, lobby, toast, phone, store, state } = game
  const peers = new Map(), // id: { pc, gain, panner, filter, level, sound, early, since, wall }
    tried = new Map(), // id: { at, fails }, when we last asked for them
    icons = new Map()
  let choice = store.get('rewind-hear', null), // what you said to hearing people. null until you have chosen
    ctx = null,
    mic = null, // the track, while the browser has the microphone open for us
    mine = null, // its level
    live = false, // it is on, and people hear you
    asking = 0, // which press is still waiting for the browser
    presses = 0,
    release = 0,
    away = 0,
    config = null,
    ask = 0,
    checked = 0,
    walled = 0,
    placed = 0,
    told = 0
  const hearing = () => wants(choice, lobby.voice) // the switch in Settings
  // There is voice here, and you have not turned it off. listening is that and a yes, so your browser may connect.
  const open = () => Boolean(choice !== false && lobby.voice && lobby.id && others.ws)
  const listening = () => open() && hearing()
  const muted = () => lobby.hushed.includes(lobby.id)
  const talkKey = () => game.keyName('KeyY')
  const voice = (game.voice = {
    // Who can be heard saying something this moment. Yourself too.
    talking: id => (id === lobby.id ? live && loud(mine) : Boolean(others.people.get(id)?.talking)),
    get live() {
      return live
    },
    get listening() {
      return listening()
    },
    get on() {
      return listening()
    },
    toggle: () => hear(!hearing()), // hearing people at all
    speak: () => (live || asking ? off() : speak()), // the microphone
    near: () => [...peers].filter(([, p]) => p.pc.connectionState === 'connected').map(([id]) => id),
    peers, // for checking how a line is doing
  })
  const say = (to, k, s = '') => others.send({ t: 'rtc', to, k, s })
  const changed = () => {
    for (const f of lobby.changed) f()
  }

  /* ---------- Hearing people ---------- */
  function decide(on) {
    choice = on
    store.set('rewind-hear', on)
  }
  function hear(on) {
    decide(on)
    if (on) ctx?.resume()
    else {
      off(true)
      hangUp(true)
      others.send({ t: 'voice', on: false })
      ctx?.suspend()
    }
    changed()
  }
  function hangUp(tell) {
    for (const id of [...peers.keys()]) cut(id, tell)
    tried.clear()
    config = null
    ask = 0
  }
  game.settings?.push({ name: 'Hear people nearby', on: hearing, set: hear })
  // Browsers play nothing until you press something, and phones stop it again after a call.
  const wake = () => {
    if (!ctx || ctx.state === 'running' || !listening()) return
    ctx.resume().catch(() => {})
    for (const p of peers.values()) p.sound?.play().catch(() => {})
  }
  for (const type of ['pointerdown', 'pointerup', 'click', 'keydown'])
    addEventListener(type, wake, { capture: true, passive: true })

  // Without a relay, people in the lobby could find your network address. That is said until you have chosen, and nobody
  // connects before then.
  let note = null
  function notice() {
    // One thing at a time: a new player gets the question after their first day. Until then nothing connects either.
    if (!open() || !asks(choice, lobby.voice) || game.guide?.newcomer) {
      note?.remove()
      note = null
      return
    }
    if (!note) {
      const pick = (textContent, on, className) =>
        el('button', {
          type: 'button',
          className,
          textContent,
          onclick: () => {
            hear(on)
            game.resume?.()
          },
        })
      note = el(
        'div',
        { className: 'voice-note', role: 'status' },
        el('p', {
          textContent:
            'Hear people near you? Your browsers would connect directly, so people on this server could find your network address (IP). Turning on your microphone connects you too.',
        }),
        el('p', {
          className: 'voice-esc',
          textContent: 'To hear them, press Esc, then Settings, then Hear people nearby.',
        }),
        el('div', {}, pick('Hear people', true, 'primary'), pick('No thanks', false, 'people-button')),
      )
      $('hud').append(note)
      // How tall it is, so the buttons on a phone can end above it. See touch.css.
      const asked = note
      new ResizeObserver(() => $('hud').style.setProperty('--asked', `${asked.offsetHeight}px`)).observe(asked)
    }
    // Buttons are no use while the game has the mouse.
    note.classList.toggle('held', Boolean(document.pointerLockElement))
  }

  /* ---------- Your microphone ---------- */
  // While it is off, nothing at all is sent. Even silence takes data, and a relay charges for it.
  const sound = () => (live ? mic : null)
  function swap() {
    for (const { pc } of peers.values()) for (const s of pc.getSenders()) s.replaceTrack(sound()).catch(() => {})
  }
  async function speak() {
    if (!others.ws || !lobby.id)
      return toast(MEET ? 'Host or join a server first, then you can talk.' : 'Join a server first.')
    if (!lobby.voice)
      return toast(
        lobby.open ? 'Voice is only for private servers. Start one to talk with friends.' : 'There is no voice here.',
      )
    if (choice === false) return toast('To talk, turn on “Hear people nearby” in Settings.')
    if (muted()) return toast('The host has muted you.')
    clearTimeout(release)
    if (!mic) {
      const press = (asking = ++presses)
      show()
      try {
        if (!navigator.mediaDevices) throw { name: 'Insecure' }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        })
        const [track] = stream.getAudioTracks()
        // You pressed again, or left, while the browser was asking.
        if (asking !== press) return track.stop()
        mic = track
        mic.onended = () => {
          if (live) toast('Your microphone was disconnected, so it’s off.')
          off(true)
        }
        start()
        mine = ctx.createAnalyser()
        mine.fftSize = 1024
        mine.from = ctx.createMediaStreamSource(new MediaStream([mic]))
        mine.from.connect(mine)
      } catch (e) {
        if (asking !== press) return
        toast(
          {
            NotAllowedError: `Your browser blocked the microphone. Allow it next to the web address, then ${phone ? 'tap Mic' : `press ${talkKey()}`} again.`,
            NotFoundError: `No microphone found. Plug one in, then ${phone ? 'tap Mic' : `press ${talkKey()}`} again.`,
            NotReadableError: 'Your microphone didn’t start. Another app may be using it.',
            Insecure: 'The microphone only works on a secure (https) address.',
          }[e?.name] ?? 'Your microphone didn’t start. Try again.',
        )
        return
      } finally {
        if (asking === press) asking = 0
        show()
      }
      if (!open() || muted()) return off(true)
    }
    // You want to be heard, and the note says that this connects you.
    if (!hearing()) decide(true)
    live = mic.enabled = true
    swap()
    tell()
    show()
    changed()
  }
  function tell() {
    told = performance.now()
    others.send({ t: 'talk', on: true })
    if (voice.near().length) game.award?.('first-voice')
  }
  // now: let the browser close the microphone at once. Otherwise it is kept a moment, so a quick word back starts without
  // a gap. After that the recording light goes out, and Bluetooth headphones go back to sounding good.
  function off(now = false) {
    asking = 0
    clearTimeout(release)
    clearTimeout(away)
    if (mic) release = setTimeout(close, now ? 0 : KEEP)
    if (live) {
      live = mic.enabled = false
      swap()
      others.send({ t: 'talk', on: false })
      changed()
    }
    show()
  }
  function close() {
    if (live) return
    mine?.from.disconnect()
    mic?.stop()
    mic = mine = null
  }
  // These are listened for directly, not once a frame, so the microphone never stays on in a tab you left.
  document.addEventListener('visibilitychange', () => document.hidden && off(true))
  addEventListener('pagehide', () => off(true))
  // In another window the key can't turn it off, and you may be talking to someone else there. A few seconds are fine: a
  // permission question or a stray click outside also takes the keyboard away.
  addEventListener('blur', () => {
    clearTimeout(away)
    if (live) away = setTimeout(off, AWAY, true)
  })
  addEventListener('focus', () => clearTimeout(away))
  // With the menu or the phone up the game's keys rest, but the microphone can always be turned off.
  addEventListener('keydown', e => {
    if (!live || e.repeat || e.metaKey || e.ctrlKey || e.altKey || !game.busy() || game.codeOf(e) !== 'KeyY') return
    if (!document.activeElement?.matches?.('input:not([type=checkbox], [type=radio], [type=range]), textarea')) off()
  })

  /* ---------- Lines to other people ---------- */
  function start() {
    ctx ??= new AudioContext()
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
  }
  function link(id) {
    start()
    const pc = new RTCPeerConnection(config),
      p = { pc, early: [], since: performance.now(), wall: 0, inWay: 0 }
    peers.set(id, p)
    pc.onicecandidate = e => e.candidate && say(id, 'ice', JSON.stringify(e.candidate))
    pc.onconnectionstatechange = () => {
      if (peers.get(id) !== p) return
      if (pc.connectionState === 'failed') cut(id, true, true)
      else if (pc.connectionState === 'connected') tried.delete(id)
      changed()
    }
    pc.ontrack = ({ track }) => {
      const stream = new MediaStream([track])
      // Chrome only lets a call's sound into the mixer while something is also playing it.
      p.sound = Object.assign(new Audio(), { srcObject: stream, muted: true })
      p.sound.play().catch(() => {})
      // HRTF bends the sound the way a head and ears do, so you can tell front from back. It is a little work for each voice,
      // which a computer never notices with nine. Phones get plain left and right.
      p.panner = new PannerNode(ctx, { panningModel: phone ? 'equalpower' : 'HRTF', rolloffFactor: 0 })
      p.filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 18000, Q: -3 })
      p.gain = new GainNode(ctx, { gain: 0 })
      p.level = new AnalyserNode(ctx, { fftSize: 1024 })
      p.source = ctx.createMediaStreamSource(stream)
      p.source.connect(p.level)
      p.source.connect(p.filter).connect(p.panner).connect(p.gain).connect(ctx.destination)
    }
    return p
  }
  function cut(id, tell, failed) {
    const p = peers.get(id)
    if (!p) return
    peers.delete(id)
    tried.set(id, { at: performance.now(), fails: failed ? (tried.get(id)?.fails ?? 0) + 1 : 0 })
    p.source?.disconnect()
    p.gain?.disconnect()
    if (p.sound) p.sound.srcObject = null
    p.pc.onconnectionstatechange = null
    p.pc.close()
    if (tell) say(id, 'bye')
  }
  // Speech needs little. Without this a browser may use twice as much.
  function modest(sender) {
    const s = sender.getParameters()
    for (const e of s.encodings ?? []) e.maxBitrate = 24000
    sender.setParameters(s).catch(() => {})
  }
  // Only the one with the lower number makes an offer, so two never cross.
  async function call(id) {
    const { pc } = link(id)
    pc.addTransceiver('audio', { direction: 'sendrecv' }).sender.replaceTrack(sound())
    await pc.setLocalDescription()
    say(id, 'offer', pc.localDescription.sdp)
  }
  async function answer(id, sdp) {
    cut(id)
    const p = link(id),
      { pc } = p
    await pc.setRemoteDescription({ type: 'offer', sdp })
    const [t] = pc.getTransceivers()
    t.direction = 'sendrecv'
    await t.sender.replaceTrack(sound())
    await pc.setLocalDescription()
    say(id, 'answer', pc.localDescription.sdp)
    modest(t.sender)
    await catchUp(p)
  }
  async function catchUp(p) {
    for (const c of p.early.splice(0)) await p.pc.addIceCandidate(c).catch(() => {})
  }
  async function signal({ from, k, s }) {
    if (!listening() || !config || !others.people.has(from)) return
    const p = peers.get(from),
      full = !p && peers.size >= ROOM
    if (k === 'bye') cut(from)
    else if (k === 'want') {
      if (lobby.id < from && !p && !full) await call(from)
    } else if (k === 'offer') {
      if (from < lobby.id && !full) await answer(from, s)
      else say(from, 'bye')
    } else if (k === 'answer' && p?.pc.signalingState === 'have-local-offer') {
      await p.pc.setRemoteDescription({ type: 'answer', sdp: s })
      modest(p.pc.getSenders()[0])
      await catchUp(p)
    } else if (k === 'ice' && p) {
      const c = JSON.parse(s)
      if (p.pc.remoteDescription) await p.pc.addIceCandidate(c)
      else if (p.early.length < 40) p.early.push(c)
    }
  }
  const here = id => {
    const p = others.people.get(id)
    return p?.to && p.voice && !lobby.mutes.includes(id) ? p : null
  }
  const far = o => Math.hypot(o.to.x - me.pos.x, o.to.y - me.pos.y, o.to.z - me.pos.z)
  const inWay = at => between(game.walls, me.pos, at, state.year)
  function check(now) {
    const list = []
    for (const [id, p] of peers) {
      const o = here(id),
        late = p.pc.connectionState !== 'connected' && now - p.since > 15000
      if (!o || late || far(o) > DROP) cut(id, Boolean(o), late)
    }
    for (const [id, p] of others.people) {
      const d = here(id) ? far(p) : Infinity
      if (d < DROP)
        list.push({ id, d, linked: peers.has(id), mic: p.mic && !lobby.hushed.includes(id), wall: inWay(p.to) })
    }
    const order = choose(list, Infinity)
    for (const id of order.slice(0, MOST)) {
      const last = tried.get(id)
      if (peers.has(id) || (last && now - last.at < Math.min(60000, AGAIN * 2 ** last.fails))) continue
      // Every line is taken. Someone you can hear goes before someone you can't.
      if (peers.size >= ROOM)
        cut(
          order.findLast(o => peers.has(o)),
          true,
        )
      tried.set(id, { at: now, fails: last?.fails ?? 0 })
      if (lobby.id < id) call(id).catch(() => cut(id, true, true))
      else say(id, 'want')
    }
  }
  // Everything glides to where it should be, since a sudden step in loudness or place is a click.
  function place(now) {
    const look = now - walled > 250,
      t = ctx?.currentTime
    if (look) walled = now
    for (const [id, p] of peers) {
      const o = others.people.get(id)
      if (!p.panner || !o) continue
      const at = o.body.position
      if (look) p.inWay = inWay(at)
      p.wall += (p.inWay - p.wall) * 0.2
      const h = hearAt(me.pos, gazeOf(me), at, p.wall)
      p.panner.positionX.setTargetAtTime(h.x, t, 0.05)
      // Very close they pass over your head, not through it, or they would jump from one ear to the other.
      p.panner.positionY.setTargetAtTime(Math.max(0, 1 - h.d), t, 0.05)
      p.panner.positionZ.setTargetAtTime(h.z || -0.1, t, 0.05)
      p.filter.frequency.setTargetAtTime(h.clear, t, 0.05)
      p.gain.gain.setTargetAtTime(here(id) && !lobby.hushed.includes(id) ? h.loud : 0, t, 0.05)
    }
  }

  /* ---------- Who is talking ---------- */
  // A microphone can be on while nobody speaks, so this goes by the sound. Between words it holds on for a moment.
  const wave = new Float32Array(1024)
  function loud(level) {
    if (!level) return false
    if (ctx.state !== 'running') return true // no sound to go by yet
    level.getFloatTimeDomainData(wave)
    let sum = 0
    for (const v of wave) sum += v * v
    level.rms = Math.sqrt(sum / wave.length)
    if (level.rms > VOICED) level.last = performance.now()
    return performance.now() - (level.last ?? -Infinity) < 500
  }
  function ears() {
    for (const [id, p] of others.people) {
      const on = Boolean(p.mic && here(id) && far(p) < REACH && loud(peers.get(id)?.level))
      if (on !== Boolean(p.talking)) mark(id, on)
    }
  }
  const box = el('div', { className: 'voice-box', hidden: true }),
    line = el('span', { role: 'status' }),
    names = el('div'),
    sign = el('div', { className: 'voice-live', role: 'status' })
  // On top of everything, dialogs too, because a microphone you forgot is worse than one you see too much of.
  if (sign.showPopover) sign.popover = 'manual'
  box.append(names, line)
  $('hud').append(box)
  document.body.append(sign)
  const button = phone && game.button('Mic off', voice.speak)
  if (button) button.classList.add('voice-button')
  let shown = '',
    raised = null
  function show() {
    const on = open(),
      talkers = on ? [...others.people].filter(([, p]) => p.talking).map(([id]) => lobby.name(id)) : [],
      // Alone, there is nothing to say about it.
      text =
        !on || live || phone || !others.people.size
          ? ''
          : asking
            ? 'Waiting for your microphone'
            : `Mic off. Press ${talkKey()} to talk`,
      key = JSON.stringify([on, live, asking, talkers, text, talkKey()])
    // A dialog that opened since would cover it, so it goes up again.
    const top = live && `${game.busy()}`
    if (top !== raised) {
      raised = top
      sign.classList.toggle('on', live)
      box.classList.toggle('up', live)
      if (sign.popover) {
        if (sign.matches(':popover-open')) sign.hidePopover()
        if (live) sign.showPopover()
      }
    }
    if (live) sign.style.setProperty('--loud', Math.min(1, (loud(mine), mine?.rms ?? 0) * 8).toFixed(2))
    if (key === shown) return
    shown = key
    box.hidden = !text && !talkers.length
    line.textContent = text
    names.replaceChildren(...talkers.map(textContent => el('span', { textContent })))
    sign.replaceChildren(
      ...(live
        ? [
            el('i'),
            el('b', { textContent: 'Microphone on' }),
            !phone && el('span', { textContent: `Press ${talkKey()} to turn off` }),
          ].filter(Boolean)
        : []),
    )
    if (button) {
      button.hidden = !on
      button.textContent = asking ? 'Mic…' : live ? 'Mic on' : 'Mic off'
      button.classList.toggle('on', live)
      button.setAttribute('aria-pressed', live)
    }
  }
  let speaker = null
  function drawSpeaker() {
    const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }),
      ctx = c.getContext('2d')
    ctx.fillStyle = '#ff7a1a'
    ctx.arc(64, 64, 60, 0, 7)
    ctx.fill()
    ctx.fillStyle = ctx.strokeStyle = '#182329'
    ctx.beginPath()
    for (const [x, y] of [
      [28, 52],
      [44, 52],
      [64, 34],
      [64, 94],
      [44, 76],
      [28, 76],
    ])
      ctx.lineTo(x, y)
    ctx.fill()
    ctx.lineWidth = 8
    ctx.lineCap = 'round'
    for (const r of [16, 32]) {
      ctx.beginPath()
      ctx.arc(68, 64, r, -0.8, 0.8)
      ctx.stroke()
    }
    const map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace
    return map
  }
  function mark(id, on) {
    icons.get(id)?.removeFromParent()
    icons.get(id)?.material.dispose()
    icons.delete(id)
    const p = others.people.get(id)
    if (p) p.talking = on
    if (!p || !on) return
    speaker ??= drawSpeaker()
    const icon = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: speaker, depthWrite: false, fog: false, toneMapped: false }),
    )
    icon.scale.setScalar(0.34)
    icon.position.y = p.name ? 2.66 : 2.2
    p.body.add(icon)
    icons.set(id, icon)
  }

  others.ears.push(message => {
    const p = others.people.get(message.id)
    if (message.t === 'rtc') signal(message).catch(() => cut(message.from, true, true))
    else if (message.t === 'room') {
      // Another lobby, or a new line to the server. Nobody there knows you, so nobody hears you until you press again.
      off(true)
      hangUp()
    } else if (message.t === 'ice') {
      if (!listening()) return
      if (message.failed) {
        // The relay did not answer. Say you can't, and ask again later.
        others.send({ t: 'voice', on: false })
        ask = performance.now() + 30000
        if (live) toast('Voice didn’t connect. It will try again in a moment.')
      } else config = { iceServers: message.servers, iceTransportPolicy: message.hidden ? 'relay' : 'all' }
    } else if (message.t === 'voice') {
      if (p) p.voice = message.on
      if (!message.on) {
        if (p) p.mic = false
        cut(message.id)
      }
    } else if (message.t === 'talk') {
      if (p) p.mic = message.on
    } else if (message.t === 'who' || message.t === 'bye') {
      icons.delete(message.id)
      cut(message.id)
      tried.delete(message.id)
    } else if (message.t === 'rules' && muted() && (live || asking)) {
      off(true)
      toast('The host has muted you.')
    }
  })
  if (!phone) game.hotkeys?.push(['People', 'Y', 'Microphone on or off'])

  // Walking alone again, where players host. There is nobody to talk to.
  lobby.changed.add(() => {
    if (lobby.id || !(live || asking || peers.size || config)) return
    off(true)
    hangUp()
  })

  return {
    key(code) {
      if (code !== 'KeyY') return
      voice.speak()
      return true
    },
    update(dt, now) {
      if (now - placed < 60) return
      placed = now
      notice()
      if (!open() && (live || asking)) off(true)
      if (!listening()) return show()
      if (!config && now > ask) {
        // The server ignores you for a second after you turn it off, so this may take two tries.
        ask = now + 2000
        others.send({ t: 'voice', on: true })
      }
      if (config && now - checked > 700) {
        checked = now
        check(now)
      }
      // Again for anyone who has just come close.
      if (live && now - told > 2000) tell()
      place(now)
      ears()
      show()
    },
  }
}
