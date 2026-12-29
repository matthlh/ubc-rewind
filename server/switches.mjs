// The settings that open something to strangers: VOICE and POSTS. Left out, they are on, as docs/HOSTING.md says. Capitals
// and spaces don't matter. Anything else we don't know turns it off, so a typo never opens what someone meant to close.
export function read(env, name, more = [], warn = console.error) {
  const said = (env[name] ?? '').trim().toLowerCase()
  if (!said || said === 'on') return 'on'
  if (said === 'off' || more.includes(said)) return said
  warn(`${name}=${env[name]} is not a setting, so it is off. Use ${['on', 'off', ...more].join(' or ')}.`)
  return 'off'
}
