// Which door you are standing right in front of. No drawing here, so it can be tested without a browser.
import { addTo } from '../engine/maths.js'

const SIZE = 4, // metres, the squares the doors are sorted into. More than any door can be away and still count
  OUT = 1.4, // how far out from the door you can stand, and how far to the side of its middle
  SIDE = 1.2,
  FACING = 0.75 // how squarely you look at it: 1 is straight on, and this is about 41 degrees off
const square = (i, j) => i * 65536 + j

// People live here, so it is not a building that might open one day. Student housing has a few that nobody lives in.
export const lived = b => Boolean(b.home || b.use === 'StudentHousing') && !/Garage|Kitchen|Admin/.test(b.name)

// The opening of a door, in metres. The frame goes round the outside of it.
export const SIZES = { double: { wide: 1.85, high: 2.15 }, single: { wide: 0.95, high: 2.1 } }
// Main entrances are double doors. Side doors and the doors of homes are single.
export const sizeOf = (b, main) => (main && !lived(b) ? SIZES.double : SIZES.single)

// Takes every door as { x, z, nx, nz, year }, where nx and nz point out of the building. Gives back a function that finds the
// one you stand at and face, or null. It only looks at the doors in the squares around you.
export function doorFinder(doors) {
  const squares = new Map()
  for (const d of doors) addTo(squares, square(Math.floor(d.x / SIZE), Math.floor(d.z / SIZE)), d)
  return (x, z, yaw, year = Infinity) => {
    const fx = -Math.sin(yaw),
      fz = -Math.cos(yaw),
      column = Math.floor(x / SIZE),
      row = Math.floor(z / SIZE)
    let best = null,
      least = Infinity
    for (let i = column - 1; i <= column + 1; i++)
      for (let j = row - 1; j <= row + 1; j++)
        for (const d of squares.get(square(i, j)) ?? []) {
          if (d.year > year || -(fx * d.nx + fz * d.nz) < FACING) continue
          const dx = x - d.x,
            dz = z - d.z,
            out = dx * d.nx + dz * d.nz,
            side = Math.abs(dx * d.nz - dz * d.nx)
          if (out < 0 || out > OUT || side > SIDE || out + side >= least) continue
          least = out + side
          best = d
        }
    return best
  }
}
