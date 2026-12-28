// Everything students say. crowd-talk.js works out what is true of each of them and picks what fits, so nobody near you
// repeats what you just heard.
// Only ordinary, plain things. No jokes, no quotes, and nothing about a real person or business. Anything about a real place
// is filled in from the game's own data, and Indigenous works and buildings are never talked about at all. Real things
// students said belong on the boards in ubcv.spots.json, as posts with their own credit.

// When you bump, block or startle them.
export const LINES = {
  bump: [
    'Oh, sorry!',
    'Whoa, sorry.',
    'Hey, watch it!',
    'Careful!',
    'Oops, sorry.',
    'Sorry, my fault.',
    'Sorry, I didn’t see you.',
    'My bad.',
    'Sorry about that.',
    'Oh, excuse me.',
    'Easy!',
    'Sorry, I wasn’t looking.',
    'Mind where you’re walking.',
    'All good, no worries.',
    'Oof.',
  ],
  blocked: [
    'Excuse me.',
    'Can I get past?',
    'Sorry, just getting by.',
    'Sorry, can I squeeze through?',
    'Excuse me, sorry.',
    'Can I just get through here?',
    'Are you going this way?',
    'After you.',
    'Oh, you go ahead.',
    'Sorry, I need to get through.',
    'I’ll just go around.',
    'Coming through.',
  ],
  runby: [
    'Careful!',
    'Slow down!',
    'Watch out!',
    'Someone’s in a hurry.',
    'That was close.',
    'Easy there.',
    'Hey, slow down a bit!',
    'Mind the people!',
    'You nearly got me.',
    'Please slow down.',
    'Whoa, watch it.',
  ],
  stumble: [
    'Hey!',
    'Watch it!',
    'What was that for?',
    'Don’t push me.',
    'Whoa, hey!',
    'Excuse me?',
    'Please don’t do that.',
    'Hands off!',
    'Seriously?',
    'What are you doing?',
    'Cut it out.',
    'Hey, stop that.',
  ],
  up: [
    'Ow.',
    'I’m okay.',
    'What was that for?',
    'That hurt.',
    'I’m fine, I’m fine.',
    'Give me a second.',
    'Okay. I’m up.',
    'Please don’t do that again.',
    'Why would you do that?',
    'That was not nice.',
    'I think I’m all right.',
    'Is my bag okay?',
  ],
  witness: [
    'Are you okay?',
    'Did you see that?',
    'Do you need a hand?',
    'Hey, leave them alone!',
    'Are you hurt?',
    'What just happened?',
    'That looked like it hurt.',
    'Is everyone all right?',
    'Not cool.',
    'Can you get up?',
  ],
  dodge: [
    'Whoa!',
    'Bike!',
    'Watch out!',
    'Too close!',
    'Look out!',
    'Hey, slow down!',
    'Careful with that!',
    'That nearly hit me.',
    'Hey, there are people here!',
    'Easy!',
  ],
}

export const NAMES =
  'Aisha Amir Anika Arjun Ben Bianca Caleb Carmen Chloe Daniel Devon Diego Elena Emeka Ethan Farah Felix Grace Hana Harpreet Hugo Imani Isla Jae Jasmine Jordan Kai Kiran Leila Leo Lucas Mai Marcus Maya Mei Mina Nadia Noah Nora Omar Paige Priya Quinn Ravi Rosa Sam Sana Sofia Tariq Theo Tina Uma Victor Wei Yasmin Yuki Zara Zoe'.split(
    ' ',
  )

