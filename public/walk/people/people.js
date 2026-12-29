// Everyone on campus: you, people here now, and traces of people who walked here before.
import * as THREE from 'three'
import { api, SERVER } from '../../api.js'
import { RIG } from './limbs-motion.js'
import { join, told } from './look-logic.js'
import { makePerson } from './person.js'
import { length, wrap } from '../engine/maths.js'

export { makePerson, RIG }

// Close up you get the full shape, and further off the rough one. d2 is metres away, squared.
export const detail = (body, d2) => body.userData.plain(d2 > (body.userData.rough ? 100 : 144))
// Everyone but you walks through here. d2 is how far they are from you, squared. The further off, the rougher their shape
// and the fewer times a second their legs move. Nobody can tell from there.
export function stroll(body, speed, dt, d2, seen = true) {
  const ud = body.userData
  detail(body, d2)
  ud.owed += dt
  if (!seen || ud.owed < (d2 < 324 ? 0 : d2 < 900 ? 0.024 : 0.045)) return
  ud.walk(speed, Math.min(ud.owed, 0.25))
  ud.owed = 0
}

export function label(text, { size = 26, ghost = false } = {}) {
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d'),
    font = `600 ${size * 2}px Hanken, sans-serif`
  ctx.font = font
  const lines = []
  for (const word of text.split(' ')) {
    const t = lines.length ? `${lines.at(-1)} ${word}` : word
    if (lines.length && ctx.measureText(t).width < 640) lines[lines.length - 1] = t
    else lines.push(word)
  }
  canvas.width = Math.min(1000, Math.max(...lines.map(l => ctx.measureText(l).width)) + 48)
  canvas.height = lines.length * size * 2.5 + 28
  ctx.font = font
  ctx.fillStyle = ghost ? '#18232999' : '#182329e0'
  ctx.beginPath()
  ctx.roundRect(0, 0, canvas.width, canvas.height, 18)
  ctx.fill()
  ctx.fillStyle = ghost ? '#ffd9bd' : '#fff'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  lines.forEach((l, i) => ctx.fillText(l, canvas.width / 2, 14 + (i + 0.5) * size * 2.5))
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, fog: false, toneMapped: false }))
  sprite.scale.set(canvas.width / 260, canvas.height / 260, 1)
  sprite.position.y = 2.02 + canvas.height / 520
  return sprite
}

export const drop = o => {
  o.removeFromParent()
  o.traverse(m => {
    if (!m.isSprite) m.geometry?.dispose?.() // every sprite shares one square
    m.skeleton?.dispose()
    m.material?.map?.dispose?.()
    m.material?.dispose?.()
  })
}

