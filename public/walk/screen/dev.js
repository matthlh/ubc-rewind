// Developer tools: fly, go fast, jump anywhere, make clones, and see what a frame costs.
// Only there with ?dev in the address. Then ` closes and opens it. Extra settings: ?dev&fly&speed=5&clones=20
import { length, wrap } from '../engine/maths.js'
import { drop, makePerson, stroll } from '../people/people.js'

const SPEEDS = [1, 2, 5, 12, 30],
  TIMES = [1, 0.5, 0.2, 0.05]
const ACTS = ['stand', 'wander', 'follow', 'dance', 'wave', 'talk', 'sit', 'cheer']

// Where you end up after flying for a moment. No walls, no ground, up and down on their own keys.
export function flyStep(at, look, input, speed, dt) {
  const c = Math.cos(look.pitch),
    f = input.f * speed * dt,
    s = input.s * speed * dt
  return {
    x: at.x - Math.sin(look.yaw) * c * f + Math.cos(look.yaw) * s,
    y: at.y + Math.sin(look.pitch) * f + input.lift * speed * dt,
    z: at.z - Math.cos(look.yaw) * c * f - Math.sin(look.yaw) * s,
  }
}
// Buildings whose name has every word you typed, best match first.
export function findPlaces(buildings, text, most = 6) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return buildings
    .filter(b => {
      const n = b.name.toLowerCase()
      return words.every(w => n.includes(w))
    })
    .sort(
      (a, b) =>
        b.name.toLowerCase().startsWith(words[0]) - a.name.toLowerCase().startsWith(words[0]) || b.area - a.area,
    )
    .slice(0, most)
}
// "49.2606, -123.2460" or a pasted link that has it.
export function readSpot(text) {
  const link = /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(text),
    plain = /^\s*(-?\d+\.\d+)\s*[, ]\s*(-?\d+\.\d+)\s*$/.exec(text)
  let lng, lat
  if (link) [lng, lat] = [Number(link[1]), Number(link[2])]
  else if (plain) [lat, lng] = [Number(plain[1]), Number(plain[2])]
  else return null
  if (Math.abs(lat) > Math.abs(lng)) [lng, lat] = [lat, lng] // whichever way round they were pasted
  return [lng, lat]
}

