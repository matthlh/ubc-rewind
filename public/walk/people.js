// Everyone on campus: you, people here now, and traces of people who walked here before.
import * as THREE from 'three'
import { api, SOLO } from '../api.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const JACKETS = [0x1f3a5f, 0x7a2e2b, 0x3c4a3a, 0x4a4a50, 0xb0762c, 0x5a4468, 0x2f6a6b], SKIN = [0xf0c9a8, 0xd9a47c, 0xb57a50, 0x8a5736, 0x5c3a25], HAIR = [0x17120f, 0x3a2416, 0x6b4526, 0x9a7a4d, 0x55504c], TROUSERS = [0x23262d, 0x3a4660, 0x5b5346]
const pick = (list, n) => list[Math.abs(n) % list.length]

export function makePerson(look = 0, ghost = false) {
  const root = new THREE.Group(), g = new THREE.Group()
  root.add(g)
  const mat = (color, roughness = .85) => ghost
    ? new THREE.MeshBasicMaterial({ color: 0xffb47a, transparent: true, opacity: .34, depthWrite: false })
    : new THREE.MeshStandardMaterial({ color, roughness })
  const jacket = mat(pick(JACKETS, look)), skin = mat(pick(SKIN, look >> 3), .6), hair = mat(pick(HAIR, look >> 6)), trousers = mat(pick(TROUSERS, look >> 9)), shoe = mat(0xdedbd4), bag = mat(0x2b2d30)
  const add = (to, geometry, material, x, y, z) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = !ghost; to.add(m); return m }
  const torso = [[.001, .9], [.15, .9], [.165, .95], [.16, 1.08], [.178, 1.25], [.195, 1.38], [.18, 1.45], [.12, 1.5], [.062, 1.53], [.001, 1.53]].map(([r, y]) => new THREE.Vector2(r, y))
  add(g, new THREE.LatheGeometry(torso, 28).scale(1.12, 1, .72), jacket, 0, 0, 0)
  add(g, new RoundedBoxGeometry(.33, .2, .22, 4, .09), trousers, 0, .87, 0)
  add(g, new THREE.CylinderGeometry(.055, .065, .12, 12), skin, 0, 1.54, 0)
  add(g, new THREE.SphereGeometry(.115, 24, 18).scale(.92, 1.16, 1), skin, 0, 1.68, 0)
  add(g, new THREE.SphereGeometry(.126, 24, 14, 0, 6.29, 0, 1.75).scale(.95, 1.1, 1.05).rotateX(.35), hair, 0, 1.7, .012)
  add(g, new RoundedBoxGeometry(.3, .42, .16, 4, .06), bag, 0, 1.24, .19)
  const limb = (x, y, len, r, material, end) => {
    const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p)
    add(p, new THREE.CapsuleGeometry(r, len * .42, 4, 10), material, 0, -len * .24, 0)
    const joint = new THREE.Group(); joint.position.y = -len * .5; p.add(joint)
    add(joint, new THREE.CapsuleGeometry(r * .85, len * .4, 4, 10), material, 0, -len * .22, 0)
    end(joint, len)
    return { p, joint }
  }
  const hand = (j, l) => add(j, new THREE.SphereGeometry(.045, 10, 8), skin, 0, -l * .52, 0), foot = (j, l) => add(j, new RoundedBoxGeometry(.1, .08, .26, 3, .035), shoe, 0, -l * .5, -.05)
  const arms = [limb(-.215, 1.43, .64, .055, jacket, hand), limb(.215, 1.43, .64, .055, jacket, hand)], legs = [limb(-.085, .87, .84, .076, trousers, foot), limb(.085, .87, .84, .076, trousers, foot)]
  let phase = 0
  // Every joint another feature may bend. Rotations are from standing straight; x swings forward and back.
  root.userData.bones = { all: g, armL: arms[0].p, foreL: arms[0].joint, armR: arms[1].p, foreR: arms[1].joint, thighL: legs[0].p, shinL: legs[0].joint, thighR: legs[1].p, shinR: legs[1].joint }
  // What the body is doing besides walking. '' is nothing. See POSES in mods.js.
  root.userData.pose = name => { root.userData.act = name }
  root.userData.act = ''
  root.userData.walk = (speed, dt) => {
    phase += speed * dt * 3.1
    const a = Math.min(.75, speed * .24), s = Math.sin(phase)
    for (const [i, k] of [[0, 1], [1, -1]]) {
      legs[i].p.rotation.x = s * a * k; legs[i].joint.rotation.x = -Math.max(0, -Math.cos(phase) * k) * a * 1.5
      arms[i].p.rotation.set(-s * a * .8 * k, 0, i ? .09 : -.09); arms[i].joint.rotation.x = .15 + a * .7
    }
    g.position.y += Math.abs(Math.cos(phase)) * a * .05
  }
  return root
}

