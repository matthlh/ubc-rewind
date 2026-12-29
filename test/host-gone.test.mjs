// Opening an invite to a lobby in a friend's browser, when the friend has closed the game.
import test from 'node:test'
import assert from 'node:assert/strict'

const node = (tag, props = {}, ...kids) => ({ tag, kids, after() {}, ...props })
const TAGS = { 'rewind-solo': 'yes', 'rewind-meet': 'wss://meet.invalid', 'rewind-server': 'wss://game.invalid' }

test('the card offers a public lobby, which loads the page again without the invite', async () => {
  let reloads = 0
  const location = { hash: '#ubcv/~b-abcdefghijklmn', reload: () => reloads++ }
  Object.assign(globalThis, {
    location,
    document: { querySelector: q => ({ content: TAGS[/"(.+)"/.exec(q)[1]] ?? '' }) },
    history: { replaceState: (a, b, hash) => (location.hash = hash) },
    addEventListener() {},
    removeEventListener() {},
    fetch: () => assert.fail('the server is not asked for a lobby it has never heard of'),
  })
  const { default: makeLobby } = await import('../public/walk/online/lobby.js')
  const others = { ears: [], people: new Map(), leave() {}, quit() {} },
    nodes = { card: { close() {} } }
  let card = []
  await makeLobby({
    ...{ others, id: 'ubcv', el: node, mods: [], state: { started: true }, toast() {} },
    store: { get: (k, or) => or, set() {} },
    $: id => (nodes[id] ??= node('div')),
    card: (title, ...kids) => (card = [title, ...kids]),
  })
  globalThis.WebSocket = class {
    close() {}
  }
  others.ws = others.line()
  others.ws.onfail('away')
  const [title, , { kids }] = card
  assert.equal(title, 'The host isn’t here')
  assert.deepEqual(
    kids.map(b => b.textContent),
    ['Try again', 'Join a public server', 'Host a server', 'Walk by myself'],
  )
  kids[1].onclick()
  assert.equal(reloads, 1)
  assert.equal(location.hash, '#ubcv', 'or the page would go looking for the friend again')
  others.ws.close?.()
})
