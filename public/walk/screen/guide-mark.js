// The small orange mark that floats over the guide while they have quests for you. The same colour and shape as the tip under the
// light in waypoint.js.
const COLOUR = 0xff7a1a

export function makeMark({ THREE, scene, me, calm }) {
  let mark = null,
    clock = 0
  return {
    // over is the top of their head, or null for no mark.
    update(dt, over) {
      if (!over) {
        if (mark) mark.visible = false
        return
      }
      if (!mark) {
        mark = new THREE.Mesh(
          new THREE.ConeGeometry(0.075, 0.16, 4).rotateX(Math.PI),
          new THREE.MeshBasicMaterial({ color: COLOUR, toneMapped: false, fog: false }),
        )
        scene.add(mark)
      }
      clock += dt
      // Bigger from far off, so it can still be seen across the grass.
      const size = Math.max(1, Math.min(4, Math.hypot(over.x - me.pos.x, over.z - me.pos.z) / 12))
      mark.visible = true
      mark.scale.setScalar(size)
      mark.position.set(over.x, over.y + 0.2 + size * 0.12 + (calm ? 0 : Math.sin(clock * 2.4) * 0.05), over.z)
      if (!calm) mark.rotation.y = clock * 1.2
    },
  }
}
