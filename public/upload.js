// Preparing a photo on this device before it is sent anywhere.
import * as exifr from '/vendor/exifr/lite.esm.mjs'

// The year and place a photo carries, to save typing. Read here, never uploaded.
export async function photoClues(file) {
  const exif = await exifr.parse(file).catch(() => null),
    taken = exif?.DateTimeOriginal
  return {
    year: taken instanceof Date && !isNaN(taken) ? taken.getFullYear() : null,
    at: Number.isFinite(exif?.latitude) ? [exif.longitude, exif.latitude] : null,
  }
}

// Redrawing the photo drops everything but the pixels, including GPS.
export async function shrink(file) {
  let bitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('This browser can’t open that photo. Save it as a JPG and try again.')
  }
  const k = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height))
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.round(bitmap.width * k),
    height: Math.round(bitmap.height * k),
  })
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.86))
}
