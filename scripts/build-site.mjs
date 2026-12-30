// Makes dist/: the walk as plain files, for Vercel or any other web host. No server, so no other players,
// and what you leave stays in your own browser. Usage: node scripts/build-site.mjs [/folder-it-will-live-in/]
// With SERVER_URL=wss://... set to a running game server, everyone plays together on it.
// With POSTHOG_KEY=phc_... set to a PostHog project key, the site counts how it is used: see public/walk/engine/usage-logic.js.
// With MEET_URL=wss://... set to an introduction service (see meet/), players can host lobbies for each other whenever there is
// no server, or it does not answer.
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, extname, join, posix } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parsers } from 'prettier/plugins/babel'
import { lightTrees, rules, SMALL_TREES, smallPhoto, TREES, VENDOR } from '../server/site.mjs'
import { HOST as POSTHOG, keyOf } from '../public/walk/engine/usage-logic.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const HOME = {
  three: 'three',
  'ez-tree': '@dgreenheck/ez-tree',
  exifr: 'exifr',
  hanken: '@fontsource-variable/hanken-grotesk',
  dseg: 'dseg',
}

// The pages ask for files from the top of the site. Some hosts put it one folder down.
export const rebase = (text, base) =>
  text.replace(/(["'`(])\/(?=(?:vendor|walk|campuses|textures)\/|walk\.css|(?:upload|lib|api)\.js|#)/g, `$1${base}`)

// Only a plain address: it goes into the page's security rules.
export function address(name, url = '') {
  if (url && !/^wss?:\/\/[\w.-]+(:\d+)?$/.test(url))
    throw new Error(`${name} should look like wss://name.example: ${url}`)
  return url
}
// Which version this is, for the bottom of Settings: when it was made, in UBC's time, and the start of its commit on GitHub.
// The corner of the start screen and of the Esc menu says the same without the commit: updated-logic.js cuts it off the end.
// Nobody has to remember to change it.
export function versionOf(commit, now = new Date()) {
  const when = now.toLocaleString('en-CA', {
    timeZone: 'America/Vancouver',
    dateStyle: 'medium',
    timeStyle: 'short',
    hour12: true,
  })
  return /^[0-9a-f]{7,64}$/.test(commit) ? `${when} (${commit.slice(0, 7)})` : when
}
// Vercel says which commit it is building. Anywhere else git knows, if there is one.
function commit() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: 'pipe' }).trim()
  } catch {
    return ''
  }
}
// The PostHog project key that counts how the game is used, or '' to count nothing. It is public, but it goes in a tag.
export function countsKey(key = '') {
  if (key && !keyOf(key)) throw new Error('POSTHOG_KEY should be a project key, which starts with phc_')
  return key
}
// meet and server: addresses, or '' for none. counts: a PostHog project key, or '' to count nothing.
export function page(html, base, { meet = '', server = '', version = '', counts = '' } = {}) {
  const out = rebase(html, base)
  const charset = /<meta charset="utf-8"\s*\/?>/
  if (!charset.test(out)) throw new Error('No <meta charset="utf-8"> to put the security rules after')
  const others = [meet, server, server.replace(/^ws/, 'http'), counts && POSTHOG].filter(Boolean)
  const tags = [
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${rules(out, others)}">`,
    '<meta name="rewind-solo" content="yes">',
    meet && `<meta name="rewind-meet" content="${meet}">`,
    server && `<meta name="rewind-server" content="${server}">`,
    version && `<meta name="rewind-version" content="${version}">`,
    counts && `<meta name="rewind-counts" content="${counts}">`,
  ]
  return out.replace(charset, tags.filter(Boolean).join('\n'))
}

