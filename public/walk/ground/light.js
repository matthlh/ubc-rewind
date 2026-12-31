// What the time of day and the weather change about the light, kept in one place because several files draw with it.
// daylight.js is the only one that writes to the sun, the sky and the haze. weather.js only says, in `clouds`, how much gets
// through, and mixLight() in daylight-logic.js multiplies the two. So they can't fight, and either can be switched off.
import * as THREE from 'three'

// tint multiplies the sky photo and the mountains, and low is a glow added along the horizon.
export const skyLook = { tint: { value: new THREE.Color(1, 1, 1) }, low: { value: new THREE.Color(0, 0, 0) } }
// How much sun shines through the leaves: 1 on a clear day, 0 once it has set.
export const leafGlow = { value: 1 }
// How far the lights are on, in lamps and behind windows: 0 by day, 1 from sunset on.
export const lampsOn = { value: 0 }
// The same seasonal tree picture used for distant trees and their reflections in the glass.
export const treeRow = { value: null }
// How wet the ground is, 0 to 1. weather.js sets it. At 0 the ground skips all of it.
export const wetGround = { value: 0 }
// How much of the sun, and of the light from the rest of the sky, the weather lets through. 1 and 1 on a clear day.
export const clouds = { sun: 1, sky: 1 }
