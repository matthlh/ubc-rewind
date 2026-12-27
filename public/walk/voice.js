// Talking to people near you. Hold Y. The sound goes from browser to browser, or through a relay if the server has one.
// The server only passes on the messages that connect two people, and only when both have turned voice on.
import { ALONE, MEET } from '../api.js'
import { length } from './maths.js'

const REACH = 40, // metres you can be heard
  DROP = 52, // and how far someone goes before the line to them is closed, so walking on the edge does not flicker
  MOST = 6, // lines you ask for
  ROOM = 9, // lines you hold at all, since others may ask for you
  AGAIN = 5000 // ms before trying the same person again

// Where someone is as you hear them: x to your right, z behind you, and how loud from 0 to 1.
export function hearAt(me, yaw, at) {
  const dx = at.x - me.x,
    dz = at.z - me.z,
    d = length(dx, dz),
    sin = Math.sin(yaw),
    cos = Math.cos(yaw)
  return {
    x: dx * cos - dz * sin,
    z: dx * sin + dz * cos,
    loud: Math.max(0, Math.min(1, 1 - (d - 2) / (REACH - 2))) ** 2,
  }
}
// Who to have a line to: the nearest few. People you already have a line to stay a little longer.
// list: [{ id, d, linked }], d in metres.
export function choose(list, most = MOST) {
  return list
    .filter(p => p.d < (p.linked ? DROP : REACH))
    .sort((a, b) => a.d - (a.linked ? 4 : 0) - (b.d - (b.linked ? 4 : 0)))
    .slice(0, most)
    .map(p => p.id)
}

