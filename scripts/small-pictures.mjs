// Makes public/textures/small/: half-size copies of the ground and wall photos, and of the photos inside the tree library.
// Phones and the Low graphics level load these. Needs ImageMagick. The results are committed, so run it only after changing a
// photo in public/textures, or after updating the tree library. Usage: node scripts/small-pictures.mjs
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { treePhotos, TREES, VENDOR } from '../server/site.mjs'

const root = fileURLToPath(new URL('..', import.meta.url)),
  from = `${root}public/textures/`,
  to = `${from}small/`
rmSync(to, { recursive: true, force: true })
mkdirSync(to)
// A little better than the 82 of the full-size ones, because these are squeezed a second time.
const shrink = (what, name, input) =>
  execFileSync('magick', [what, '-resize', '512x512!', '-quality', '88', '-define', 'webp:method=6', `${to}${name}`], {
    input,
  })
for (const f of readdirSync(from)) if (/_(diff|nor|arm)\.webp$/.test(f)) shrink(from + f, f)
for (const { file, data } of treePhotos(readFileSync(`${root}${VENDOR['ez-tree']}/${TREES}`, 'utf8')))
  shrink('-', `${file}.webp`, Buffer.from(data, 'base64'))
