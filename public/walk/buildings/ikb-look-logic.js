// When the Irving K. Barber Learning Centre (IKB) is a pale drawing with blue lines and when it is finished. ikb-look.js draws it.
export const IKB = 'VBL10080'
export const BUILT = 1927 // the shaders know IKB by its year. No other building on the map has this one: see test/ikb.test.mjs

// coming: the first day is about to start. errands: it is on, with errands left. added: the sample photo is in.
export const ikbLook = ({ coming, errands, added }) => (coming || (errands && !added) ? 'draft' : 'finished')
