// The lines people walk along, from campuses/<id>.paths.json. Four features need them, so the file is fetched and read once.
// What you get is shared, so don't change it. null if it isn't there.
import { fetchAgain } from './again.js'

const asked = {}
export const pathsOf = id =>
  (asked[id] ??= fetchAgain(`/campuses/${id}.paths.json`)
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null))
