// A small picture of someone, head and shoulders, from the same numbers that make their body (limbs-shape.js). Plain SVG.
import { dressed } from './costumes.js'
import { style } from './limbs-shape.js'

const hex = c => `#${(Number(c) & 0xffffff).toString(16).padStart(6, '0')}`
// The same colour, darker (k below 1) or lighter.
const shade = (c, k) =>
  hex([16, 8, 0].reduce((all, at) => all | (Math.min(255, Math.round(((c >> at) & 255) * k)) << at), 0))
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}"${more}/>`
const oval = (x, y, a, b, fill) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${fill}"/>`
const both = f => f(-1) + f(1)

// The head is an oval around 20, 16 on a 40 by 40 grid. Each kind of hair has a part behind it and a part in front.
const FRINGE = 'M11.6 16.5C11 9 14 6.4 20 6.4S29 9 28.4 16.5C27.6 13.4 26.4 11.8 20 11.8S12.4 13.4 11.6 16.5Z',
  PARTED = 'M11.2 18.5C10 9.4 13.6 6 20 6S30 9.4 28.8 18.5C28.4 14.6 25.4 12.6 21 10.6 17 12.6 11.8 14.4 11.2 18.5Z'
const HAIR = {
  short: { front: c => path(FRINGE, c) },
  crop: {
    front: c =>
      path('M12.2 14.4C12 9 14.6 7.3 20 7.3S28 9 27.8 14.4C26.6 11.6 25 10.6 20 10.6S13.4 11.6 12.2 14.4Z', c),
  },
  bob: {
    back: c => path('M10.4 24.6C9 10 12 5.8 20 5.8S31 10 29.6 24.6C26 26 14 26 10.4 24.6Z', c),
    front: c => path(PARTED, c),
  },
  long: {
    back: c => path('M10.2 33C9 12 11.4 5.8 20 5.8S31 12 29.8 33C27 35 13 35 10.2 33Z', c),
    front: c => path(PARTED, c),
  },
  tail: {
    back: c => path('M25 8C33 8.4 33.6 17 31.6 28.4 30 25 28.6 22 27 17Z', c),
    front: c => path(FRINGE, c),
  },
  bun: { back: c => oval(20, 5.4, 4.4, 3.8, c), front: c => path(FRINGE, c) },
  curls: {
    back: c =>
      [[12, 15], [11.6, 19], [28, 15], [28.4, 19], [14, 10], [26, 10], [20, 8]].map(([x, y]) => oval(x, y, 4, 4, c)).join(''), // prettier-ignore
    front: c => [[14, 11], [17.4, 9.4], [21, 9.2], [24.6, 10], [26.6, 12]].map(([x, y]) => oval(x, y, 3, 2.7, c)).join(''), // prettier-ignore
  },
}
const DOME = 'M11.2 12.8C11 7 14 4 20 4S29 7 28.8 12.8Z'
const dome = (c, band) => path(DOME, c) + path('M10.8 11H29.2V14.2H10.8Z', band)
const brim = (c, band, wide) => path(DOME, c) + path('M11.2 10.4H28.8V13H11.2Z', band) + oval(20, 13.2, wide, 1.7, c)
// What is on the head. s.gear is a hat from costumes.js, s.hat one of their own.
const HATS = {
  beanie: ({ hat }) => dome(hex(hat), shade(hat, 0.78)),
  cap: ({ hat }) =>
    path(DOME, hex(hat)) + path('M11 12.4C15 10.8 25 10.8 29 12.4 27 15 13 15 11 12.4Z', shade(hat, 0.7)),
  toque: ({ cap, cap2 }) => oval(20, 3.6, 2.6, 2.4, hex(cap2)) + dome(hex(cap), hex(cap2)),
  'grad-cap': ({ cap, cap2 }) =>
    path('M12.4 7H27.6V13H12.4Z', hex(cap)) +
    path('M20 2.4 33 6.8 20 11.2 7 6.8Z', shade(cap, 1.5)) +
    path('M30 7.6H31.2V15H30Z', hex(cap2)),
  'hard-hat': ({ cap }) => brim(hex(cap), shade(cap, 0.86), 10.6),
  'rain-hat': ({ cap }) => brim(hex(cap), shade(cap, 0.86), 12),
  'bucket-hat': ({ cap, cap2 }) => brim(hex(cap), hex(cap2), 11.6),
  'straw-hat': ({ cap, cap2 }) => brim(hex(cap), hex(cap2), 14),
  'bike-helmet': ({ cap, cap2 }) =>
    path(DOME, hex(cap)) + [15.6, 19, 22.4].map(x => path(`M${x} 5.4H${x + 2}V11H${x}Z`, hex(cap2))).join(''),
  goggles: ({ cap, cap2 }) =>
    path('M11.4 9.6H28.6V12.6H11.4Z', hex(cap2)) + both(s => oval(20 + s * 3.6, 10.6, 3.6, 2.5, hex(cap))),
  headphones: ({ cap }) =>
    `<path d="M11 17C10 2 30 2 29 17" fill="none" stroke="${hex(cap)}" stroke-width="2"/>` +
    both(s => oval(20 + s * 9, 17, 1.8, 3.2, hex(cap))),
  'flower-crown': ({ cap, cap2, cap3 }) =>
    path('M11.4 10.4C16 8 24 8 28.6 10.4L28.4 12.4C24 10 16 10 11.6 12.4Z', hex(cap)) +
    [13, 16.4, 20, 23.6, 27]
      .map((x, i) => oval(x, 10.4 - (i % 4 ? 1 : 0), 1.8, 1.8, hex(i % 2 ? cap3 : cap2)))
      .join(''),
}
const TOPS = {
  hoodie: ({ top, trim }) =>
    path('M12.4 28.6C14 24.4 26 24.4 27.6 28.6 26 34 14 34 12.4 28.6Z', shade(top, 0.76)) +
    both(s => path(`M${20 + s * 3} 32V37`, 'none', ` stroke="${hex(trim)}" stroke-width="1"`)),
  jacket: ({ under, top }) =>
    path('M16.4 26.4H23.6L22.4 40H17.6Z', hex(under)) + path('M14.6 26 17.2 27.4 18 40H16Z M25.4 26 22.8 27.4 22 40H24Z', shade(top, 0.76)), // prettier-ignore
  coat: ({ under, top }) =>
    path('M15.6 26.4H24.4L20 36Z', hex(under)) + path('M14.6 25.6 20 36.6 18.4 39 12.8 28Z M25.4 25.6 20 36.6 21.6 39 27.2 28Z', shade(top, 0.8)), // prettier-ignore
}

