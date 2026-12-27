// Works out the shape of the ground beside the page, so the start screen never freezes.
import { groundMesh } from './ground-mesh.js'
onmessage = e => {
  const g = groundMesh(e.data)
  postMessage(g, [g.position.buffer, g.normal.buffer, g.index.buffer])
}
