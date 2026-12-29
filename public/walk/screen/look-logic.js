// When to show "Click to look around" (#loose in index.html), which shows while the page has the class loose. No drawing
// here, so it can be tested without a browser. menu.js also adds the class when the mouse is let go.
//
// A browser only gives a page the mouse just after a click or a key. Pressing Start early starts the game later by itself,
// with no click behind it, so the ask is refused and moving the mouse does nothing until you click. Say so then.
// Phones never ask for the mouse, and look with a thumb, so they never get the line.
export function lookHint({ doc, canvas, phone }) {
  // The page's classes are looked up when needed, so this can be set up before the page has a body.
  const page = () => doc.body.classList,
    held = () => doc.pointerLockElement === canvas
  const refused = () => phone || held() || page().add('loose')
  doc.addEventListener('pointerlockerror', refused)
  doc.addEventListener('pointerlockchange', () => held() && page().remove('loose'))
  return refused
}
