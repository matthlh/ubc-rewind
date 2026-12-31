// Building walls. One material draws every wall on campus.
// Windows are not drawn on: the shader follows your line of sight into each opening, so they have
// real depth, side walls, blinds and rooms behind the glass, for the price of a flat wall.
import * as THREE from 'three'
import { fetchAgain } from '../engine/again.js'
import { breathe } from '../engine/breathe.js'
import { farLight } from '../engine/sunlight.js'
import { IKB_MATERIALS } from './ikb-materials.js'
import { lampsOn, treeRow } from '../ground/light.js'
import { draft, DRAFT_F, DRAFT_V } from './ikb-look.js'

const LAYERS = 8
// How many metres one copy of each wall photo covers.
const SIZE = [3.2, 3, 2.2, 1.5, 2.6, 3, 2.4, 3.8]

// Fetch a set of 1024 px photos. They are unpacked away from the main thread, and also while the tab is not showing.
// small gets the 512 px copies, which are under a third of the download and a quarter of the memory.
export const pictures = (names, kind, small) =>
  Promise.all(
    names.map(async n => {
      const r = await fetchAgain(`/textures/${small ? 'small/' : ''}${n}_${kind}.webp`)
      if (!r.ok) throw new Error(n)
      // Array textures ignore flipY, so turn the picture over here.
      return createImageBitmap(await r.blob(), { imageOrientation: 'flipY' })
    }),
  )
// Stack them into one texture, straight to the graphics chip, one at a time so the page can breathe in between.
export async function stack(renderer, bitmaps, srgb, anisotropy) {
  const t = new THREE.DataArrayTexture(null, bitmaps[0].width, bitmaps[0].height, bitmaps.length)
  Object.assign(t, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
    anisotropy,
    needsUpdate: true,
  })
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.source.dataReady = false
  const at = new THREE.Vector3()
  for (const [i, b] of bitmaps.entries()) {
    await breathe()
    // The smaller versions are made once, after the last one.
    t.mipmapsAutoUpdate = i === bitmaps.length - 1
    renderer.copyTextureToTexture(new THREE.Texture(b), t, null, at.setZ(i))
    b.close()
  }
  return t
}

export const NOISE = `
float hash1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash1(i),hash1(i+vec2(1,0)),f.x),mix(hash1(i+vec2(0,1)),hash1(i+vec2(1,1)),f.x),f.y); }`

// Buildings sink into the ground when you rewind past the year they opened.
export const SINK_V = `
  float up = clamp(uYear - aYear + 1., 0., 1.);
  transformed.y -= (1. - up*up*(3.-2.*up)) * (aTop + 3.);`

const WALLS = [...Array(LAYERS).keys()].map(i => `wall${i}`)
export const wallPhotos = small => Promise.all(['diff', 'nor', 'arm'].map(kind => pictures(WALLS, kind, small)))

