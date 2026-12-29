// What the server and scripts/build-site.mjs both need to know, so the live site and the plain files agree.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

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
// For phones and the Low graphics level: the same library with the half-size photos from public/textures/small in it.
export const SMALL_TREES = 'ez-tree.small.js'
// Which photo is which, as the name in the code and the file its half-size copy has.
function wanted(code) {
  const table = /\{\s*bark: \{\s*birch: \{[\s\S]*?leaves: \{[^}]*\}\s*\}/.exec(code)?.[0]
  if (!table) return null
  const [bark, leaves] = table.split('leaves: {'),
    files = new Map()
  for (const [, kind, photos] of bark.matchAll(/(\w+): \{([^{}]*)\}/g))
    for (const [, use, name] of photos.matchAll(/(\w+): \w+\(([\w$]+)/g))
      files.set(
        name,
        TREE_PHOTOS.bark.includes(kind) && ['color', 'normal'].includes(use) ? `tree_${kind}_${use}` : null,
      )
  for (const [, kind, name] of leaves.matchAll(/(\w+): \w+\(([\w$]+)/g))
    files.set(name, TREE_PHOTOS.leaves.includes(kind) ? `tree_${kind}_leaves` : null)
  return files
}
const PHOTO = /([\w$]+) = "data:image\/\w+;base64,([^"]*)"/g
// The photos the walk uses, as { file, data }, with data in base64.
export const treePhotos = code => {
  const files = wanted(code)
  return [...code.matchAll(PHOTO)].flatMap(([, name, data]) =>
    files.get(name) ? [{ file: files.get(name), data }] : [],
  )
}
// small: gives the half-size copy of a photo, for SMALL_TREES. Without it the photos stay as they are.
export function lightTrees(code, small) {
  const files = wanted(code)
  if (!files) return code
  return code.replace(PHOTO, (all, name) => {
    const file = files.get(name)
    if (file === null) return `${name} = "${DOT}"`
    return file && small ? `${name} = "data:image/webp;base64,${small(file).toString('base64')}"` : all
  })
}
export const smallPhoto = file => readFileSync(new URL(`../public/textures/small/${file}.webp`, import.meta.url))
