// Everything you can achieve. Names are plain: say what it is, not a joke about it.
//
//   id      what other files send: game.award?.('first-throw'), or game.count?.('walk', metres)
//   name    how      what the page says. how starts with a verb
//   goal    how many it takes, 1 unless given     unit: 'km' shows metres as kilometres
//   of      the counter it reads, if that isn't its own id. Several can share one
//   gives   the id of a costume in costumes.js that it unlocks
//   secret  the page keeps its name and what it is to itself until you have it
//   retired nobody can do it any more. Whoever did keeps it and what it gave, and nobody else sees it
//   online  can't be done alone, so the version without a server leaves it out
// How to go about each one is in achievements-hints.js. A new one that isn't secret needs a line there.
export const ACHIEVEMENTS = [
  { id: 'first-day', name: 'First day', how: 'Finish your first day', gives: 'ubc-hoodie' },

  // Getting around
  { id: 'walk-1', of: 'walk', goal: 1000, unit: 'km', name: 'First kilometre', how: 'Walk 1 km' },
  { id: 'walk-5', of: 'walk', goal: 5000, unit: 'km', name: 'Five kilometres', how: 'Walk 5 km', gives: 'rain-hat' },
  { id: 'walk-20', of: 'walk', goal: 20000, unit: 'km', name: 'Twenty kilometres', how: 'Walk 20 km' },
  { id: 'ride-bike', name: 'Bike', how: 'Ride a bike' },
  { id: 'ride-scooter', name: 'Scooter', how: 'Ride a shared scooter' },
  { id: 'ride-board', name: 'Longboard', how: 'Ride a longboard' },
  {
    id: 'every-ride',
    of: 'rides',
    goal: 3,
    name: 'All three',
    how: 'Ride a bike, a scooter and a longboard',
    gives: 'bike-helmet',
  },
  { id: 'ride-99', name: 'On the 99', how: 'Ride the 99 bus', gives: 'headphones' },
  { id: 'race-mall', retired: true, name: 'Down Main Mall', how: 'Finish the Main Mall race', gives: 'headphones' },
  { id: 'beat-99', retired: true, name: 'Faster than the 99', how: 'Beat the 99 in the race', gives: 'headphones' },

  // Places
  { id: 'clock-tower', name: 'Ladner Clock Tower', how: 'Find the clock tower' },
  { id: 'found-wreck-beach', name: 'Wreck Beach', how: 'Get down to Wreck Beach' },
  { id: 'farm', name: 'UBC Farm', how: 'Walk out to the UBC Farm' },
  { id: 'faculties-5', of: 'faculties', goal: 5, name: 'Five faculties', how: 'Visit 5 faculties', gives: 'goggles' },
  {
    id: 'faculties-all',
    of: 'faculties',
    goal: 11,
    name: 'Every faculty',
    how: 'Visit a building of each of the 11 faculties',
    gives: 'grad-gown',
  },
  {
    id: 'spots-10',
    of: 'spots',
    goal: 10,
    name: 'Ten spots',
    how: 'Find 10 spots. The Spots app on your phone lists them',
  },
  { id: 'spots-25', of: 'spots', goal: 25, name: 'Twenty-five spots', how: 'Find 25 spots', gives: 'raccoon' },
  { id: 'spots-60', of: 'spots', goal: 60, name: 'Sixty spots', how: 'Find 60 spots' },

  // Reading
  { id: 'art-5', of: 'art', goal: 5, name: 'Outdoor art', how: 'Read about 5 works or landmarks around campus' },
  {
    id: 'art-20',
    of: 'art',
    goal: 20,
    name: 'More outdoor art',
    how: 'Read about 20 works or landmarks around campus',
  },
  {
    id: 'indigenous-art',
    goal: 5,
    name: 'Works by Indigenous artists',
    how: 'Visit and read about 5 works by Indigenous artists',
  },

  // Doing things
  { id: 'cairn', name: 'Engineers’ Cairn', how: 'Repaint the cairn', gives: 'engineer' },
  { id: 'emote', name: 'First emote', how: 'Wave, dance or cheer' },
  { id: 'knocked-down', name: 'Knocked over', how: 'Get pushed over, or crash hard enough to fall' },
  { id: 'left-something', name: 'Something left behind', how: 'Leave a note or a photo on campus, with your phone' },
  { id: 'dressed-up', name: 'Dressed up', how: 'Wear a hat or an outfit from your wardrobe' },
  { id: 'finds', goal: 8, name: 'Lost and found', how: 'Find all 8 hats and outfits that stand around campus' },
  { id: 'first-throw', name: 'First throw', how: 'Throw something' },
  { id: 'first-drawing', name: 'First drawing', how: 'Draw something on campus' },
  { id: 'gull-took', name: 'Seagull', how: 'Lose your food to a seagull' },
  { id: 'carried-e', name: 'The E, moved', how: 'Help carry the E', online: true },
  { id: 'first-voice', name: 'First words', how: 'Talk to someone by voice', online: true },
  { id: 'hosted-lobby', name: 'Host', how: 'Host a server', online: true },

  // Secret
  { id: 'labyrinth', secret: true, name: 'Labyrinth', how: 'Stand in the middle of the Labyrinth' },
  { id: 'echo', secret: true, name: 'Echo Chamber', how: 'Stand in the middle of the UBC Echo Chamber' },
  {
    id: 'searchlights',
    secret: true,
    goal: 2,
    name: 'Searchlight towers',
    how: 'Find both searchlight towers from the Second World War',
  },
]

// The faculties with a building of their own to walk up to, by that building.
export const FACULTIES = {
  VBL10085: 'Applied Science',
  VBL10323: 'Arts',
  VBL10067: 'Commerce and Business Administration',
  VBL10366: 'Dentistry',
  VBL10095: 'Education',
  VBL10119: 'Forestry',
  VBL10060: 'Land and Food Systems',
  VBL10104: 'Law',
  VBL10111: 'Medicine',
  VBL10110: 'Pharmaceutical Sciences',
  VBL10072: 'Science',
}

// Places that count as found when you stand this close, in metres. [longitude, latitude] or a building.
export const PLACES = [
  { id: 'clock-tower', building: 'VBL10376', near: 9 },
  { id: 'found-wreck-beach', at: [-123.2617, 49.26236], near: 70, below: 12 },
  { id: 'farm', building: 'VBL10245', near: 25 },
  { id: 'labyrinth', landmark: 'Labyrinth', near: 0.9 },
  { id: 'echo', landmark: 'UBC Echo Chamber', near: 0.9 },
]

// Where to send someone for these, in metres. The beach is its own spot, so it doesn't lead straight to the hat there.
export const BEACH = { x: -688, z: 430, name: 'Wreck Beach' }
export const BUS_STOP = { x: 411.9, z: -211.8, name: 'UBC Exchange' }
