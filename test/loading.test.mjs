// What the start screen needs has to stay small, or there is nothing to look at while campus loads.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const root = new URL('../public/', import.meta.url)
// Every file that has to be here before this one can run.
function needs(path, all = new Set()) {
  if (all.has(path)) return all
  all.add(path)
  const src = readFileSync(new URL(path, root), 'utf8')
  for (const [, from] of src.matchAll(/^(?:import|export)\b(?:[^'"(]*?\bfrom)?\s*['"]([./][^'"]+)['"]/gm))
    needs(new URL(from, new URL(path, root)).pathname.replace(root.pathname, '').replace(/^\//, ''), all)
  return all
}

test('your picture on the start screen does not wait for the campus', () => {
  const files = [...needs('walk/people/first-look.js')]
  assert.ok(
    files.includes('walk/people/person.js') && files.includes('walk/people/limbs-shape.js'),
    'the list was followed',
  )
  assert.ok(files.length < 20, `${files.length} files: ${files.join(', ')}`)
  for (const f of ['walk/main.js', 'walk/people/people.js']) assert.ok(!files.includes(f), `it needs ${f}`)
})

test('nothing waits for the tree library before it can start', () => {
  for (const f of needs('walk/ground/trees.js')) assert.doesNotMatch(f, /ez-tree/)
})
