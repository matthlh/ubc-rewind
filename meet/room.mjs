// Introduces friends to whoever is hosting a lobby in their browser. Two browsers cannot find each other by themselves, so
// each sends one message through here. After that they talk directly, and nothing they say or do passes through.
//
// Nothing is saved. worker.mjs runs this on Cloudflare, and node.mjs on any computer.
//   host:   { t: 'host', key }     friend: { t: 'join', s: offer }     host: { t: 'answer', to, s } or { t: 'no', to, why }
import { codeOf, hash, homeOf } from '../public/walk/online/codes.js'

export const ROOM = 40 // connections to one lobby's introductions at once
const WAITING = 20 // friends being introduced at once
const LONGEST = 12000 // letters in one message

// Whether a page may use this. sites: a list such as "https://example.com, http://localhost:4297", or * for any.
export const allowed = (origin, sites = '') => {
  const list = sites.split(/[\s,]+/).filter(Boolean)
  return list.includes('*') || list.includes(origin)
}
// A network address, scrambled differently for each lobby, so a host can keep out someone they removed.
export const netOf = async (code, address) => (await hash(`net ${code} ${homeOf(address)}`)).slice(0, 16)

// One message from someone. me and everyone in all() have: info, a small object kept between messages; keep(info);
// send(object); and close().
export async function heard(me, raw, { code, all }) {
  let m
  try {
    if (typeof raw !== 'string' || raw.length > LONGEST) throw 0
    m = JSON.parse(raw)
  } catch {
    return me.close()
  }
  const { role } = me.info,
    find = f => all().find(p => p !== me && f(p.info)),
    leave = (p, why) => {
      p.keep({ ...p.info, role: 'gone' })
      p.send({ t: 'no', why })
      p.close()
    }
  if (m?.t === 'host' && !role) {
    if (typeof m.key !== 'string' || (await codeOf(m.key)) !== code) return leave(me, 'gone')
    // The newest wins: it is the same person after a reload, or in a second window.
    for (const p of all()) if (p !== me && p.info.role === 'host') leave(p, 'taken')
    me.keep({ ...me.info, role: 'host' })
    me.send({ t: 'ok' })
  } else if (m?.t === 'join' && !role && typeof m.s === 'string') {
    const host = find(i => i.role === 'host')
    if (!host) return leave(me, 'away')
    if (all().filter(p => p.info.role === 'friend').length >= WAITING) return leave(me, 'busy')
    me.keep({ ...me.info, role: 'friend' })
    host.send({ t: 'join', from: me.info.id, net: me.info.net, s: m.s })
  } else if (role === 'host' && (m?.t === 'answer' || m?.t === 'no')) {
    const friend = find(i => i.role === 'friend' && i.id === m.to)
    if (!friend) return
    if (m.t === 'no') return leave(friend, m.why === 'full' ? 'full' : 'away')
    friend.keep({ ...friend.info, role: 'gone' })
    if (typeof m.s === 'string') friend.send({ t: 'answer', s: m.s })
    friend.close()
  } else if (role !== 'host') me.close()
}
