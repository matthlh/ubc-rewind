// A picture of some of the campus from above, one point a metre, to ask "is this spot on a lawn?" quickly.
const HALF = 1700

function fill(ctx, shapes) {
  for (const rings of shapes) {
    ctx.beginPath()
    for (const r of rings) {
      for (let i = 0; i < r.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](r[i] + HALF, r[i + 1] + HALF)
      ctx.closePath()
    }
    ctx.fill('evenodd')
  }
}
// shapes and holes are lists of rings, [x, z, x, z, ...].  spots are circles to leave out, [x, z, radius].
export function mask(shapes, holes = [], spots = []) {
  const wide = HALF * 2,
    canvas = Object.assign(document.createElement('canvas'), { width: wide, height: wide }),
    ctx = canvas.getContext('2d', { willReadFrequently: true })
  fill(ctx, shapes)
  ctx.globalCompositeOperation = 'destination-out'
  fill(ctx, holes)
  for (const [x, z, r] of spots) {
    ctx.beginPath()
    ctx.arc(x + HALF, z + HALF, r, 0, 7)
    ctx.fill()
  }
  const rgba = ctx.getImageData(0, 0, wide, wide).data,
    on = new Uint8Array(wide * wide)
  for (let i = 0; i < on.length; i++) on[i] = rgba[i * 4 + 3] >= 250 ? 1 : 0
  return (x, z) => on[Math.floor(z + HALF) * wide + Math.floor(x + HALF)] === 1
}
