// A browser that won't copy the invite link shows the link itself. Browsers inside other apps may have no address bar.
import test from 'node:test'
import assert from 'node:assert/strict'
import make, { hostNote } from '../public/walk/online/people-list.js'

const LINK = 'https://ubc-rewind.example/#ubcv/@-123.25,49.26,0.00'
// Just enough of a page to press the button on.
function el(tag, props = {}, ...kids) {
  const node = Object.assign({ tag, kids: [], calls: [], hidden: false, textContent: '' }, props)
  return Object.assign(node, {
    append: (...more) => node.kids.push(...more.filter(Boolean)),
    prepend: (...more) => node.kids.unshift(...more.filter(Boolean)),
    after() {},
    replaceChildren: (...next) => (node.kids = next.filter(Boolean)),
    setAttribute() {},
    focus: () => node.calls.push('focus'),
    select: () => node.calls.push('select'),
    classList: { add() {} },
    kids: kids.filter(Boolean),
  })
}
const all = node => [node, ...(node.kids ?? []).flatMap(all)]
const find = (root, test) => all(root).find(test)

function friends(t, { copies = true, phone = true, hosting = false } = {}) {
  const before = {}
  const page = {
    document: { createElement: tag => el(tag), addEventListener() {} },
    location: { href: LINK, hash: '' },
    addEventListener() {},
    setInterval: () => 0,
  }
  for (const [k, v] of Object.entries(page)) {
    before[k] = Object.getOwnPropertyDescriptor(globalThis, k)
    Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true })
  }
  t.after(() => {
    for (const [k, was] of Object.entries(before))
      was ? Object.defineProperty(globalThis, k, was) : delete globalThis[k]
  })
  const game = {
    ...{ el, $: () => el('div'), id: 'ubcv', phone, me: { pos: { x: 0, z: 0 } }, keyName: k => k, codeOf: e => e.code },
    others: { people: new Map(), ws: hosting ? { hosting } : null, ears: [], send() {} },
    lobby: {
      ...{ id: hosting ? 1 : 0, room: '', mutes: [], blocks: [], gone: [], hushed: [], seats: 10 },
      changed: new Set(),
    },
    rewind: { control: () => el('div') },
    invite: async () => copies,
  }
  make(game)
  const root = el('div')
  game.apps.find(a => a.id === 'people').open(root)
  return { root, game }
}

test('when copying fails, the link is there to copy by hand', async t => {
  const { root } = friends(t, { copies: false }),
    field = find(root, n => n.tag === 'input' && n.readOnly)
  assert.ok(field, 'there is a field for it')
  assert.equal(field.hidden, true, 'and it stays away until it is needed')
  await find(root, n => n.textContent === 'Copy invite link').onclick()
  assert.equal(field.hidden, false)
  assert.equal(field.value, LINK)
  assert.deepEqual(field.calls, ['focus', 'select'])
  assert.ok(!all(root).some(n => /address bar/.test(n.textContent)))
})

test('when copying works, no link shows', async t => {
  const { root } = friends(t)
  await find(root, n => n.textContent === 'Copy invite link').onclick()
  assert.equal(find(root, n => n.tag === 'input' && n.readOnly).hidden, true)
  assert.ok(find(root, n => n.textContent === 'Copied. Paste it to a friend.'))
})

test('someone hosting on a phone is told that switching apps may pause the lobby', () => {
  assert.match(hostNote(true), /another app/)
  assert.doesNotMatch(hostNote(false), /another app/)
})
