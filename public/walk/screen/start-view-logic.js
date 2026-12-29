// Where the start screen looks from, which part of the screen the card leaves free for the E, and the way from there into your eyes.
import { lerp, smooth, wrap } from '../engine/maths.js'

const RAD = Math.PI / 180

// Which side of the E it looks from, metres back from it, nearest and furthest, and how high the camera is over its foot.
export const FROM = { angle: 3.02, near: 7.5, far: 15, high: 1.7 }
export const LOOK = 2.1 // the height it looks at: halfway up the E and whoever stands on it
const SHOWN = 4.9 // metres that have to fit, top to bottom

// The middle of the biggest part of the screen the card leaves free, from -1 to 1: right and up are positive.
// card is { left, right, top, bottom } in the same units as wide and high.
export function clearing(card, wide, high) {
  const right = wide - card.right,
    above = card.top
  if (right * high >= above * wide) return { x: Math.min(card.right / wide, 0.9), y: 0, tall: 1 }
  return { x: 0, y: Math.min(1 - above / high, 0.9), tall: above / high }
}

// How far back to stand so it all fits in that part. tall is how much of the screen's height it has, from 0 to 1.
export const backFor = (tall, fov) =>
  Math.min(FROM.far, Math.max(FROM.near, SHOWN / (2 * Math.tan((fov * RAD) / 2) * Math.max(tall, 0.01))))

export const GLIDE = 900 // ms from the start screen's view to your own
// Where the camera is after ms of that. from and to are { x, y, z, pitch, yaw, roll }, and share is how much of the way it has gone.
// It turns the short way round. to can move meanwhile: you can already walk and look.
export function glide(from, to, ms) {
  const share = smooth(0, GLIDE, ms),
    at = { share, yaw: from.yaw + wrap(to.yaw - from.yaw) * share }
  for (const k of ['x', 'y', 'z', 'pitch', 'roll']) at[k] = lerp(from[k], to[k], share)
  return at
}
