// What the scripts that make the campus files share: reading and writing those files, and asking OpenStreetMap.
import { readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { gunzipSync, gzipSync } from 'node:zlib'

const folder = new URL('../public/campuses/', import.meta.url)
export const campusFile = name => new URL(name, folder)
export const readJSON = async path => JSON.parse(await readFile(path, 'utf8'))
export const readCampus = name => readJSON(campusFile(`${name}.json`))

// Where the laser scans and saved answers from OpenStreetMap are kept.
export const SCANS = process.env.SCANS ?? `${homedir()}/Library/Caches/ubc-rewind`

// The ground is only mapped this far. Anything past it would float.
export const onGround = ([x, z]) => x > -1480 && x < 2570 && z > -1280 && z < 2770

// Every tree as 4 numbers: x, z and height in tenths of a metre, and what kind. UBC's own come first and match the ones in
// ubcv.world.json by place in the list.
const TREES = campusFile('ubcv.trees.gz')
export async function readTrees() {
  const bytes = gunzipSync(await readFile(TREES))
  return new Int16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length))
}
// Keeps the trees this says yes to: keep(x, z, place in the list). Returns how many went. Writes nothing if none did.
export async function filterTrees(keep) {
  const trees = await readTrees(),
    kept = []
  for (let i = 0; i < trees.length; i += 4)
    if (keep(trees[i] / 10, trees[i + 1] / 10, i / 4)) kept.push(...trees.subarray(i, i + 4))
  if (kept.length < trees.length)
    await writeFile(TREES, gzipSync(new Uint8Array(new Int16Array(kept).buffer), { level: 9 }))
  return { gone: (trees.length - kept.length) / 4, left: kept.length / 4 }
}

// OpenStreetMap's answer to a query: the one saved in this file, or a fresh one if no file is named.
export async function askMap(query, saved) {
  if (saved) return readJSON(saved)
  const answer = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    body: new URLSearchParams({ data: query }),
    headers: { 'user-agent': 'campus-map-build/1.0' },
  })
  if (!answer.ok) throw new Error(`OpenStreetMap said ${answer.status}. Wait a minute and try again.`)
  return answer.json()
}
