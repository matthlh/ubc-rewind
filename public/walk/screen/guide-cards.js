// The words on the card of each errand of the first day, in order. say({ phone, key }) gives what to do and one more line
// that helps. key(code) is what a key is called. light is where the light leads while it is up: see STOPS in guide-logic.js.
// A card with tells has nothing to do on it. It stays until you press its button.
export const CARDS = [
  {
    id: 'walk-to-guide',
    errand: 1,
    light: 'e',
    say: ({ phone, key }) => [
      'Walk over to the guide at the E.',
      phone
        ? 'Use your left thumb to walk. Look around with your right.'
        : `Use ${key('KeyW')}, ${key('KeyA')}, ${key('KeyS')} and ${key('KeyD')}. Move the mouse to look.`,
    ],
  },
  {
    id: 'pick-up-basketball',
    errand: 2,
    say: ({ phone, key }) => [
      'Pick up the basketball by the E.',
      phone
        ? 'Walk close, then tap the button. If your hands are full, tap Drop first.'
        : `Walk close and press ${key('KeyE')}. If your hands are full, press ${key('KeyQ')} to drop what you hold.`,
    ],
  },
  {
    id: 'throw-basketball',
    errand: 2,
    say: ({ phone }) => [
      'Throw the basketball.',
      phone ? 'Tap Throw. Hold longer to throw harder.' : 'Click. Hold longer to throw harder.',
    ],
  },
  {
    id: 'high-five',
    errand: 3,
    light: 'e',
    say: ({ phone, key }) => [
      'Stand close to the guide.',
      phone ? 'Tap Emote, then tap High five.' : `Hold ${key('KeyT')}, point at High five, then let go.`,
    ],
  },
  {
    id: 'open-map',
    errand: 4,
    say: ({ phone, key }) =>
      phone
        ? ['Open Map on your phone.', 'Tap Phone, then Map. Look for you, other players and the 99 bus.']
        : ['Open the map.', `Press ${key('KeyM')}. It shows you, other players and the 99 bus.`],
  },
  {
    id: 'show-way-to-nest',
    errand: 4,
    say: ({ phone }) => [
      phone ? 'Open Map again. Pick the Nest.' : 'Open the map again. Pick the Nest.',
      'Pick Show the way. The Nest glows orange.',
    ],
  },
  {
    id: 'take-bike',
    errand: 5,
    say: ({ phone, key }) => [
      'Take a nearby bike if one is free.',
      phone ? 'Walk close, then tap Ride this bike.' : `Walk close and use ${key('KeyE')} when Ride this bike appears.`,
    ],
  },
  {
    id: 'ride-to-nest',
    errand: 5,
    light: 'nest',
    say: ({ phone, key }) => [
      'Ride the bike to the Nest.',
      phone
        ? 'Use the left thumb circle to pedal and steer. If no bike is free, walk there.'
        : `${key('KeyW')} pedals. ${key('KeyA')} and ${key('KeyD')} steer. If no bike is free, walk there.`,
    ],
  },
  {
    id: 'go-to-ikb',
    errand: 6,
    light: 'ikb',
    say: () => [
      'Go to IKB, the pale blue library.',
      'Follow the orange light. IKB isn’t finished yet, so it looks like a drawing.',
    ],
  },
  {
    id: 'add-sample-photo',
    errand: 6,
    say: ({ phone, key }) => [
      'In Photos, pick IKB, then add the sample photo.',
      phone ? 'Tap Phone, then Photos.' : `Press ${key('KeyI')}, then choose Photos.`,
    ],
  },
  {
    id: 'about-photos',
    tells: true,
    say: () => [
      'That was a sample. Buildings only get better when someone sends a real photo.',
      'They don’t update by themselves. We rebuild each one by hand after you send a photo, so it takes time.',
    ],
  },
  {
    id: 'last-card',
    last: true,
    say: () => ['Quests or free play?', 'Quests give you one goal at a time. Check Character for the UBC hoodie.'],
  },
]
// What the last card says to someone who skipped here. The hoodie is only for doing all six.
export const SKIPPED = {
  say: () => [
    'Quests or free play?',
    'Quests give you one goal at a time. You can start your first day again in Settings.',
  ],
}
// The same question for someone who is done with the first day: when they start, and from the guide on the bench.
export const ASK = {
  start: () => [
    'Quests or free play?',
    'Quests give you one goal at a time. You can also start them from the guide on the bench by the E.',
  ],
  bench: () => [
    'Quests or your first day?',
    'Quests give you one goal at a time. Your first day is six short errands.',
  ],
}
export const ERRANDS = 6
// What the game calls the student, for example when someone pulls their hand away from a high five.
export const GUIDE = 'The guide'
export const LABEL = {
  day: 'First day',
  start: 'Start your first day',
  skip: 'Skip',
  all: 'Skip errands', // on the errands, since one press leaves all of them
  close: 'Close',
  quests: 'Quests',
  free: 'Free play',
  next: 'Continue',
  ask: 'Quests or your first day', // the line for E, beside the guide
}
// The card before you walk: see welcome() in guide-welcome.js. bright is the setting Always bright, off and on.
export const WELCOME = {
  title: 'Before you walk',
  light: 'Time of day',
  bright: [
    [false, 'Real time'],
    [true, 'Always bright'],
  ],
  graphics: 'Graphics',
  go: 'Continue',
}