/* ---------- What the lines are made of ---------- */
// Each is [id, when it fits, what is said, and a topic if it has one, so nobody brings up the same thing twice]. f is what is true of this student right now, from facts() in crowd-talk.js:
//   doing 'walk', 'sit', 'talk' or 'queue'   size, how many are together   hurry, phone, again
//   to, from    { name, metres, minutes, floors, teach, hub, library, res }, or null. to.name is '' if it is not for us to say
//   bus         null, or { exchange, bay, street }
//   near        the building beside them { name, floors, way }, or null
//               No years: some in the data are when a building was redone, not built.
//   place       somewhere you have not found { name, far, way }, or null
//   time, hour, day, weekend, friday   term, exams, off (no classes today, and not a weekend), part, until, back
//   next        minutes until classes let out, or 0       nextAt, starts    and the times of that, in words
//   between     minutes until classes start, if they are changing now
//   class       on their way to one                       in               what their clothes say they study
//   self        { year, left, early, lunch, campus }: made up for each student, and it stays theirs
const cap = s => s[0].toUpperCase() + s.slice(1)
const some = n => (n === 1 ? 'a minute' : `${n} minutes`)
const metres = n => `${n} metres`
const nth = ['', 'first', 'second', 'third', 'fourth']
const count = ['', 'one', 'two', 'three', 'four']
const alone = f => f.size === 1
const many = f => f.size > 1
const to = f => f.to?.name
const from = f => f.from?.name
const far = f => f.to?.name && f.to.metres >= 60
const other = f => f.to?.name && !f.class // going somewhere, but not to a class
const classes = f => f.term && !f.weekend && !f.off // a day with classes in it
const busy = f => classes(f) && f.week !== 'first' // enough has been taught for there to be homework
const walk = when => f => f.doing === 'walk' && when(f)
const sit = when => f => f.doing === 'sit' && when(f)
const talk = when => f => f.doing === 'talk' && when(f)
const queue = when => f => f.doing === 'queue' && when(f)
const any = () => true

export const HELLO = [
  ['hi', f => !f.again, f => `Hi, I’m ${f.name}.`],
  ['hey', f => !f.again, f => `Hey, I’m ${f.name}.`],
  ['hello', f => !f.again, f => `Hello. I’m ${f.name}.`],
  ['hi-there', f => !f.again, f => `Hi there. I’m ${f.name}.`],
  ['oh-hi', f => !f.again, f => `Oh, hi. I’m ${f.name}.`],
  ['name', f => !f.again, f => `Hi. ${f.name}, nice to meet you.`],
  ['morning', f => !f.again && f.hour >= 6 && f.hour < 11.5, f => `Morning. I’m ${f.name}.`],
  ['evening', f => !f.again && f.hour >= 18 && f.hour < 23, f => `Evening. I’m ${f.name}.`],
  ['again', f => f.again, () => 'Hi again.'],
  ['you', f => f.again, () => 'Oh, it’s you again.'],
  ['back', f => f.again, () => 'Hey, you’re back.'],
]

