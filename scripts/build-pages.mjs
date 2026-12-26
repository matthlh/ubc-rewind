// Makes dist/: the walk and the map as plain files, for GitHub Pages or any other web host. No server, so no other players,
// and what you leave stays in your own browser. Usage: node scripts/build-pages.mjs [/folder-it-will-live-in/]
import { createHash } from 'node:crypto'
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, extname, join, posix } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
export const VENDOR = {
  three: 'node_modules/three',
  'ez-tree': 'node_modules/@dgreenheck/ez-tree/build',
  maplibre: 'node_modules/maplibre-gl/dist',
  exifr: 'node_modules/exifr/dist',
  hanken: 'node_modules/@fontsource-variable/hanken-grotesk/files',
  dseg: 'node_modules/dseg/fonts/DSEG7-Classic',
}
const HOME = {
  three: 'three',
  'ez-tree': '@dgreenheck/ez-tree',
  maplibre: 'maplibre-gl',
  exifr: 'exifr',
  hanken: '@fontsource-variable/hanken-grotesk',
  dseg: 'dseg',
}

// The pages ask for files from the top of the site. A project page lives one folder down.
export const rebase = (text, base) =>
  text.replace(
    /(["'`(])\/(?=(?:vendor|walk|campuses|textures)\/|(?:map|walk)\.css|(?:map|upload|lib|api)\.js|map\.html|#)/g,
    `$1${base}`,
  )

export function page(html, base) {
  const out = rebase(html, base),
    script = /<script type="importmap">([\s\S]*?)<\/script>/.exec(out)?.[1]
  const allow = script ? ` 'sha256-${createHash('sha256').update(script).digest('base64')}'` : ''
  const csp = `default-src 'self'; script-src 'self'${allow}; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; connect-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-src https://embed.reddit.com`
  const charset = /<meta charset="utf-8"\s*\/?>/
  if (!charset.test(out)) throw new Error('No <meta charset="utf-8"> to put the security rules after')
  return out.replace(
    charset,
    `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">\n<meta name="rewind-solo" content="yes">`,
  )
}

async function walk(dir) {
  const list = []
  for (const f of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, f.name)
    if (f.isDirectory()) list.push(...(await walk(p)))
    else if (f.name !== '.DS_Store') list.push(p)
  }
  return list
}

export async function build(out, base = '/') {
  await rm(out, { recursive: true, force: true })
  await cp(join(root, 'public'), out, { recursive: true, filter: f => !f.endsWith('.DS_Store') })
  const want = new Set()
  for (const file of await walk(out)) {
    if (!['.js', '.css', '.html'].includes(extname(file))) continue
    const text = await readFile(file, 'utf8')
    for (const [, path] of text.matchAll(/["'`(]\/vendor\/([\w@./-]+\.\w+)/g)) want.add(path)
    for (const [, path] of text.matchAll(/["']three\/addons\/([\w./-]+)["']/g)) want.add(`three/examples/jsm/${path}`)
    await writeFile(file, extname(file) === '.html' ? page(text, base) : rebase(text, base))
  }
  // The map library starts its worker by name, so no import line mentions it.
  want.add('maplibre/maplibre-gl-worker.mjs')
  // Only the library files the pages use, and whatever those import in turn.
  for (const path of want) {
    const [name, ...rest] = path.split('/'),
      from = join(root, VENDOR[name] ?? '', ...rest),
      to = join(out, 'vendor', path)
    if (!VENDOR[name] || !existsSync(from)) throw new Error(`Missing library file: ${path}`)
    await mkdir(dirname(to), { recursive: true })
    await cp(from, to)
    if (/\.m?js$/.test(path))
      for (const [, next] of (await readFile(from, 'utf8')).matchAll(
        /(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g,
      ))
        want.add(posix.normalize(posix.join(posix.dirname(path), next)))
  }
  // Their licences ask to travel with them.
  for (const [name, pkg] of Object.entries(HOME)) {
    const dir = join(root, 'node_modules', pkg)
    for (const f of await readdir(dir))
      if (/licen[cs]e|^ofl|^copying/i.test(f)) await cp(join(dir, f), join(out, 'vendor', name, f), { recursive: true })
  }
  await writeFile(join(out, '.nojekyll'), '')
  return (await walk(out)).length
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const base = `/${(process.argv[2] ?? '').replace(/^\/|\/$/g, '')}/`.replace('//', '/')
  console.log(`dist/ is ready: ${await build(join(root, 'dist'), base)} files, for ${base}`)
}
