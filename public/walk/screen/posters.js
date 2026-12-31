// Memories people left, hung on the wall or standing where they were put.
import * as THREE from 'three'
import { mediaUrl } from '../../api.js'

const image = src =>
  new Promise((done, fail) => {
    const i = new Image()
    i.onload = () => done(i)
    i.onerror = fail
    i.src = src
  })
function wrap(ctx, text, width) {
  const lines = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(' ')) {
      const t = line ? `${line} ${word}` : word
      if (ctx.measureText(t).width > width && line) {
        lines.push(line)
        line = word
      } else line = t
    }
    lines.push(line)
  }
  return lines
}

async function print(m) {
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d'),
    W = 1024,
    pad = 44
  const photo = m.mediaType === 'image' ? await image(mediaUrl(m)) : null
  const who = `${m.author || 'Anonymous'}, ${m.year}`
  canvas.width = W
  const big = photo || m.mediaType === 'video' ? 40 : m.body.length < 90 ? 84 : m.body.length < 220 ? 60 : 44
  ctx.font = `500 ${big}px Hanken`
  const lines = m.body ? wrap(ctx, `“${m.body}”`, W - pad * 2) : []
  const ph = photo
    ? Math.min(1100, Math.round(((W - pad * 2) * photo.naturalHeight) / photo.naturalWidth))
    : m.mediaType === 'video'
      ? 520
      : 0
  const shown = photo ? lines.slice(0, 3) : lines.slice(0, 14)
  canvas.height = pad + ph + (ph ? 26 : 40) + shown.length * big * 1.28 + 84
  ctx.fillStyle = '#f6f4ee'
  ctx.fillRect(0, 0, W, canvas.height)
  if (photo) {
    const k = Math.max((W - pad * 2) / photo.naturalWidth, ph / photo.naturalHeight),
      w = photo.naturalWidth * k,
      h = photo.naturalHeight * k
    ctx.save()
    ctx.beginPath()
    ctx.rect(pad, pad, W - pad * 2, ph)
    ctx.clip()
    ctx.drawImage(photo, W / 2 - w / 2, pad + ph / 2 - h / 2, w, h)
    ctx.restore()
    ctx.font = '46px Stamp'
    ctx.textAlign = 'right'
    ctx.shadowColor = '#d43f00'
    ctx.shadowBlur = 14
    ctx.fillStyle = '#ffa24d'
    ctx.fillText(String(m.year), W - pad - 24, pad + ph - 26)
    ctx.shadowBlur = 0
    ctx.textAlign = 'left'
  } else if (m.mediaType === 'video') {
    ctx.fillStyle = '#182329'
    ctx.fillRect(pad, pad, W - pad * 2, ph)
    ctx.fillStyle = '#ff7a1a'
    ctx.beginPath()
    ctx.moveTo(W / 2 - 56, pad + ph / 2 - 76)
    ctx.lineTo(W / 2 + 84, pad + ph / 2)
    ctx.lineTo(W / 2 - 56, pad + ph / 2 + 76)
    ctx.fill()
  }
  let y = pad + ph + (ph ? 26 : 30) + big
  ctx.fillStyle = '#182329'
  ctx.font = `500 ${big}px Hanken`
  for (const l of shown) {
    ctx.fillText(l, pad, y)
    y += big * 1.28
  }
  ctx.fillStyle = '#53636b'
  ctx.font = '600 36px Hanken'
  ctx.fillText(who, pad, canvas.height - 36)
  const map = new THREE.CanvasTexture(canvas)
  Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 })
  return { map, ratio: canvas.height / W }
}

