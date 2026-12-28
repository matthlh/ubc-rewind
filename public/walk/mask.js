// A picture of some of the campus from above, one point a metre, to ask "is this spot on a lawn?" quickly.
const HALF = 1700,
  STRIP = 200 // drawn this many rows at a time: a phone has no room for all of it at once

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
    canvas = Object.assign(document.createElement('canvas'), { width: wide, height: STRIP }),
    ctx = canvas.getContext('2d', { willReadFrequently: true }),
    on = new Uint8Array(Math.ceil((wide * wide) / 8)) // one bit a point
  for (let top = 0; top < wide; top += STRIP) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, wide, STRIP)
    ctx.translate(0, -top)
    ctx.globalCompositeOperation = 'source-over'
    fill(ctx, shapes)
    ctx.globalCompositeOperation = 'destination-out'
    fill(ctx, holes)
    for (const [x, z, r] of spots) {
      ctx.beginPath()
      ctx.arc(x + HALF, z + HALF, r, 0, 7)
      ctx.fill()
    }
    const rgba = ctx.getImageData(0, 0, wide, STRIP).data
    for (let i = 0, k = top * wide; i < wide * STRIP; i++, k++) if (rgba[i * 4 + 3] >= 250) on[k >> 3] |= 1 << (k & 7)
  }
  // Safari holds on to a canvas until it is told it is empty.
  canvas.width = canvas.height = 0
  return (x, z) => {
    const i = Math.floor(x + HALF),
      j = Math.floor(z + HALF),
      k = j * wide + i
    return i >= 0 && j >= 0 && i < wide && j < wide && Boolean(on[k >> 3] & (1 << (k & 7)))
  }
}
