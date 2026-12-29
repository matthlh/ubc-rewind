// The inside of buildings you can walk into: what you see in there, the seats, and a camera that stays in the room.
// The rooms themselves are tables in inside-data.js.
import { breathe, tired } from '../engine/breathe.js'
import { still } from '../engine/herd.js'
import { buildInside, SHEET } from './inside-build.js'
import { PIECES } from './inside-logic.js'
import { seeded } from '../engine/maths.js'

const NEAR = 45, // metres from the middle of a building where its windows start to go dark
  FAR = 75 // and where they are, so nothing inside is drawn

export default async function make(game) {
  const { THREE, me, body, camera, state, others, scene, buildings, phone } = game,
    userData = body.userData,
    open = buildings.filter(b => b.indoors),
    shown = []
  for (const b of open) shown.push(await furnished(b))

  const here = (x = me.pos.x, z = me.pos.z) => open.find(b => b.year <= state.year && b.indoors.open(x, z)) ?? null
  // The height of the ceiling over a spot. Infinity outdoors.
  game.lid = (x, z) => Math.min(Infinity, ...open.map(b => b.indoors.lid(x, z)))
  game.indoors = here

  /* ---------- Seats ---------- */
  let sat = null, // { x, z, from }
    walking = false,
    told = false
  const offered = { text: '', d: 0, act: null }
  const taken = (x, z) => {
    for (const p of others.people.values())
      if (p.act === 'sit' && Math.hypot(p.body.position.x - x, p.body.position.z - z) < 0.35) return true
    return false
  }
  function sit() {
    const s = here()?.indoors.seat(me.pos.x, me.pos.z, 1.1, taken)
    if (!s || me.act) return
    sat = { x: s.x, z: s.z, from: [me.pos.x, me.pos.z] }
    userData.seat = s.high
    me.act = 'sit'
    me.pos.x = s.x
    me.pos.z = s.z
    me.pos.y = game.land.at(s.x, s.z)
    me.yaw = s.turn
    me.vx = me.vz = me.vy = me.up = me.on = me.speed = 0
  }
  function stand() {
    if (!sat) return
    ;[me.pos.x, me.pos.z] = sat.from
    rise()
  }
  function rise() {
    sat = null
    if (me.act === 'sit') me.act = ''
  }

  return {
    offer() {
      if (sat) return Object.assign(offered, { text: 'Stand up', d: 0, act: stand })
      if (me.act || me.up || game.ride?.kind || userData.limp) return null
      const s = here()?.indoors.seat(me.pos.x, me.pos.z, 1.1, taken)
      return s && Object.assign(offered, { text: 'Sit down', d: s.d, act: sit })
    },
    move(dt, { f, s, jump }) {
      const wants = Math.hypot(f, s) > 0.1 || jump,
        fresh = wants && !walking
      walking = wants
      if (!sat) return
      // Something else moved you or posed you: the map, a shove, an emote.
      if (userData.limp || me.act !== 'sit' || Math.hypot(me.pos.x - sat.x, me.pos.z - sat.z) > 0.05) return void rise()
      if (fresh) return void stand()
      me.vx = me.vz = me.speed = 0
      return true
    },
    camera() {
      for (const s of shown) s.look()
      // The camera in front of you keeps out of the walls by itself: see you.js.
      if (me.third && !me.front && !userData.limp) keepIn()
    },
    update() {
      for (const p of others.people.values())
        if (p.act === 'sit') {
          const { x, z } = p.body.position,
            b = here(x, z)
          p.body.userData.seat = b ? b.indoors.seatAt(x, z) : 0
        }
      if (told || !state.started || me.up > 0.5) return
      for (const b of open)
        if (b.year <= state.year && b.doors.some(d => Math.hypot(d.x - me.pos.x, d.z - me.pos.z) < 9)) {
          told = true
          if (!here()) game.toast(`${b.name} is open. Walk in through the door`)
        }
    },
  }

  /* ---------- The camera behind you ---------- */
  function keepIn() {
    const b = here()
    if (!b) return
    const inn = b.indoors,
      { x, z } = me.pos,
      up = Math.sin(me.pitch),
      flat = Math.max(0.2, Math.cos(me.pitch)),
      [rx, rz] = [Math.cos(me.yaw), -Math.sin(me.yaw)],
      [bx, bz] = [Math.sin(me.yaw), Math.cos(me.yaw)],
      // First to the side, over your shoulder, then back from there.
      side = Math.max(0, Math.min(0.45, inn.sight(x, z, rx, rz, 0.75) - 0.3)),
      sx = x + rx * side,
      sz = z + rz * side,
      // A camera has some width, so look back along three lines.
      clear = Math.min(...[-0.2, 0, 0.2].map(k => inn.sight(sx + rx * k, sz + rz * k, bx, bz, 3.4 * flat + 0.3))),
      back = Math.max(0.05, clear - 0.3),
      cx = sx + bx * back,
      cz = sz + bz * back,
      eye = me.pos.y + 1.81,
      top = inn.headroom(cx, cz)
    camera.position.set(cx, Math.max(me.pos.y + 0.3, Math.min(top, eye - (up * back) / flat)), cz)
  }

  /* ---------- What you see ---------- */
  async function furnished(b) {
    const inn = b.indoors,
      { out, glass, words } = await buildInside(inn, async () => tired() && (await breathe())),
      far = { value: 0 },
      group = new THREE.Group(),
      map = new THREE.CanvasTexture(sheet(inn, words, phone ? 0.5 : 1))
    Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: phone ? 2 : 8 })
    const shape = lists => {
      const g = new THREE.BufferGeometry()
      for (const [name, size] of [
        ['position', 3],
        ['normal', 3],
        ['uv', 2],
        ['color', 3],
        ['lit', 4],
      ])
        if (lists[name]) g.setAttribute(name, new THREE.Float32BufferAttribute(lists[name], size))
      return g
    }
    const put = (geometry, material) => {
      const m = new THREE.Mesh(geometry, material)
      m.position.set(inn.table.at[0], inn.y, inn.table.at[1])
      m.rotation.y = inn.turn
      group.add(m)
      return still(m)
    }
    const rooms = put(shape(out), roomMaterial(map))
    rooms.castShadow = rooms.receiveShadow = true
    // After the soft shade on the ground at the foot of every building, which shows through anything drawn before it.
    rooms.renderOrder = -2
    const panes = put(shape(glass), glassMaterial(far))
    panes.renderOrder = 2
    scene.add(group)
    const [x, z] = inn.out((inn.reach[0] + inn.reach[1]) / 2, (inn.reach[2] + inn.reach[3]) / 2)
    return {
      look() {
        const d = Math.hypot(me.pos.x - x, me.pos.z - z)
        group.visible = b.year <= state.year
        rooms.visible = d < FAR
        far.value = Math.max(0, Math.min(1, (d - NEAR) / (FAR - NEAR - 3)))
      },
    }
  }
  // Daylight and lamps were worked out for every corner in inside-build.js. They take the place of the light from the sky, which
  // has no idea there is a roof. The sun itself still comes in through the windows.
  function roomMaterial(map) {
    const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.62, transparent: true })
    m.defines.NO_LAMPS = '' // the lamps outside: see lamps.js
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 lit; varying vec4 vLit;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLit;').replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
          reflectedLight.indirectDiffuse = vLit.rgb * diffuseColor.rgb * ${LIGHT.toFixed(2)};
          reflectedLight.indirectSpecular *= .22 * min(1., vLit.g);
          totalEmissiveRadiance += diffuseColor.rgb * vLit.a;`,
      )
    }
    return m
  }
  // From close by you see in. From further off windows look dark and full of sky, and by then nothing is drawn behind them.
  function glassMaterial(far) {
    const m = new THREE.MeshStandardMaterial({
      color: 0x1c2a30,
      roughness: 0.06,
      transparent: true,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      depthWrite: false,
    })
    m.onBeforeCompile = s => {
      s.uniforms.uAway = far
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uAway;')
        .replace(
          '#include <opaque_fragment>',
          `float edge = pow(1. - abs(dot(normalize(vViewPosition), normal)), 4.);
          diffuseColor.a = mix(gl_FrontFacing ? .16 + .6 * edge : .05 + .2 * edge, 1., uAway);
          #include <opaque_fragment>`,
        )
    }
    return m
  }
}
// How bright white paper is in a well lit room.
const LIGHT = 0.85

