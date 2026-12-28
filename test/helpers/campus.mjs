// The campus files, read from disk the way the walk reads them from the web. Each is read once per test file.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { readBuildings } from '../../public/walk/buildings/campus.js'
import { Land } from '../../public/walk/ground/land.js'

const folder = new URL('../../public/campuses/', import.meta.url)
export const file = name => readFileSync(new URL(name, folder))
// A fresh copy every time, since the walk changes what it reads.
export const read = name => JSON.parse(file(`${name}.json`))
export function unpack(name) {
  const b = gunzipSync(file(`ubcv.${name}.gz`))
  return new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
}
// Every tree as [x, z, height] in metres.
export function treeList() {
  const numbers = unpack('trees'),
    trees = []
  for (let i = 0; i < numbers.length; i += 4) trees.push([numbers[i] / 10, numbers[i + 1] / 10, numbers[i + 2] / 10])
  return trees
}
export const land = () => new Land(unpack('ground'), unpack('far'), unpack('trees'), read('ubcv.beach'))

// UBC's buildings alone, or as the walk shows them: without the buried car parks, and with the ones UBC leaves out.
export function buildings({ extras } = {}) {
  const campus = read('ubcv'),
    scan = read('ubcv.scan')
  if (extras) {
    const { features } = campus.buildings
    campus.buildings.features = features.filter(f => !extras.under.includes(f.properties.id)).concat(extras.buildings)
    Object.assign(scan, extras.scan)
  }
  return readBuildings(campus, read('ubcv.world'), scan, read('ubcv.roofs'))
}
