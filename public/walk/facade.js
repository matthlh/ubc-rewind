// Building walls. One material draws every wall on campus.
// Windows are not drawn on: the shader follows your line of sight into each opening, so they have
// real depth, side walls, blinds and rooms behind the glass, for the price of a flat wall.
import * as THREE from 'three'
import { farLight } from './sunlight.js'

const LAYERS = 7
// How many metres one copy of each wall photo covers.
const SIZE = [3.2, 3, 2.2, 1.5, 2.6, 3, 2.4]

async function pixels(url, size = 1024) {
  const image = new Image()
  image.src = url
  await image.decode()
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  // Array textures ignore flipY, so turn the picture over here.
  ctx.translate(0, size); ctx.scale(1, -1)
  ctx.drawImage(image, 0, 0, size, size)
  return ctx.getImageData(0, 0, size, size).data
}
export async function stack(names, kind, srgb, anisotropy) {
  const all = await Promise.all(names.map(n => pixels(`/textures/${n}_${kind}.webp`)))
  const data = new Uint8Array(all[0].length * names.length)
  all.forEach((d, i) => data.set(d, i * d.length))
  const t = new THREE.DataArrayTexture(data, 1024, 1024, names.length)
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy, needsUpdate: true })
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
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

export async function facadeMaterial(uniforms, anisotropy) {
  const names = [...Array(LAYERS).keys()].map(i => `wall${i}`)
  const [diff, nor, arm] = await Promise.all([stack(names, 'diff', true, anisotropy), stack(names, 'nor', false, anisotropy), stack(names, 'arm', false, 4)])
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, { tDiff: { value: diff }, tNor: { value: nor }, tArm: { value: arm } })
    farLight(shader, uniforms, 'vWP', 'normalize(vWN)')
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aM; attribute vec4 aWall; attribute vec4 aWin; attribute vec4 aLook; attribute vec3 aTint; attribute vec4 aGlass; attribute vec4 aAccent; attribute float aYear; attribute float aTop;
        uniform float uYear;
        varying vec2 vM; varying vec4 vWall; varying vec4 vWin; varying vec4 vLook; varying vec3 vTint; varying vec4 vGlass; varying vec4 vAccent; varying vec3 vWP; varying vec3 vWN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${SINK_V}
        vM=aM; vWall=aWall; vWin=aWin; vLook=aLook; vTint=aTint; vGlass=aGlass; vAccent=aAccent; vWP=transformed; vWN=normal;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2DArray tDiff; uniform highp sampler2DArray tNor; uniform highp sampler2DArray tArm;
        varying vec2 vM; varying vec4 vWall; varying vec4 vWin; varying vec4 vLook; varying vec3 vTint; varying vec4 vGlass; varying vec4 vAccent; varying vec3 vWP; varying vec3 vWN;
        ${NOISE}`)
      .replace('#include <map_fragment>', `
        vec3 wN = normalize(vWN), up3 = vec3(0.,1.,0.), T = vec3(wN.z, 0., -wN.x);
        float layer = floor(vLook.x + .5);
        vec2 m = vM, tuv = m / vLook.y + vLook.w * 7.;
        vec3 wall = texture(tDiff, vec3(tuv, layer)).rgb;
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
        wall = mix(wall * vTint, vAccent.rgb * (.5 + dot(wall, vec3(.3, .6, .1))), min(other, 1.));
        vec3 nm = texture(tNor, vec3(tuv, layer)).xyz * 2. - 1.;
        vec3 arm = texture(tArm, vec3(tuv, layer)).rgb;
        // Weather: broad stains, rain streaks, and grime where the wall meets the ground.
        wall *= .82 + .3 * vnoise(m * .13 + vLook.w * 40.);
        wall *= .9 + .14 * vnoise(vec2(m.x * 1.7, m.y * .12) + vLook.w * 90.);
        wall *= mix(.62, 1., smoothstep(0., 1.1, m.y + .35 * vnoise(m * 1.3)));
        wall *= mix(.7, 1., arm.r);
        vec3 gN = normalize(T * nm.x + up3 * nm.y + wN * max(nm.z, .3)), gE = vec3(0.), base = wall;
        float gR = arm.g, gM = 0.;

        float bay = vWall.x, fh = vWall.y, H = vWall.z, L = vWall.w;
        float px = max(fwidth(m.x), fwidth(m.y));
        vec2 cell = vec2(floor(m.x / bay), floor(m.y / fh));
        vec2 hw = vec2(vWin.x * bay, vWin.y * fh) * .5;
        float cy = vWin.z * fh + hw.y;
        float kind = floor(vLook.z + .5);              // 0 punched, 1 curtain wall, 2 open deck, 3 shopfront below, 4 staggered, 5 staggered with shopfront
        if ((kind == 3. || kind == 5.) && cell.y < .5) { hw = vec2(bay * .465, fh * .43); cy = fh * .45; }
        bool ok = gl_FrontFacing && vWin.x > .01 && cell.y > -.5 && (cell.y + 1.) * fh < H - .2 && m.x > .05 && m.x < L - .05;
        vec2 p = vec2(m.x - (cell.x + .5) * bay, m.y - cell.y * fh - cy);
        if (kind == 4. || (kind == 5. && cell.y > .5)) p.x += (hash1(cell + vLook.w * 13.) - .5) * (bay - 2. * hw.x) * .92;
        vec2 q = abs(p) - hw;
        float mask = ok ? 1. - smoothstep(-px, px, max(q.x, q.y)) : 0.;
        if (ok) mask = mix(mask, vWin.x * vWin.y, smoothstep(.35, 1.2, px / min(hw.x, hw.y)));
        // A sill and lintel line so the opening sits in the wall.
        if (ok && kind != 1.) wall *= 1. - .25 * smoothstep(.12, 0., abs(max(q.x, q.y) - .04));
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
            float nv = max(1., floor(bay * vWin.x / 1.35 + .5));
            float cw = 2. * hw.x / nv;
            float fx = abs(mod(g.x + hw.x + .5 * cw, cw) - .5 * cw);
            float fy = min(hw.y - abs(g.y), abs(g.y - hw.y * (kind == 1. ? -.25 : .42)));
            float bar = kind == 1. ? .032 : .042;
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
            vec3 room = mix(vec3(.55, .5, .43), vec3(.42, .47, .5), seed);
            if (t == ty) room = r.y > 0. ? vec3(.62) + 2.2 * lit * step(abs(fract(hit.z * .42) - .5), .1) * step(abs(hit.x), bay * .3) : vec3(.23, .18, .14);
            else if (t == tz) room *= .75 + .4 * vnoise(vec2(hit.x * 1.6 + seed * 60., hit.y * 1.1));
            float day = exp(hit.z * .55);
            e = room * (.1 + .4 * day + .26 * lit);
            float drop = seed > .52 && kind == 0. ? (seed - .52) * 1.7 : 0.;      // blinds, some half down
            if (g.y > hw.y - 2. * hw.y * drop && drop > .06)
              e = vec3(.46, .45, .41) * (.72 + .28 * smoothstep(.2, .5, abs(fract(g.y * 16.) - .5)) * step(px, .03));
            if (kind == 2.) { c = e * .55; e *= .12; rough = 1.; }
            else {
              c = vec3(.13, .15, .155) * vGlass.rgb; metal = 1.; rough = .04; e *= mix(vec3(1.), vGlass.rgb, .8);
              if (kind == 1.) e *= .55;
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
        diffuseColor.rgb = base;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gR, .04, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN * (gl_FrontFacing ? 1. : -1.), 0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gE;')
  }
  return material
}