export function label(text, { size = 26, ghost = false } = {}) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), font = `600 ${size * 2}px Hanken, sans-serif`
  ctx.font = font
  const lines = []
  for (const word of text.split(' ')) { const t = lines.length ? `${lines.at(-1)} ${word}` : word; if (lines.length && ctx.measureText(t).width < 640) lines[lines.length - 1] = t; else lines.push(word) }
  canvas.width = Math.min(1000, Math.max(...lines.map(l => ctx.measureText(l).width)) + 48); canvas.height = lines.length * size * 2.5 + 28
  ctx.font = font
  ctx.fillStyle = ghost ? '#18232999' : '#182329e0'
  ctx.beginPath(); ctx.roundRect(0, 0, canvas.width, canvas.height, 18); ctx.fill()
  ctx.fillStyle = ghost ? '#ffd9bd' : '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'
  lines.forEach((l, i) => ctx.fillText(l, canvas.width / 2, 14 + (i + .5) * size * 2.5))
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, fog: false, toneMapped: false }))
  sprite.scale.set(canvas.width / 260, canvas.height / 260, 1)
  sprite.position.y = 2.02 + canvas.height / 520
  return sprite
}

const drop = o => { o.removeFromParent(); o.traverse(m => { m.geometry?.dispose?.(); m.material?.map?.dispose?.(); m.material?.dispose?.() }) }

export class Others {
  constructor(scene, { land, onCount, onMemory }) { Object.assign(this, { scene, land, onCount, onMemory, people: new Map(), ghosts: [], wait: 1000 }) }
  join(campus, name, look) {
    if (SOLO) return
    Object.assign(this, { campus, name, look })
    const ws = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/live`)
    ws.onopen = () => { this.wait = 1000; ws.send(JSON.stringify({ t: 'hi', campus, name, look })) }
    ws.onmessage = e => this.hear(JSON.parse(e.data))
    ws.onclose = () => { for (const id of [...this.people.keys()]) this.leave(id); this.onCount(null); setTimeout(() => this.join(this.campus, this.name, this.look), this.wait); this.wait = Math.min(20000, this.wait * 2) }
  }
  hear(m) {
    if (m.t === 'who') { this.leave(m.id); const body = makePerson(m.look); if (m.name) body.add(label(m.name)); body.visible = false; this.scene.add(body); this.people.set(m.id, { body, to: null, speed: 0 }) }
    if (m.t === 'bye') this.leave(m.id)
    if (m.t === 'all') for (const [id, x, y, z, r, a = ''] of m.people) { const p = this.people.get(id); if (p) p.body.userData.pose(p.act = a); if (p) p.to = { x, y: y + this.land.at(x, z), z, r } }
    if (m.t === 'say') { const p = this.people.get(m.id); if (p) { if (p.bubble) drop(p.bubble); p.bubble = label(m.text, { size: 22 }); p.bubble.position.y += .55; p.body.add(p.bubble); clearTimeout(p.timer); p.timer = setTimeout(() => { drop(p.bubble); p.bubble = null }, 7000) } }
    if (m.t === 'do') this.onDo?.(m.id, m)
    if (m.t === 'memory') this.onMemory(m.memory)
    this.onCount(this.people.size)
  }
  leave(id) { const p = this.people.get(id); if (p) { clearTimeout(p.timer); drop(p.body); this.people.delete(id) } }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)) }
  async loadGhosts(campus) {
    const trails = await (await api(`/api/trails?campus=${campus}`)).json()
    this.ghosts = trails.slice(0, 8).map((t, i) => {
      const body = makePerson(0, true)
      const days = Math.floor((Date.now() - Date.parse(t.createdAt)) / 864e5), when = days < 1 ? 'today' : days < 2 ? 'yesterday' : days < 14 ? `${days} days ago` : days < 60 ? `${Math.floor(days / 7)} weeks ago` : `${Math.floor(days / 30)} months ago`
      body.add(label(`Walked here ${when}`, { size: 18, ghost: true }))
      this.scene.add(body)
      return { body, points: t.points, at: (i * 17) % Math.max(1, t.points.length - 1) }
    })
  }
  update(dt, me) {
    for (const p of this.people.values()) if (p.to) {
      const b = p.body, k = 1 - Math.exp(-dt * 9)
      if (!b.visible || b.position.distanceTo(p.to) > 25) { b.position.copy(p.to); p.high = p.to.y; b.visible = true }
      b.position.y = p.high
      const before = b.position.clone()
      b.position.lerp(p.to, k); p.high = b.position.y
      b.rotation.y += Math.atan2(Math.sin(p.to.r - b.rotation.y), Math.cos(p.to.r - b.rotation.y)) * k
      p.speed += (Math.min(8, before.distanceTo(b.position) / Math.max(dt, .001)) - p.speed) * .2
      b.userData.walk(p.speed, dt)
    }
    for (const g of this.ghosts) {
      g.at = (g.at + dt) % (g.points.length - 1)
      const i = Math.floor(g.at), f = g.at - i, [x0, z0] = g.points[i], [x1, z1] = g.points[i + 1], speed = Math.hypot(x1 - x0, z1 - z0)
      g.body.position.set(x0 + (x1 - x0) * f, 0, z0 + (z1 - z0) * f); g.body.position.y = this.land.at(g.body.position.x, g.body.position.z)
      if (speed > .1) g.body.rotation.y = Math.atan2(-(x1 - x0), -(z1 - z0))
      g.body.userData.walk(speed, dt)
      const d = g.body.position.distanceTo(me)
      g.body.visible = speed < 12 && d > 1.5 && d < 160
    }
  }
}
