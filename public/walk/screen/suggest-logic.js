// What counts as a suggestion. The page and the game server both read it here, so they never disagree.
export const MOST = 1000 // characters
export const TOO_LONG = `That’s too long. Keep it under ${MOST} characters.`

const PLACE = 120
const whole = v => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null)

// sent: { text, place, x, z }. Gives { ok: the same, tidied } or { no: what to tell whoever wrote it }.
export function readSuggestion(sent) {
  const text = typeof sent?.text === 'string' ? sent.text.trim() : ''
  if (!text) return { no: 'Write something first.' }
  if (text.length > MOST) return { no: TOO_LONG }
  const place = typeof sent.place === 'string' ? sent.place.trim().slice(0, PLACE) : ''
  return { ok: { text, place, x: whole(sent.x), z: whole(sent.z) } }
}
