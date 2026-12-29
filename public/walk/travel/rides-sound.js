// Every sound a ride makes, from noise and a few tones. Nothing plays until you first get on.
import { windLoud } from './rides-logic.js'

export function makeSound() {
  let ctx = null,
    out,
    hiss,
    tick,
    wind,
    rumble,
    motor,
    skid,
    since = 0
  const start = () => {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume()
      return true
    }
    try {
      ctx = new AudioContext()
    } catch {
      return false
    }
    out = new GainNode(ctx, { gain: 0.55 })
    out.connect(ctx.destination)
    hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = hiss.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    tick = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.012), ctx.sampleRate)
    const t = tick.getChannelData(0)
    for (let i = 0; i < t.length; i++) t[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.0016))
    const noise = (type, frequency, Q) => {
      const s = new AudioBufferSourceNode(ctx, { buffer: hiss, loop: true }),
        f = new BiquadFilterNode(ctx, { type, frequency, Q }),
        g = new GainNode(ctx, { gain: 0 })
      s.connect(f).connect(g).connect(out)
      s.start(0, Math.random())
      return { f, g }
    }
    wind = noise('bandpass', 420, 0.5)
    rumble = noise('lowpass', 210, 0.8)
    skid = noise('bandpass', 1150, 2.2)
    const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 90 }),
      f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 620 }),
      g = new GainNode(ctx, { gain: 0 })
    o.connect(f).connect(g).connect(out)
    o.start()
    motor = { o, g }
    // Frames stop while the tab is hidden, but these would hum on.
    document.addEventListener('visibilitychange', () => document.hidden && hush())
    return true
  }
  const ease = (param, to, over = 0.08) => param.setTargetAtTime(to, ctx.currentTime, over)
  const hush = () => {
    if (ctx) for (const n of [wind, rumble, skid, motor]) ease(n.g.gain, 0, 0.1)
  }
  // A struck note that dies away.
  const ding = (hz, loud, long, at) => {
    const o = new OscillatorNode(ctx, { frequency: hz }),
      g = new GainNode(ctx, { gain: 0 })
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(loud, at + 0.002)
    g.gain.exponentialRampToValueAtTime(0.0001, at + long)
    o.connect(g).connect(out)
    o.start(at)
    o.stop(at + long)
  }
  const knock = (hz, loud, long) => {
    const s = new AudioBufferSourceNode(ctx, { buffer: hiss }),
      f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: hz }),
      g = new GainNode(ctx, { gain: loud }),
      t = ctx.currentTime
    g.gain.exponentialRampToValueAtTime(0.0001, t + long)
    s.connect(f).connect(g).connect(out)
    s.start(t, Math.random(), long)
  }
  return {
    start,
    bell(loud = 1) {
      if (!start() || loud < 0.02) return
      for (const [d, k] of [
        [0, 1],
        [0.13, 0.8],
      ])
        for (const [hz, l, long] of [
          [2093, 0.16, 0.9],
          [2794, 0.1, 0.7],
          [5230, 0.05, 0.35],
        ])
          ding(hz, l * loud * k, long, ctx.currentTime + d)
    },
    thud(hard = 1) {
      if (!ctx) return
      knock(260, 0.9 * hard, 0.22)
    },
    crash() {
      if (!start()) return
      knock(320, 1, 0.35)
      const t = ctx.currentTime
      for (const [hz, at] of [
        [640, 0.03],
        [1130, 0.1],
        [870, 0.24],
        [1490, 0.3],
        [710, 0.46],
      ])
        ding(hz, 0.09, 0.22, t + at)
    },
    // Once a frame. coast is a freewheel spinning with nobody pedalling.
    ride(kind, v, dist, { coast, slide, drive, air }) {
      if (!ctx) return
      ease(wind.g.gain, windLoud(v))
      ease(wind.f.frequency, 320 + v * 50)
      ease(rumble.g.gain, air ? 0 : kind === 'board' ? Math.min(0.5, v * 0.085) : Math.min(0.09, v * 0.014))
      ease(rumble.f.frequency, kind === 'board' ? 170 + v * 70 : 150 + v * 22)
      ease(skid.g.gain, slide && !air ? 0.3 : 0, 0.03)
      ease(motor.g.gain, kind === 'scooter' && v > 0.2 ? 0.018 + Math.min(0.035, drive * 0.02) : 0)
      ease(motor.o.frequency, 70 + v * 38)
      if (kind === 'bike' && coast && v > 0.4 && (since += dist) > 0.115) {
        since %= 0.115
        const s = new AudioBufferSourceNode(ctx, { buffer: tick, playbackRate: 0.9 + Math.random() * 0.2 }),
          g = new GainNode(ctx, { gain: 0.1 })
        s.connect(g).connect(out)
        s.start()
      }
    },
    hush,
  }
}
