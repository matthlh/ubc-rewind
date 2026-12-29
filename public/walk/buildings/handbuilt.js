// The buildings that are modelled by hand, by their id on the campus map. Every other building is made from its outline
// and its scanned roof. Each one here has:
//   place(along, across)  its own metres turned into the world's (x, z)
//   base                  the outline of its ground floor, where you stop walking. The floors above can reach further out.
//   posts                 [along, across, radius] of columns you bump into (optional)
//   build(kit)            draws it (see kit.js)
// One with rest(part) is only partly by hand: the scanned roof pieces it says yes to are drawn as on any other building,
// and it needs no base.
import * as alumni from './alumni.js'
import * as aquatic from './aquatic.js'
import * as beaty from './beaty.js'
import * as buchananTower from './buchanan-tower.js'
import * as chan from './chan.js'
import * as chemistry from './chemistry.js'
import * as clockTower from './clock-tower.js'
import * as koerner from './koerner.js'
import * as memorialGym from './memorial-gym.js'
import * as moa from './moa.js'
import * as nest from './nest.js'
import * as totem from './totem-house.js'

export const HANDBUILT = {
  ...{ VBL10407: nest, VBL10105: totem, VBL10071: aquatic, VBL10154: koerner },
  ...{ VBL10235: moa, VBL10256: alumni },
  ...{ VBL10376: clockTower },
  ...{ VBL10324: buchananTower },
  ...{ VBL10282: chan },
  ...{ VBL10328: chemistry },
  ...{ VBL10161: memorialGym },
  ...{ VBL10086: beaty },
}
