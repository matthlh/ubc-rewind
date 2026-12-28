// A basic filter for names and chat. It stops slurs, telling people to kill themselves and the names of well-known killers,
// and leaves ordinary swearing alone. It will never catch everything: muting, blocking and reporting are what people should
// rely on.

// Written in ROT13, so nobody has to read these to work on the game. A * at the end also matches longer words.
const LIST =
  'avttre* avttn* snttbg* snt sntf xvxr* puvax puvaxf puvaxl tbbx tbbxf fcvp fcvpf jrgonpx* cnxv cnxvf envturnq* ' +
  'gbjryurnq* genaal genaavrf genaavr furznyr* ergneq ergneqf ergneqrq fdhnj fdhnjf erqfxva* ' +
  'cenvevravttre* xlf xvyylbhefrys xvyylbhefrys* xvyyhefrys ' +
  // people known for killing others
  'uvgyre* ryyvbgebqtre* znepyrcvar* nyrxzvanffvna* oervivx* qlynaaebbs* ' +
  'oeragbagneenag* qlynaxyrobyq* nqnzynamn* eboregcvpxgba*'
const clear = LIST.replace(/[a-z]/g, c => String.fromCharCode(((c.charCodeAt(0) - 97 + 13) % 26) + 97))
// What people type instead of a letter.
const LIKE = { a: 'a@4', b: 'b8', e: 'e3', g: 'g69', i: 'i1!|l', l: 'l1|', o: 'o0', s: 's5$z', t: 't7+' }
const letter = c => `[${(LIKE[c] ?? c).replace(/[|$+!]/g, '\\$&')}]+`
const BAD = new RegExp(
  `(?<![a-z])(?:${clear
    .split(' ')
    .map(w => {
      const open = w.endsWith('*')
      // Stretching a letter changes nothing, and one mark or space may sit between two.
      const body = [...w.replace('*', '')].map(letter).join('[\\s._*-]?')
      return open ? `${body}[a-z]*` : `${body}(?![a-z])`
    })
    .join('|')})`,
  'g',
)
const plain = s => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()

export const isClean = s => plain(s).search(BAD) < 0
// Stars in place of each bad word. Text with none comes back as it was.
export function clean(s) {
  if (isClean(s)) return s
  return plain(s).replace(BAD, w => '*'.repeat(w.length))
}
// One line of text from a stranger: no line breaks, nothing invisible, and no marks that turn text back to front.
export const line = (v, most) =>
  typeof v === 'string'
    ? [...v.replace(/[\p{C}\p{Z}\s]+/gu, m => (m === '\u200d' ? m : ' ')).trim()].slice(0, most).join('').trim()
    : ''
