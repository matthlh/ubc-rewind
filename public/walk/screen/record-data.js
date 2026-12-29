// The yearly photo record of campus: which buildings it follows, and which photos of each one help.

// Well-known public buildings, by their id on the campus map. No homes or residences. The Museum of Anthropology, the
// First Nations Longhouse, c̓əsnaʔəm leləm̓ and every Indigenous work are left out on purpose: we have not checked what is
// appropriate to photograph there.
export const FEATURED = [
  'VBL10407', // AMS Student Nest
  'VBL10080', // Irving K. Barber Learning Centre
  'VBL10154', // Walter C. Koerner Library
  'VBL10071', // UBC Aquatic Centre
  'VBL10256', // Robert H. Lee Alumni Centre
  'VBL10248', // UBC Life Building
  'VBL10282', // Chan Centre for the Performing Arts
  'VBL10376', // Ladner Clock Tower
]

// Photos worth having of any building, and where to stand. Saved with a photo by these names, so don't rename them.
export const VIEWS = {
  front: {
    name: 'The front',
    stand: 'Stand on a public path, far enough back to fit the main entrance and the whole front.',
  },
  side: { name: 'A side', stand: 'Stand on a public path where you can see one whole side.' },
  wall: {
    name: 'A wall up close',
    stand: 'Stand on a public path near a wall, close enough to see what it is made of.',
  },
  roof: { name: 'The roofline', stand: 'Stand on a public path, far enough back to see where the roof meets the sky.' },
}
// Only the outside has views. Anything else is saved without one.
export const viewOf = (kind, view) => (kind === 'outside' && Object.hasOwn(VIEWS, view) ? view : null)

// What photos are for. No wall has been made from a photo yet: docs/DECISIONS.md says where that stands.
export const HELP = 'Photos like yours are what we will rebuild this building from.'
