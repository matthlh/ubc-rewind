// One dropped file used to stop the whole campus from loading. So a download that fails is tried again, a little later each time.
const WAITS = [400, 1500] // ms

export async function again(get, waits = WAITS) {
  for (const wait of waits)
    try {
      return await get()
    } catch {
      await new Promise(r => setTimeout(r, wait))
    }
  return get()
}
// Like fetch. A file that isn't there is an answer, so that is not tried again. A server in trouble is.
export const fetchAgain = (url, waits) =>
  again(async () => {
    const r = await fetch(url)
    if (r.status >= 500) throw new Error(`${url} ${r.status}`)
    return r
  }, waits)