// What they are up to. The first thing anyone tells you.
export const OPEN = [
  // to a class
  ['class-in', walk(f => f.class), f => `I’ve got class in ${f.to.name}.`],
  ['class-next', walk(f => f.class && alone(f)), f => `My next class is in ${f.to.name}.`],
  ['class-at', walk(f => f.class && f.between > 1), f => `I’ve got class in ${f.to.name} at ${f.starts}.`, 'start'],
  [
    'class-left',
    walk(f => f.class && f.between > 1),
    f => `I have ${some(f.between)} to get to ${f.to.name}.`,
    'start',
  ],
  [
    'class-from',
    walk(f => f.class && from(f)),
    f => `I was just in ${f.from.name}, and now I’ve got class in ${f.to.name}.`,
  ],
  [
    'class-far',
    walk(f => f.class && far(f)),
    f => `I’ve got class ${metres(f.to.metres)} from here, in ${f.to.name}.`,
    'dist',
  ],
  ['class-we', walk(f => f.class && many(f)), f => `We’ve got class together in ${f.to.name}.`],
  ['class-rush', walk(f => f.class && f.hurry), f => `I can’t stop for long. I’ve got class in ${f.to.name}.`],
  // anywhere with a name
  ['to', walk(other), f => `I’m on my way to ${f.to.name}.`],
  [
    'to-far',
    walk(f => other(f) && far(f)),
    f => `I’m heading to ${f.to.name}. It’s about ${metres(f.to.metres)} from here.`,
    'dist',
  ],
  [
    'to-long',
    walk(f => other(f) && far(f)),
    f => `I’m walking over to ${f.to.name}. ${cap(some(f.to.minutes))} to go.`,
    'dist',
  ],
  ['to-near', walk(f => other(f) && f.to.metres < 90), f => `I’m going to ${f.to.name}. Nearly there.`],
  ['from-to', walk(f => other(f) && from(f)), f => `I’m walking from ${f.from.name} to ${f.to.name}.`],
  ['left', walk(f => other(f) && from(f)), f => `I just left ${f.from.name}. Now I’m going to ${f.to.name}.`],
  ['to-meet', walk(f => other(f) && alone(f) && !f.to.res), f => `I’m meeting a friend at ${f.to.name}.`],
  ['to-errand', walk(f => other(f) && alone(f) && f.to.teach), f => `I’m dropping something off at ${f.to.name}.`],
  ['to-forgot', walk(f => other(f) && alone(f) && f.to.teach), f => `I think I left my water bottle in ${f.to.name}.`],
  [
    'to-see',
    walk(f => other(f) && alone(f) && f.to.teach),
    f => `I’m going to ask someone a question at ${f.to.name}.`,
  ],
  ['to-study', walk(f => other(f) && f.to.library), f => `I’m going to ${f.to.name} to study.`],
  ['to-seat', walk(f => other(f) && f.to.library), f => `I’m hoping to find a seat in ${f.to.name}.`],
  ['to-book', walk(f => other(f) && f.to.library && alone(f)), f => `I have a book to take back to ${f.to.name}.`],
  ['to-we', walk(f => other(f) && many(f)), f => `We’re walking over to ${f.to.name}.`],
  ['to-all', walk(f => other(f) && f.size > 2), f => `The ${count[f.size]} of us are going to ${f.to.name}.`],
  ['to-with', walk(f => other(f) && f.size === 2), f => `We’re going to ${f.to.name} together.`],
  ['to-phone', walk(f => other(f) && f.phone), f => `Sorry, I was on my phone. I’m going to ${f.to.name}.`],
  ['to-rush', walk(f => other(f) && f.hurry), f => `I’m in a bit of a rush. I need to be at ${f.to.name}.`],
  // home
  ['home-res', walk(f => f.to?.name && f.to.res), f => `I’m going back to my room. I live in ${f.to.name}.`],
  ['home-live', walk(f => f.to?.name && f.to.res), f => `I live in ${f.to.name}. I’m just heading back.`],
  ['home-drop', walk(f => f.to?.name && f.to.res && f.hour < 18), f => `I’m dropping my bag off at ${f.to.name}.`],
  ['home', walk(f => f.to && !f.to.name && f.to.res), () => 'I’m heading home.'],
  [
    'home-far',
    walk(f => f.to && !f.to.name && f.to.res),
    f => `I’m walking home. It’s ${some(f.to.minutes)} from here.`,
    'dist',
  ],
  ['home-done', walk(f => f.to?.res && f.hour >= 16), () => 'I’m done for today. I’m going home.', 'done'],
  [
    'home-night',
    walk(f => f.to?.res && (f.hour >= 20 || f.hour < 4)),
    () => 'It’s late. I’m just going home.',
    'sleep',
  ],
  ['across', walk(f => f.to && !f.to.name && !f.to.res), () => 'I’m just walking across campus.'],
  ['meet', walk(f => f.to && !f.to.name && !f.to.res && alone(f)), () => 'I’m on my way to meet someone.'],
  // to the bus
  ['bus', walk(f => f.bus), () => 'I’m on my way to the bus.'],
  ['bus-loop', walk(f => f.bus?.exchange), () => 'I’m walking to the bus loop.'],
  ['bus-bay', walk(f => f.bus?.bay), f => `I’m catching a bus from Bay ${f.bus.bay} at the loop.`],
  ['bus-stop', walk(f => f.bus?.street), f => `I’m going to the bus stop on ${f.bus.street}.`],
  ['bus-from', walk(f => f.bus && from(f)), f => `I just left ${f.from.name}. I’m going to get my bus.`],
  ['bus-done', walk(f => f.bus && f.hour >= 15), () => 'I’m done for today, so I’m going to catch my bus.', 'done'],
  ['bus-we', walk(f => f.bus && many(f)), () => 'We’re taking the bus together.'],
  // sitting down
  ['sit', sit(any), () => 'I’m just sitting down for a bit.'],
  ['sit-wait', sit(alone), () => 'I’m waiting for a friend.'],
  ['sit-break', sit(any), () => 'I’m taking a break.'],
  ['sit-legs', sit(from), f => `I walked here from ${f.from.name}, so I’m having a rest.`],
  ['sit-from', sit(from), f => `I just came from ${f.from.name}. I wanted to sit outside for a minute.`],
  ['sit-to', sit(to), f => `I’ll get up in a minute. I have to go to ${f.to.name}.`],
  ['sit-far', sit(far), f => `I’m having a rest before I walk to ${f.to.name}.`],
  ['sit-gap', sit(f => classes(f) && f.next && f.self.left), () => 'I have some time before my next class.'],
  ['sit-people', sit(any), () => 'I like sitting here and watching people go by.'],
  ['sit-notes', sit(f => busy(f) || f.exams), () => 'I’m going over my notes.'],
  ['sit-exam', sit(f => f.exams), () => 'I’m taking a break from studying.'],
  [
    'sit-lunch',
    sit(f => f.self.lunch && f.hour >= 12 && f.hour < 14.5),
    () => 'I just had lunch. I’m sitting for a bit.',
    'lunch',
  ],
  ['sit-quiet', sit(f => f.hour >= 20 || f.hour < 7), () => 'It’s quiet out here at this time. I like it.'],
  ['sit-bus', sit(f => f.bus), () => 'I’m sitting down before I go and get my bus.'],
  ['sit-we', sit(many), () => 'We’re just having a rest.'],
  ['sit-think', sit(alone), () => 'I’m working out what to do next.'],
  // standing around talking
  ['talk', talk(any), () => 'We’re just catching up.'],
  ['talk-from', talk(from), f => `We just came out of ${f.from.name}.`],
  ['talk-to', talk(to), f => `We’re going to ${f.to.name} in a minute.`],
  ['talk-project', talk(busy), () => 'We’re talking about our group project.'],
  ['talk-plan', talk(any), () => 'We’re deciding what to do next.'],
  ['talk-weekend', talk(f => f.friday && !f.exams), () => 'We’re making plans for the weekend.'],
  ['talk-bye', talk(f => f.hour > 14), () => 'We’re about to head off.'],
  ['talk-lunch', talk(f => f.hour >= 11 && f.hour < 14), () => 'We’re deciding where to have lunch.'],
  ['talk-exam', talk(f => f.exams), () => 'We’re comparing exam dates.'],
  ['talk-bus', talk(f => f.bus), () => 'We’re chatting before we go for the bus.'],
  ['talk-class', talk(f => classes(f) && from(f) && f.from.teach), () => 'We’re talking about class.'],
  ['talk-stop', talk(far), f => `We stopped for a chat on the way to ${f.to.name}.`],
  // in line for the bus
  ['queue', queue(any), () => 'I’m waiting for the bus.'],
  ['queue-line', queue(any), () => 'I’m in line for the bus.'],
  ['queue-bay', queue(f => f.bus?.bay), f => `I’m waiting for my bus. This is Bay ${f.bus.bay}.`],
  ['queue-from', queue(from), f => `I walked here from ${f.from.name}. Now I’m waiting for my bus.`],
  ['queue-seat', queue(any), () => 'I’m hoping I get a seat on the bus.'],
  ['queue-home', queue(f => f.hour >= 14), () => 'I’m going home. I’m just waiting for my bus.'],
  ['queue-we', queue(many), () => 'We’re waiting for our bus.'],
  ['queue-done', queue(f => classes(f) && f.hour >= 13), () => 'That’s me done for today. Just the bus left.', 'done'],
  ['queue-street', queue(f => f.bus?.street), f => `I always get the bus from here on ${f.bus.street}.`],
  ['queue-bag', queue(any), () => 'I’m getting my bus card out.'],
]