export default function make(game) {
  const ask = new URLSearchParams(globalThis.location?.search ?? '')
  // Players get none of this, not even the keys.
  if (!ask.has('dev')) return {}
  const { THREE, me, land, walls, el, cheat, state, keys } = game
  let open = false,
    flying = false,
    act = 'wander',
    panel = null,
    readout = null,
    told = 0,
    timer = null,
    wires = false,
    look = Math.floor(Math.random() * 9999)
  const clones = [],
    buttons = []
  const spot = (back = 4) => {
    const x = me.pos.x - Math.sin(me.yaw) * back,
      z = me.pos.z - Math.cos(me.yaw) * back
    return new THREE.Vector3(x, land.at(x, z), z)
  }
  const refresh = () => {
    for (const b of buttons) {
      const on = b.on?.()
      if (on !== undefined) b.node.setAttribute('aria-pressed', on)
      if (b.text) b.node.textContent = b.text()
    }
  }

  function fly(on = !flying) {
    flying = cheat.fly = on
    me.vy = 0
    if (on) {
      me.up = Math.max(me.up, 1.5)
      me.pos.y = land.at(me.pos.x, me.pos.z) + me.up
    }
    game.toast(
      on ? `Flying. ${game.keyName('Space')} up, C down, ${game.keyName('ShiftLeft')} faster, B to land.` : 'Landing',
    )
    // Drop to the ground gently instead of falling out of the sky, and never inside a wall.
    if (!on) {
      me.up = 0
      walls.eject(me.pos, game.buildings, state.year)
      me.pos.y = land.at(me.pos.x, me.pos.z)
    }
    refresh()
  }
  function put(x, z) {
    if (flying) {
      me.pos.x = x
      me.pos.z = z
      return
    }
    me.pos.set(x, 0, z)
    me.up = me.vy = me.vx = me.vz = 0
    walls.eject(me.pos, game.buildings, state.year)
    me.pos.y = land.at(me.pos.x, me.pos.z)
  }
  // Jump to whatever the middle of the screen points at.
  function blink() {
    const d = new THREE.Vector3(0, 0, -1).applyEuler(game.camera.rotation),
      from = game.camera.position
    for (let t = 2; t < 1500; t += Math.max(0.5, t * 0.01))
      if (from.y + d.y * t <= land.at(from.x + d.x * t, from.z + d.z * t))
        return put(from.x + d.x * t, from.z + d.z * t)
    game.toast('Aim at the ground first')
  }

  function clone(n = 1, same = true) {
    const mine = game.others.look ?? game.store.get('rewind-look', 0)
    for (let i = 0; i < n && clones.length < 150; i++) {
      const at =
          n === 1
            ? spot(3)
            : spot(4 + Math.sqrt(i) * 1.1).add(
                new THREE.Vector3(Math.sin(i * 2.4), 0, Math.cos(i * 2.4)).multiplyScalar(Math.sqrt(i) * 1.1),
              ),
        body = makePerson(same ? mine : look++)
      walls.eject(at, game.buildings, state.year)
      at.y = land.at(at.x, at.z)
      body.position.copy(at)
      body.rotation.y = me.yaw + Math.PI
      const c = {
        body,
        name: 'Clone',
        act,
        vx: 0,
        vz: 0,
        aim: Math.random() * 6.28,
        wait: Math.random() * 3,
        get pos() {
          return body.position
        },
        dodge() {},
        shove(vx, vz, power) {
          if (power > 0.3 && game.ragdoll && !c.down) {
            c.down = true
            game.ragdoll(body, { vx, vy: 1 + power * 2, vz }, () => {
              c.down = false
            })
          } else {
            c.vx += vx
            c.vz += vz
          }
        },
      }
      game.scene.add(body)
      game.crowd.add(c)
      clones.push(c)
    }
    refresh()
  }
  function clear() {
    for (const c of clones.splice(0)) {
      game.crowd.delete(c)
      drop(c.body)
    }
    refresh()
  }
  // Knocks over everyone close by.
  function blast(reach = 14) {
    let n = 0
    for (const p of [...game.crowd]) {
      const dx = p.pos.x - me.pos.x,
        dz = p.pos.z - me.pos.z,
        d = Math.hypot(dx, dz) || 1
      if (d < reach) {
        const k = 9 * (1 - d / reach) + 2
        p.shove((dx / d) * k, (dz / d) * k, 1)
        n++
      }
    }
    game.toast(n ? `Knocked over ${n}` : 'Nobody close enough')
  }
  function moveClones(dt) {
    for (const c of clones) {
      if (c.down) continue
      const p = c.body.position,
        away = Math.hypot(me.pos.x - p.x, me.pos.z - p.z)
      let speed = 0
      if (c.act === 'follow' && away > 2.2) {
        c.aim = Math.atan2(-(me.pos.x - p.x), -(me.pos.z - p.z))
        speed = Math.min(7, away * 0.9)
      }
      if (c.act === 'wander' && (c.wait -= dt) < 0) {
        speed = 1.4
        if (c.wait < -8 || Math.random() < dt * 0.1) {
          c.wait = Math.random() * 3
          c.aim += (Math.random() - 0.5) * 3
        }
      }
      const k = 1 - Math.exp(-dt * 6),
        { x, z } = p
      c.vx += (-Math.sin(c.aim) * speed - c.vx) * k
      c.vz += (-Math.cos(c.aim) * speed - c.vz) * k
      if (Math.hypot(c.vx, c.vz) > 0.02) {
        walls.step(p, c.vx * dt, c.vz * dt, 0.3, game.buildings, state.year)
        p.y = land.at(p.x, p.z)
      }
      if (speed) c.body.rotation.y += wrap(c.aim - c.body.rotation.y) * k
      const went = length(p.x - x, p.z - z) / Math.max(dt, 0.001)
      if (speed && went < speed * 0.2) c.aim += dt * 3
      const pose = c.act === 'stand' || c.act === 'wander' || c.act === 'follow' ? '' : c.act
      if (c.body.userData.act !== pose) c.body.userData.pose(pose)
      stroll(c.body, went, dt, away * away)
    }
  }

  // Skipped frames are the whole point of a frame timer, so this waits for the graphics chip to finish.
  function measure() {
    const gl = game.renderer.getContext(),
      px = new Uint8Array(4),
      times = []
    for (let i = 0; i < 12; i++) {
      const t = performance.now()
      game.renderer.render(game.scene, game.camera)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      times.push(performance.now() - t)
    }
    game.toast(`One frame takes ${times.sort((a, b) => a - b)[6].toFixed(1)} ms to draw here`)
  }
  function wire() {
    wires = !wires
    game.scene.traverse(o => {
      for (const m of [o.material].flat()) if (m && 'wireframe' in m) m.wireframe = wires
    })
    refresh()
  }
  function shot() {
    game.renderer.render(game.scene, game.camera)
    game.canvas.toBlob(b => {
      const a = el('a', { href: URL.createObjectURL(b), download: `ubc-rewind-${Date.now()}.png` })
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    })
  }
  const where = () => {
    const [lng, lat] = game.unproject(me.pos.x, me.pos.z)
    return `${lat.toFixed(6)}, ${lng.toFixed(6)}`
  }
  async function copy() {
    const t = where()
    try {
      await navigator.clipboard.writeText(t)
      game.toast(`Copied ${t}`)
    } catch {
      game.toast(t)
    }
  }
  const next = (list, v) => list[(list.indexOf(v) + 1) % list.length]

  function build() {
    const makeButton = (text, run, on) => {
      const node = el('button', {
        type: 'button',
        onclick: () => {
          run()
          refresh()
        },
      })
      if (typeof text === 'string') node.textContent = text
      buttons.push({ node, on, text: typeof text === 'function' ? text : null })
      return node
    }
    const row = (title, ...kids) => el('section', {}, el('h3', { textContent: title }), el('div', {}, ...kids))
    const hits = el('ul'),
      find = el('input', {
        type: 'search',
        placeholder: 'Building or coordinates',
        ariaLabel: 'Go to a building or coordinates',
        autocomplete: 'off',
      })
    const go = place => {
      if (flying) fly(false)
      game.arrive(place.id)
      find.value = ''
      hits.replaceChildren()
    }
    find.oninput = () =>
      hits.replaceChildren(
        ...findPlaces(game.buildings, find.value).map(p =>
          el('li', {}, el('button', { type: 'button', textContent: p.name, onclick: () => go(p) })),
        ),
      )
    find.onkeydown = e => {
      if (e.key !== 'Enter') return
      const at = readSpot(find.value),
        p = findPlaces(game.buildings, find.value, 1)[0]
      if (at) {
        put(...game.project(...at))
        find.value = ''
      } else if (p) go(p)
      else game.toast('No places match that name.')
    }
    const fov = el('input', {
      type: 'range',
      min: 20,
      max: 110,
      value: game.camera.fov,
      ariaLabel: 'Zoom',
      oninput: () => {
        game.camera.fov = Number(fov.value)
        game.camera.updateProjectionMatrix()
      },
    })
    readout = el('pre', {})
    panel = el(
      'aside',
      { className: 'dev', ariaLabel: 'Developer tools' },
      el(
        'header',
        {},
        el('h2', { textContent: 'Developer tools' }),
        el('button', { type: 'button', textContent: 'Close', onclick: () => toggle(false) }),
      ),
      readout,
      row(
        'You',
        makeButton(
          'Fly (B)',
          () => fly(),
          () => flying,
        ),
        makeButton(
          () => `Speed ×${cheat.speed ?? 1}`,
          () => {
            cheat.speed = next(SPEEDS, cheat.speed ?? 1)
          },
        ),
        makeButton(
          'Super jump',
          () => {
            cheat.jump = cheat.jump ? undefined : 3.2
          },
          () => Boolean(cheat.jump),
        ),
        makeButton(
          'Can’t be knocked over',
          () => {
            cheat.god = !cheat.god
          },
          () => Boolean(cheat.god),
        ),
      ),
      row('Go to', find, hits, makeButton('Where I’m looking', blink), makeButton('Copy this spot', copy)),
      row(
        'Clones',
        makeButton('Clone me (K)', () => clone()),
        makeButton('10 strangers', () => clone(10, false)),
        makeButton('50 strangers', () => clone(50, false)),
        makeButton(
          () => `They ${act}`,
          () => {
            act = next(ACTS, act)
            for (const c of clones) c.act = act
          },
        ),
        makeButton('Knock everyone over', () => blast()),
        makeButton(() => `Clear ${clones.length}`, clear),
      ),
      row(
        'World',
        makeButton(
          () => ((cheat.time ?? 1) === 1 ? 'Normal speed' : `Slow motion ×${cheat.time}`),
          () => {
            cheat.time = next(TIMES, cheat.time ?? 1)
          },
        ),
        makeButton(
          'Class change',
          () =>
            game.clock?.set(game.clock.next()) || game.toast('Only the host can set the time, and nobody in public'),
        ),
        makeButton('Wireframe', wire, () => wires),
        makeButton(
          'Shadows',
          () => {
            // Turning castShadow off would build every material again, which froze the game for seconds.
            const s = game.scene.children.find(o => o.isDirectionalLight)
            s.shadow.intensity = s.shadow.intensity ? 0 : 1
          },
          () => Boolean(game.scene.children.find(o => o.isDirectionalLight)?.shadow.intensity),
        ),
      ),
      row(
        'Picture',
        fov,
        makeButton('Hide everything on screen', () => {
          toggle(false)
          document.body.classList.add('bare')
          game.toast('')
          clearTimeout(timer)
        }),
        makeButton('Save a picture', shot),
        makeButton('Time one frame', measure),
      ),
      el('p', { textContent: 'Press ` to open or close this panel. Press Esc first to free the mouse.' }),
    )
    // Typing here must not walk you around.
    panel.addEventListener('keydown', e => {
      if (game.codeOf(e) !== 'Backquote') e.stopPropagation()
    })
    document.body.append(panel)
  }
  function toggle(on = !open) {
    open = on
    // So the Esc menu stays away while the mouse is wanted here.
    cheat.panel = on
    if (!panel) build()
    panel.hidden = !on
    if (on) document.exitPointerLock?.()
    else game.canvas.focus()
    refresh()
  }
  const used = () => panel !== null
  // Start-up settings run once you are in, so walls and mods exist.
  let started = false
  function begin() {
    started = true
    toggle(true)
    if (Number(ask.get('speed')) > 0) cheat.speed = Math.min(60, Number(ask.get('speed')))
    if (ask.has('fly')) fly(true)
    if (Number(ask.get('clones')) > 0) clone(Math.min(150, Number(ask.get('clones'))), false)
    refresh()
  }

  return {
    key(code) {
      if (code === 'Backquote') {
        if (document.body.classList.contains('bare')) document.body.classList.remove('bare')
        toggle()
        return true
      }
      if (!used()) return false
      if (code === 'KeyB') {
        fly()
        return true
      }
      if (code === 'KeyK') {
        clone()
        return true
      }
      return code === 'KeyC' && flying
    },
    move(dt, input) {
      if (!flying) return false
      const speed = 14 * (cheat.speed ?? 1) * (input.run ? 4 : 1),
        lift = (input.jump ? 1 : 0) - (keys.has('KeyC') ? 1 : 0)
      const at = flyStep(me.pos, me, { ...input, lift }, speed, dt / (cheat.time ?? 1)),
        floor = land.at(at.x, at.z)
      me.pos.set(at.x, Math.min(2500, Math.max(floor + 0.02, at.y)), at.z)
      me.up = me.pos.y - floor
      me.vy = me.vx = me.vz = me.speed = 0
      return true
    },
    update(dt, now) {
      if (!started && state.started) begin()
      if (clones.length) moveClones(dt)
      if (!open || now - told < 250) return
      told = now
      const i = game.renderer.info.render
      readout.textContent = `${Math.round(globalThis.__walk?.fps ?? 0)} frames a second\n${i.calls} draws, ${(i.triangles / 1e6).toFixed(2)} M triangles\n${where()}\nheight ${me.pos.y.toFixed(1)} m, ${me.speed.toFixed(1)} m/s, ${game.crowd.size} people near`
    },
  }
}