// look is anyone's number, and wear a costume as "hat+outfit". Kinds of clothes this file doesn't know become a plain top.
export function drawAvatar(look = 0, wear = '') {
  const s = dressed(style(look), wear),
    c = s.colors,
    hair = HAIR[s.hair] ?? HAIR.short,
    hat = HATS[s.gear || s.hat] ?? (s.gear ? HATS.beanie : null),
    wide = s.slight ? 12.4 : 14,
    hood = s.hood && hex(c.gear)
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">',
    '<rect width="40" height="40" fill="#c3d0d5"/>',
    !hood && hair.back?.(hex(c.hair)),
    path(
      `M${20 - wide} 40C${20 - wide} 31 ${20 - wide * 0.6} 28.4 20 28.4S${20 + wide} 31 ${20 + wide} 40Z`,
      hex(c.top),
    ),
    path('M16.4 21H23.6V28.4C22.6 31 17.4 31 16.4 28.4Z', shade(c.skin, 0.84)),
    TOPS[s.top]?.(c),
    hood && both(k => oval(20 + k * 7, 6.4, 2.8, 3, s.outfit === 'raccoon' ? hood : 'none')),
    hood && oval(20, 15.6, 11, 12, hood),
    oval(20, 16.4, 7.8, 9.4, hex(c.skin)),
    hood &&
      s.outfit === 'goose' &&
      both(k => path(`M${20 + k * 7.8} 15L${20 + k * 2} 27 ${20 + k * 8.4} 24Z`, hex(c.gear2))),
    hood && s.outfit === 'raccoon' && path('M12 5.6C16 4 24 4 28 5.6L27 9.4C24 8 16 8 13 9.4Z', hex(c.gear2)),
    both(k => oval(20 + k * 3.1, 16.8, 1, 1.3, hex(c.dark))),
    !hood && hair.front?.(hex(c.hair)),
    !hood && hat?.(c),
    '</svg>',
  ]
    .filter(Boolean)
    .join('')
}

const drawn = new Map()
// The same as an address for an <img>, made once for everyone who looks alike.
export function avatar(look, wear = '') {
  const key = `${look} ${wear}`
  if (!drawn.has(key)) {
    if (drawn.size > 400) drawn.clear()
    drawn.set(key, `data:image/svg+xml,${encodeURIComponent(drawAvatar(look, wear))}`)
  }
  return drawn.get(key)
}