// Somewhere you have not found yet. There is one of these in most conversations.
export const PLACE = [
  ['been', any, f => `Have you been to ${f.place.name}? It’s about ${metres(f.place.far)} ${f.place.way} of here.`],
  ['go-see', any, f => `If you have time, go and see ${f.place.name}. It’s ${metres(f.place.far)} ${f.place.way}.`],
  ['find', any, f => `Go ${f.place.way} for about ${metres(f.place.far)} and you’ll find ${f.place.name}.`],
  [
    'is',
    any,
    f => `${cap(f.place.name)} is about ${metres(f.place.far)} ${f.place.way} of here, if you haven’t seen it.`,
  ],
  ['close', f => f.place.far <= 200, f => `You’re close to ${f.place.name}. It’s just ${f.place.way} of here.`],
  ['looking', any, f => `Are you looking around? Try ${f.place.name}, ${metres(f.place.far)} ${f.place.way}.`],
  ['know', any, f => `Do you know ${f.place.name}? It’s ${f.place.way} of here, about ${metres(f.place.far)}.`],
  [
    'walk',
    f => f.place.far >= 300,
    f => `${cap(f.place.name)} is a bit of a walk. Go ${f.place.way} for ${metres(f.place.far)}.`,
  ],
  ['show', any, f => `I’d go to ${f.place.name} if I were you. Head ${f.place.way}, about ${metres(f.place.far)}.`],
]

