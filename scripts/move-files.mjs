// Puts the files of public/walk/ into folders, and fixes everything that names them. Run it once, from the top of the repo.
// It lives here only until the open branches have been through it: a file that is already in its folder is left alone.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, posix } from 'node:path'

const FOLDERS = {
  engine: 'breathe graphics graphics-logic herd lines mask maths page shapes sharpness sounds store sunlight',
  ground: 'beach edge edge-logic fields grass ground-mesh ground-worker land sky street tops trees',
  buildings:
    'alumni aquatic campus facade handbuilt inside inside-build inside-data inside-logic kit koerner moa nest roof totem-house',
  art: 'art-card landmarks landmarks-art landmarks-carve landmarks-data landmarks-kit landmarks-models landmarks-poles letters plaza plaza-logic quiet',
  people:
    'avatar costumes costumes-shape crouch emotes limbs limbs-motion limbs-shape pairs pairs-logic people prints shove wardrobe you',
  crowd: 'crowd crowd-far crowd-lines crowd-plan crowd-talk crowd-walk students term-dates timebar timebar-logic',
  travel: 'bus bus-logic cars cars-logic cars-models race race-logic rides rides-logic rides-models rides-sound',
  play: 'achievements achievements-data board carry carry-logic hoop-logic hoops items items-logic marker marker-logic security spots squirrel squirrel-logic toys volley volley-court volley-logic volley-team',
  online: 'codes direct fair invites keeper lobbies lobby people-list ping props rooms share tab-list tick voice words',
  screen:
    'bindings controls dev guide guide-logic leave map-marks map-places map-tiles map-view memories menu minimap panels phone phone-map phone-photos posters start-view start-view-logic touch',
}
const W = 'public/walk',
  home = {}
for (const [folder, names] of Object.entries(FOLDERS)) for (const n of names.split(' ')) home[n] = folder
const placeOf = file => {
  const folder = home[file.replace(/\.(js|css)$/, '')]
  return folder ? `${W}/${folder}/${file}` : `${W}/${file}`
}

const moved = new Map() // where each file was, and where it is now
for (const f of readdirSync(W))
  if (/\.(js|css)$/.test(f) && placeOf(f) !== `${W}/${f}`) moved.set(`${W}/${f}`, placeOf(f))
for (const [from, to] of moved) {
  mkdirSync(posix.dirname(to), { recursive: true })
  execFileSync('git', ['mv', from, to])
}
const was = new Map([...moved].map(([a, b]) => [b, a]))

const tracked = execFileSync('git', ['ls-files', 'public', 'test', 'server', 'meet', 'scripts'], { encoding: 'utf8' })
  .split('\n')
  .filter(f => /\.(m?js|html)$/.test(f) && existsSync(f) && basename(f) !== 'move-files.mjs')
for (const f of tracked) {
  const old = readFileSync(f, 'utf8'),
    from = posix.dirname(was.get(f) ?? f)
  const now = old
    // './x.js' and '../y.js', wherever they are written, from where the file used to be.
    .replace(/(['`])(\.\.?\/[\w./-]+\.(?:m?js))(?=['`?])/g, (all, quote, path) => {
      // A new file can also ask for one that was put in its folder earlier.
      const asked = posix.join(from, path),
        early = posix.dirname(asked) === W && !existsSync(asked) ? placeOf(basename(asked)) : asked,
        target = moved.get(asked) ?? early
      if (!existsSync(target)) return all
      const next = posix.relative(posix.dirname(f), target)
      return quote + (next.startsWith('.') ? next : './' + next)
    })
    // '/walk/x.css' in a page.
    .replace(/(")\/walk\/([\w-]+\.(?:js|css))(?=")/g, (all, q, name) => `${q}/${placeOf(name).slice(7)}`)
    // public/walk/x.js in a comment.
    .replace(/public\/walk\/([\w-]+\.(?:js|css))/g, (all, name) => (existsSync(placeOf(name)) ? placeOf(name) : all))
  if (now !== old) writeFileSync(f, now)
}
console.log(`Moved ${moved.size} files`)
