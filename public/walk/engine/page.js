// Small helpers for building the page.
export const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props)
  n.append(...kids.filter(Boolean))
  return n
}
// Sets the words in something only if they changed.
export const put = (node, text) => node.textContent === text || (node.textContent = text)