// Browsers only find out about an import once they have read the file that asks for it, one trip after another.
// Naming every file up front lets them all come at once. These have to follow the import map, or some browsers ignore it.
async function preload(out, base, name) {
  const file = join(out, name),
    html = await readFile(file, 'utf8'),
    { imports = {} } = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '{}'),
    found = new Set([...html.matchAll(/<script type="module" src="([^"]+)"/g)].map(m => m[1]))
  const whole = (ask, from) => {
    if (ask.startsWith('.')) return posix.join(posix.dirname(from), ask)
    const key = Object.keys(imports).find(k => (k.endsWith('/') ? ask.startsWith(k) : ask === k))
    return key ? imports[key] + ask.slice(key.length) : ask
  }
  const onDisk = path => join(out, path.slice(base.length))
  for (const path of found)
    for (const [, ask] of (await readFile(onDisk(path), 'utf8')).matchAll(/\bfrom\s*["']([^"'\n]+)["']/g)) {
      const next = whole(ask, path)
      if (next.startsWith(base) && existsSync(onDisk(next))) found.add(next)
    }
  const links = [...found].map(path => `<link rel="modulepreload" href="${path}">`)
  await writeFile(file, html.replace('</head>', `${links.join('\n')}\n</head>`))
}

// three.js comes with its manual written in the code, which is half of it. This takes the comments out and leaves everything else
// as it was. Prettier reads the code, so nothing inside a text or a shader is mistaken for a comment. Licences stay.
export function plain(code) {
  let out = '',
    at = 0
  for (const { start, end } of parsers.babel.parse(code, {}).comments) {
    const said = code.slice(start, end)
    if (said.includes('@license')) continue
    // A line break can end a statement, so one stays where there was one.
    out += code.slice(at, start) + (said.includes('\n') ? '\n' : ' ')
    at = end
  }
  return out + code.slice(at)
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

export async function build(out, base = '/', places = {}) {
  await rm(out, { recursive: true, force: true })
  await cp(join(root, 'public'), out, { recursive: true, filter: f => !/\.DS_Store$|[/\\]reports\.(html|js)$/.test(f) })
  const want = new Set()
  for (const file of await walk(out)) {
    if (!['.js', '.css', '.html'].includes(extname(file))) continue
    const text = await readFile(file, 'utf8')
    for (const [, path] of text.matchAll(/["'`(]\/vendor\/([\w@./-]+\.\w+)/g)) want.add(path)
    for (const [, path] of text.matchAll(/["']three\/addons\/([\w./-]+)["']/g)) want.add(`three/examples/jsm/${path}`)
    await writeFile(file, extname(file) === '.html' ? page(text, base, places) : rebase(text, base))
  }
  // Only the library files the pages use, and whatever those import in turn.
  for (const path of want) {
    const [name, ...rest] = path.split('/'),
      from = join(root, VENDOR[name] ?? '', ...rest).replace(SMALL_TREES, TREES),
      to = join(out, 'vendor', path)
    if (!VENDOR[name] || !existsSync(from)) throw new Error(`Missing library file: ${path}`)
    await mkdir(dirname(to), { recursive: true })
    if (from.endsWith(TREES))
      await writeFile(to, lightTrees(await readFile(from, 'utf8'), path.endsWith(SMALL_TREES) ? smallPhoto : null))
    else if (name === 'three') await writeFile(to, plain(await readFile(from, 'utf8')))
    else await cp(from, to)
    if (/\.m?js$/.test(path))
      for (const [, next] of (await readFile(from, 'utf8')).matchAll(
        /(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g,
      ))
        want.add(posix.normalize(posix.join(posix.dirname(path), next)))
  }
  for (const name of await readdir(out)) if (name.endsWith('.html')) await preload(out, base, name)
  // Their licences ask to travel with them.
  for (const [name, pkg] of Object.entries(HOME)) {
    const dir = join(root, 'node_modules', pkg)
    for (const f of await readdir(dir))
      if (/licen[cs]e|^ofl|^copying/i.test(f)) await cp(join(dir, f), join(out, 'vendor', name, f), { recursive: true })
  }
  return (await walk(out)).length
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const base = `/${(process.argv[2] ?? '').replace(/^\/|\/$/g, '')}/`.replace('//', '/')
  const { MEET_URL, POSTHOG_KEY, SERVER_URL } = process.env,
    places = {
      meet: address('MEET_URL', MEET_URL),
      server: address('SERVER_URL', SERVER_URL),
      version: versionOf(commit()),
      counts: countsKey(POSTHOG_KEY),
    }
  console.log(`dist/ is ready: ${await build(join(root, 'dist'), base, places)} files, for ${base}`)
}
