// The buildings that are modelled by hand, by their id on the campus map. Every other building is made from its outline
// and its scanned roof. Each one here has:
//   place(along, across)  its own metres turned into the world's (x, z)
//   base                  the outline of its ground floor, where you stop walking. The floors above can reach further out.
//   posts                 [along, across, radius] of columns you bump into (optional)
//   build(kit)            draws it (see kit.js)
import * as nest from './nest.js'
import * as totem from './totem-house.js'

export const HANDBUILT = { VBL10407: nest, VBL10105: totem }