// Things to do in the game. All true of it.
export const TIPS = [
  'You can take any bike or scooter you find on a rack.',
  'There are longboards on some of the bike racks.',
  'You can jump up on the benches, and on the parked cars.',
  'The 99 comes through campus. You can get on when it stops.',
  'You can race a bike down Main Mall. The start is by the E.',
  'There’s a board of games to play beside the E.',
  'If you paint the E, the engineers paint it back.',
  'There are balls and discs lying around. Pick one up and throw it.',
  'If someone throws you something, you can catch it.',
  'Your phone has a map you can search.',
  'You can leave a photo or a note where you’re standing. It’s on your phone.',
  'You can high five people, if they’re close enough.',
  'You can play rock paper scissors with anyone standing near you.',
  'Trails 3, 4, 6 and 7 all go down to Wreck Beach.',
  'If you find a marker, you can draw on the walls. It fades after a while.',
  'Some of the boards around campus are for posts from r/UBC.',
  'You can dress up, if you look around for hats.',
].map((s, i) => [`tip-${i}`, any, () => s])

// About the day, the buildings around, or themselves.
export const MORE = [
  // the time
  [
    'let-out',
    f => f.next && f.next > 3 && f.next <= 60,
    f => `Classes let out at ${f.nextAt}. It gets busy then.`,
    'out',
  ],
  [
    'let-out-in',
    f => f.next > 1 && f.next <= 25,
    f => `Classes let out in ${some(f.next)}. The paths fill up fast.`,
    'out',
  ],
  ['just-out', f => f.between > 5, () => 'Classes just let out. That’s why there are so many people.', 'start'],
  ['starts', f => f.between > 1, f => `Classes start again at ${f.starts}. It’ll clear out by then.`, 'start'],
  ['now', f => f.hour >= 7, f => `It’s ${f.time} already.`],
  ['done', f => classes(f) && !f.next && f.hour >= 17, () => 'Most classes are done for today.', 'done'],
  ['weekend', f => f.weekend && !f.exams, f => `It’s ${f.day}, so it’s pretty quiet.`],
  ['weekend-back', f => f.weekend && f.back, f => `Classes are back on ${f.back}.`],
  ['off', f => f.off && !f.exams, () => 'There are no classes today.'],
  ['off-back', f => f.off && f.back, f => `Classes start again on ${f.back}.`],
  ['part', f => /break$/.test(f.part), f => `It’s ${f.part.toLowerCase()}, so there aren’t many of us here.`, 'break'],
  ['until', f => f.term && f.until, f => `Classes go until ${f.until} this term.`],
  ['first-week', f => f.week === 'first', () => 'It’s the first week. I’m still working out where my classes are.'],
  ['last-week', f => f.week === 'last', () => 'It’s the last week of classes. I have a lot to finish.'],
  ['exams', f => f.exams && f.until, f => `Exams go until ${f.until}.`],
  ['exams-one', f => f.exams && f.self.left === 1, () => 'I have one exam left.'],
  ['exams-two', f => f.exams && f.self.left === 2, () => 'I still have two exams to write.'],
  ['exams-done', f => f.exams && !f.self.left, () => 'I wrote my last exam already.'],
  // the buildings
  ['near-way', f => f.near, f => `If you’re lost, that’s ${f.near.name} just ${f.near.way} of us.`],
  ['near-floors', f => f.near?.floors > 2, f => `${cap(f.near.name)} beside us has ${f.near.floors} floors.`, 'built'],
  ['to-floors', f => to(f) && f.to.floors > 2, f => `${cap(f.to.name)} has ${f.to.floors} floors.`, 'built'],
  [
    'walk-time',
    f => far(f) && f.to.minutes > 1,
    f => `From here to ${f.to.name} is about ${some(f.to.minutes)} on foot.`,
    'dist',
  ],
  // themselves
  ['in', f => f.in, f => `I’m in ${f.in}.`],
  ['in-study', f => f.in, f => `I’m studying ${f.in}.`],
  ['in-year', f => f.in && !/law|education/.test(f.in), f => `I’m in ${nth[f.self.year]} year ${f.in}.`],
  ['year', f => !f.in, f => `I’m in ${nth[f.self.year]} year.`],
  ['year-map', f => f.self.year === 1, () => 'It’s my first year. I still use the map a lot.'],
  ['year-know', f => f.self.year > 2, f => `It’s my ${nth[f.self.year]} year here, so I know my way around by now.`],
  ['year-last', f => f.self.year === 4, () => 'I’m supposed to finish this year.'],
  ['one-more', f => classes(f) && f.next && f.self.left === 1, () => 'I have one more class today.'],
  [
    'two-more',
    f => classes(f) && f.next > 0 && f.hour < 14 && f.self.left === 2,
    () => 'I have two more classes today.',
  ],
  [
    'no-more',
    f => classes(f) && !f.class && f.hour > 12 && !f.self.left,
    () => 'I’m done with classes for today.',
    'done',
  ],
  ['early', f => classes(f) && f.self.early && f.hour > 9 && f.hour < 16, () => 'I had an 8 am class this morning.'],
  ['due', f => busy(f) && f.hour > 9, () => 'I have an assignment due this week.'],
  ['reading', classes, () => 'I still have readings to do for tomorrow.'],
  ['midterm', f => classes(f) && !f.week, () => 'I should be studying right now.'],
  ['no-lunch', f => !f.self.lunch && f.hour >= 11.5 && f.hour < 15, () => 'I haven’t had lunch yet.'],
  ['lunch', f => f.self.lunch && f.hour >= 12 && f.hour < 15, () => 'I brought my lunch today.', 'lunch'],
  ['breakfast', f => f.hour >= 6 && f.hour < 10.5, () => 'I haven’t really woken up yet.'],
  ['campus', f => f.self.campus, () => 'I live on campus, so I walk everywhere.'],
  ['commute', f => !f.self.campus, () => 'I take the bus in, so I start early.'],
  ['tired', f => f.hour >= 14, () => 'It’s been a long day.'],
  ['bed', f => f.hour >= 21 || f.hour < 4, () => 'I should really get some sleep.', 'sleep'],
  ['bag', alone, () => 'My bag is way too heavy today.'],
  ['shoes', f => f.doing === 'walk', () => 'I do a lot of walking on this campus.'],
  ['friend', f => f.doing === 'talk' && f.size === 2, () => 'We met in first year.'],
]