export class Posters {
  constructor(scene, buildings, project, land) {
    Object.assign(this, {
      scene,
      project,
      land,
      byId: new Map(buildings.map(b => [b.id, b])),
      items: new Map(),
      signs: new Map(),
      lettering: new Map(),
      buildings,
    })
    this.wood = new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 0.7 })
  }
  // Where a memory hangs: the spot its owner chose, else beside the building's main door.
  spot(m) {
    const b = this.byId.get(m.placeId)
    if (m.lng !== null && m.lat !== null) {
      const [x, z] = this.project(m.lng, m.lat)
      if (!b) return { x, z, nx: Math.sin(m.facing ?? 0), nz: Math.cos(m.facing ?? 0), post: true, year: 0 }
      let best = null
      for (const w of b.walls) {
        const dx = w.b.x - w.a.x,
          dz = w.b.y - w.a.y,
          t = Math.max(0, Math.min(1, ((x - w.a.x) * dx + (z - w.a.y) * dz) / (w.len * w.len))),
          px = w.a.x + dx * t,
          pz = w.a.y + dz * t,
          d = Math.hypot(px - x, pz - z)
        if (!best || d < best.d) best = { d, x: px, z: pz, w }
      }
      return { x: best.x, z: best.z, nx: best.w.nx, nz: best.w.nz, year: b.year }
    }
    if (!b) return null
    const door = b.doors.find(d => d.main && d.wall.len > 5) ?? b.doors.find(d => d.wall.len > 5)
    const w = door?.wall ?? [...b.walls].sort((p, q) => q.len - p.len)[0],
      dx = (w.b.x - w.a.x) / w.len,
      dz = (w.b.y - w.a.y) / w.len
    const from = door ? (door.x - w.a.x) * dx + (door.z - w.a.y) * dz : w.len / 2
    const n = [...this.items.values()].filter(i => i.m.placeId === m.placeId && i.auto).length
    // Alternate right and left of the door, then wrap onto a second row out from the wall.
    const slots = []
    for (let k = 0; k < 40; k++) {
      const s = from + (k % 2 ? -1 : 1) * (2.5 + Math.floor(k / 2) * 2.3)
      if (s > 1.1 && s < w.len - 1.1) slots.push(s)
    }
    const s = slots.length ? slots[n % slots.length] : w.len / 2,
      out = 0.0
    return {
      x: w.a.x + dx * s + w.nx * out,
      z: w.a.y + dz * s + w.nz * out,
      nx: w.nx,
      nz: w.nz,
      year: b.year,
      auto: true,
    }
  }
  add(m) {
    if (this.items.has(m.id)) return
    const s = this.spot(m)
    if (!s) return
    this.items.set(m.id, { m, s, auto: s.auto, mesh: null, loading: false })
  }
  set(list) {
    for (const m of list) this.add(m)
  }
  async hang(i) {
    i.loading = true
    try {
      const { map, ratio } = await print(i.m),
        w = Math.min(1.7, 2.1 / ratio),
        h = w * ratio,
        g = new THREE.Group()
      const sheet = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({
          map,
          roughness: 0.55,
          emissiveMap: map,
          emissive: 0xffffff,
          emissiveIntensity: 0.1,
        }),
      )
      const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.09, h + 0.09, 0.05), this.wood)
      sheet.position.z = 0.031
      back.castShadow = true
      sheet.receiveShadow = true
      g.add(sheet, back)
      const y = i.s.post ? h / 2 + 0.55 : Math.max(h / 2 + 0.35, 1.65)
      if (i.s.post)
        for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, y + h / 2, 0.07), this.wood)
          leg.position.set(x, -(y - h / 2) / 2 - 0.0, -0.05)
          leg.castShadow = true
          g.add(leg)
        }
      g.position.set(
        i.s.x + i.s.nx * 0.06,
        y + this.land.at(i.s.x + i.s.nx * 0.8, i.s.z + i.s.nz * 0.8),
        i.s.z + i.s.nz * 0.06,
      )
      g.rotation.y = Math.atan2(i.s.nx, i.s.nz)
      i.mesh = g
      this.scene.add(g)
    } catch {
      i.loading = false
    }
  }
  remove(id) {
    const i = this.items.get(id)
    if (i?.mesh) this.scene.remove(i.mesh)
    this.items.delete(id)
  }
  // Load what is close, forget what is far, and return the one in front of you.
  follow(x, z, dx, dz, year) {
    let best = null,
      score = Infinity
    for (const i of this.items.values()) {
      const vx = i.s.x - x,
        vz = i.s.z - z,
        d = Math.hypot(vx, vz),
        here = i.m.year <= year && i.s.year <= year
      if (d < 90 && !i.mesh && !i.loading && here) this.hang(i)
      if (i.mesh) i.mesh.visible = here && d < 160
      if (!here || !i.mesh || d > 4.2) continue
      const facing = (vx * dx + vz * dz) / (d || 1),
        s = d - facing * 2
      if (facing > 0.55 && s < score) {
        score = s
        best = i
      }
    }
    return best
  }
  /* Building names over main doors, made only as you get close. */
  name(x, z, year) {
    for (const b of this.buildings) {
      const d = b.sign ?? b.doors.find(d => d.main)
      if (!d || b.home || b.height < 4.5) continue
      if (b.hand?.mainDoors) {
        if (!this.lettering.has(b.id)) this.lettering.set(b.id, b.hand.mainDoors(d, b.name))
        for (const [i, door] of this.lettering.get(b.id).entries())
          this.letters(b.id + '-' + i, door, year >= b.year && Math.hypot(x - door.x, z - door.z) < 75)
        continue
      }
      const near = Math.hypot(d.x - x, d.z - z) < 75 && b.year <= year,
        sign = this.signs.get(b.id)
      if (near && !sign) {
        const canvas = document.createElement('canvas'),
          ctx = canvas.getContext('2d')
        ctx.font = '600 60px Hanken'
        const w = ctx.measureText(b.name).width + 60
        canvas.width = w
        canvas.height = 96
        ctx.font = '600 60px Hanken'
        ctx.fillStyle = '#1b2429'
        ctx.fillRect(0, 0, w, 96)
        ctx.fillStyle = '#eef1f0'
        ctx.textBaseline = 'middle'
        ctx.fillText(b.name, 30, 51)
        const map = new THREE.CanvasTexture(canvas)
        map.colorSpace = THREE.SRGBColorSpace
        map.anisotropy = 8
        const k = Math.min(1, (d.wall.len - 0.4) / (w / 170)),
          mesh = new THREE.Mesh(
            new THREE.BoxGeometry((w / 170) * k, 0.56 * k, 0.06),
            [0, 1, 2, 3, 4, 5].map(f =>
              f === 4 ? new THREE.MeshStandardMaterial({ map, roughness: 0.5 }) : this.wood,
            ),
          )
        mesh.position.set(d.x + d.nx * 0.1, d.y + 3.42, d.z + d.nz * 0.1)
        mesh.rotation.y = Math.atan2(d.nx, d.nz)
        mesh.castShadow = true
        // Keep long names from running off the end of a wall.
        const half = ((w / 170) * k) / 2 + 0.1,
          ux = (d.wall.b.x - d.wall.a.x) / d.wall.len,
          uz = (d.wall.b.y - d.wall.a.y) / d.wall.len,
          at = (d.x - d.wall.a.x) * ux + (d.z - d.wall.a.y) * uz,
          s = Math.min(Math.max(at, half), d.wall.len - half) - at
        mesh.position.x += ux * s
        mesh.position.z += uz * s
        this.scene.add(mesh)
        this.signs.set(b.id, mesh)
      } else if (!near && sign) {
        this.scene.remove(sign)
        sign.geometry.dispose()
        sign.material[4].map.dispose()
        this.signs.delete(b.id)
      }
    }
  }

  // Individual letters on a modelled doorway, with the wall or glass showing between them.
  letters(key, door, near) {
    const old = this.signs.get(key)
    if (old && !near) {
      this.scene.remove(old)
      old.geometry.dispose()
      old.material.map.dispose()
      old.material.dispose()
      this.signs.delete(key)
    }
    if (!near || old) return
    const canvas = document.createElement('canvas')
    canvas.width = 1536
    canvas.height = 96
    const ctx = canvas.getContext('2d')
    ctx.font = '500 60px Hanken'
    ctx.letterSpacing = '9px'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#f3f1e5'
    ctx.fillText(door.label, 768, 51, 1520)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(door.width, door.height),
      new THREE.MeshStandardMaterial({ map, alphaTest: 0.32 }),
    )
    mesh.position.set(door.x, door.y, door.z)
    mesh.rotation.y = Math.atan2(door.nx, door.nz)
    this.scene.add(mesh)
    this.signs.set(key, mesh)
  }
}