export async function facadeMaterial(renderer, photos, uniforms, anisotropy) {
  const diff = await stack(renderer, photos[0], true, anisotropy),
    nor = await stack(renderer, photos[1], false, anisotropy),
    arm = await stack(renderer, photos[2], false, 4)
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, {
      tDiff: { value: diff },
      tTreeRow: treeRow,
      tNor: { value: nor },
      tArm: { value: arm },
      uLampsOn: lampsOn,
      uDraft: draft,
    })
    farLight(shader, uniforms, 'vWP', 'normalize(vWN)')
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aM; attribute vec4 aWall; attribute vec4 aWin; attribute vec4 aLook; attribute vec3 aTint; attribute vec4 aGlass; attribute vec4 aAccent; attribute float aYear; attribute float aTop;
        uniform float uYear; ${DRAFT_V.common}
        varying vec2 vM; varying vec4 vWall; varying vec4 vWin; varying vec4 vLook; varying vec3 vTint; varying vec4 vGlass; varying vec4 vAccent; varying vec3 vWP; varying vec3 vWN;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${SINK_V}
        ${DRAFT_V.main}
        vM=aM; vWall=aWall; vWin=aWin; vLook=aLook; vTint=aTint; vGlass=aGlass; vAccent=aAccent; vWP=transformed; vWN=normal;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform highp sampler2DArray tDiff; uniform highp sampler2DArray tNor; uniform highp sampler2DArray tArm; uniform float uLampsOn;
        varying vec2 vM; varying vec4 vWall; varying vec4 vWin; varying vec4 vLook; varying vec3 vTint; varying vec4 vGlass; varying vec4 vAccent; varying vec3 vWP; varying vec3 vWN;
        ${DRAFT_F}
        ${NOISE}
        ${IKB_MATERIALS}`,
      )
      .replace(
        '#include <map_fragment>',
        `
        vec3 wN = normalize(vWN), up3 = vec3(0.,1.,0.), T = vec3(wN.z, 0., -wN.x);
        float layer = floor(vLook.x + .5);
        vec2 m = vM, tuv = m / vLook.y + vLook.w * 7.;
        // Break up the repeating patch at the full-length mortar beds in the granite photo.
        // Keep the original derivatives so that a change of course never blurs the texture.
        vec2 du = dFdx(tuv), dv = dFdy(tuv);
        if (layer == 7.) {
          float course = floor((tuv.y - .348) * 2.);
          tuv.x += hash1(vec2(course, vLook.w)) + dot(wN, vWP) * .21;
        }
        vec3 wall = textureGrad(tDiff, vec3(tuv, layer), du, dv).rgb;
        // The concrete and metal photos lean yellow and purple. UBC's are plain grey.
        if (layer == 1. || layer == 5.) wall = mix(vec3(dot(wall, vec3(.3, .6, .1))), wall, .3);
        // Some walls have a second colour: 1 under each window, 2 on some bays, 3 in bands, 4 panel by panel.
        // The part after the point is how much of the wall gets it.
        float mode = floor(vAccent.a + .01), share = fract(vAccent.a + .01), other = 0.;
        vec2 spot = vec2(floor(m.x / vWall.x), floor(m.y / vWall.y)), inBay = vec2(m.x / vWall.x - spot.x - .5, m.y / vWall.y - spot.y);
        if (mode == 1.) other = step(abs(inBay.x), vWin.x * .5) * step(m.y, vWall.z - .7);
        else if (mode == 2.) other = step(1. - share, hash1(vec2(spot.x, vLook.w * 70.)));
        else if (mode == 3.) other = step(vWin.z + vWin.y + .04, inBay.y) + step(inBay.y, vWin.z - .04);
        else if (mode == 4.) other = step(1. - share, hash1(vec2(floor(m.x / vWall.x * 2.), spot.y) + vLook.w * 30.));
        if (layer == 7. || mode == 7.) wall = masonry(wall, vec2(dot(vWP,T),vWP.y), layer == 7.);
        // The joints in IKB's precast cladding run across window bays and storeys.
        if (mode == 5.) {
          float joint = abs(fract(vWP.y / .48 + .5) - .5) * .48;
          float fade = max(fwidth(vWP.y), .004);
          wall *= 1. - .42 * (1. - smoothstep(.008 - fade, .008 + fade, joint)) * (1. - smoothstep(.03,.13,fade));
        }
        wall = mix(wall * vTint, vAccent.rgb * (.5 + dot(wall, vec3(.3, .6, .1))), min(other, 1.));
        vec3 nm = textureGrad(tNor, vec3(tuv, layer), du, dv).xyz * 2. - 1.;
        vec3 arm = textureGrad(tArm, vec3(tuv, layer), du, dv).rgb;
        // Weather: broad stains, rain streaks, and grime where the wall meets the ground.
        wall *= .82 + .3 * vnoise(m * .13 + vLook.w * 40.);
        wall *= .9 + .14 * vnoise(vec2(m.x * 1.7, m.y * .12) + vLook.w * 90.);
        wall *= mix(.62, 1., smoothstep(0., 1.1, m.y + .35 * vnoise(m * 1.3)));
        wall *= mix(.7, 1., arm.r);
        vec3 gN = normalize(T * nm.x + up3 * nm.y + wN * max(nm.z, .3)), gE = vec3(0.), base = wall;
        float gR = arm.g, gM = 0.;
        // Small luminous faces, such as the lanterns on IKB. These do not cast extra lights.
        if (mode == 6.) gE = vAccent.rgb * uLampsOn;

        float bay = vWall.x, fh = vWall.y, H = vWall.z, L = vWall.w;
        float px = max(fwidth(m.x), fwidth(m.y));
        vec2 cell = vec2(floor(m.x / bay), floor(m.y / fh));
        vec2 hw = vec2(vWin.x * bay, vWin.y * fh) * .5;
        float cy = vWin.z * fh + hw.y;
        float kind = floor(vLook.z + .5);              // 0 punched, 1 curtain wall, 2 open deck, 3 shopfront below, 4 staggered, 5 staggered with shopfront, 6 curtain glass, 7 leaded lights
        if ((kind == 3. || kind == 5.) && cell.y < .5) { hw = vec2(bay * .465, fh * .43); cy = fh * .45; }
        bool ok = gl_FrontFacing && vWin.x > .01 && cell.y > -.5 && (cell.y + 1.) * fh < H - .2 && m.x > .05 && m.x < L - .05;
        vec2 p = vec2(m.x - (cell.x + .5) * bay, m.y - cell.y * fh - cy);
        if (kind == 4. || (kind == 5. && cell.y > .5)) p.x += (hash1(cell + vLook.w * 13.) - .5) * (bay - 2. * hw.x) * .92;
        vec2 q = abs(p) - hw;
        float mask = ok ? 1. - smoothstep(-px, px, max(q.x, q.y)) : 0.;
        if (ok) mask = mix(mask, vWin.x * vWin.y, smoothstep(.35, 1.2, px / min(hw.x, hw.y)));
        // A sill and lintel line so the opening sits in the wall.
        if (ok && kind != 1. && kind < 6.) wall *= 1. - .25 * smoothstep(.12, 0., abs(max(q.x, q.y) - .04));
        base = wall;
        if (mask > .003) {
          vec3 d = normalize(vWP - cameraPosition);
          vec3 r = vec3(dot(d, T), d.y, min(dot(d, wN), -.04));
          float seed = hash1(cell + vLook.w * 311.), seed2 = hash1(cell.yx + vLook.w * 97. + 5.);
          vec2 g = p + r.xy * (vWin.w / -r.z);
          vec2 gq = abs(g) - hw;
          vec3 c, n = wN, e = vec3(0.); float rough = .5, metal = 0.;
          if (max(gq.x, gq.y) > 0.) {                  // the side of the opening
            bool side = gq.x > gq.y;
            n = side ? -sign(g.x) * T : -sign(g.y) * up3;
            c = wall * (side ? .72 : (g.y > 0. ? .45 : .95)); rough = .85;
          } else {
            float nv = kind >= 6. ? 1. : max(1., floor(bay * vWin.x / 1.35 + .5));
            float cw = 2. * hw.x / nv;
            float fx = abs(mod(g.x + hw.x + .5 * cw, cw) - .5 * cw);
            float fy = min(hw.y - abs(g.y), abs(g.y - hw.y * (kind == 1. ? -.25 : .42)));
            // On IKB the cell is already one pane. Only the stone windows have lead strips within it.
            if (kind >= 6.) fy = hw.y - abs(g.y);
            float bar = kind >= 6. ? .016 : kind == 1. ? .032 : .042;
            float frame = kind == 2. ? 0. : 1. - smoothstep(bar - px, bar + px, min(fx, fy));
            // Look through the glass into a room.
            float y0 = g.y + cy, depth = kind == 2. ? 16. : 4.5 + 3. * seed;
            float tx = ((r.x > 0. ? .5 * bay : -.5 * bay) - g.x) / (r.x > 0. ? max(r.x, 1e-3) : min(r.x, -1e-3));
            float ty = ((r.y > 0. ? fh - .35 : .02) - y0) / (r.y > 0. ? max(r.y, 1e-3) : min(r.y, -1e-3));
            float tz = depth / -r.z;
            if (kind == 2.) tx = 1e3;
            float t = min(tx, min(ty, tz));
            vec3 hit = vec3(g.x, y0, 0.) + r * t;
            float lit = step(.5, seed2);
            // One room spans several panes at IKB. Keep the lights and their colour together across the glass.
            if (kind >= 6.) {
              float floorY = floor((vWP.y - 85.9) / 3.96);
              float group = kind == 7. ? 0. : floor(m.x / 5.2);
              float office = hash1(vec2(group + 18., floorY + vLook.w * 73.));
              lit = mix(.08, .85, smoothstep(.12, .6, office));
              // One lobby behind all three pairs of doors. The stairwell stays lit on every floor.
              if (mode == 9.) lit = .32;
              if (mode == 6.) lit = max(.52, lit);
              seed = mix(seed, office, uLampsOn);
            }
            vec3 room = mix(vec3(.55, .5, .43), vec3(.42, .47, .5), seed);
            if (t == ty) room = r.y > 0. ? vec3(.62) + 2.2 * lit * step(abs(fract(hit.z * .42) - .5), .1) * step(abs(hit.x), bay * .3) : vec3(.23, .18, .14);
            else if (t == tz) room *= .75 + .4 * vnoise(vec2(hit.x * 1.6 + seed * 60., hit.y * 1.1));
            float day = exp(hit.z * .55);
            // By day light falls in from the window. At night the lit rooms are the bright, warm ones, and the rest are dark.
            vec3 bulb = mix(vec3(1., .6, .24), vec3(1., .78, .46), seed);
            e = mix(room * (.1 + .4 * day + .26 * lit), min(room, vec3(1.1)) * bulb * (.02 + 1.9 * lit), uLampsOn);
            float drop = seed > .52 && kind == 0. ? (seed - .52) * 1.7 : 0.;      // blinds, some half down
            if (g.y > hw.y - 2. * hw.y * drop && drop > .06)
              e = vec3(.46, .45, .41) * (.72 + .28 * smoothstep(.2, .5, abs(fract(g.y * 16.) - .5)) * step(px, .03)) * mix(vec3(1.), bulb * (.03 + 1.3 * lit), uLampsOn);
            if (kind == 2.) { c = e * .55; e *= .12; rough = 1.; }
            else {
              c = vec3(.13, .15, .155) * vGlass.rgb; metal = 1.; rough = .04; e *= mix(vec3(1.), vGlass.rgb, .8);
              if (kind == 1.) e *= .55;
              // Glare on the upper panes gives way to the light in each room after dark.
              if (kind >= 6.) {
                vec3 trees = reflectedRow(reflect(d, wN), T, -r.z, seed);
                float sky = smoothstep(-.21, .42, d.y);
                float through = kind == 7. ? .135 : .095;
                float glare = mix(.33,.55,sky) * (.89 + .22 * seed);
                vec3 reflection = vGlass.rgb * glare * trees;
                // The tall silver glazing over the East Mall entrance catches more sky
                // than the tinted wings. A little light from the lobby shows at eye level.
                if (mode == 10.) {
                  reflection *= vec3(1.24,1.39,1.46);
                  rough = .065;
                }
                c = mix(reflection, c, uLampsOn);
                e *= mix(through * (1. - .68 * sky), .6, uLampsOn);
                if (kind == 6.) {
                  float slab = smoothstep(.0,.16,fract((vWP.y - 85.9) / 3.96));
                  e *= .16 + .84 * slab;
                  if (mode == 9.) {
                    vec2 pane = vec2(m.x + vAccent.x, vWP.y - vAccent.y);
                    e = e * (1. - .52 * uLampsOn) + lobbyLight(pane, r, px);
                  }
                }
              }
              if (kind == 7.) {
                vec2 lead = vec2(.19, .24);
                vec2 line = abs(mod(g + hw + .5 * lead, lead) - .5 * lead);
                float wire = 1. - smoothstep(.008 - px, .008 + px, min(line.x, line.y));
                frame = max(frame, wire * (1. - smoothstep(.035, .14, px)));
              }
              // Glass walls hide each floor slab behind a darker, solid pane.
              if (kind == 1. && g.y < -hw.y * .56) { e = vGlass.rgb * vec3(.035, .042, .045); c *= .8; rough = .12; }
              // No two panes hang perfectly flat, which is what makes real glass shimmer.
              vec2 pane = vec2(floor((g.x + hw.x) / cw), cell.y) + cell * 7.;
              n = normalize(wN + T * (hash1(pane) - .5) * .022 + up3 * (hash1(pane + 9.) - .5) * .022);
              e *= .62 * (1. - pow(1. + r.z, 4.));
              // Shade from the head of the opening.
              e *= mix(.55, 1., smoothstep(0., .5, hw.y - g.y));
            }
            vec3 fc = vec3(vGlass.a);
            c = mix(c, fc, frame); e *= 1. - frame; metal *= 1. - frame; rough = mix(rough, .45, frame);
          }
          base = mix(wall, c, mask); gE = e * mask; gR = mix(gR, rough, mask); gM = metal * mask;
          gN = normalize(mix(gN, n, mask));
        }
        // Small panes already framed by the timber door. They have no room grid.
        if (mode == 8.) {
          vec3 d = normalize(vWP - cameraPosition);
          base = vGlass.rgb * mix(vec3(.74), reflectedRow(reflect(d, wN), T, -dot(d,wN), .5), .44);
          gN = wN; gM = 1.; gR = .08;
          gE = vec3(.08,.045,.019) * uLampsOn;
        }
        // IKB as a drawing: plain paper, with its edges, floors and windows in line.
        if (vDraft > 0.) {
          float side = abs(min(min(m.x, L - m.x), H - m.y)), level = abs(fract(m.y / fh + .5) - .5) * fh, opening = abs(max(q.x, q.y));
          float ink = 1. - smoothstep(.06, .06 + 1.5 * px, side);
          // Thin lines close together would turn to grey from far off, so they fade first.
          float near = clamp(min(hw.x, hw.y) / (px * 6.), 0., 1.);
          ink = max(ink, .55 * near * (1. - smoothstep(.03, .03 + 1.5 * px, level)));
          if (ok) ink = max(ink, .75 * near * (1. - smoothstep(.03, .03 + 1.5 * px, opening)));
          base = mix(base, mix(mix(PAPER, PANE, .45 * mask), INK, ink), vDraft);
          gN = normalize(mix(gN, wN, vDraft)); gR = mix(gR, .9, vDraft); gM *= 1. - vDraft; gE *= 1. - vDraft;
        }
        diffuseColor.rgb = base;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gR, .04, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;')
      .replace(
        '#include <normal_fragment_maps>',
        'normal = normalize((viewMatrix * vec4(gN * (gl_FrontFacing ? 1. : -1.), 0.)).xyz);',
      )
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gE;')
  }
  return material
}

