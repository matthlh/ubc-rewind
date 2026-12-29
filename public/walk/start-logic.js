// What the start screen says when campus did not load. It draws nothing, so tests can run it.

export const RELOAD = 'Campus did not load. Reload to try again.'
// three.js draws with WebGL 2 and stops at once without it. Reloading never helps then, so the player is told why.
export const NO_3D = 'This browser or device can’t show 3D (WebGL). Try an up-to-date Chrome, Firefox, Edge or Safari.'

// Such a browser can't find three.js, and reloading doesn't change that. Safari before 16.4 is one.
export const TOO_OLD = 'This browser is too old for the game. Update it, or try another one.'

// True if this browser can make a WebGL 2 canvas. doc is the page's document.
export function draws3d(doc) {
  try {
    const gl = doc.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return Boolean(gl)
  } catch {
    return false
  }
}

// True if this browser reads the import map in index.html, which says where three.js is.
function readsMaps(doc) {
  const script = doc.defaultView?.HTMLScriptElement
  return !script || Boolean(script.supports?.('importmap'))
}

export const failure = doc => (!draws3d(doc) ? NO_3D : readsMaps(doc) ? RELOAD : TOO_OLD)
