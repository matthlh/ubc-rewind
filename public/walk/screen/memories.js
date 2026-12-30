// Photos, clips and notes people left: getting them, leaving one, and taking your own down.
import { api, SOLO } from '../../api.js'
import { track } from '../engine/usage.js'

const KEY = 'rewind-tokens'
export function makeMemories(game) {
  const { id, store, posters } = game
  // Proof that something is yours, so you can take it down. Another tab may have added some, so look again before writing.
  const tokens = () => store.get(KEY, {})
  function keep(memory, token) {
    const all = tokens()
    if (token) all[memory] = token
    else delete all[memory]
    store.set(KEY, all)
  }
  return {
    mine: m => Boolean(tokens()[m.id]),
    async list() {
      const r = await api(`/api/memories?campus=${id}`)
      if (!r.ok) throw new Error('memories')
      return r.json()
    },
    // Throws with words for the person when it did not work.
    async leave(fields, file) {
      const data = new FormData()
      for (const [k, v] of Object.entries({ campus: id, permission: 'yes', ...fields })) data.set(k, v)
      // Only fetched once someone leaves a picture.
      if (file?.type.startsWith('image/')) file = await (await import('../../upload.js')).shrink(file)
      if (file) data.set('file', file, 'upload')
      const r = await api('/api/memories', { method: 'POST', body: data }).catch(() => {
          throw new Error('Could not reach the server. Your words are still here, so try again.')
        }),
        out = await r.json()
      if (!r.ok) throw new Error(out.error)
      keep(out.memory.id, out.token)
      posters.add(out.memory)
      track('memory left', { kind: file ? file.type.split('/')[0] : 'note' }) // 'image', 'video' or 'note'
      return out.memory
    },
    // Asks first. True if it is gone.
    async takeDown(m) {
      if (!confirm('Take this down? This cannot be undone.')) return false
      const r = await api(`/api/memories/${m.id}`, {
        method: 'DELETE',
        headers: { 'x-memory-token': tokens()[m.id] ?? '' },
      }).catch(() => null)
      if (!r?.ok) {
        game.toast('It is still up. Try again.')
        return false
      }
      posters.remove(m.id)
      keep(m.id, null)
      return true
    },
    // Who will see what you leave, said before you leave it.
    seenBy: SOLO
      ? 'Only you will see this. It is saved in this browser and not sent to anyone.'
      : 'Everyone on this server will be able to see this.',
    only: SOLO ? 'Only you can see it, because this version saves to your browser.' : '',
  }
}
