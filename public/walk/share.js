// Lines up what you do for the server, which takes ten a second and ignores the rest. Without this a throw right after a
// push would never reach anyone. Every feature's others.send goes through here.
const GAP = 105 // ms
// Only the newest of these matters, so a waiting one is replaced.
const NEWEST = new Set(['heave', 'e', 'chase', 'race-at', 'race-call'])

export default function make(game) {
  const { others } = game,
    send = others.send.bind(others),
    line = []
  let last = 0
  function flush() {
    const now = performance.now()
    if (!line.length || now - last < GAP) return
    last = now
    send(line.shift())
  }
  others.send = m => {
    if (m.t !== 'do') return send(m)
    const i = NEWEST.has(m.k) ? line.findIndex(q => q.k === m.k) : -1
    if (i >= 0) line[i] = m
    else if (line.length < 40) line.push(m)
    flush()
  }
  game.tell = (k, n = [], to = 0) => others.send({ t: 'do', k, n, to })
  return {
    update: flush,
    fresh() {
      line.length = 0
    },
  }
}