/* ---------- What each building is made of ---------- */
// Best guesses from its age, use and structure. Named ones are set by hand.
const WALL = { board: 0, concrete: 1, brick: 2, darkBrick: 3, stone: 4, panel: 5, cedar: 6, granite: 7 }
const look = (layer, tint, win, kind = 0, bay = 3.2) => ({ layer, tint, win, kind, bay })
//                                    width height sill recess
const PUNCHED = [0.5, 0.5, 0.28, 0.22],
  TALL = [0.46, 0.66, 0.2, 0.3],
  STRIP = [0.985, 0.44, 0.36, 0.28],
  FINS = [0.62, 0.8, 0.12, 0.55],
  GLASS = [0.985, 0.95, 0.025, 0.07],
  DECK = [0.94, 0.52, 0.34, 0.3],
  NONE = [0, 0, 0, 0]
const warm = [1.32, 1.27, 1.18],
  pale = [1.5, 1.48, 1.42],
  grey = [1.12, 1.13, 1.14]
// Set by eye from Wikimedia Commons photos of each building.
const granite = [1.62, 1.58, 1.5],
  GRID = [0.66, 0.62, 0.22, 0.5]
const NAMED = [
  [/Clock Tower/, { ...look(WALL.board, [0.86, 0.83, 0.78], NONE), roof: [0.3, 0.3, 0.3] }],
  [
    /Irving K\. Barber/,
    {
      ...look(WALL.panel, [1.3, 1.29, 1.26], GLASS, 1, 3),
      glass: [0.72, 0.95, 1.1],
      frame: 0.3,
      storey: 3.9,
      core: {
        x: -14,
        z: -222,
        r: 29,
        look: {
          ...look(WALL.stone, granite, TALL, 0, 3.5),
          glass: [0.8, 0.85, 0.9],
          frame: 0.13,
          pitched: [0.3, 0.32, 0.34],
          storey: 4.4,
        },
      },
    },
  ],
  [
    /Koerner Library/,
    { ...look(WALL.panel, [0.62, 0.67, 0.68], GLASS, 1, 3), glass: [0.5, 1.5, 1.3], frame: 0.2, storey: 4 },
  ],
  [
    /AMS Student Nest/,
    {
      ...look(WALL.panel, [0.33, 0.315, 0.325], [0.3, 0.74, 0.13, 0.14], 5, 2.1),
      glass: [0.9, 1.05, 1.1],
      frame: 0.62,
      storey: 4.4,
      roof: [0.75, 0.76, 0.78],
      sloped: {
        ...look(WALL.panel, [0.5, 0.5, 0.5], GLASS, 1, 2.6),
        glass: [0.8, 0.95, 1.05],
        frame: 0.14,
        trim: [0.36, 0.2, 0.09],
      },
    },
  ],
  [
    /UBC Life Building/,
    { ...look(WALL.board, [1.12, 1, 0.84], [0.96, 0.56, 0.2, 0.7], 0, 4), frame: 0.1, storey: 4.4 },
  ],
  [
    /Kenny Building/,
    {
      ...look(WALL.concrete, [1.08, 1.02, 0.92], STRIP, 0, 3.6),
      frame: 0.1,
      accent: [0.2, 0.085, 0.05, 4.16],
      storey: 3.9,
    },
  ],
  [/Klinck/, { ...look(WALL.concrete, [1.2, 1.12, 0.98], [0.88, 0.62, 0.24, 0.3], 0, 3.3), frame: 0.42, storey: 4.3 }],
  [
    /Geography Building|^Mathematics|Horticulture Building/,
    {
      ...look(WALL.panel, [0.92, 0.93, 0.95], [0.46, 0.54, 0.26, 0.16], 0, 3.9),
      frame: 0.8,
      storey: 4.1,
      roof: [0.6, 0.6, 0.6],
    },
  ],
  [
    /Biological Sciences/,
    { ...look(WALL.concrete, [1.2, 1.17, 1.1], [0.97, 0.42, 0.32, 0.3], 0, 3.8), frame: 0.12, storey: 3.9 },
  ],
  [
    /^CIRS/,
    {
      ...look(WALL.panel, [1.42, 1.41, 1.38], [0.95, 0.5, 0.28, 0.14], 0, 3.2),
      frame: 0.7,
      accent: [0.42, 0.13, 0.06, 3],
    },
  ],
  [
    /Beaty Biodiversity/,
    {
      ...look(WALL.panel, [0.6, 0.61, 0.63], [0.97, 0.4, 0.34, 0.16], 3, 3.2),
      frame: 0.5,
      accent: [0.17, 0.175, 0.185, 3],
    },
  ],
  [/^AERL/, { ...look(WALL.concrete, [1.28, 1.25, 1.18], [0.97, 0.4, 0.36, 0.24], 0, 3.6), frame: 0.3 }],
  [
    /Brimacombe/,
    {
      ...look(WALL.concrete, [0.98, 0.92, 0.8], [0.8, 0.88, 0.06, 0.32], 1, 5.4),
      glass: [0.72, 1.3, 1.2],
      frame: 0.75,
      storey: 4.2,
    },
  ],
  [
    /Alumni Centre/,
    { ...look(WALL.panel, [0.5, 0.52, 0.55], GLASS, 1, 2.6), glass: [0.55, 0.78, 1.05], frame: 0.1, storey: 4.6 },
  ],
  [
    /Marine Drive Residence/,
    {
      ...look(WALL.panel, [0.74, 0.78, 0.82], [0.7, 0.62, 0.2, 0.16], 0, 3.2),
      glass: [0.85, 0.98, 1.02],
      frame: 0.7,
      accent: [0.34, 0.15, 0.06, 2.36],
    },
  ],
  [
    /Place Vanier/,
    { ...look(WALL.brick, [1.12, 1.4, 1.16], [0.36, 0.42, 0.32, 0.14], 0, 3), frame: 0.8, trim: [0.5, 0.48, 0.42] },
  ],
  [
    /Orchard Commons/,
    {
      ...look(WALL.panel, [1.38, 1.38, 1.38], [0.34, 0.86, 0.07, 0.1], 5, 1.7),
      glass: [0.8, 0.9, 0.95],
      frame: 0.3,
      accent: [0.32, 0.32, 0.325, 4.35],
    },
  ],
  [
    /Ponderosa Commons/,
    {
      ...look(WALL.panel, [1.42, 1.42, 1.42], [0.32, 0.84, 0.08, 0.1], 5, 1.9),
      glass: [0.75, 0.9, 1],
      frame: 0.25,
      accent: [0.24, 0.25, 0.26, 4.3],
    },
  ],
  [
    /Exchange Residence/,
    {
      ...look(WALL.panel, [1.35, 1.35, 1.33], [0.42, 0.66, 0.17, 0.12], 5, 2.4),
      frame: 0.4,
      accent: [0.11, 0.112, 0.118, 4.38],
    },
  ],
  [
    /Ponderosa Annex|University Transition/,
    {
      ...look(WALL.cedar, [0.8, 1.08, 1.6], [0.3, 0.52, 0.3, 0.1], 0, 3.4),
      frame: 0.3,
      accent: [0.5, 0.35, 0.13, 1],
      pitched: [0.3, 0.29, 0.27],
    },
  ],
  [/Frank Forward/, { ...look(WALL.brick, [0.95, 0.92, 0.84], [0.42, 0.7, 0.18, 0.45], 0, 2.3), frame: 0.15 }],
  [/Hennings/, { ...look(WALL.panel, [1.38, 1.35, 1.3], [0.8, 0.5, 0.3, 0.18], 0, 3.8), frame: 0.55, storey: 3.9 }],
  [
    /Leon and Thea Koerner/,
    {
      ...look(WALL.concrete, [1.2, 1.18, 1.1], [0.9, 0.42, 0.4, 0.2], 0, 4.2),
      frame: 0.65,
      accent: [0.13, 0.19, 0.165, 1],
    },
  ],
  [
    /Henry Angus/,
    { ...look(WALL.panel, [0.66, 0.68, 0.7], GLASS, 1, 3), glass: [0.62, 1, 1.05], frame: 0.3, storey: 3.8 },
  ],
  [
    /David Lam/,
    { ...look(WALL.darkBrick, [0.92, 0.86, 0.92], [0.62, 0.46, 0.32, 0.24], 0, 4), frame: 0.12, storey: 3.9 },
  ],
  [
    /UBC Bookstore/,
    { ...look(WALL.panel, [1.35, 1.36, 1.38], GLASS, 1, 2.4), glass: [0.95, 1, 0.98], frame: 0.5, storey: 5 },
  ],
  [
    /Student Recreation Centre/,
    {
      ...look(WALL.concrete, [1.15, 1.14, 1.1], [0.92, 0.2, 0.72, 0.14], 0, 5),
      frame: 0.3,
      storey: 6,
      pitched: [0.95, 0.97, 1],
      accent: [0.21, 0.085, 0.06, 2.2],
    },
  ],
  [
    /St\. John's College/,
    {
      ...look(WALL.brick, [1.12, 0.9, 0.76], [0.55, 0.5, 0.28, 0.16], 0, 3.4),
      frame: 0.12,
      pitched: [0.2, 0.21, 0.19],
    },
  ],
  [
    /Iona Building/,
    {
      ...look(WALL.stone, [1.32, 1.4, 1.38], [0.42, 0.62, 0.22, 0.3], 0, 3.4),
      frame: 0.5,
      storey: 3.9,
      pitched: [0.3, 0.32, 0.34],
    },
  ],
  [
    /University Hill Secondary/,
    { ...look(WALL.panel, [1.4, 1.41, 1.42], [0.92, 0.5, 0.26, 0.12], 3, 3.2), glass: [0.75, 0.95, 1.1], frame: 0.3 },
  ],
  [
    /Coal and Mineral/,
    { ...look(WALL.panel, [0.33, 0.37, 0.43], [0.72, 0.26, 0.44, 0.12], 0, 5), frame: 0.8, storey: 4.2 },
  ],
  [
    /International House|Campus & Community Planning/,
    { ...look(WALL.panel, [1.5, 1.5, 1.46], [0.6, 0.44, 0.32, 0.1], 0, 3.2), frame: 0.35, pitched: [0.36, 0.38, 0.37] },
  ],
  [
    /Sing Tao/,
    {
      ...look(WALL.panel, [1.5, 1.5, 1.48], [0.44, 0.5, 0.28, 0.16], 0, 4),
      frame: 0.75,
      accent: [0.03, 0.025, 0.06, 2.2],
    },
  ],
  [
    /Chemistry Physics/,
    { ...look(WALL.panel, [1.12, 1.13, 1.15], [0.97, 0.42, 0.5, 0.55], 0, 3.4), frame: 0.35, storey: 4.2 },
  ],
  [/Buchanan Tower/, { ...look(WALL.concrete, [1.22, 1.21, 1.18], GRID, 0, 3.1), frame: 0.08 }],
  [/^Buchanan Building/, { ...look(WALL.panel, [1.22, 1.22, 1.2], [0.94, 0.62, 0.3, 0.1], 0, 3), frame: 0.55 }],
  [
    /Museum of Anthropology/,
    {
      ...look(WALL.board, [1.4, 1.33, 1.2], [0.84, 0.88, 0.02, 0.9], 1, 6.5),
      glass: [0.75, 1.02, 1.02],
      frame: 0.14,
      storey: 6,
      // The two Haida houses behind the museum are weathered planks, with no windows.
      core: {
        x: -592,
        z: -387,
        r: 14,
        look: { ...look(WALL.board, [0.74, 0.62, 0.52], NONE), roof: [0.5, 0.48, 0.45] },
      },
    },
  ],
  [/^Chemistry Building/, { ...look(WALL.stone, granite, [0.6, 0.62, 0.2, 0.26], 0, 4.4), frame: 0.1, storey: 4.2 }],
  [
    /War Memorial/,
    {
      ...look(WALL.panel, [1.5, 1.5, 1.5], [0.97, 0.8, 0.14, 0.12], 0, 5.2),
      frame: 0.6,
      storey: 6.2,
      roof: [0.5, 0.5, 0.5],
    },
  ],
  [/Old Auditorium|Old Administration/, look(WALL.panel, [1.05, 1.02, 0.94], TALL, 0, 4)],
  [
    /Chan Centre/,
    {
      ...look(WALL.panel, [0.5, 0.5, 0.5], GLASS, 1, 3),
      pitched: [0.5, 0.5, 0.5],
      roof: [0.8, 0.8, 0.8],
      core: { x: -185, z: -467, r: 24, look: look(WALL.panel, [0.5, 0.49, 0.47], NONE) },
    },
  ],
  [
    /Brock Commons (North|South)/,
    { ...look(WALL.panel, [1.35, 1.35, 1.33], [0.6, 0.7, 0.16, 0.12], 3, 3.4), frame: 0.1 },
  ],
  [
    /Tallwood/,
    { ...look(WALL.cedar, [0.98, 1.08, 1.2], [0.34, 0.9, 0.05, 0.1], 0, 3.2), glass: [0.8, 0.95, 1.1], frame: 0.07 },
  ],
  [
    /Walter H\. Gage Residence - (East|North|South)/,
    { ...look(WALL.concrete, [0.98, 0.95, 0.88], [0.56, 0.5, 0.26, 0.3], 0, 3.1), frame: 0.6 },
  ],
  [/Forest Sciences/, { ...look(WALL.concrete, [1.12, 1, 0.85], [0.72, 0.5, 0.28, 0.24], 0, 4.4), frame: 0.5 }],
  [/Pharmaceutical/, { ...look(WALL.panel, [0.75, 0.78, 0.8], GLASS, 1, 2.6), glass: [0.72, 0.82, 0.88], frame: 0.08 }],
  [
    /Allard Hall/,
    { ...look(WALL.panel, [1.55, 1.55, 1.53], [0.9, 0.66, 0.2, 0.12], 3, 3.2), glass: [0.68, 0.98, 1.18], frame: 0.3 },
  ],
  // Set by eye from the architects' and UBC's photos.
  [
    /Gordon B\. Shrum/,
    {
      ...look(WALL.panel, [1.52, 1.52, 1.5], [0.56, 0.84, 0.08, 0.5], 3, 1.6),
      glass: [0.72, 0.86, 0.96],
      frame: 0.2,
      storey: 4.4,
      roof: [0.62, 0.63, 0.65],
    },
  ],
  [
    /Life Sciences Centre/,
    {
      ...look(WALL.brick, [1.42, 1.9, 1.75], [0.44, 0.46, 0.3, 0.2], 0, 3.2),
      glass: [0.6, 0.75, 0.85],
      frame: 0.2,
      storey: 4.6,
    },
  ],
  [
    /Fred Kaiser/,
    {
      ...look(WALL.panel, [0.92, 0.97, 1.02], GLASS, 1, 2.6),
      glass: [0.85, 1.05, 1.15],
      frame: 0.55,
      storey: 4.1,
      accent: [0.36, 0.06, 0.045, 2.08],
    },
  ],
  [
    /Computing Information and Cognitive/,
    { ...look(WALL.panel, [1.3, 1.32, 1.34], STRIP, 0, 3.4), glass: [0.5, 0.85, 1.3], frame: 0.3, storey: 4 },
  ],
  [
    /Neville Scarfe/,
    { ...look(WALL.panel, [1.32, 1.36, 1.4], STRIP, 0, 3.4), glass: [0.75, 0.95, 1.1], frame: 0.55, storey: 3.9 },
  ],
  [
    /HR MacMillan/,
    { ...look(WALL.brick, [0.86, 1.12, 1.02], [0.34, 0.78, 0.12, 0.45], 0, 2.2), frame: 0.12, storey: 4 },
  ],
  [
    /Chemical and Biological Engineering/,
    { ...look(WALL.panel, [1.18, 1.18, 1.16], [0.92, 0.5, 0.3, 0.16], 0, 3.4), glass: [0.7, 0.9, 1], frame: 0.4 },
  ],
  [
    /David Strangway/,
    {
      ...look(WALL.concrete, [1.45, 1.45, 1.43], [0.86, 0.74, 0.14, 0.2], 3, 3.6),
      glass: [0.6, 0.9, 1.15],
      frame: 0.4,
    },
  ],
  [
    /Mowafaghian/,
    {
      ...look(WALL.panel, [1.4, 1.42, 1.44], [0.9, 0.84, 0.08, 0.06], 5, 1.9),
      glass: [0.5, 0.8, 1.2],
      frame: 0.4,
      storey: 4.2,
      accent: [0.05, 0.075, 0.12, 4.4],
    },
  ],
  [
    /Gateway Health/,
    {
      ...look(WALL.panel, [1.5, 1.5, 1.48], [0.6, 0.86, 0.07, 0.4], 3, 1.8),
      glass: [0.75, 0.9, 0.98],
      frame: 0.3,
      storey: 4.3,
    },
  ],
  [
    /Recreation Centre North/,
    { ...look(WALL.panel, [0.27, 0.275, 0.29], [0.9, 0.6, 0.2, 0.14], 3, 3), glass: [0.7, 0.85, 0.95], frame: 0.1 },
  ],
  [
    /Koerner Pavilion/,
    { ...look(WALL.concrete, [1.62, 1.44, 1.12], [0.985, 0.38, 0.38, 0.4], 0, 3.6), frame: 0.12, storey: 4 },
  ],
  [/Earth and Ocean Sciences/, { ...look(WALL.panel, [1.4, 1.4, 1.37], STRIP, 0, 3.4), frame: 0.35, storey: 4 }],
  [
    /Doug Mitchell/,
    {
      ...look(WALL.panel, [0.82, 0.84, 0.87], [0.94, 0.8, 0.08, 0.2], 3, 4.5),
      glass: [0.75, 0.92, 1],
      frame: 0.4,
      storey: 5.5,
    },
  ],
  [
    /Totem Park Residence - (Haida|Dene|Kwakiutl)/,
    { ...look(WALL.brick, [1.4, 1.5, 1.2], [0.62, 0.5, 0.27, 0.2], 0, 3.2), frame: 0.6 },
  ],
  [
    /Totem Park Residence - (həm̓ləsəm̓|q̓ələχən)/,
    { ...look(WALL.brick, [1.4, 2.05, 1.95], [0.56, 0.6, 0.2, 0.18], 0, 3.2), glass: [0.72, 0.9, 1], frame: 0.3 },
  ],
  // The rest are kept simple: only the wall, its colour and the kind of window, by eye from photos.
  [/Hector J\. MacLeod/, look(WALL.concrete, [1.62, 1.61, 1.58], [0.72, 0.5, 0.28, 0.4], 0, 2.8)],
  [/Hebb Building/, look(WALL.concrete, [1.5, 1.5, 1.48], [0.62, 0.8, 0.1, 0.3], 0, 3)],
  [/Woodward Library/, look(WALL.concrete, [1.3, 1.29, 1.25], FINS, 0, 2.2)],
  [/Woodward Instructional/, look(WALL.concrete, [1.2, 1.19, 1.15], STRIP)],
  [/Frederic Lasserre/, look(WALL.panel, [1.45, 1.44, 1.4], [0.5, 0.86, 0.08, 0.3], 0, 2.6)],
  [/Music Building/, look(WALL.panel, [1.45, 1.44, 1.4], FINS, 0, 1.8)],
  [/^Brock Hall$/, look(WALL.panel, [1.3, 1.18, 1.05], [0.7, 0.5, 0.26, 0.2], 0, 3.4)],
  [/Wesbrook Building/, look(WALL.panel, [1.32, 1.33, 1.34], STRIP)],
  [/Michael Smith/, { ...look(WALL.panel, [1.25, 1.2, 1.1], GLASS, 1, 2.6), glass: [0.75, 1.02, 0.95], frame: 0.4 }],
  [/Asian Centre/, look(WALL.panel, [1.35, 1.33, 1.28], [0.8, 0.6, 0.15, 0.5], 0, 3.6)],
  [/Friedman Building/, look(WALL.darkBrick, [1.15, 1.1, 1.05], STRIP, 0, 3)],
  [/Purdy Pavilion|Detwiller Pavilion/, look(WALL.concrete, [1.15, 1.13, 1.08], PUNCHED, 0, 3.4)],
  [/UBC Aquatic Centre/, { ...look(WALL.panel, [1.42, 1.43, 1.44], GLASS, 1, 3), glass: [0.8, 1, 1.02], frame: 0.4 }],
  [/Thea Koerner House/, look(WALL.cedar, [0.75, 0.68, 0.62], [0.6, 0.82, 0.1, 0.4], 0, 1.8)],
  [/Thunderbird Residence/, look(WALL.brick, [1.45, 1.6, 1.3], [0.6, 0.52, 0.26, 0.2], 0, 3.2)],
  [/Fairview Crescent/, look(WALL.brick, [1, 0.97, 0.94], [0.56, 0.56, 0.22, 0.2], 0, 3.2)],
  [/Saltwater/, look(WALL.panel, [1.42, 1.42, 1.42], [0.45, 0.62, 0.2, 0.2], 0, 3)],
  [
    /Earth Sciences|Bioenergy|Brock Commons|Ponderosa|CIRS|Interactive Research/,
    look(WALL.cedar, [0.72, 0.74, 0.76], GLASS, 3, 3.3),
  ],
]
const hashOf = s => {
  let h = 2166136261
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return ((h >>> 0) % 9973) / 9973
}

