// Building the campus takes a second or more of solid work. Done in one go, the page can't draw or take what you type until it is
// over. So long jobs stop every few milliseconds and let the page have a turn: `if (tired()) await breathe()`.
const SPELL = 10
let since = 0
export const tired = () => performance.now() - since > SPELL
export async function breathe() {
  // Not setTimeout: after a few of those in a row the browser makes each one wait longer.
  if (globalThis.scheduler?.yield) await scheduler.yield()
  else
    await new Promise(go => {
      const { port1, port2 } = new MessageChannel()
      port1.onmessage = () => {
        port1.close()
        go()
      }
      port2.postMessage(0)
    })
  since = performance.now()
}
