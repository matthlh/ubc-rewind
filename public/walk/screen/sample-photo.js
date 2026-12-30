// The sample photo on the last errand of the first day. It is a drawing with Sample on it, not a photo of anything. Adding it only
// tells guide.js: nothing is saved or sent.
export function samplePhoto({ el }, { add }) {
  const picture = el('canvas', {
      width: 640,
      height: 400,
      role: 'img',
      ariaLabel: 'A drawing of a building, marked Sample',
    }),
    g = picture.getContext('2d')
  const block = (colour, ...box) => ((g.fillStyle = colour), g.fillRect(...box))
  block('#cfe0ea', 0, 0, 640, 400)
  block('#b9c7a8', 0, 318, 640, 82)
  for (const [x, y, w] of [
    [70, 168, 500],
    [250, 96, 140],
  ]) {
    block('#8497a3', x, y, w, 322 - y)
    for (let i = x + 20; i + 22 < x + w; i += 40) for (let j = y + 22; j < 262; j += 52) block('#e9f0f3', i, j, 22, 30)
  }
  block('#46565f', 298, 268, 44, 54)
  block('#ff7a1a', 0, 344, 640, 56)
  Object.assign(g, { fillStyle: '#1d0d00', font: '700 32px system-ui, sans-serif', textAlign: 'center' })
  g.fillText('Sample', 320, 383)
  return [
    el('figure', {}, picture),
    el('button', { type: 'button', className: 'primary', textContent: 'Add sample photo', onclick: add }),
    el('p', { className: 'hint', textContent: 'This is only practice. Nothing is saved or sent.' }),
  ]
}
