// Games to play: a board by the start, and the Games app on your phone. Both show game.modes, so a game is only listed once.
import * as THREE from 'three'
import { standAt } from './spots.js'
import { board } from './toys.js'

const REACH = 3.2,
  SEE = 90
// Where you arrive, and by the Engineers' Cairn. Each is moved to the nearest clear ground and faces the point after it.
export const SPOTS = [
  { at: [-125, -200.5], face: [-135, -205] },
  { at: [122, 356], face: [132, 365] },
]

// One entry per game, in the order they were added. A game that comes late still turns up.
export const modesOf = game => {
  const seen = new Set()
  return (game.modes ?? []).filter(
    m => m?.id && m.name && typeof m.start === 'function' && !seen.has(m.id) && seen.add(m.id),
  )
}
export function gameList(game) {
  const { el } = game,
    all = modesOf(game)
  if (!all.length) return el('p', { className: 'hint', textContent: 'There are no games here yet.' })
  return el(
    'ul',
    { className: 'games' },
    ...all.map(m =>
      el(
        'li',
        {},
        el('div', {}, el('h3', { textContent: m.name }), m.about && el('p', { textContent: m.about })),
        el('button', {
          type: 'button',
          className: 'primary',
          textContent: 'Play',
          ariaLabel: `Play ${m.name}`,
          onclick: () => {
            game.closePhone?.()
            game.$('card').close()
            m.start()
          },
        }),
      ),
    ),
  )
}
const gamesApp = game => ({
  id: 'games',
  name: 'Games',
  icon: 'M6 21V4M6 5c4-2.5 7 2.5 12 0v9c-5 2.5-8-2.5-12 0',
  open: page => page.append(gameList(game)),
})

const W = 768,
  H = 470
export default function boards(game) {
  const { scene, land, walls, buildings, me, renderer } = game
  game.modes ??= []
  // With nothing to play there is no board and no app. A game has to come before this in mods.js to bring them back.
  if (!modesOf(game).length) return {}
  ;(game.apps ??= []).unshift(gamesApp(game))
  if (game.id !== 'ubcv') return {}

  /* ---- The board: posts and planks in one piece, and one sheet pinned to it ---- */
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }),
    ctx = c.getContext('2d'),
    map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const paper = new THREE.MeshStandardMaterial({ map, roughness: 0.85 }),
    sheet = new THREE.PlaneGeometry(1.7, 1.04)
  let wrote = ''
  function write() {
    const all = modesOf(game),
      key = all.map(m => m.name).join('/')
    if (key === wrote) return
    wrote = key
    ctx.fillStyle = '#f7f9f9'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#ff7a1a'
    ctx.fillRect(0, 0, W, 128)
    ctx.fillStyle = '#182329'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.font = '800 84px Hanken'
    ctx.fillText('Games', 40, 70)
    // With many games the names shrink, and past eight the last line says there are more.
    const rows =
        all.length > 8 ? [...all.slice(0, 7).map(m => m.name), `And ${all.length - 7} more`] : all.map(m => m.name),
      step = Math.min(110, (H - 160) / Math.max(1, rows.length))
    rows.forEach((name, i) => {
      let size = Math.min(80, step * 0.74)
      do ctx.font = `650 ${size}px Hanken`
      while (ctx.measureText(name).width > W - 80 && (size -= 2) > 14)
      ctx.fillText(name, 40, 152 + step * (i + 0.5))
    })
    map.needsUpdate = true
  }
  const stands = SPOTS.map(({ at, face }) => {
    const facing = Math.atan2(face[0] - at[0], face[1] - at[1]),
      s = standAt({ at, face: facing }, null, (x, z) => [x, z], { buildings, walls }, 1.1),
      wood = board(),
      front = new THREE.Mesh(sheet, paper),
      turn = Math.atan2(face[0] - s.x, face[1] - s.z)
    front.position.set(0, 1.38, 0.031)
    front.receiveShadow = true
    wood.add(front)
    wood.position.set(s.x, land.at(s.x, s.z), s.z)
    wood.rotation.y = turn
    for (const side of [-0.86, 0, 0.86]) walls.block(s.x + Math.cos(turn) * side, s.z - Math.sin(turn) * side, 0.3)
    scene.add(wood)
    return { ...s, wood }
  })
  const offered = { text: 'See the games', d: 0, act: () => game.card('Games', gameList(game)) }
  return {
    stands,
    offer() {
      for (const s of stands) {
        const d = Math.hypot(s.x - me.pos.x, s.z - me.pos.z)
        if (d < REACH) return Object.assign(offered, { d })
      }
      return null
    },
    update() {
      let near = false
      for (const s of stands) near = (s.wood.visible = Math.hypot(s.x - me.pos.x, s.z - me.pos.z) < SEE) || near
      if (near) write()
    },
  }
}