export class Others {
  constructor(scene, { land, onCount, onMemory }) {
    Object.assign(this, { scene, land, onCount, onMemory, people: new Map(), ghosts: [], wait: 1000 })
    this.ears = [] // functions that hear every message from the server, after this has
    this.lost = false // the line went by itself, and we are trying to get it back
    this.ping = null // ms to the lobby and back. Everyone else's is in people. Only asked for while someone looks
    this.onLost = () => {} // queue.js: the line went, or never opened
    this.hello = () => ({}) // more for the first message. lobby.js says which lobby
    // A new line to everyone else, or null to walk alone. lobby.js changes this when players host lobbies themselves.
    this.line = () => (SERVER ? new WebSocket(`${SERVER}/live`) : null)
  }
  join(campus, name, look) {
    Object.assign(this, { campus, name, look })
    clearTimeout(this.retry)
    const ws = (this.ws = this.line())
    if (!ws) return
    ws.onopen = () => {
      this.wait = 1000
      this.lost = false
      ws.send(JSON.stringify({ t: 'hi', campus, name, ...told(look), wear: this.wear, ...this.hello() }))
    }
    ws.onmessage = e => ws === this.ws && this.hear(JSON.parse(e.data))
    ws.onclose = () => {
      if (ws !== this.ws) return
      this.quit()
      this.lost = true
      this.onCount(null)
      this.retry = setTimeout(() => this.join(this.campus, this.name, this.look), this.wait)
      this.wait = Math.min(20000, this.wait * 2)
      this.onLost()
    }
  }
  // Off the line, and nobody else is here any more. Join again to come back.
  quit() {
    const { ws } = this
    this.ws = this.ping = null
    this.lost = false
    clearTimeout(this.retry)
    ws?.close()
    for (const id of [...this.people.keys()]) this.leave(id)
    this.onCount(0)
  }
  // Leaves and comes straight back, for going to another lobby.
  again() {
    if (!this.campus) return
    this.quit()
    this.join(this.campus, this.name, this.look)
  }
  hear(message) {
    if (message.chosen) message.look = join(message.look, message.chosen) // 'who' and 'look'
    if (message.t === 'who') {
      this.leave(message.id)
      const body = makePerson(message.look, false, message.wear)
      if (message.name) body.add(label(message.name))
      body.visible = false
      this.scene.add(body)
      this.people.set(message.id, {
        ...{ body, to: null, speed: 0, ping: null },
        ...{ name: message.name, look: message.look, wear: message.wear ?? '', voice: Boolean(message.voice) },
      })
    }
    if (message.t === 'bye') this.leave(message.id)
    if (message.t === 'all')
      for (const [id, x, y, z, r, a = ''] of message.people) {
        const p = this.people.get(id)
        if (p) {
          p.body.userData.pose((p.act = a))
          p.body.userData.up = Math.max(0, y - (this.under?.(x, z, y) ?? 0)) // carry.js: what they stand on
        }
        if (p) p.to = { x, y: y + this.land.at(x, z), z, r }
      }
    if (message.t === 'say') {
      const p = this.people.get(message.id)
      if (p) {
        if (p.bubble) drop(p.bubble)
        p.bubble = label(message.text, { size: 22 })
        p.bubble.position.y += 0.55
        p.body.add(p.bubble)
        clearTimeout(p.timer)
        p.timer = setTimeout(() => {
          drop(p.bubble)
          p.bubble = null
        }, 7000)
      }
    }
    if (message.t === 'wear') {
      const p = this.people.get(message.id)
      p?.body.userData.dress(message.wear)
      if (p) p.wear = message.wear
    }
    if (message.t === 'look') {
      const p = this.people.get(message.id)
      p?.body.userData.become(message.look)
      if (p) p.look = message.look
    }
    if (message.t === 'room') this.id = message.id
    if (message.t === 'pings')
      for (const [id, ms] of message.of) {
        const p = id === this.id ? this : this.people.get(id)
        if (p) p.ping = ms
      }
    if (message.t === 'do') this.onDo?.(message.id, message)
    if (message.t === 'memory') this.onMemory(message.memory)
    this.onCount(this.people.size)
    for (const ear of this.ears) ear(message)
  }
  leave(id) {
    const p = this.people.get(id)
    if (p) {
      clearTimeout(p.timer)
      drop(p.body)
      this.people.delete(id)
    }
  }
  send(message) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(message))
  }
  async loadGhosts(campus) {
    const trails = await (await api(`/api/trails?campus=${campus}`)).json()
    this.ghosts = trails
      .filter(t => t.points?.length > 1)
      .slice(0, 8)
      .map((t, i) => {
        const body = makePerson(0, true)
        const days = Math.floor((Date.now() - Date.parse(t.createdAt)) / 864e5),
          when =
            days < 1
              ? 'today'
              : days < 2
                ? 'yesterday'
                : days < 14
                  ? `${days} days ago`
                  : days < 60
                    ? `${Math.floor(days / 7)} weeks ago`
                    : `${Math.floor(days / 30)} months ago`
        body.add(label(`Walked here ${when}`, { size: 18, ghost: true }))
        this.scene.add(body)
        return { body, points: t.points, at: (i * 17) % (t.points.length - 1) }
      })
  }
  update(dt, me) {
    for (const p of this.people.values())
      if (p.to) {
        const b = p.body,
          k = 1 - Math.exp(-dt * 9)
        if (!b.visible || b.position.distanceTo(p.to) > 25) {
          b.position.copy(p.to)
          p.high = p.to.y
          b.visible = true
        }
        b.position.y = p.high
        const { x, z } = b.position,
          high = p.high
        b.position.lerp(p.to, k)
        p.high = b.position.y
        b.rotation.y += wrap(p.to.r - b.rotation.y) * k
        const went = Math.hypot(b.position.x - x, p.high - high, b.position.z - z)
        p.speed += (Math.min(12, went / Math.max(dt, 0.001)) - p.speed) * 0.2
        stroll(b, p.speed, dt, b.position.distanceToSquared(me))
      }
    for (const g of this.ghosts) {
      g.at = Math.max(0, g.at + dt) % (g.points.length - 1)
      const i = Math.floor(g.at),
        f = g.at - i,
        [x0, z0] = g.points[i],
        [x1, z1] = g.points[i + 1],
        speed = length(x1 - x0, z1 - z0)
      g.body.position.set(x0 + (x1 - x0) * f, 0, z0 + (z1 - z0) * f)
      g.body.position.y = this.land.at(g.body.position.x, g.body.position.z)
      if (speed > 0.1) g.body.rotation.y = Math.atan2(-(x1 - x0), -(z1 - z0))
      const d2 = g.body.position.distanceToSquared(me)
      g.body.visible = speed < 12 && d2 > 2.25 && d2 < 25600
      if (g.body.visible) stroll(g.body, speed, dt, d2)
    }
  }
}