// The one picture everything inside is painted from: the floor, then the words, then a patch of white.
function sheet(inn, words, scale) {
  const { wide, high, metre, z: top, white } = SHEET,
    c = Object.assign(document.createElement('canvas'), { width: wide * scale, height: high * scale }),
    ctx = c.getContext('2d')
  ctx.scale(scale, scale)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, wide, high)
  // Polished concrete: a grey with big soft patches in it, a little grit, and the lines it was cut along.
  let n = 7
  const some = () => seeded(++n),
    [x0, x1] = [0, words[0]?.x ?? white[0]]
  ctx.save()
  ctx.beginPath()
  ctx.rect(x0, 0, x1 - x0 - 8, high)
  ctx.clip()
  ctx.fillStyle = '#a3a29d'
  ctx.fillRect(0, 0, x1, high)
  for (let i = 0; i < 260; i++) {
    const x = some() * x1,
      y = some() * high,
      r = 30 + some() * 130,
      blob = ctx.createRadialGradient(x, y, 0, x, y, r),
      light = some() > 0.5
    blob.addColorStop(0, light ? 'rgba(196,194,186,.16)' : 'rgba(96,96,94,.13)')
    blob.addColorStop(1, light ? 'rgba(196,194,186,0)' : 'rgba(96,96,94,0)')
    ctx.fillStyle = blob
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = some() > 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.08)'
    ctx.fillRect(some() * x1, some() * high, 1.6, 1.6)
  }
  ctx.fillStyle = 'rgba(60,60,58,.5)'
  for (const x of [5.9, 9.9, 13.9, 17.9, 21.9]) ctx.fillRect(x * metre, 0, 1.2, high)
  for (const z of [4, 8.95]) ctx.fillRect(0, (z - top) * metre, x1, 1.2)
  // Soft shadows under the furniture.
  for (const f of inn.furniture) {
    const p = PIECES[f.kind]
    if (!p) continue
    const w = (f.size ? f.size / 2 : p.wide) * 1.25,
      d = p.deep * 1.35
    ctx.save()
    ctx.translate(f.px * metre, (f.pz - top) * metre)
    ctx.rotate((-f.deg * Math.PI) / 180)
    ctx.scale(w * metre, d * metre)
    const blob = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    blob.addColorStop(0, `rgba(20,20,22,${p.seat ? 0.42 : 0.4})`)
    blob.addColorStop(0.55, 'rgba(20,20,22,.26)')
    blob.addColorStop(1, 'rgba(20,20,22,0)')
    ctx.fillStyle = blob
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  ctx.restore()
  for (const w of words) {
    const exit = w.text === 'EXIT'
    ctx.fillStyle = exit ? '#1b1c1e' : /^\d+$/.test(w.text) ? '#22304a' : '#141516'
    ctx.fillRect(w.x, w.y - 3, w.wide, w.high + 6)
    ctx.fillStyle = exit ? '#ff4a36' : '#fff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let size = w.high * 0.78
    do ctx.font = `600 ${size}px Hanken`
    while (ctx.measureText(w.text).width > w.wide * 0.88 && (size *= 0.95) > 6)
    ctx.fillText(w.text, w.x + w.wide / 2, w.y + w.high * 0.54)
  }
  return c
}
