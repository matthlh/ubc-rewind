// Close, Skip and the other plain text buttons are big enough for a thumb. Reads the CSS only.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('on a touch screen a plain text button is at least 44 by 44', () => {
  const css = readFileSync(new URL('../public/walk.css', import.meta.url), 'utf8')
  const touch = [...css.matchAll(/@media \(pointer: coarse\) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)].map(m => m[1]).join('')
  const quiet = /\.quiet\s*\{([^}]*)\}/.exec(touch)?.[1] ?? ''
  for (const side of ['width', 'height'])
    assert.ok(Number(new RegExp(`min-${side}:\\s*(\\d+)px`).exec(quiet)?.[1]) >= 44, `min-${side}`)
})

test('the small Suggestions button is still 44 by 44 to a thumb', () => {
  const css = readFileSync(new URL('../public/walk.css', import.meta.url), 'utf8')
  const touch = [...css.matchAll(/@media \(pointer: coarse\) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)].map(m => m[1]).join('')
  const chip = /\.actions #feedback-button\s*\{([^}]*)\}/.exec(touch)?.[1] ?? ''
  for (const side of ['width', 'height'])
    assert.ok(Number(new RegExp(`min-${side}:\\s*(\\d+)px`).exec(chip)?.[1]) >= 44, `min-${side}`)
})