/* ---------- What each building is made of ---------- */
// Best guesses from its age, use and structure. Named ones are set by hand.
const W = { board: 0, concrete: 1, brick: 2, darkBrick: 3, stone: 4, panel: 5, cedar: 6 }
const look = (layer, tint, win, kind = 0, bay = 3.2) => ({ layer, tint, win, kind, bay })
//                                    width height sill recess
const PUNCHED = [.5, .5, .28, .22], TALL = [.46, .66, .2, .3], STRIP = [.985, .44, .36, .28], FINS = [.62, .8, .12, .55], GLASS = [.985, .95, .025, .07], DECK = [.94, .52, .34, .3], NONE = [0, 0, 0, 0]
const warm = [1.32, 1.27, 1.18], pale = [1.5, 1.48, 1.42], grey = [1.12, 1.13, 1.14]
// Set by eye from Wikimedia Commons photos of each building.
const granite = [1.62, 1.58, 1.5], GRID = [.66, .62, .22, .5]
const NAMED = [
  [/Clock Tower/, { ...look(W.board, [.86, .83, .78], NONE), roof: [.3, .3, .3] }],
  [/Irving K\. Barber/, { ...look(W.panel, [1.3, 1.29, 1.26], GLASS, 1, 3), glass: [.72, .95, 1.1], frame: .3, storey: 3.9,
    core: { x: -14, z: -222, r: 29, look: { ...look(W.stone, granite, TALL, 0, 3.5), glass: [.8, .85, .9], frame: .13, pitched: [.3, .32, .34], storey: 4.4 } } }],
  [/Koerner Library/, { ...look(W.panel, [.62, .67, .68], GLASS, 1, 3), glass: [.5, 1.5, 1.3], frame: .2, storey: 4 }],
  [/AMS Student Nest/, { ...look(W.panel, [.33, .315, .325], [.3, .74, .13, .14], 5, 2.1), glass: [.9, 1.05, 1.1], frame: .62, storey: 4.4, roof: [.75, .76, .78], sloped: { ...look(W.panel, [.5, .5, .5], GLASS, 1, 2.6), glass: [.8, .95, 1.05], frame: .14, trim: [.36, .2, .09] } }],
  [/UBC Life Building/, { ...look(W.board, [1.12, 1, .84], [.96, .56, .2, .7], 0, 4), frame: .1, storey: 4.4 }],
  [/Kenny Building/, { ...look(W.concrete, [1.08, 1.02, .92], STRIP, 0, 3.6), frame: .1, accent: [.2, .085, .05, 4.16], storey: 3.9 }],
  [/Klinck/, { ...look(W.concrete, [1.2, 1.12, .98], [.88, .62, .24, .3], 0, 3.3), frame: .42, storey: 4.3 }],
  [/Geography Building|^Mathematics|Horticulture Building/, { ...look(W.panel, [.92, .93, .95], [.46, .54, .26, .16], 0, 3.9), frame: .8, storey: 4.1, roof: [.6, .6, .6] }],
  [/Biological Sciences/, { ...look(W.concrete, [1.2, 1.17, 1.1], [.97, .42, .32, .3], 0, 3.8), frame: .12, storey: 3.9 }],
  [/^CIRS/, { ...look(W.panel, [1.42, 1.41, 1.38], [.95, .5, .28, .14], 0, 3.2), frame: .7, accent: [.42, .13, .06, 3] }],
  [/Beaty Biodiversity/, { ...look(W.panel, [.6, .61, .63], [.97, .4, .34, .16], 3, 3.2), frame: .5, accent: [.17, .175, .185, 3] }],
  [/^AERL/, { ...look(W.concrete, [1.28, 1.25, 1.18], [.97, .4, .36, .24], 0, 3.6), frame: .3 }],
  [/Brimacombe/, { ...look(W.concrete, [.98, .92, .8], [.8, .88, .06, .32], 1, 5.4), glass: [.72, 1.3, 1.2], frame: .75, storey: 4.2 }],
  [/Alumni Centre/, { ...look(W.panel, [.5, .52, .55], GLASS, 1, 2.6), glass: [.55, .78, 1.05], frame: .1, storey: 4.6 }],
  [/Marine Drive Residence/, { ...look(W.panel, [.74, .78, .82], [.7, .62, .2, .16], 0, 3.2), glass: [.85, .98, 1.02], frame: .7, accent: [.34, .15, .06, 2.36] }],
  [/Place Vanier/, { ...look(W.brick, [1.12, 1.4, 1.16], [.36, .42, .32, .14], 0, 3), frame: .8, trim: [.5, .48, .42] }],
  [/Orchard Commons/, { ...look(W.panel, [1.38, 1.38, 1.38], [.34, .86, .07, .1], 5, 1.7), glass: [.8, .9, .95], frame: .3, accent: [.32, .32, .325, 4.35] }],
  [/Ponderosa Commons/, { ...look(W.panel, [1.42, 1.42, 1.42], [.32, .84, .08, .1], 5, 1.9), glass: [.75, .9, 1], frame: .25, accent: [.24, .25, .26, 4.3] }],
  [/Exchange Residence/, { ...look(W.panel, [1.35, 1.35, 1.33], [.42, .66, .17, .12], 5, 2.4), frame: .4, accent: [.11, .112, .118, 4.38] }],
  [/Ponderosa Annex|University Transition/, { ...look(W.cedar, [.8, 1.08, 1.6], [.3, .52, .3, .1], 0, 3.4), frame: .3, accent: [.5, .35, .13, 1], pitched: [.3, .29, .27] }],
  [/Frank Forward/, { ...look(W.brick, [.95, .92, .84], [.42, .7, .18, .45], 0, 2.3), frame: .15 }],
  [/Hennings/, { ...look(W.panel, [1.38, 1.35, 1.3], [.8, .5, .3, .18], 0, 3.8), frame: .55, storey: 3.9 }],
  [/Leon and Thea Koerner/, { ...look(W.concrete, [1.2, 1.18, 1.1], [.9, .42, .4, .2], 0, 4.2), frame: .65, accent: [.13, .19, .165, 1] }],
  [/Henry Angus/, { ...look(W.panel, [.66, .68, .7], GLASS, 1, 3), glass: [.62, 1, 1.05], frame: .3, storey: 3.8 }],
  [/David Lam/, { ...look(W.darkBrick, [.92, .86, .92], [.62, .46, .32, .24], 0, 4), frame: .12, storey: 3.9 }],
  [/UBC Bookstore/, { ...look(W.panel, [1.35, 1.36, 1.38], GLASS, 1, 2.4), glass: [.95, 1, .98], frame: .5, storey: 5 }],
  [/Student Recreation Centre/, { ...look(W.concrete, [1.15, 1.14, 1.1], [.92, .2, .72, .14], 0, 5), frame: .3, storey: 6, pitched: [.95, .97, 1], accent: [.21, .085, .06, 2.2] }],
  [/St\. John's College/, { ...look(W.brick, [1.12, .9, .76], [.55, .5, .28, .16], 0, 3.4), frame: .12, pitched: [.2, .21, .19] }],
  [/Iona Building/, { ...look(W.stone, [1.32, 1.4, 1.38], [.42, .62, .22, .3], 0, 3.4), frame: .5, storey: 3.9, pitched: [.3, .32, .34] }],
  [/University Hill Secondary/, { ...look(W.panel, [1.4, 1.41, 1.42], [.92, .5, .26, .12], 3, 3.2), glass: [.75, .95, 1.1], frame: .3 }],
  [/Coal and Mineral/, { ...look(W.panel, [.33, .37, .43], [.72, .26, .44, .12], 0, 5), frame: .8, storey: 4.2 }],
  [/International House|Campus & Community Planning/, { ...look(W.panel, [1.5, 1.5, 1.46], [.6, .44, .32, .1], 0, 3.2), frame: .35, pitched: [.36, .38, .37] }],
  [/Sing Tao/, { ...look(W.panel, [1.5, 1.5, 1.48], [.44, .5, .28, .16], 0, 4), frame: .75, accent: [.03, .025, .06, 2.2] }],
  [/Chemistry Physics/, { ...look(W.panel, [1.12, 1.13, 1.15], [.97, .42, .5, .55], 0, 3.4), frame: .35, storey: 4.2 }],
  [/Buchanan Tower/, { ...look(W.concrete, [1.22, 1.21, 1.18], GRID, 0, 3.1), frame: .08 }],
  [/^Buchanan Building/, { ...look(W.panel, [1.22, 1.22, 1.2], [.94, .62, .3, .1], 0, 3), frame: .55 }],
  [/Museum of Anthropology/, { ...look(W.board, [1.4, 1.33, 1.2], [.84, .88, .02, .9], 1, 6.5), glass: [.75, 1.02, 1.02], frame: .14, storey: 6 }],
  [/^Chemistry Building/, { ...look(W.stone, granite, [.6, .62, .2, .26], 0, 4.4), frame: .1, storey: 4.2 }],
  [/War Memorial/, { ...look(W.panel, [1.5, 1.5, 1.5], [.97, .8, .14, .12], 0, 5.2), frame: .6, storey: 6.2, roof: [.5, .5, .5] }],
  [/Old Auditorium|Old Administration/, look(W.panel, [1.05, 1.02, .94], TALL, 0, 4)],
  [/Chan Centre/, { ...look(W.panel, [.5, .5, .5], GLASS, 1, 3), pitched: [.5, .5, .5], roof: [.8, .8, .8], core: { x: -185, z: -467, r: 24, look: look(W.panel, [.5, .49, .47], NONE) } }],
  [/Brock Commons (North|South)/, { ...look(W.panel, [1.35, 1.35, 1.33], [.6, .7, .16, .12], 3, 3.4), frame: .1 }],
  [/Tallwood/, { ...look(W.cedar, [.98, 1.08, 1.2], [.34, .9, .05, .1], 0, 3.2), glass: [.8, .95, 1.1], frame: .07 }],
  [/Walter H\. Gage Residence - (East|North|South)/, { ...look(W.concrete, [.98, .95, .88], [.56, .5, .26, .3], 0, 3.1), frame: .6 }],
  [/Forest Sciences/, { ...look(W.concrete, [1.12, 1, .85], [.72, .5, .28, .24], 0, 4.4), frame: .5 }],
  [/Pharmaceutical/, { ...look(W.panel, [.75, .78, .8], GLASS, 1, 2.6), glass: [.72, .82, .88], frame: .08 }],
  [/Allard Hall/, { ...look(W.panel, [1.55, 1.55, 1.53], [.9, .66, .2, .12], 3, 3.2), glass: [.68, .98, 1.18], frame: .3 }],
  [/Earth Sciences|Bioenergy|Brock Commons|Ponderosa|CIRS|Interactive Research/, look(W.cedar, [.72, .74, .76], GLASS, 3, 3.3)],
]
const hashOf = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 9973) / 9973 }

