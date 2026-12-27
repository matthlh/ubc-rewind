// Press E at a landmark to read who made it, what it is, and where that comes from. Facts only: see landmarks-data.js.
export default function artCard(game) {
  const { el } = game
  let at = null,
    looked = 0
  // Asked for every frame, so only look around a few times a second.
  function here() {
    const now = performance.now()
    if (now - looked > 300) {
      looked = now
      const { x, z } = game.me.pos
      at = game.landmarks?.near(x, z) ?? null
      if (!at?.about) at = null
    }
    return at
  }
  const open = p => {
    game.count?.('art', 1, p.name)
    if (p.nation) game.count?.('indigenous-art', 1, p.name)
    game.card(
      p.name,
      p.by && el('p', { textContent: p.by }),
      el('p', { textContent: p.about }),
      el('p', { textContent: [p.model && 'This is a simplified model.', p.guess].filter(Boolean).join(' ') }),
      el(
        'p',
        {},
        'Source: ',
        el('a', { href: p.url, target: '_blank', rel: 'noopener', textContent: new URL(p.url).hostname }),
      ),
    )
  }
  return {
    offer() {
      const p = here()
      return (
        p && {
          text: `Read about ${p.name}`,
          d: Math.hypot(p.x - game.me.pos.x, p.z - game.me.pos.z),
          act: () => open(p),
        }
      )
    },
  }
}
