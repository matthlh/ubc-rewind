import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathsOf } from '../public/walk/engine/paths.js'
import { again, fetchAgain } from '../public/walk/engine/again.js'

const quick = [1, 1]
// Answers with each of these in turn. An Error is a download that dropped.
function server(t, ...answers) {
  let n = 0
  t.mock.method(globalThis, 'fetch', async () => {
    const a = answers[Math.min(n++, answers.length - 1)]
    if (a instanceof Error) throw a
    return { status: a, ok: a < 400 }
  })
  return () => n
}

test('a file that drops once or twice still arrives', async t => {
  const asked = server(t, new TypeError('Failed to fetch'), 503, 200)
  assert.equal((await fetchAgain('/x', quick)).status, 200)
  assert.equal(asked(), 3)
})

test('it gives up after three tries, and says why', async t => {
  const asked = server(t, new TypeError('Failed to fetch'))
  await assert.rejects(fetchAgain('/x', quick), /Failed to fetch/)
  assert.equal(asked(), 3)
})

test('a file that is not there is not asked for again', async t => {
  const asked = server(t, 404)
  assert.equal((await fetchAgain('/x', quick)).ok, false)
  assert.equal(asked(), 1)
})

test('what arrives the first time is not asked for twice', async () => {
  let n = 0
  assert.equal(await again(() => ++n, quick), 1)
})

test('whatever goes wrong while loading, the start screen says so', () => {
  assert.match(
    readFileSync(new URL('../public/walk/start.js', import.meta.url), 'utf8'),
    /import\('\.\/main\.js'\)\.catch\(/,
  )
})

test('the paths are fetched once, however many features ask', async t => {
  let n = 0
  t.mock.method(globalThis, 'fetch', async () => ({ status: 200, ok: true, json: async () => ({ n: ++n }) }))
  const all = await Promise.all([pathsOf('x'), pathsOf('x'), pathsOf('x')])
  assert.deepEqual([...all, await pathsOf('x')], Array(4).fill({ n: 1 }))
  // And nobody goes around it.
  for (const f of ['crowd/crowd', 'play/carry', 'play/squirrel', 'online/lobby'])
    assert.doesNotMatch(readFileSync(new URL(`../public/walk/${f}.js`, import.meta.url), 'utf8'), /paths\.json/)
})
