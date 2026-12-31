// The buildings that are modelled by hand, by their id on the campus map. Every other building is made from its outline
// and its scanned roof. Each one here has:
//   place(along, across)  its own metres turned into the world's (x, z)
//   base                  the outline of its ground floor, where you stop walking. The floors above can reach further out.
//   posts                 [along, across, radius] of columns you bump into (optional)
//   floor(along, across)  how high the steps and landings outside it are at a spot, where you can stand on them, or
//                         nothing (optional)
//   approach              door and via points in world metres when the direct path crosses a railing (optional)
//   mainDoors             models its own main door frames and gives the size and height of its lettering (optional)
//   build(kit)            draws it (see kit.js)
// One with rest(part) is only partly by hand: the scanned roof pieces it says yes to are drawn as on any other building,
// and it needs no base.
import * as alumni from './alumni.js'
import * as aquatic from './aquatic.js'
import * as ikb from './ikb.js'
import * as koerner from './koerner.js'
import * as moa from './moa.js'
import * as nest from './nest.js'
import * as totem from './totem-house.js'

export const HANDBUILT = {
  ...{ VBL10407: nest, VBL10105: totem, VBL10071: aquatic, VBL10154: koerner },
  ...{ VBL10235: moa, VBL10256: alumni, VBL10080: ikb },
}

// How high a hand-built building's own steps and landings are at a spot in the world, as a function of (x, z). It gives
// -Infinity where there are none.
export function outside(hand) {
  const [x0, z0] = hand.place(0, 0),
    [ax, az] = hand.place(1, 0),
    [bx, bz] = hand.place(0, 1)
  return (x, z) =>
    hand.floor((x - x0) * (ax - x0) + (z - z0) * (az - z0), (x - x0) * (bx - x0) + (z - z0) * (bz - z0)) ?? -Infinity
}