// Is this one's look set from photos of it, and not guessed from its age and use?
export const matchedByEye = building => NAMED.some(([re]) => re.test(building.name))

// Some buildings are really two: IKB is a 1925 granite library between glass wings.
export function styleFor(building, x = 0, z = 0, sloped = false) {
  const seed = hashOf(building.id),
    pick = list => list[Math.floor(hashOf(building.id + 'x') * list.length)]
  const named = NAMED.find(([re]) => re.test(building.name))
  const year = building.year ?? 1985
  let chosen
  if (named) {
    chosen = named[1]
    if (chosen.core && Math.hypot(x - chosen.core.x, z - chosen.core.z) < chosen.core.r)
      chosen = { ...chosen, ...chosen.core.look }
    if (sloped && chosen.sloped) chosen = { ...chosen, ...chosen.sloped, accent: null }
  } else if (building.near && building.home)
    // The houses beside campus: painted siding, stucco and a little brick.
    chosen = look(
      pick([WALL.panel, WALL.panel, WALL.panel, WALL.brick]),
      pick([
        [1.05, 1.03, 0.98],
        [0.95, 0.88, 0.76],
        [0.72, 0.77, 0.8],
        [0.7, 0.74, 0.66],
        [0.82, 0.74, 0.64],
      ]),
      [0.42, 0.46, 0.27, 0.18],
      0,
      3.8,
    )
  else if (building.use === 'Parking') chosen = look(WALL.concrete, warm, DECK, 2, 5.5)
  else if (building.use === 'Operations' || building.area < 250)
    chosen = look(
      pick([WALL.panel, WALL.cedar, WALL.concrete]),
      pick([grey, warm, [0.8, 0.84, 0.86]]),
      [0.3, 0.32, 0.42, 0.14],
      0,
      4,
    )
  else if (building.use === 'Housing' || (building.use === 'StudentHousing' && building.built === 'Wood'))
    chosen = look(
      pick([WALL.brick, WALL.panel, WALL.cedar, WALL.darkBrick, WALL.panel]),
      pick([
        [1, 1, 1],
        [1.05, 1, 0.92],
        [0.86, 0.88, 0.9],
      ]),
      [0.56, 0.56, 0.2, 0.16],
      0,
      3.6,
    )
  else if (building.use === 'StudentHousing')
    chosen = look(
      pick([WALL.concrete, WALL.panel, WALL.brick]),
      pick([warm, grey, [1, 0.98, 0.95]]),
      [0.62, 0.52, 0.26, 0.24],
      0,
      3.3,
    )
  else if (year <= 1930) chosen = look(pick([WALL.stone, WALL.panel]), [1.5, 1.46, 1.4], TALL, 0, 3.4)
  else if (year <= 1977)
    chosen = pick([
      look(WALL.concrete, pale, STRIP),
      look(WALL.board, pale, FINS, 0, 2.8),
      look(WALL.brick, [0.95, 0.93, 0.9], STRIP),
      look(WALL.concrete, warm, PUNCHED),
    ])
  else if (year <= 1999)
    chosen = pick([
      look(WALL.brick, [1, 0.97, 0.94], PUNCHED),
      look(WALL.darkBrick, [1.25, 1.18, 1.1], [0.7, 0.52, 0.28, 0.2]),
      look(WALL.concrete, warm, STRIP, 3),
      look(WALL.brick, [0.9, 0.84, 0.78], STRIP, 3),
    ])
  else
    chosen = pick([
      look(WALL.panel, grey, GLASS, 1, 3),
      look(WALL.brick, [0.95, 0.92, 0.9], [0.7, 0.62, 0.2, 0.2], 3),
      look(WALL.concrete, pale, GLASS, 1, 3.6),
      look(WALL.panel, [0.62, 0.65, 0.68], [0.72, 0.7, 0.15, 0.14], 3),
      look(WALL.darkBrick, [1.1, 1.05, 1], [0.6, 0.7, 0.15, 0.22], 3),
    ])
  const floors = Math.max(1, Math.min(building.floors, Math.round(building.height / 2.7)))
  // A roof with a peak makes a house taller than its floors. Homes don't have the high floors of a lab or a gym.
  const floor = Math.min(
    building.home ? 4 : 5.2,
    Math.max(2.7, (building.height - (building.height > 5 ? 0.8 : 0.3)) / floors),
  )
  const roof =
    building.use === 'Housing'
      ? [0.42, 0.42, 0.42]
      : pick([
          [1.5, 1.48, 1.42],
          [1.9, 1.9, 1.88],
          [1.1, 1.1, 1.08],
          [1.3, 1.26, 1.15],
        ])
  const glass =
      chosen.glass ??
      (year > 2000
        ? pick([
            [0.9, 1.05, 1.12],
            [1, 1, 1],
            [0.85, 1.1, 1.05],
          ])
        : [1, 0.97, 0.9]),
    frame = chosen.frame ?? (chosen.kind === 1 ? 0.18 : hashOf(building.id + 'f') > 0.5 ? 0.55 : 0.1)
  return {
    trim: chosen.layer === 2 || chosen.layer === 3 ? [0.3, 0.29, 0.28] : [0.52, 0.53, 0.54],
    roof,
    pitched: pick([
      [0.27, 0.27, 0.28],
      [0.33, 0.29, 0.26],
      [0.36, 0.37, 0.38],
    ]),
    ...chosen,
    accent: chosen.accent ?? [0, 0, 0, 0],
    glass: [...glass, frame],
    size: SIZE[chosen.layer],
    seed,
    floor: chosen.storey ?? floor,
  }
}
