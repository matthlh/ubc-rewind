// The names a browser-hosted lobby goes by. A browser, the introduction service and the tests all use these.
const bytes = n => crypto.getRandomValues(new Uint8Array(n))
const base64url = b =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
export const hash = async text => base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))

// Whoever has the key is the host. The code in the invite link is worked out from it, and never the other way round, so a
// friend with the link cannot take the lobby over. Nothing about a lobby has to be saved anywhere for this to work.
export const newKey = () => base64url(bytes(24))
export const codeOf = async key => `b-${(await hash(`lobby ${key}`)).slice(0, 14)}`
export const isCode = v => typeof v === 'string' && /^b-[\w-]{14}$/.test(v)
// Who you are in one lobby. Different in every lobby, so a host cannot use it to be you somewhere else.
export const passOf = async (secret, code) => (await hash(`pass ${code} ${secret}`)).slice(0, 24)

// The part of a network address that stands for one home. With IPv6 a home has a whole /64, so only half of it counts.
export const homeOf = (address = '') => /(\d+\.\d+\.\d+\.\d+)$/.exec(address)?.[1] ?? half(address)
// The first half of an IPv6 address, written out in full.
function half(address) {
  const [head, tail] = address.toLowerCase().split('%')[0].split('::'),
    left = head ? head.split(':') : []
  if (tail === undefined) return left.slice(0, 4).join(':')
  const right = tail ? tail.split(':') : [],
    full = [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]
  return full
    .slice(0, 4)
    .map(p => p.replace(/^0+(?=.)/, ''))
    .join(':')
}
