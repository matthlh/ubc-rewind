// What the server and scripts/build-site.mjs both need to know, so the live site and the plain files agree.
import { createHash } from 'node:crypto'

// Library files the pages may ask for, as /vendor/<name>/...
export const VENDOR = {
  three: 'node_modules/three',
  'ez-tree': 'node_modules/@dgreenheck/ez-tree/build',
  exifr: 'node_modules/exifr/dist',
  hanken: 'node_modules/@fontsource-variable/hanken-grotesk/files',
  dseg: 'node_modules/dseg/fonts/DSEG7-Classic',
}

// Where Live weather asks. The same address as urlFor() in public/walk/ground/weather-logic.js, or the browser blocks it.
const WEATHER = 'https://api.open-meteo.com'

// Pages carry one inline script at most, the import map. Allow exactly that text and nothing else.
// others: the addresses of other computers the page may talk to, such as the game server.
export function rules(html, others = []) {
  const script = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html)?.[1]
  const allow = script ? ` 'sha256-${createHash('sha256').update(script).digest('base64')}'` : ''
  return [
    "default-src 'self'",
    `script-src 'self'${allow}`,
    "img-src 'self' blob: data:",
    "media-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "worker-src 'self' blob:",
    ['connect-src', "'self'", 'blob:', 'data:', ...others, WEATHER].join(' '),
    "object-src 'none'",
    "base-uri 'none'",
    'frame-src https://embed.reddit.com',
  ].join('; ')
}

// The tree library carries 20 photos inside its code, 4 MB in all, and loads every one. The walk draws its own trees with
// only the leaves, bark and bark bumps of the kinds below, so the rest are swapped for one clear dot.
export const TREES = 'ez-tree.es.js'
export const TREE_PHOTOS = { bark: ['birch', 'oak', 'pine'], leaves: ['ash', 'aspen', 'pine'] }
const DOT = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
export function lightTrees(code) {
  const table = /\{\s*bark: \{\s*birch: \{[\s\S]*?leaves: \{[^}]*\}\s*\}/.exec(code)?.[0]
  if (!table) return code
  const [bark, leaves] = table.split('leaves: {'),
    drop = new Set()
  for (const [, kind, photos] of bark.matchAll(/(\w+): \{([^{}]*)\}/g))
    for (const [, use, name] of photos.matchAll(/(\w+): \w+\(([\w$]+)/g))
      if (!TREE_PHOTOS.bark.includes(kind) || !['color', 'normal'].includes(use)) drop.add(name)
  for (const [, kind, name] of leaves.matchAll(/(\w+): \w+\(([\w$]+)/g))
    if (!TREE_PHOTOS.leaves.includes(kind)) drop.add(name)
  return code.replace(/([\w$]+) = "data:image\/\w+;base64,[^"]*"/g, (all, name) =>
    drop.has(name) ? `${name} = "${DOT}"` : all,
  )
}