// Some buildings are really two: IKB is a 1925 granite library between glass wings.
export function styleFor(p, x = 0, z = 0, sloped = false) {
  const seed = hashOf(p.id), pick = list => list[Math.floor(hashOf(p.id + 'x') * list.length)]
  const named = NAMED.find(([re]) => re.test(p.name))
  const year = p.year ?? 1985
  let s
  if (named) { s = named[1]; if (s.core && Math.hypot(x - s.core.x, z - s.core.z) < s.core.r) s = { ...s, ...s.core.look }; if (sloped && s.sloped) s = { ...s, ...s.sloped, accent: null } }
  else if (p.use === 'Parking') s = look(W.concrete, warm, DECK, 2, 5.5)
  else if (p.use === 'Operations' || p.area < 250) s = look(pick([W.panel, W.cedar, W.concrete]), pick([grey, warm, [.8, .84, .86]]), [.3, .32, .42, .14], 0, 4)
  else if (p.use === 'Housing' || (p.use === 'StudentHousing' && p.built === 'Wood')) s = look(pick([W.brick, W.panel, W.cedar, W.darkBrick, W.panel]), pick([[1, 1, 1], [1.05, 1, .92], [.86, .88, .9]]), [.56, .56, .2, .16], 0, 3.6)
  else if (p.use === 'StudentHousing') s = look(pick([W.concrete, W.panel, W.brick]), pick([warm, grey, [1, .98, .95]]), [.62, .52, .26, .24], 0, 3.3)
  else if (year <= 1930) s = look(pick([W.stone, W.panel]), [1.5, 1.46, 1.4], TALL, 0, 3.4)
  else if (year <= 1977) s = pick([look(W.concrete, pale, STRIP), look(W.board, pale, FINS, 0, 2.8), look(W.brick, [.95, .93, .9], STRIP), look(W.concrete, warm, PUNCHED)])
  else if (year <= 1999) s = pick([look(W.brick, [1, .97, .94], PUNCHED), look(W.darkBrick, [1.25, 1.18, 1.1], [.7, .52, .28, .2]), look(W.concrete, warm, STRIP, 3), look(W.brick, [.9, .84, .78], STRIP, 3)])
  else s = pick([look(W.panel, grey, GLASS, 1, 3), look(W.brick, [.95, .92, .9], [.7, .62, .2, .2], 3), look(W.concrete, pale, GLASS, 1, 3.6), look(W.panel, [.62, .65, .68], [.72, .7, .15, .14], 3), look(W.darkBrick, [1.1, 1.05, 1], [.6, .7, .15, .22], 3)])
  const floors = Math.max(1, Math.min(p.floors, Math.round(p.height / 2.7)))
  const floor = Math.min(5.2, Math.max(2.7, (p.height - (p.height > 5 ? .8 : .3)) / floors))
  const roof = p.use === 'Housing' ? [.42, .42, .42] : pick([[1.5, 1.48, 1.42], [1.9, 1.9, 1.88], [1.1, 1.1, 1.08], [1.3, 1.26, 1.15]])
  const glass = s.glass ?? (year > 2000 ? pick([[.9, 1.05, 1.12], [1, 1, 1], [.85, 1.1, 1.05]]) : [1, .97, .9]), frame = s.frame ?? (s.kind === 1 ? .18 : hashOf(p.id + 'f') > .5 ? .55 : .1)
  return { trim: s.layer === 2 || s.layer === 3 ? [.3, .29, .28] : [.52, .53, .54], roof, pitched: pick([[.27, .27, .28], [.33, .29, .26], [.36, .37, .38]]), ...s, accent: s.accent ?? [0, 0, 0, 0], glass: [...glass, frame], size: SIZE[s.layer], seed, floor: s.storey ?? floor }
}
