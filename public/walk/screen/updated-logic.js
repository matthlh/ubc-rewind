// The line in the corner of the start screen and of the Esc menu: when the game was last updated. It draws nothing, so tests
// can run it.

// What scripts/build-site.mjs wrote into the page: the day and the time at UBC, then the start of the commit. A copy running on
// your own computer has none.
export const versionIn = doc => doc.querySelector('meta[name=rewind-version]')?.content

// The line itself, or '' with no stamp. The commit is left to the bottom of Settings.
export function updatedOf(version) {
  const when = (version ?? '').replace(/ \([0-9a-f]{7}\)$/, '')
  return when && `Last updated ${when}`
}