export const BYE = [
  ['around', any, () => 'See you around.'],
  ['see', any, () => 'See you.'],
  ['good-one', any, () => 'Have a good one.'],
  ['care', any, () => 'Take care.'],
  ['nice', any, () => 'Nice talking to you.'],
  ['let-go', any, () => 'Anyway, I’ll let you go.'],
  ['later', any, () => 'Okay, see you later.'],
  ['bye', any, () => 'Okay, bye.'],
  ['going', f => f.doing === 'walk', () => 'Anyway, I should keep going.'],
  ['walking', f => f.doing === 'walk' && many(f), () => 'We should keep walking.'],
  ['walk', f => f.hour >= 7 && f.hour < 20, () => 'Enjoy the rest of your walk.'],
  ['class', f => f.class && f.between > 1, f => `I should go. Class is at ${f.starts}.`, 'start'],
  ['class-go', f => f.class, () => 'I need to get to class.'],
  ['bus', f => f.doing === 'queue', () => 'My bus should be here soon.'],
  ['bus-go', f => f.doing === 'walk' && f.bus, () => 'I don’t want to miss my bus.'],
  ['weekend', f => f.friday && f.hour >= 12, () => 'Have a good weekend.'],
  ['day', f => f.hour >= 6 && f.hour < 16, () => 'Have a good day.'],
  ['evening', f => f.hour >= 16 && f.hour < 20, () => 'Have a good evening.'],
  ['night', f => f.hour >= 20 || f.hour < 4, () => 'Have a good night.', 'sleep'],
  ['exams', f => f.exams, () => 'Good luck, if you have exams.'],
  ['break', f => /break$/.test(f.part), () => 'Enjoy the break.', 'break'],
  ['sit', f => f.doing === 'sit', () => 'I’m going to sit here a bit longer.'],
]

