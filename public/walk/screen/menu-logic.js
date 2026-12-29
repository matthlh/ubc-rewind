// Which tab of Settings a setting is on.
const LOOKS = ['graphics', 'bright', 'Graphics', 'Season', 'Live weather'] // by id, or by name for those without one
export const tabOf = ({ id, name }) => (LOOKS.includes(id) || LOOKS.includes(name) ? 'graphics' : 'game')
