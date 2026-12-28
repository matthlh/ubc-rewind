// Building the campus takes a second or more of solid work. Done in one go, the page can't draw or take what you type until it is
// over. So long jobs stop every few milliseconds and let the page have a turn: `if (tired()) await breathe()`.
const SPELL = 10
let since = 0
export const tired = () => performance.now() - since > SPELL
export async function breathe() {
  // Not scheduler.yield, which comes back before anything else gets a turn, nor setTimeout each time, which the browser slows down
  // after a few in a row.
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
