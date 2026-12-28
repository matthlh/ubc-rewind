// Takes trees the laser scans made up back out of public/campuses/ubcv.trees.gz. Run last, after every other script that writes it.
//   node scripts/thin-trees.mjs
// From above, one wide oak looks like several trees, so the scans put small ones all round it. UBC's own survey has every
// tree along the malls and streets, so a scanned tree standing under the crown of a surveyed one is part of that one.
import { addTo } from '../public/walk/engine/maths.js'
import { filterTrees, readCampus, readTrees } from './shared.mjs'

const surveyed = (await readCampus('ubcv.world')).trees.length,
  trees = await readTrees(),
  at = i => [trees[i * 4] / 10, trees[i * 4 + 1] / 10, trees[i * 4 + 2] / 10, trees[i * 4 + 3]]

// Main Mall is two rows of red oaks 30 m apart, one every 15 m or so, with nothing between them: a line through the
// 114 oaks UBC lists there. https://www.sustain.ubc.ca/sites/default/files/seedslibrary/UFOR_401_MainMallTreeInventory_FinalReport.pdf
const MALL = { x: -2.8, z: 113.3, dx: 0.476, dz: 0.8794, from: -625, to: 490, side: 31 }
const onMall = (x, z) => {
  const u = (x - MALL.x) * MALL.dx + (z - MALL.z) * MALL.dz,
    v = (x - MALL.x) * MALL.dz - (z - MALL.z) * MALL.dx
  return u > MALL.from && u < MALL.to && Math.abs(v) < MALL.side
}
// The oaks there are 13 m across at 21 m tall. Branches reach a little past that.
const crown = (h, kind) => (kind === 2 ? Math.min(6, 2 + h * 0.15) : Math.min(12, 3 + h * 0.4))

const SIZE = 12,
  cells = new Map()
for (let i = 0; i < surveyed; i++) {
  const [x, z, h, kind] = at(i)
  if (h < 5) continue
  addTo(cells, `${Math.floor(x / SIZE)},${Math.floor(z / SIZE)}`, [x, z, crown(h, kind)])
}
const under = (x, z) => {
  const i = Math.floor(x / SIZE),
    j = Math.floor(z / SIZE)
  for (let a = i - 1; a <= i + 1; a++)
    for (let c = j - 1; c <= j + 1; c++)
      for (const [tx, tz, r] of cells.get(`${a},${c}`) ?? []) if (Math.hypot(tx - x, tz - z) < r) return true
  return false
}

let mall = 0
const { gone, left } = await filterTrees((x, z, i) => {
  if (i < surveyed) return true
  if (!onMall(x, z)) return !under(x, z)
  mall++
  return false
})
console.log(`${gone} trees taken out, ${mall} of them along Main Mall. ${left} left.`)
