// How the Irving K. Barber Learning Centre (IKB) looks: a pale drawing with blue lines during a new player's first day, and
// finished for everyone else. Nothing about it is sent to anyone. guide.js asks for the look, and the shaders of the walls, roofs
// and doors draw it. When IKB is rebuilt from photos, that model replaces the finished look, and dressIkb is where it goes.
import { BUILT } from './ikb-look-logic.js'

const FADE = 1.6 // seconds from one look to the other

export const draft = { value: 0 } // 1 is all drawing, 0 all finished
export function dressIkb(look, dt = Infinity) {
  const to = look === 'draft' ? 1 : 0,
    step = dt / FADE
  draft.value = to > draft.value ? Math.min(to, draft.value + step) : Math.max(to, draft.value - step)
}

/* ---------- For the shaders ---------- */
export const DRAFT_V = {
  common: 'uniform float uDraft; varying float vDraft;',
  main: `vDraft = uDraft * uDraft * (3. - 2. * uDraft) * step(abs(aYear - ${BUILT}.), .5);`,
}
// Pale paper, the blue of its lines, and something between the two for glass and doors.
export const DRAFT_F = `varying float vDraft;
  const vec3 PAPER = vec3(.58, .67, .76), INK = vec3(.045, .15, .36), PANE = vec3(.3, .44, .6);`
