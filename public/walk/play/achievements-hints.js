// How to go about each achievement, in a line. achievements.js adds how far away the nearest place for it is.
// Every line has to match what really gives the achievement. Secret ones have none.
//
// Each is a function of { phone, key, rides }: key(code) is what a key is called, and rides the ones still to ride.
const walk = () => 'Only walking and running count, not rides.',
  spots = ({ phone, key }) =>
    phone
      ? 'Go up to an orange marker and tap what it offers.'
      : `Go up to an orange marker and press ${key('KeyE')}. ${key('KeyL')} says how far the nearest one is.`,
  faculties = () => 'Walk right up to the building.',
  read = ({ phone, key }) =>
    phone
      ? 'Stand beside one and tap the prompt to read about it.'
      : `Stand beside one and press ${key('KeyE')} to read about it.`

export const HINTS = {
  'walk-1': walk,
  'walk-5': walk,
  'walk-20': walk,
  'ride-bike': () => 'Bikes stand at the bike racks.',
  'ride-scooter': () => 'Shared scooters stand by some bus stops and doors.',
  'ride-board': () => 'Longboards lean on the wall beside some doors.',
  'every-ride': ({ rides }) => `Still to ride: ${rides.join(', ')}.`,
  'ride-99': ({ phone, key }) =>
    `The round map shows where it is. When it stops, ${phone ? 'tap Get on the 99' : `press ${key('KeyE')}`} at the front door.`,
  'clock-tower': () => 'Walk right up to it.',
  'found-wreck-beach': () => 'Trails 3, 4, 6 and 7 all reach the sand.',
  farm: () => 'It counts when you reach the Harvest Hut.',
  'faculties-5': faculties,
  'faculties-all': faculties,
  'spots-10': spots,
  'spots-25': spots,
  'spots-60': spots,
  'art-5': read,
  'art-20': read,
  'indigenous-art': read,
  cairn: ({ phone, key }) =>
    `${phone ? 'Tap Paint' : `Hold ${key('KeyE')}`} beside it, then pick any colour but Engineering.`,
  emote: ({ phone, key }) => `${phone ? 'Tap Emote' : `Press ${key('KeyT')}`}, then pick one of those.`,
  'knocked-down': () => 'Riding fast into a wall does it.',
  'left-something': ({ phone, key }) => `${phone ? 'Tap Phone' : `Press ${key('KeyI')}`}, then Leave something.`,
  'dressed-up': ({ phone }) =>
    `${phone ? 'Tap Menu' : 'Press Esc'}, then Wardrobe. The striped toque and the UBC hoodie are yours from the start.`,
  finds: () => 'Pick one you don’t have in your wardrobe, and it says where to look.',
  'first-throw': ({ phone, key }) =>
    phone ? 'Pick something up, then use the Throw button.' : `Pick something up with ${key('KeyE')}, then click.`,
  'first-drawing': ({ phone, key }) =>
    phone
      ? 'Pick up a marker, then use the Draw button by a wall or on the ground.'
      : `Pick up a marker with ${key('KeyE')}, then click on a wall or the ground.`,
  'carried-e': () => 'Lift it and walk 10 m. With others around it takes 2 to 4 people.',
  'first-voice': ({ phone, key }) =>
    phone
      ? 'In a lobby with a friend, turn your microphone on when they are close.'
      : `In a lobby with a friend, press ${key('KeyY')} when they are close.`,
  'hosted-lobby': ({ phone }) =>
    `${phone ? 'Tap Menu' : 'Press Esc'}, then Friends. It counts once someone joins your lobby.`,
}
