// The line in the corner of the start screen and of the Esc menu that says when the game was last updated.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { versionOf } from '../scripts/build-site.mjs'
import { updatedOf } from '../public/walk/screen/updated-logic.js'

const root = new URL('../', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')

test('it says the day and the time the build wrote, without the commit', () => {
  // In summer, when every list of time zones agrees on the time at UBC.
  const at = new Date('2026-07-16T04:05:00Z')
  const said = updatedOf(versionOf('5c084f0aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', at))
  assert.match(said, /^Last updated Jul.* 15, 2026.*9:05/)
  assert.doesNotMatch(said, /5c084f0|\(|\)/)
  // A build that could not find its commit still knows the time.
  assert.equal(updatedOf(versionOf('', at)), said)
})

test('a copy on your own computer, which nothing has stamped, says nothing', () => {
  assert.equal(updatedOf(undefined), '')
})

test('the start screen has a place for it, empty and hidden until it is known', () => {
  // The last thing in the card, so it leaves with the card when you press Start.
  assert.match(read('public/index.html'), /<p class="updated" id="updated" hidden><\/p>\s*<\/main>/)
})

test('the Esc menu hides it while a page is open', () => {
  assert.match(
    read('public/walk/screen/menu.css').replace(/\s+/g, ' '),
    /#menu nav\[hidden\] ~ \.updated \{ display: none; \}/,
  )
})
