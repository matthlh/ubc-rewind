// The light of every lamp, and of flashlights. It falls on the ground, walls, trees and people.
//
// One of three's own lights per lamp would be far too slow: each one is worked out for every pixel of campus. And adding or
// taking away a light makes three build every material again, which stops the game for a moment. So the light is worked out in
// a few lines added to three's own lighting, which every lit material on campus goes through. Each pixel looks up the few
// lamps near it in a picture made once (lamps-logic.js). By day all of it is skipped.
import * as THREE from 'three'
import { CELL, lampGrid, NEAREST, REACH } from './lamps-logic.js'

// Your flashlight and the nearest few of other people's.
export const BEAMS = 4

// three copies a material's numbers when it is first drawn. These stay one and the same thing for all of them.
const shared = v => Object.assign(v, { clone: () => v })
const map = shared(new THREE.DataTexture(new Float32Array(4).fill(-1), 1, 1, THREE.RGBAFormat, THREE.FloatType)),
  // The corner the squares start from, the size of one, and how strong the lamps are: 0 by day, 1 at night.
  box = shared(new THREE.Vector4(0, 0, CELL, 0)),
  // How many squares across and down, how many lamps count for each pixel, and how many flashlights are on.
  how = shared(new THREE.Vector4(0, 0, NEAREST, 0)),
  // Where each flashlight is and how strong, and which way it points.
  at = Array.from({ length: BEAMS }, () => shared(new THREE.Vector4())),
  to = Array.from({ length: BEAMS }, () => shared(new THREE.Vector4(0, 0, -1, 0)))
map.needsUpdate = true

for (const name of ['standard', 'physical', 'lambert', 'phong'])
  Object.assign(THREE.ShaderLib[name].uniforms, {
    uLampMap: { value: map },
    uLampBox: { value: box },
    uLampHow: { value: how },
    uBeamAt: { value: at },
    uBeamTo: { value: to },
  })
THREE.ShaderChunk.lights_pars_begin += `
uniform highp sampler2D uLampMap; uniform vec4 uLampBox; uniform vec4 uLampHow;
uniform vec4 uBeamAt[${BEAMS}]; uniform vec4 uBeamTo[${BEAMS}];`
// A material with NO_LAMPS is indoors, where the lamps outside don't reach. Flashlights do.
THREE.ShaderChunk.lights_fragment_maps += `
#if defined( RE_Direct )
if (uLampBox.w > 0. || uLampHow.w > 0.) {
  vec3 lampHere = geometryPosition * mat3(viewMatrix) + cameraPosition;
  IncidentLight lampLight; lampLight.visible = true;
  #ifndef NO_LAMPS
  if (uLampBox.w > 0.) {
    ivec2 square = ivec2(floor((lampHere.xz - uLampBox.xy) / uLampBox.z));
    if (min(square.x, square.y) >= 0 && square.x < int(uLampHow.x) && square.y < int(uLampHow.y)) {
      vec4 nearest = texelFetch(uLampMap, square, 0);
      for (int i = 0; i < ${NEAREST}; i++) {
        if (nearest[i] < 0. || i >= int(uLampHow.z)) break;
        int n = int(nearest[i]), wide = int(uLampHow.x);
        vec3 way = texelFetch(uLampMap, ivec2(n % wide, int(uLampHow.y) + n / wide), 0).xyz - lampHere;
        float far2 = dot(way, way), edge = max(0., 1. - far2 / ${(REACH * REACH).toFixed(1)});
        way *= inversesqrt(max(far2, 1e-4));
        // The lamp has a hood, so little goes up.
        lampLight.color = vec3(1., .66, .34) * (uLampBox.w * 130. * edge * edge / (far2 + 14.) * mix(.25, 1., smoothstep(-.5, .1, way.y)));
        lampLight.direction = mat3(viewMatrix) * way;
        RE_Direct(lampLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      }
    }
  }
  #endif
  for (int i = 0; i < ${BEAMS}; i++) {
    if (i >= int(uLampHow.w)) break;
    vec3 way = uBeamAt[i].xyz - lampHere;
    float far2 = dot(way, way), edge = max(0., 1. - far2 / 1600.);
    way *= inversesqrt(max(far2, 1e-4));
    float along = -dot(way, uBeamTo[i].xyz);
    // A bright middle with a soft edge around it.
    float cone = .75 * smoothstep(.93, .985, along) + .25 * smoothstep(.8, .95, along);
    if (cone * edge <= 0.) continue;
    // Held this low it only skims the ground, which would hardly light it. So it counts as coming from a little higher.
    vec3 ray = mat3(viewMatrix) * way;
    float facing = smoothstep(-.05, .1, dot(ray, geometryNormal));
    lampLight.color = vec3(1., .93, .8) * (uBeamAt[i].w * 1700. * facing * cone * edge * edge / (far2 + 200.));
    lampLight.direction = normalize(ray + geometryNormal * .6);
    RE_Direct(lampLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
}
#endif`

// lamps: [x, y, z] of each bulb. Once, while loading.
export function layLamps(lamps) {
  const { data, wide, high, rows, x0, z0 } = lampGrid(lamps)
  map.image = { data, width: wide, height: high }
  map.needsUpdate = true
  box.set(x0, z0, CELL, box.w)
  Object.assign(how, { x: wide, y: rows })
}
// on goes from 0 by day to 1 at night. level is the graphics level, which says how many lamps count for each pixel.
export function setLamps(on, level) {
  box.w = on
  how.z = level?.lamps ?? NEAREST
}
export const lampShare = () => box.w
// Flashlights, yours first: [x, y, z] of each, which way it points, and how strong. count says how many of them are on.
export function setBeam(i, [x, y, z], [dx, dy, dz], power = 1) {
  at[i].set(x, y, z, power)
  to[i].set(dx, dy, dz, 0)
}
export const setBeams = count => (how.w = count)
