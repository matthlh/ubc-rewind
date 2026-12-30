// An orange glow around one building, so a new player can tell which one a card means. It is a see-through shell just outside the
// walls, with a brighter band along the top that also shows, fainter, through whatever stands in front.
const COLOUR = 0xff7a1a, // as the light in waypoint.js
  OUT = 0.6, // metres from the walls
  BAND = 2.2 // metres

export function makeGlow({ THREE, scene, me, calm }, building) {
  const { polys, floor, low, height } = building,
    top = floor + height + 0.5
  // A fence along the outline between two heights. A corner moves out along the middle of its two walls.
  function fence(from, to) {
    const at = []
    for (const [ring] of polys) {
      const spin = Math.sign(THREE.ShapeUtils.area(ring)),
        away = (p, q) => {
          const d = p.distanceTo(q) || 1
          return [(spin * (q.y - p.y)) / d, (spin * (p.x - q.x)) / d]
        },
        out = ring.map((p, i) => {
          const [ax, az] = away(ring.at(i - 1), p),
            [bx, bz] = away(p, ring[(i + 1) % ring.length]),
            d = Math.hypot(ax + bx, az + bz) || 1
          return [p.x + ((ax + bx) / d) * OUT, p.y + ((az + bz) / d) * OUT]
        })
      out.forEach(([x, z], i) => {
        const [u, w] = out[(i + 1) % out.length]
        at.push(x, from, z, u, from, w, u, to, w, x, from, z, u, to, w, x, to, z)
      })
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  }
  const glow = new THREE.Group()
  const add = (geometry, strong, more) => {
    const material = new THREE.MeshBasicMaterial({
      ...{ color: COLOUR, transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide },
      ...more,
    })
    material.userData.strong = strong
    glow.add(new THREE.Mesh(geometry, material))
  }
  const band = fence(top - BAND, top)
  add(fence(low - 1, top - BAND), 0.24)
  add(band, 0.85)
  add(band, 0.3, { depthFunc: THREE.GreaterDepth })
  glow.visible = false
  scene.add(glow)

  const [x0, x1, z0, z1] = building.box
  let clock = 0,
    shown = 0
  return {
    update(dt, on) {
      clock += dt
      shown = Math.max(0, Math.min(1, shown + (on ? dt : -dt) * 2))
      glow.visible = shown > 0
      if (!glow.visible) return
      // Faint from close by, where it would only colour everything you see.
      const far = Math.hypot(Math.max(x0 - me.pos.x, me.pos.x - x1, 0), Math.max(z0 - me.pos.z, me.pos.z - z1, 0)),
        pulse = calm ? 1 : 0.85 + 0.15 * Math.sin(clock * 2.4),
        k = shown * pulse * Math.max(0.3, Math.min(1, far / 60))
      for (const { material } of glow.children) material.opacity = material.userData.strong * k
    },
  }
}
