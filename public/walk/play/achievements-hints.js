// How to go about each achievement, in a line. achievements.js adds how far away the nearest place for it is.
// Every line has to match what really gives the achievement. Secret ones have none.
//
// Each is a function of { phone, key, rides, guided }: key(code) is what a key is called, rides the ones still to ride, and guided
// whether the first day is on, with its card on the screen.
const walk = () => 'Only walking and running count, not rides.',
  spots = ({ phone, key }) =>
    `Walk up to an orange marker and ${phone ? 'tap the button' : `press ${key('KeyE')}`}. Spots on your phone says how far the nearest one is.`,
  faculties = () => 'Walk up to the building.',
  read = ({ phone, key }) =>
    phone
      ? 'Stand beside one and tap the prompt to read about it.'
      : `Stand beside one and press ${key('KeyE')} to read about it.`

export const HINTS = {
  'first-day': ({ phone, guided }) =>
    guided
      ? 'You are on it now. Do what the card on your screen says.'
      : `${phone ? 'Tap Menu' : 'Press Esc'}, then Settings, then Start your first day.`,
  'walk-1': walk,
  'walk-5': walk,
  'walk-20': walk,
  'ride-bike': () => 'Bikes are at the bike racks.',
  'ride-scooter': () => 'Shared scooters are by some bus stops and doors.',
  'ride-board': () => 'Longboards lean on the wall beside some doors.',
  'every-ride': ({ rides }) => `Rides left: ${rides.join(', ')}.`,
  'ride-99': ({ phone, key }) =>
    `Find it on the round map. When it stops, ${phone ? 'tap Get on the 99' : `press ${key('KeyE')}`} at the front door.`,
  'clock-tower': () => 'Walk up to it.',
  'found-wreck-beach': () => 'Trails 3, 4, 6 and 7 all lead to the sand.',
  farm: () => 'You earn it when you reach the Harvest Hut.',
  'faculties-5': faculties,
  'faculties-all': faculties,
  'spots-10': spots,
  'spots-25': spots,
  'spots-60': spots,
  'art-5': read,
  'art-20': read,
  'indigenous-art': read,
  cairn: ({ phone, key }) =>
    `Beside it, ${phone ? 'tap Paint' : `hold ${key('KeyE')}`}, then pick any colour but Engineering.`,
  emote: ({ phone, key }) =>
    phone ? 'Tap Emote, then pick one of those.' : `Hold ${key('KeyT')}, point at one of those and let go.`,
  'knocked-down': () => 'Riding fast into a wall does it.',
  'left-something': ({ phone, key }) => `${phone ? 'Tap Phone' : `Press ${key('KeyI')}`}, then Leave something.`,
  'dressed-up': ({ phone }) => `${phone ? 'Tap Menu' : 'Press Esc'}, then Character. You start with the striped toque.`,
  finds: () => 'Pick one you don’t have in your wardrobe to see where to find it.',
  'first-throw': ({ phone, key }) =>
    phone ? 'Pick something up, then tap Throw.' : `Pick something up with ${key('KeyE')}, then click.`,
  'first-drawing': ({ phone, key }) =>
    phone
      ? 'Pick up a marker, then tap Draw by a wall or on the ground.'
      : `Pick up a marker with ${key('KeyE')}, then click a wall or the ground to draw.`,
  'gull-took': () => 'Carry a wrap or a coffee cup around outside for a while, and don’t crouch when one comes.',
  'carried-e': () => 'Lift it and walk 10 m. It takes 2 to 4 people when others are around.',
  'first-voice': ({ phone, key }) =>
    phone
      ? 'On a server with a friend, turn on your microphone when they are close.'
      : `On a server with a friend, press ${key('KeyY')} when they are close.`,
  'hosted-lobby': ({ phone }) =>
    `${phone ? 'Tap Menu' : 'Press Esc'}, then Private server. You earn it when someone joins your server.`,
}
