// Every sound a ride makes, from noise and a few tones. Nothing plays until you first get on.
export function makeSound() {
  let ctx = null, out, hiss, tick, wind, rumble, motor, skid, since = 0
  const start = () => {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true }
    try { ctx = new AudioContext() } catch { return false }
    out = new GainNode(ctx, { gain: .55 }); out.connect(ctx.destination)
    hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    tick = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .012), ctx.sampleRate)
    const t = tick.getChannelData(0); for (let i = 0; i < t.length; i++) t[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * .0016))
    const noise = (type, frequency, Q) => { const s = new AudioBufferSourceNode(ctx, { buffer: hiss, loop: true }), f = new BiquadFilterNode(ctx, { type, frequency, Q }), g = new GainNode(ctx, { gain: 0 }); s.connect(f).connect(g).connect(out); s.start(0, Math.random()); return { f, g } }
    wind = noise('bandpass', 420, .5); rumble = noise('lowpass', 210, .8); skid = noise('bandpass', 1150, 2.2)
    const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 90 }), f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 620 }), g = new GainNode(ctx, { gain: 0 })
    o.connect(f).connect(g).connect(out); o.start(); motor = { o, g }
    return true
  }
  const ease = (param, to, over = .08) => param.setTargetAtTime(to, ctx.currentTime, over)
  // A struck note that dies away.
  const ding = (hz, loud, long, at) => { const o = new OscillatorNode(ctx, { frequency: hz }), g = new GainNode(ctx, { gain: 0 }); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + .002); g.gain.exponentialRampToValueAtTime(.0001, at + long); o.connect(g).connect(out); o.start(at); o.stop(at + long) }
  const knock = (hz, loud, long) => { const s = new AudioBufferSourceNode(ctx, { buffer: hiss }), f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: hz }), g = new GainNode(ctx, { gain: loud }), t = ctx.currentTime; g.gain.exponentialRampToValueAtTime(.0001, t + long); s.connect(f).connect(g).connect(out); s.start(t, Math.random(), long) }
  return {
    start,
    bell(loud = 1) { if (!start() || loud < .02) return; for (const [d, k] of [[0, 1], [.13, .8]]) for (const [hz, l, long] of [[2093, .16, .9], [2794, .1, .7], [5230, .05, .35]]) ding(hz, l * loud * k, long, ctx.currentTime + d) },
    thud(hard = 1) { if (!ctx) return; knock(260, .9 * hard, .22) },
    crash() { if (!start()) return; knock(320, 1, .35); const t = ctx.currentTime; for (const [hz, at] of [[640, .03], [1130, .1], [870, .24], [1490, .3], [710, .46]]) ding(hz, .09, .22, t + at) },
    // Once a frame. coast is a freewheel spinning with nobody pedalling.
    ride(kind, v, dist, { coast, slide, drive, air }) {
      if (!ctx) return
      const k = Math.min(1, v / 9)
      ease(wind.g.gain, k * k * .34); ease(wind.f.frequency, 320 + v * 65)
      ease(rumble.g.gain, air ? 0 : kind === 'board' ? Math.min(.5, v * .085) : Math.min(.09, v * .014)); ease(rumble.f.frequency, kind === 'board' ? 170 + v * 70 : 150 + v * 22)
      ease(skid.g.gain, slide && !air ? .3 : 0, .03)
      ease(motor.g.gain, kind === 'scooter' && v > .2 ? .018 + Math.min(.035, drive * .02) : 0); ease(motor.o.frequency, 70 + v * 52)
      if (kind === 'bike' && coast && v > .4 && (since += dist) > .115) { since %= .115; const s = new AudioBufferSourceNode(ctx, { buffer: tick, playbackRate: .9 + Math.random() * .2 }), g = new GainNode(ctx, { gain: .1 }); s.connect(g).connect(out); s.start() }
    },
    hush() { if (ctx) for (const n of [wind, rumble, skid, motor]) ease(n.g.gain, 0, .1) },
  }
}
