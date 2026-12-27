// What an invite link says, and what to tell someone who opened one. Small, because the start screen needs it at once.
import { ALONE, MEET } from '../api.js'

// The lobby in a link such as #ubcv/@-123.25,49.26/~h-abc.
export const roomOf = hash => /\/~([phb]-[\w-]+)$/.exec(decodeURIComponent(hash))?.[1] ?? ''

// The key to the lobby this window hosts, kept through a reload so friends find it again.
export const kept = () => {
  try {
    return JSON.parse(sessionStorage.getItem('rewind-host')) ?? {}
  } catch {
    return {}
  }
}

// The line on the start screen, or '' for the usual one.
export function invited(room = roomOf(location.hash)) {
  if (ALONE || !room) return ''
  if (MEET && kept().code === room) return 'Your lobby is waiting. Start walking to open it again.'
  if (room.startsWith('b-'))
    return 'A friend invited you to their lobby. You connect straight to them, so you could each find the other’s network address (IP).'
  return room.startsWith('h-') && !MEET ? 'You’re invited to a private lobby on campus.' : ''
}
