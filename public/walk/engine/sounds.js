// Short sounds made on the spot from tones and noise, so there is nothing to download.
let audio
function sound() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume()
    return audio
  } catch {
    return null
  }
}
export function note(from, to, len, { type = 'sine', loud = 0.06, wait = 0 } = {}) {
  const a = sound()
  if (!a) return
  const o = a.createOscillator(),
    g = a.createGain(),
    t = a.currentTime + wait
  o.type = type
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(to, t + len)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(loud, t + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(a.destination)
  o.start(t)
  o.stop(t + len + 0.05)
}
export function whoosh(len, pitch, loud = 0.09, wait = 0) {
  const a = sound()
  if (!a) return
  const b = a.createBuffer(1, a.sampleRate * len, a.sampleRate),
    d = b.getChannelData(0),
    s = a.createBufferSource(),
    f = a.createBiquadFilter(),
    g = a.createGain(),
    t = a.currentTime + wait
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  f.type = 'bandpass'
  f.frequency.setValueAtTime(pitch, t)
  f.Q.value = 0.8
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(loud, t + len * 0.3)
  g.gain.linearRampToValueAtTime(0.0001, t + len)
  s.buffer = b
  s.connect(f).connect(g).connect(a.destination)
  s.start(t)
}
export const clunk = () => {
  note(140, 55, 0.16, { type: 'triangle', loud: 0.14 })
  whoosh(0.08, 900, 0.1)
}