export default function make(game) {
  if (ALONE || !globalThis.RTCPeerConnection) return {}
  const { THREE, $, el, me, others, lobby, toast, phone } = game
  const peers = new Map(), // id: { pc, gain, panner, sound, early, since }
    tried = new Map(), // id: when we last asked for them
    icons = new Map()
  let ctx = null,
    mic = null,
    config = null,
    checked = 0,
    placed = 0,
    told = 0,
    turning = false
  const voice = (game.voice = {
    on: false,
    talking: false,
    listenOnly: false,
    toggle: () => (voice.on ? stop() : offer()),
    near: () => [...peers].filter(([, p]) => p.pc.connectionState === 'connected').map(([id]) => id),
    peers, // for checking how a line is doing
  })
  // While you are quiet, nothing at all is sent. Even silence takes data, and a relay charges for it.
  const sound = () => (voice.talking ? mic : null)
  function open() {
    for (const { pc } of peers.values()) for (const s of pc.getSenders()) s.replaceTrack(sound()).catch(() => {})
  }
  const say = (to, k, s = '') => others.send({ t: 'rtc', to, k, s })
  const changed = () => {
    for (const f of lobby.changed) f()
  }

  /* ---------- On and off ---------- */
  function offer() {
    if (!lobby.voice) return toast('There is no voice here.')
    if (!others.ws) return toast('Join a lobby first.')
    const start = listen => () => {
      $('card').close()
      begin(listen)
    }
    game.card(
      'Talk to people near you?',
      el('p', {
        textContent: `People within ${REACH} metres hear you, louder the closer they are. Your microphone only sends sound while you hold ${phone ? 'the Talk button' : 'Y'}.`,
      }),
      el('p', {
        textContent:
          lobby.voice === 'relay'
            ? 'Voice goes through a relay, so other people can’t see your network address.'
            : 'Voice goes straight from your browser to theirs, so people near you could find your network address (IP). That can show roughly where you are. If that matters to you, leave voice off.',
      }),
      el('p', {
        className: 'hint',
        textContent: `Voice is not recorded. You can mute ${MEET ? 'or block' : 'or report'} anyone in the people list.`,
      }),
      el(
        'div',
        { className: 'people-do' },
        el('button', { type: 'button', className: 'primary', textContent: 'Turn on voice', onclick: start(false) }),
        el('button', { type: 'button', className: 'people-button', textContent: 'Only listen', onclick: start(true) }),
      ),
    )
  }
  async function begin(listen) {
    if (voice.on || turning) return
    turning = true
    ctx ??= new AudioContext()
    ctx.resume()
    voice.listenOnly = listen
    if (!listen)
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        })
        mic = stream.getAudioTracks()[0]
        mic.enabled = false
        mic.onended = () => voice.on && (toast('Your microphone was unplugged, so voice is off.'), stop())
      } catch {
        voice.listenOnly = true
        toast('Your browser did not allow the microphone, so you can only listen.')
      }
    turning = false
    voice.on = true
    others.send({ t: 'voice', on: true })
    if (!voice.listenOnly) toast(phone ? 'Voice is on. Hold Talk to speak.' : 'Voice is on. Hold Y to talk.')
    show()
    changed()
  }
  function stop() {
    hush()
    voice.on = false
    config = null
    mic?.stop()
    mic = null
    for (const id of [...peers.keys()]) cut(id, true)
    others.send({ t: 'voice', on: false })
    ctx?.suspend()
    toast('Voice is off.')
    show()
    changed()
  }

  /* ---------- Holding Y ---------- */
  function speak() {
    if (!voice.on) return offer()
    if (!mic) return toast('You can only listen. Turn voice off and on to use a microphone.')
    if (lobby.hushed.includes(lobby.id)) return toast('The host has muted you.')
    if (voice.talking) return
    voice.talking = mic.enabled = true
    open()
    others.send({ t: 'talk', on: true })
    told = performance.now()
    game.award?.('first-voice')
    show()
  }
  function hush() {
    if (!voice.talking) return
    voice.talking = false
    if (mic) mic.enabled = false
    open()
    others.send({ t: 'talk', on: false })
    show()
  }
  // These are listened for directly, not once a frame, so the microphone never stays open in a tab you left.
  addEventListener('keyup', e => e.code === 'KeyY' && hush())
  addEventListener('blur', hush)
  document.addEventListener('visibilitychange', hush)

  /* ---------- Lines to other people ---------- */
  function link(id) {
    const pc = new RTCPeerConnection(config),
      p = { pc, early: [], since: performance.now() }
    peers.set(id, p)
    pc.onicecandidate = e => e.candidate && say(id, 'ice', JSON.stringify(e.candidate))
    pc.onconnectionstatechange = () => {
      if (peers.get(id) !== p) return
      if (pc.connectionState === 'failed') cut(id, true)
      changed()
    }
    pc.ontrack = ({ track }) => {
      const stream = new MediaStream([track])
      // Chrome only lets a call's sound into the mixer while something is also playing it.
      p.sound = Object.assign(new Audio(), { srcObject: stream, muted: true })
      p.sound.play().catch(() => {})
      p.panner = new PannerNode(ctx, { panningModel: phone ? 'equalpower' : 'HRTF', rolloffFactor: 0 })
      p.gain = new GainNode(ctx, { gain: 0 })
      p.source = ctx.createMediaStreamSource(stream)
      p.source.connect(p.panner).connect(p.gain).connect(ctx.destination)
    }
    return p
  }
  function cut(id, tell) {
    const p = peers.get(id)
    if (!p) return
    peers.delete(id)
    tried.set(id, performance.now())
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
  async function hear({ from, k, s }) {
    if (!voice.on || !config || !others.people.has(from)) return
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
  function check(now) {
    for (const [id, p] of peers) {
      const o = here(id),
        d = o ? length(o.to.x - me.pos.x, o.to.z - me.pos.z) : Infinity
      if (d > DROP || (p.pc.connectionState !== 'connected' && now - p.since > 15000)) cut(id, Boolean(o))
    }
    const list = []
    for (const id of others.people.keys()) {
      const o = here(id)
      if (o) list.push({ id, d: length(o.to.x - me.pos.x, o.to.z - me.pos.z), linked: peers.has(id) })
    }
    for (const id of choose(list)) {
      if (peers.has(id) || peers.size >= ROOM || now - (tried.get(id) ?? -Infinity) < AGAIN) continue
      tried.set(id, now)
      if (lobby.id < id) call(id).catch(() => cut(id, true))
      else say(id, 'want')
    }
  }
  function place() {
    for (const [id, p] of peers) {
      const o = others.people.get(id)
      if (!p.panner || !o) continue
      const at = hearAt(me.pos, me.yaw, o.body.position),
        t = ctx.currentTime
      // Straight on top of you has no direction.
      p.panner.positionX.setTargetAtTime(at.x, t, 0.05)
      p.panner.positionZ.setTargetAtTime(at.z || -0.1, t, 0.05)
      p.gain.gain.setTargetAtTime(lobby.hushed.includes(id) ? 0 : at.loud, t, 0.05)
    }
  }

  /* ---------- Who is talking ---------- */
  const box = el('div', { className: 'people-voice', role: 'status', hidden: true })
  $('hud').append(box)
  let shown = ''
  function show() {
    const names = []
    if (voice.on) {
      names.push(
        voice.talking ? 'You’re talking' : voice.listenOnly ? 'Listening' : phone ? 'Voice on' : 'Voice on. Hold Y',
      )
      for (const [id, p] of others.people)
        if (p.talking && here(id) && length(p.to.x - me.pos.x, p.to.z - me.pos.z) < REACH) names.push(lobby.name(id))
    }
    const text = names.join('\n')
    if (text === shown) return
    shown = text
    box.hidden = !names.length
    box.classList.toggle('mine', voice.talking)
    box.replaceChildren(...names.map((n, i) => el('span', { textContent: n, className: i ? 'talker' : '' })))
  }
  let speaker = null
  function drawSpeaker() {
    const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }),
      g = c.getContext('2d')
    g.fillStyle = '#ff7a1a'
    g.arc(64, 64, 60, 0, 7)
    g.fill()
    g.fillStyle = g.strokeStyle = '#182329'
    g.beginPath()
    for (const [x, y] of [
      [28, 52],
      [44, 52],
      [64, 34],
      [64, 94],
      [44, 76],
      [28, 76],
    ])
      g.lineTo(x, y)
    g.fill()
    g.lineWidth = 8
    g.lineCap = 'round'
    for (const r of [16, 32]) {
      g.beginPath()
      g.arc(68, 64, r, -0.8, 0.8)
      g.stroke()
    }
    const map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace
    return map
  }
  function mark(id, on) {
    const p = others.people.get(id)
    if (on && p?.talking && icons.has(id)) return
    icons.get(id)?.removeFromParent()
    icons.get(id)?.material.dispose()
    icons.delete(id)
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

  others.ears.push(m => {
    if (m.t === 'rtc') hear(m).catch(() => cut(m.from, true))
    else if (m.t === 'room') {
      // A new line to the server. It does not know that voice was on.
      for (const id of [...peers.keys()]) cut(id)
      config = null
      if (voice.on) lobby.voice ? others.send({ t: 'voice', on: true }) : stop()
    } else if (m.t === 'ice') {
      if (m.failed) {
        stop()
        toast('Voice did not start. Try again in a minute.')
      } else config = { iceServers: m.servers, iceTransportPolicy: m.hidden ? 'relay' : 'all' }
    } else if (m.t === 'voice') {
      const p = others.people.get(m.id)
      if (p) p.voice = m.on
      if (!m.on) (mark(m.id, false), cut(m.id))
    } else if (m.t === 'talk') mark(m.id, m.on)
    else if (m.t === 'bye') {
      icons.delete(m.id)
      cut(m.id)
    } else if (m.t === 'no' && voice.on) stop()
    else if (m.t === 'rules' && m.hushed.includes(lobby.id)) hush()
  })

  // Walking alone, where players host. There is nobody to talk to.
  lobby.changed.add(() => voice.on && !lobby.id && stop())

  if (phone) {
    const b = game.button('Talk', () => voice.on || offer())
    b.classList.add('people-hold')
    b.addEventListener('pointerdown', () => voice.on && speak())
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(type, hush)
    b.addEventListener('contextmenu', e => e.preventDefault())
  } else $('keys')?.append(' ', el('kbd', { textContent: 'Y' }), ' talk')

  return {
    key(code) {
      if (code !== 'KeyY') return
      speak()
      return true
    },
    update(dt, now) {
      if (!voice.on) return
      if (config && now - checked > 700) {
        checked = now
        check(now)
      }
      // Again for anyone who has just come close.
      if (voice.talking && now - told > 2000) {
        told = now
        others.send({ t: 'talk', on: true })
      }
      if (now - placed > 60) {
        placed = now
        place()
        show()
      }
    },
  }
}
