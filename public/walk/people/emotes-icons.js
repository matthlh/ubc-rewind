// A small drawing for each emote, and for rock, paper and scissors: strokes on a 24 by 24 grid.
const SCISSORS =
  '<path d="M7.5 13L5.5 3.5M12 12l3.5-8.5M7.5 13v4a4 4 0 0 0 4 4h1.5a4 4 0 0 0 4-4v-1.5a2.5 2.5 0 0 0-2.5-2.5z"/>'
export const ICONS = {
  wave: '<circle cx="9.5" cy="5" r="2.4"/><path d="M9.5 7.4V15L6 21M9.5 15l3.5 6M9.5 10L6 14M9.5 10l5-1L16 4.5M20 2.5l1 2M21.5 8.5l-1.8-.5"/>',
  clap: '<circle cx="7" cy="5" r="2.4"/><path d="M7 7.4V15l-3 6M7 15l3 6M7 9.5l7-1.5M7 11.5l7 .5M18 6l1.5-2M19 10h2.5M18 14l1.5 2"/>',
  cheer:
    '<circle cx="12" cy="6.5" r="2.3"/><path d="M12 8.8V15.5l-2 5.5M12 15.5l2 5.5M12 11.5L7 9 5.5 3M12 11.5L17 9l1.5-6"/>',
  five: '<circle cx="4.5" cy="8.5" r="2"/><circle cx="19.5" cy="8.5" r="2"/><path d="M4.5 10.5V16.5L2.5 21M4.5 16.5l2 4.5M19.5 10.5V16.5l-2 4.5M19.5 16.5l2 4.5M4.5 13L11.5 7.5M19.5 13L12.5 7.5M12 1.5V3.5"/>',
  dap: '<rect x="6.5" y="9" width="4.5" height="6" rx="1.8" fill="currentColor"/><rect x="13" y="9" width="4.5" height="6" rx="1.8" fill="currentColor"/><path d="M1.5 12h5M22.5 12h-5M12 3v2.5M12 18.5V21"/>',
  rps: SCISSORS,
  point: '<circle cx="8" cy="5" r="2.4"/><path d="M8 7.4V15l-3 6M8 15l3 6M8 10l-3 4M8 10h12.5M17.5 7l3 3-3 3"/>',
  shrug:
    '<circle cx="12" cy="5" r="2.4"/><path d="M12 7.4V15l-3.5 6M12 15l3.5 6M12 10.5L7 12.5 4 9M12 10.5l5 2L20 9"/>',
  flex: '<circle cx="12" cy="5.5" r="2.4"/><path d="M12 7.9V15l-3.5 6M12 15l3.5 6M4.5 5.5v5h15v-5"/>',
  dance:
    '<circle cx="14" cy="4.5" r="2.4"/><path d="M14 7l-1.5 7.5-4.5 2V21M12.5 14.5l4 2.5 1.5 4M13.5 9.5l-4.5 3L6.5 10M13.5 9.5l4.5 2L21 8M3.5 6V2l3-.8"/>',
  jacks: '<circle cx="12" cy="5" r="2.4"/><path d="M12 7.4v7.1L6 21M12 14.5l6 6.5M12 10.5L4.5 6M12 10.5L19.5 6"/>',
  pushups: '<circle cx="5" cy="9.5" r="2.3"/><path d="M7.5 11.5L20 17M9.5 12.5V17M3 21h18"/>',
  lie: '<circle cx="4.5" cy="15" r="2.3"/><path d="M7.3 16H21M3 20.5h18M14 5.5h4L14 11h4"/>',
  sit: '<circle cx="9" cy="5.5" r="2.4"/><path d="M9 7.9V15h6.5v6M9 11l4.5 2M3 21h18"/>',
  bow: '<circle cx="18.5" cy="9.5" r="2.3"/><path d="M8.5 12.5V21M8.5 12.5L16 10M13 11.5V16.5M5 21h7"/>',
  rock: '<path d="M6 12V9.5a2 2 0 0 1 4 0a2 2 0 0 1 4 0a2 2 0 0 1 4 0V15a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM6 13.5h6"/>',
  paper:
    '<path d="M6.5 14V6.5M10 11.5V3.5M13.5 11.5V3.5M17 13V6M6.5 14v2a5 5 0 0 0 5 5h.5a5 5 0 0 0 5-5V13M17 16l4-4"/>',
  scissors: SCISSORS,
}

// One of them as a piece of the page. It is drawn twice, dark and thick with white on top, so it reads over sky, grass or a
// wall. The size and the colours are .icon in limbs.css.
export function icon(name) {
  const box = document.createElement('i')
  box.className = 'icon'
  box.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><g>${ICONS[name]}</g>${ICONS[name]}</svg>`
  return box
}