// What two friends say to each other as you go by. Each line answers the one before, and they take turns.
export const EXCHANGES = [
  ['done-yet', f => classes(f) && f.next, () => ['Are you done for today?', 'No, I’ve got one more class.']],
  ['done-now', f => classes(f) && !f.class && f.hour >= 14, () => ['Are you done for today?', 'Yeah, finally.']],
  ['time', any, f => ['What time is it?', `It’s ${f.time}.`]],
  ['next-class', f => f.class, f => ['Where’s our next class?', `It’s in ${f.to.name}.`]],
  [
    'class-when',
    f => f.class && f.between > 1,
    f => ['When does it start?', `${cap(f.starts)}. We’ve got ${some(f.between)}.`],
  ],
  ['how-far', far, f => [`How far is ${f.to.name}?`, `About ${metres(f.to.metres)}.`]],
  ['how-long', f => far(f) && f.to.minutes > 1, f => [`Is it far to ${f.to.name}?`, `${f.to.minutes} minutes, maybe.`]],
  [
    'coming',
    f => other(f) && f.doing === 'talk',
    f => [`Are you coming to ${f.to.name}?`, 'Yeah, I’ll walk with you.'],
  ],
  ['go-now', f => to(f) && f.doing === 'talk', f => [`Should we go to ${f.to.name} now?`, 'Yeah, in a minute.']],
  ['how-was', f => f.from?.teach && classes(f), () => ['How was class?', 'Good. It went by fast.']],
  ['lecture', f => f.from?.teach && classes(f), () => ['Did you follow that last part?', 'Some of it.', 'Same.']],
  ['which', f => f.near, f => [`Which one is ${f.near.name}?`, 'That one, right there.']],
  ['floors', f => f.near?.floors > 4, f => [`How many floors is ${f.near.name}?`, `${f.near.floors}, I think.`]],
  ['reading', classes, () => ['Did you do the reading?', 'Most of it.']],
  ['due', f => busy(f) && !f.friday, () => ['When’s the assignment due?', 'Friday.', 'Okay, we have time.']],
  ['notes', busy, () => ['Can you send me your notes?', 'Yeah, I’ll do it tonight.']],
  ['question', busy, () => ['What did you get for the third question?', 'I haven’t started yet.']],
  ['project', busy, () => ['How’s your group project going?', 'Slowly.']],
  ['study', f => (classes(f) || f.exams) && f.hour < 18, () => ['Do you want to study later?', 'Sure. After dinner?']],
  ['eaten', f => f.hour >= 11 && f.hour < 14.5, () => ['Have you eaten?', 'Not yet. You?', 'No. Let’s get something.']],
  ['dinner', f => f.hour >= 16.5 && f.hour < 20, () => ['What are you doing for dinner?', 'I have leftovers at home.']],
  ['message', any, () => ['Did you see my message?', 'No, let me look.']],
  ['tired', any, () => ['I’m so tired.', 'Same.']],
  ['tomorrow', any, () => ['Are you free tomorrow?', 'In the afternoon, yeah.']],
  ['weekend', f => f.friday, () => ['What are you up to this weekend?', 'Nothing planned yet.']],
  ['bus', f => f.bus?.exchange, () => ['Are you taking the bus?', 'Yeah, from the loop.']],
  ['bay', f => f.bus?.bay, f => ['Which bay is it?', `Bay ${f.bus.bay}.`]],
  [
    'soon-out',
    f => f.next > 1 && f.next <= 10,
    f => [`Classes let out in ${some(f.next)}.`, 'Let’s go before it gets busy.'],
  ],
  ['busy', f => f.between > 4, () => ['There are so many people out.', 'Classes just let out.']],
  ['exams-end', f => f.exams && f.until, f => ['When do exams end?', `${f.until}.`]],
  ['exam-how', f => f.exams, () => ['How did your exam go?', 'I think it was okay.']],
  ['back', f => (f.off || f.weekend) && f.back, f => ['When are classes back?', `${f.back}.`]],
  ['break', f => /break$/.test(f.part), () => ['Did you stay here for the break?', 'Yeah, it’s nice when it’s quiet.']],
  ['term', f => f.term && f.until, f => ['When’s the last day of classes?', `${f.until}.`]],
  ['pen', classes, () => ['Do you have a pen?', 'Somewhere. Hang on.']],
  [
    'walk',
    f => f.doing === 'talk' && !f.class && f.hour < 21,
    () => ['Do you want to walk around a bit?', 'Sure, I’ve got time.'],
  ],
  ['sleep', f => f.hour < 13, () => ['Did you sleep okay?', 'Not really.']],
  ['photo', f => f.hour >= 8 && f.hour < 19, () => ['Can you take a photo of me later?', 'Yeah, sure.']],
  ['charger', any, () => ['Do you have a charger?', 'It’s in my bag.']],
]
