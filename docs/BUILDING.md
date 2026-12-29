# How UBC Rewind is built

To play, read the [game manual](MANUAL.md). This page is for anyone who wants to change the game.

## Live site and server

The game comes in two parts, and they can live in different places:

- **The site** is plain files, built by `scripts/build-site.mjs`. Every push to `main` puts it on Vercel, at https://ubc-rewind.vercel.app, once the tests pass. The bottom of **Settings** says which version you are playing: when it was built, and the start of its commit. The build fills it in. It also takes the comments out of three.js, which makes it 1.4 MB in place of 2.2 MB, or 0.2 MB in place of 0.3 MB once compressed (measured), and it needs Prettier for that.
- **The game server** in `server/` keeps the public lobbies. It is online, on a small Amazon computer. When it doesn't answer, players host private lobbies themselves.

[HOSTING.md](HOSTING.md) has how each one is set up.

| | Live site | `npm start` |
| --- | --- | --- |
| Other players, lobbies, chat and voice | Yes, with voice in private lobbies only. See [HOSTING.md](HOSTING.md) | Yes |
| What you leave | Saved in your own browser | Saved in `data/` for everyone on the server |
| Everything else | Yes | Yes |

## How it fits together

### The game, in `public/walk/`

Four files stay at the top. Everything else is in a folder by what it is about.

| File | What it does |
| --- | --- |
| `main.js` | The walk: loading everything in order, then every frame |
| `mods.js` | The list of features, and what each one can plug into. Start here to add your own |
| `start.js`, `start-logic.js` | The start screen, which works from the first moment, long before campus has arrived. Start stays switched off until `start.js` has run, and if campus can't load it says whether the browser can't show 3D or is too old, with a link to the suggestions form |

A file ending in `-logic.js` has the rules of something and draws nothing, so tests can run it. A `.css` file sits beside the feature it is for.

**`engine/`** What everything else stands on: drawing fast, small sums, simple shapes and sounds.

| File | What it does |
| --- | --- |
| `sunlight.js`, `sharpness.js`, `herd.js` | What keeps it fast: shadows, how many pixels to draw, and many copies of one shape |
| `graphics.js`, `graphics-logic.js` | Low, Medium and High, which one Auto picks, and the limit of 60 frames a second, or 30 on Low, on the start screen and in the menu. The numbers for each level are in `LEVELS`, and `meaning` puts them in words for Settings. Below 20 frames a second a frame is played as two shorter steps (`steps`), so the game keeps full speed down to 10 |
| `maths.js`, `mask.js` | Small sums that many files need, such as going part of the way from one point to another, and asking whether a spot is on a lawn |
| `shapes.js`, `sounds.js`, `page.js` | Simple coloured shapes, paint that lies on the ground, short sounds and page elements to build a feature from |
| `shader.js` | A line several drawing effects share, so they know where on campus each dot is |
| `store.js` | What this browser remembers between visits |
| `again.js` | Trying a download again when it drops |
| `paths.js` | The lines people walk along, fetched once for every feature that needs them |
| `lost.js` | The card that offers to reload when a device takes the graphics away from the page. See [Memory on phones](#memory-on-phones) |
| `breathe.js`, `lines.js` | Letting the page breathe while campus is built, and shapes on the map: which one a spot is inside, and whether two lines cross |

**`ground/`** The land and what grows or stands on it.

| File | What it does |
| --- | --- |
| `land.js`, `trees.js`, `grass.js`, `sky.js` | Ground, sea, mountains, trees, grass and sky |
| `weather.js`, `weather-logic.js` | Live weather: asking for it, and the rain, snow, grey sky and fog. `weather-logic.js` reads the answer, decides when to ask again, and how many drops each graphics level gets. Sets `game.weather` |
| `daylight.js`, `daylight-logic.js` | Day, sunset and night. `daylight-logic.js` works out where the real sun is over campus, when it rises and sets and how light that makes it. `daylight.js` tints the sky and dims the lights to match, and sets `game.daylight` for other features. See [The sun](#the-sun) |
| `seasons.js`, `seasons-logic.js` | **Season** in Settings, the petals and leaves that drift down, and `game.season`. `seasons-logic.js` has which season a month is and the colour of each kind of tree in each. `trees.js` paints with it |
| `light.js` | The numbers about the light that several of these files share: how much sun and sky the weather lets through, the tint of the sky and the mountains, the glow of the leaves and how wet the ground is |
| `peek-logic.js` | `?dev&hour=22.5&weather=rain&season=fall` in the address, for looking at any of them. See [Looking at any hour and any weather](#looking-at-any-hour-and-any-weather) |
| `street.js`, `fields.js` | Lamps and benches, and sports fields |
| `edge.js`, `edge-logic.js` | Where the map ends, and how it turns you back |
| `beach.js` | Wreck Beach: sand, trails, stairs, logs and the old searchlight towers |
| `ground-mesh.js`, `ground-worker.js` | The shape of the ground, worked out beside the page |
| `tops.js` | The flat tops you can jump up onto |

**`buildings/`** Outsides, and the insides you can walk into.

| File | What it does |
| --- | --- |
| `campus.js`, `facade.js`, `roof.js` | Buildings, walls and windows, roofs, and what you bump into. `level()` in `campus.js` lays small torn pieces of scanned roof flat |
| `handbuilt.js`, `kit.js` | Buildings modelled by hand: which ones, by UBC’s building id, and the walls, windows, glass, roofs and columns they are made from |
| `inside*.js` | Buildings you can walk into. `inside-data.js` has the rooms, doors, furniture and labels of each one, `inside-logic.js` the walls, floors and seats, `inside-build.js` the shapes and the light, and `inside.js` the seats and the camera behind you indoors |
| `doors*.js` | The line you get at a door you can’t go through. `doors-logic.js` finds the door you stand at and face, and says which buildings are homes |
| `nest.js`, `totem-house.js`, `aquatic.js`, `koerner.js`, `moa.js`, `alumni.js`, `clock-tower.js`, `buchanan-tower.js`, `chan.js`, `chemistry.js`, `memorial-gym.js`, `beaty.js` | The buildings modelled by hand: the AMS Student Nest, the Totem Park house c̓əsnaʔəm leləm̓, the Aquatic Centre, Koerner Library, the Museum of Anthropology’s Great Hall, the Alumni Centre, the Ladner Clock Tower, Buchanan Tower, the Chan Centre’s concert hall, the Main Mall block of the Chemistry Building, the War Memorial Gymnasium and the glass pavilion of the Beaty Biodiversity Centre |

**`art/`** Outdoor art and landmarks.

| File | What it does |
| --- | --- |
| `landmarks*.js`, `art-card.js` | Outdoor art and other landmarks. `landmarks-data.js` lists each one with its maker, facts, source and what is estimated |
| `plaza.js`, `plaza-logic.js`, `letters.js` | The fountain at Martha Piper Plaza, the stormwater terraces down University Boulevard, and the raised letters on signs |
| `quiet.js` | Where nobody can draw or put anything: near Indigenous works. Add every new work here too |

**`people/`** You, other players, bodies, clothes and gestures.

| File | What it does |
| --- | --- |
| `you.js`, `view-logic.js` | Moving, and the camera: through your eyes, from behind you, or from in front of you |
| `pace.js` | How fast you walk, run and leave the ground. Walking and running are much quicker than real life, because campus is its real size. Rides are set to beat running |
| `crouch.js` | Crouching. It sits beside the poses, so you can throw or wave while low |
| `jump.js` | The **Jump** button on phones. A tap is the `Space` key going down, and the jump itself is `jumpUp` in `controls.js`, which the volleyball pad's Jump uses too. It steps aside while that pad shows |
| `people.js`, `person.js`, `limbs*.js` | Other players, bodies, walking and gestures. `person.js` is one body by itself, so the start screen can use it early |
| `faces*.js` | Drawn faces: a few dark lines straight on the skin of the head, not shapes and not extra things to draw. `faces-shape.js` has the drawings, on one small picture everybody shares, and each person keeps three numbers for which eyes, eyebrows and mouth to show, next to their clothing colours. `faces-logic.js` says which face goes with what someone is doing, when they blink and how a mouth moves. `faces.js` tells it who you can hear and who won rock paper scissors. Students far away have no face |
| `first-look.js`, `look.js` | You on the start screen while campus loads, with **New look**. `look.js` is how it and the campus talk to each other |
| `costumes*.js`, `wardrobe.js` | Hats and outfits: the list and how you get each one, their shapes, trying them on, and **New look** |
| `mirror.js` | The small picture of you that you can drag round, on the start screen and in the wardrobe |
| `shove.js` | Pushing and falling over |
| `emotes*.js` | The emote wheel. `emotes-logic.js` decides which one you point at and what letting go of the key does. `emotes-icons.js` has the drawings, also used for rock, paper and scissors |
| `pairs*.js` | High fives, daps and rock paper scissors. `pairs-logic.js` has the timing, where hands meet and how picks stay secret |
| `avatar.js`, `prints.js` | The small picture of someone, and the words on clothes |

**`crowd/`** Students and the timetable.

| File | What it does |
| --- | --- |
| `crowd*.js` | Students, the timetable and what they say. `crowd-lines.js` has every line and when it fits, and `crowd-talk.js` picks one and remembers what was said near you |
| `students.js`, `term-dates.js` | What students wear, and the university year |
| `timebar*.js` | The bar at the top: the time, and what is on |

**`travel/`** Anything that moves you, and cars.

| File | What it does |
| --- | --- |
| `rides*.js` | Bikes, scooters and longboards |
| `bus.js`, `bus-logic.js` | The 99: how it drives, and riding it |
| `cars*.js` | Cars: `cars-logic.js` drives them, `cars-models.js` builds them, `cars.js` puts them in the world |

**`play/`** Things to do.

| File | What it does |
| --- | --- |
| `board.js` | The Games boards and the Games app. Both stay away while no game is listed in `game.modes`, as now |
| `achievements*.js` | Achievements. `achievements-data.js` is the list. `achievements-hints.js` says how to go about each one, and has to match what really gives it. Any feature can call `game.award(id)` or `game.count(id, n)` |
| `items*.js`, `marker*.js` | Things to pick up, throw and catch, the ring around what `E` picks up, why a catch missed, and drawing on walls and the ground |
| `carry*.js`, `security.js` | The E: starting on it, carrying it, painting it. Guards on their rounds |
| `hoops.js`, `hoop-logic.js` | Basketball: the hoops, nets, sparkles and shot meter, and how a ball meets the board, ring and pole |
| `volley*.js`, `volley.css` | Volleyball: `volley-logic.js` has the flight, net, blocks, the sets you can call, timing, rules, score and messages, `volley-team.js` has the spots a side, six indoors and two on the beach, and how the players without a person choose and move, `volley-court.js` draws the court, and `volley.js` is playing it |
| `squirrel.js`, `squirrel-logic.js` | The squirrel by the E: what it looks like and petting it, and what it does and when it runs |
| `night-animals.js`, `night-animals-logic.js` | The raccoon and the coyote that turn up near you after dark: what they look like, and when one comes, where it walks, how it keeps away from people and when it leaves. `isNight()` in the logic file is the one place that says what night is |
| `gulls.js`, `gulls-logic.js` | The gull that takes food out of your hands anywhere outdoors: the bird, its cries and sending the food back to its place, and when it comes, how long it warns you, what saves your food and how long it then stays away. It uses the bird from `toys.js` |
| `spots.js`, `toys.js` | Boards for r/UBC posts, and things you can play with. The list is `public/campuses/ubcv.spots.json` |

**`online/`** Playing together. The server runs some of these files too, so they never touch the page.

| File | What it does |
| --- | --- |
| `lobby.js`, `people-list.js`, `voice.js`, `voice-logic.js` | Which lobby you are in, the Friends page (inviting, and who is here), the list while you hold `Tab`, and talking on `Y` |
| `rewind.js`, `rewind-logic.js` | Turning campus back to an earlier year: `R`, the slider in the Friends app and telling the lobby. The logic file has who may, and which years there are |

| `queue.js`, `queue-logic.js`, `queue.css` | Walking alone while the server is full, and the Connect button when there is room |
| `share.js` | Telling other players what you did, no faster than the server takes it |
| `rooms.js`, `lobbies.js`, `props.js`, `words.js` | The rules of playing together: passing messages on, who is in which lobby and who runs it, what a group shares (what was picked up, drawings, where the E is), and the word filter. The server runs these, and so does a player's browser when they host. `lobbies.mjs` and `props.mjs` add what only a server has |
| `direct.js`, `keeper.js`, `tick.js` | Hosting a lobby in a browser: connecting to friends, the lobby itself, and a clock that keeps going in a hidden tab |
| `fair.js`, `codes.js` | Checking everything a host's browser says, and the codes in invite links |
| `invites.js`, `tab-list.js`, `ping.js` | What an invite link says, the list while you hold `Tab`, and how good a connection is |

**`screen/`** Keys, menus, the phone and the maps.

| File | What it does |
| --- | --- |
| `controls.js`, `look-logic.js`, `panels.js` | Keys, mouse and thumbs, and every card that opens over the walk. `look-logic.js` shows "Click to look around" when the browser won't give the game the mouse |
| `chat-button.js` | The **Chat** button on phones, which have no `Enter` key to open the chat box |
| `turn-keys.js` | Turning left and right with `,` and `.`, for anyone who can't use a mouse or a touch screen |
| `touch.css` | Where everything sits on a phone or tablet: map and thumb pad on the left, buttons on the right. It is loaded last, so it wins over each feature's own file |
| `phone*.js`, `leave.js`, `memories.js` | The phone and its apps, and what people leave on campus |
| `record-data.js`, `record-logic.js` | The yearly photo record in the Photos app: which buildings it follows and which views of each, then what each year has and is missing, which photos to compare, and how real a model is |
| `map-*.js`, `minimap.js` | The flat map, drawn from the campus files: its squares, places, marks and touch, and the round one in the corner |
| `map-names.js` | Other names that search knows for places, the places that are not buildings, and the ones suggested before you type. Each nickname was checked on 2026-12-28 and found in real use. Sauder and Thunderbird Arena only help search, because each is one part of its building and not another name for it |
| `waypoint.js`, `waypoint-logic.js` | Showing the way to one place: the light over it, the distance, and when you are there |
| `guide.js`, `guide-logic.js` | Showing a new player around, what ticks off each step, and how full its bar is |
| `phone-timetable.js`, `timetable-logic.js` | The Timetable app: your own classes, the walk from each to the next, and walking it. `timetable-logic.js` checks what was typed, puts a day in order, finds the way and says which changes are tight. Kept only in this browser, through `engine/store.js`. See [Your timetable](#your-timetable) |
| `phone.js`, `phone.css` | The phone: its case, home screen and dock (`DOCK`), and opening apps |
| `start-view*.js` | The picture behind the start screen: you, standing on the E. Then the short move into your own eyes, left out for anyone who asks for less motion |
| `mouse-hint.js` | The line that says a click takes the mouse and `Esc` gives it back, shown once on a computer |
| `dev.js` | Developer tools. They only open with `?dev` in the address, because a newcomer who hit the `` ` `` key got a wall of developer buttons, and other players could see the cheats. Start with some on: `?dev&fly&speed=5&clones=20` |
| `bindings.js`, `menu.js` | Which key does what, and the Esc menu |
| `posters.js` | Photos and notes, hung on walls or standing where they were left |

### Around it

| Path | What it does |
| --- | --- |
| `public/preview.jpg` | The picture a shared link shows, 1200 by 630. The tags for it are at the top of `public/index.html` |
| `public/reports.*` | The page for reading reports. Only on a server |
| `public/lib.js`, `upload.js`, `api.js` | Shared sums, photo clean-up, and saving with or without a server |
| `server/` | The game server. `index.mjs` starts it, and `app.mjs` says what it answers at each address. `memories.mjs` keeps photos, notes and paths, `files.mjs` sends files, `live.mjs` connects players, `reports.mjs` has mutes, reports and removals, and `relay.mjs` what voice needs to connect. `switches.mjs` reads the settings that open voice and posts. `lobbies.mjs` and `props.mjs` add to the files in `online/` what only a server has. `site.mjs` is what the server and the live-site builder must agree on |
| `meet/` | Introduces friends to whoever is hosting. `room.mjs` is the rules, `worker.mjs` runs them on Cloudflare, `node.mjs` anywhere else |
| `Dockerfile`, `compose.yaml`, `.env.example`, `scripts/*-server.sh` | For running the server online. See [HOSTING.md](HOSTING.md) |
| `test/` | `files.test.mjs` finds imports that go nowhere, or that nothing uses. `helpers/` reads the campus files, starts a server for tests, and plays volleyball without a browser: `rally.mjs` with only bots, `volley.mjs` as a player |
| `scripts/` | Turns open data into `public/campuses/`. `shared.mjs` has what these scripts share: reading and writing campus files, trees and open maps. See [README-scans.md](../scripts/README-scans.md) |
| `data/` | Uploads and the database. Not in git. Back this up |

To add a feature, make a file in the folder of `public/walk/` it belongs to, that exports `make(game)`, then add it to the list in `mods.js`. To put an app on the phone, push `{ id, name, open(el) }` to `game.apps`. To add a game to the boards and the Games app, push `{ id, name, about, start() }` to `game.modes`.

To pin a Reddit post for everyone, add its address to `posts` for that place in `ubcv.spots.json`. The game shows it through Reddit’s own embed, so the author keeps the credit, and a deleted post disappears here too.

Run `npm test` before you push. To format your changes, run `npx prettier --write <files>` with the files you edited.

## Memory on phones

A phone may close and reload a page if it uses too much memory. It doesn’t say why. In a desktop Safari engine configured to behave like a phone, memory use fell from about 2.5 GB to 1.2 GB. It peaked near 1.6 GB while loading (2026-12-27). Here’s how we keep memory use down.

- `sendOnce` in `land.js` lets go of a shape's points once the graphics chip has them. Use it for large shapes that never change and whose points nothing needs to read later. The price is that the ground and buildings can't be drawn again if the device takes the graphics away, so `lost.js` then asks the player to reload. We don't know how often phones do that.
- On phones and at **Low** graphics settings, the game loads half-size copies of the ground, wall and tree photos, from `public/textures/small/`: 1.8 MB in place of 6.3 MB for the ground and walls, and 0.7 MB in place of 1.8 MB for the tree library, which carries its photos inside its code (measured, compressed). After changing a photo or updating that library, run `node scripts/small-pictures.mjs`, which needs ImageMagick.
- The game draws large pictures in small pieces and copies them into place. Smooth edges take four times as much memory while drawing.
- `mask.js` draws a strip at a time and keeps one bit for each square metre.

## Where the map ends

You can walk all of campus, Wesbrook Village, UBC Farm, Acadia Park, the streets of the University Endowment Lands next to campus, and Wreck Beach. Every side ends in something that is really there:

| Side | What stops you |
| --- | --- |
| West and north | The sea, along the beach from just past the second searchlight tower round to Trail 7 |
| South-west | The bluff below Marine Drive |
| North-east, east and south | The forest of Pacific Spirit Regional Park |
| University Boulevard, going east | The golf course |

We stopped there because the detailed ground, roads and trees stop soon after, and Vancouver itself would be a second city to build. The line is `EDGE` in `edge-logic.js`. Close to it you slow down and turn along it, and a short note says what lies beyond. Nobody hits a wall or sees the ground end. `test/edge.test.mjs` walks into it from all round.

The streets east of campus were the last empty area inside the map boundary. They now have 448 houses, shops and flats.

## Wreck Beach

Trails 3, 4, 6 and 7 all lead to the sand. You can walk between them along the beach. `test/beach.test.mjs` walks from Main Mall to the sand and back up, and looks for spots you could get stuck in.

Wreck Beach is on Musqueam territory. UBC says its Vancouver campus is on the [traditional, ancestral and unceded territory of the Musqueam people](https://indigenous.ubc.ca/indigenous-engagement/musqueam-and-ubc). The game shows no text about this yet. If you add some, keep it this plain and link a source.

- **Real:** the ground, the trails' routes, the toilets' places, and 99 logs and 56 boulders, each where a laser scan saw it in 2016. The two concrete towers held searchlights for the [Point Grey battery](https://vancouvergunners.ca/point-grey-fort.html) in the Second World War.
- **Guessed:** how wide the trails are, how the stairs and toilets look, and the first tower, which trees hide from the scan. It uses the second tower's shape. The street art on the towers keeps changing. Our models show only patches of colour. The tide never moves.
- Everyone on the beach has clothes on.

## Cars

Lanes, speed limits, crossings, stop signs and car parks come from OpenStreetMap, moved to sit on the road drawn from UBC's plan. Cars keep right and stop for people, crossings, the 99 and each other. There are more around class changes and few at night, and their lights follow the real sun in Vancouver, by the same sums as the sky: see [The sun](#the-sun).

- **Guessed:** how many cars there are, what they look like, and which parking stalls are full. The cars don’t represent real makes.
- **Simplified:** no traffic lights. Cars take turns at every junction. Nobody drives faster than 54 km/h.
- Each player sees their own cars and students. The game only creates the ones nearby.

## Your timetable

A player types in their own classes: days, start and end, a building from the game's own list, and a name if they like. A timetable says where a person will be and when, so:

- **It is saved only on the player's device**, under `rewind-timetable`, through `engine/store.js`. It is never sent to the server, to other players, into invite links or into reports. No message between players was added for it, so there is nothing in `online/fair.js`. `test/timetable.test.mjs` runs the app with a game where touching `tell`, `others`, `memories`, `invite`, `report`, `lobby` or `voice` throws, and checks that the only thing it asks the web for is the campus's own file of paths, with nothing sent along.
- **Nothing is read from UBC's systems.** No sign-in and no import. Classes are typed in by hand.
- **Clear my timetable** asks once, then leaves nothing in the browser.

The walk between two classes uses the same paths and route finder as the students (`Network` in `crowd-plan.js`, from `ubcv.paths.json`). It tries every pair of doors of the two buildings and keeps the shortest. Like the students, it leans towards the malls, so it is a sensible way and not always the very shortest. 61 of the 432 buildings in `ubcv.json` have no door on the paths. A change to or from one of those says "No path found", and a walk leaves that class out.

While a walk is on, the app gives `waypoint.js` one class at a time: the light, the dot or arrow and the distance are all its. It leads to 1 m outside the door the walk ends at. The app moves on when you are within 18 m of any door of the building, just before the waypoint would end by itself at 15 m from its spot, so there is one message and not two. If you stop the way in the Map app, or are shown the way somewhere else, the walk ends too. The orange line on the maps is the app's `way()`, drawn by `drawWay()` in `map-marks.js`: the paths from the class before. For the first class it starts where the player stands, if a path is within 60 m (`wayFrom`).

The paths, doors and routes are always today's. In a [rewound](#rewind) year, a walk still leads to where the building stands now, even if it is not up yet.

- **Real:** building names and codes, doors and paths, all from the campus files. The time between two classes is worked out from the times the player typed.
- **Guessed:** the real walking pace, 1.4 m/s (about 5 km/h), `REAL_WALK` in `timetable-logic.js`. It is a round number for an ordinary adult walk, not measured on campus and not from a UBC source, so every time shown with it says "about". A change is called tight with 2 minutes or less to spare (`SPARE`), and you have reached a class within 18 m of any of its doors (`REACH`). Both are guesses.
- Not checked against a source, so not stated anywhere in the game: how long UBC leaves between classes.

## The sun

The light follows the real sun over the middle of campus (49.2655° north, 123.2525° west) at the time on `game.clock`, so skipping ahead on the time bar moves it. `game.daylight` has how high the sun is, which way it lies, the part of the day (`night`, `dawn`, `day`, `sunset` or `dusk`) and how light it is. **Real daylight** in Settings turns it on. It starts off (`ON_AT_FIRST` in `daylight.js`), and then it is always day.

- **Worked out, and checked against a published table:** where the sun is, and so when it rises and sets. `sunAt` in `daylight-logic.js` is the sum the cars already used for their lights, moved there so there is one copy. It is a short form of the usual formulas for the sun's position. Sunrise and sunset are when the middle of the sun is 0.833° below the horizon, which is the usual way to count them, and twilight ends at 6° below. `test/daylight.test.mjs` compares first light, sunrise, midday, sunset and last light on five days of 2027 with the times the [US Naval Observatory](https://aa.usno.navy.mil/data/RS_OneDay) gives for the same spot, read on 2026-12-28. All agree within a minute. (The National Research Council of Canada's calculator refused the request.)
- **The clock** is the browser's own Vancouver time (`vancouver()` in `crowd-plan.js`), so times on the bar follow whatever the browser knows about summer time there. The sun itself is worked out from the moment, not from the clock, so it is right either way.
- **Guessed, and never seen running:** every colour and strength of the sunset and the night (`NIGHT` in `daylight-logic.js`, `NIGHT_SKY`, `LAMP` and the colours in `daylight.js`), and that `day` starts with the sun 6° up. They were set from the numbers alone. Look at a sunset and a night in a browser and change them.
- **Simplified:** the sky is one photo of an afternoon, and the far shadows are a picture taken once from where the sun is in it. So the sun in the sky and every shadow stay put all day, and only the brightness and colour follow the real sun. At night the dimmed sun is still in the sky: it is not the moon, and there are no stars. Lamps glow but throw no light on the ground. Windows do not light up.
- **With the weather:** `mixLight` in `daylight-logic.js` is the one place where the hour, the weather and being indoors are multiplied together. `weather.js` only says how much light gets through (`clouds` in `light.js`), and only `daylight.js` writes to the sun, the sky and the haze.

### Looking at any hour and any weather

With `?dev` in the address, these change what you see for that visit, and nothing is saved. Without `?dev` they do nothing.

| In the address | What it does |
| --- | --- |
| `hour=22.5` | Holds the light at that time today, from 0 to 24 on a Vancouver clock. The crowd, the time bar and the cars’ lights keep the real time |
| `weather=rain` | `clear`, `cloud`, `rain`, `snow` or `fog`, without asking Open-Meteo |
| `hard=0.4` | How strong that weather is, from 0 to 1. Without it, rain and snow are 0.65 and the others 1 |
| `season=fall` | `spring`, `summer`, `fall` or `winter` |

For example `?dev&hour=22&weather=rain&season=fall`.

## What is real and what is guessed

**Real, from open data:** ground heights, building footprints and most roof shapes, paths, roads, doors, the 99’s route and stops, field positions, most tree positions, where landmarks stand.

**Guessed:** the bus’s look, its speed and how long it waits, most walls and windows, going by age and use. About 80 looks in `NAMED` in `facade.js` were matched by eye to photos. The last 17 are simple on purpose: one wall, its colour and one kind of window. The Saltwater residences are all white, though some of the real ones are dark grey or rust. One look covers a whole building, so where a real one has a different front, like the wood columns on the Doug Mitchell arena or the blue braces on Neville Scarfe, ours does not. Also guessed: the colours and windows of the houses east of campus, 260 trees that hide the end of the scanned ground in the north, lamp and bench designs, shrubs, building signs, class start times, and how many students are about.

**The photo record:** the Photos app follows the eight buildings in `FEATURED` in `record-data.js`. A building counts as photographed for a year once it has one outside photo from that year. Which of the four views it has is counted apart from that. A building that opened after that year, going by UBC’s map, is not counted as missing. The year is the one the person gave, or the one saved in the photo, and nobody checks it. On the live site the record only counts photos in your own browser.

The line about the 3D model comes from how the building is drawn: by hand, with a look in `NAMED`, or guessed. No wall has been made from a photo yet. `HELP` in `record-data.js` says what photos are for: rebuilding the building from them. Change it when the first wall has been made that way.

The Museum of Anthropology, the First Nations Longhouse, c̓əsnaʔəm leləm̓ and every Indigenous work are left out of the featured buildings on purpose, because we have not checked what is appropriate to photograph there. Homes and residences are left out too.

**Simplified:** outdoor art. Shapes and sizes follow the makers, museums and galleries linked on each card, but they are models, not copies. Works by Indigenous artists show who and what each figure is, in plain carved shapes, and leave out painted and engraved designs we could not follow closely. Nobody from these Nations has reviewed the models yet. Remove any model that is wrong or should not be here.

**The fountain:** the pool’s size is from UBC’s survey. The wooden seat, the gap in it, the curved bench, the sunken ring, the letters and the arcs of jets are measured from [UBC’s photo from above](https://planning.ubc.ca/about-us/film-outdoor-events-outdoor-signage/location-library/martha-piper-plaza) and [photos from the ground](https://vancouverfountains.com/fountain/178). Guessed: how many jets there are and how high they go, which half of the bench is wood, and the exact size of the letters.

**The stormwater terraces:** small stepped pools on the north side, tall grasses on the south and concrete seats, as in [the designers’ photos](https://pfsstudio.com/portfolio/ubc-university-boulevard-stormwater-terraces/). UBC’s map has the whole basin as one stretch of water. Guessed: that there are 15 pools of 6 m each, the shape of the seats, and which plants grow there.

**Water:** UBC’s map also counts dry storm basins as water. The ones at Beaty, Scarfe and the terraces are drawn as planted beds. The pond at TRIUMF is still water, because we could not check it.

**The AMS Student Nest:** modelled by hand. Its outline, heights, floors, roof folds and doors are from UBC’s map and the height scan, and its materials from photos ([DIALOG](https://dialogdesign.ca/projects/ams-student-nest-the-ubc-student-union-building-2/), [gooood](https://www.gooood.cn/en/ams-nest-by-dialog-and-b-h.htm), [ArchDaily](https://www.archdaily.com/773797), [Education Snapshots](https://educationsnapshots.com/projects/6747/university-of-british-columbia-ams-student-nest)). The 2011 drawings differ from what was built, so we followed the scan and the photos. In the scan the folded roof repeats every 4.5 m and is about 1.35 m deep, its long sides sloping at 0.5 and its short sides at 0.7, and the cream box on the north roof slopes down towards the plaza at 0.49. A [photo on Wikimedia Commons](https://commons.wikimedia.org/wiki/File:AMS_Student_Nest_%2832602420590%29.jpg) (Jeff Hitchcock, CC BY 2.0) shows round concrete columns in front of the glass, grey-brown panels, pale fins at uneven spacing and the wood-lined zigzag edge of the roof. Guessed: where the ground-floor glass runs, how many slit windows there are, how many columns there are and where they stand, the fins and shading blades, the bridge and stairs on the east side, the bed on the roof garden, and everything inside, including the trusses and the round room on legs. Not drawn: the scan also has the cream roof at the south end sloping down towards University Boulevard at 0.37, and things up to 2.3 m tall on the roof garden.

**c̓əsnaʔəm leləm̓ at Totem Park:** modelled by hand. Its outline, heights and roof slopes are from the map and scan. The window strips are measured from the [2015 permit drawings](https://planning.ubc.ca/totem-park-residence-infill-phase-2), so the built ones may differ. Guessed: the porch and the inside walls. The artwork on its sign is left out on purpose. Two bumps in the scanned ground under it are taken out by `HUMPS` in `land.js`.

**More buildings modelled by hand, for their shape only:** outlines and heights are from UBC’s map and the height scan. Everything below the roof is read off photos, so the look is close and the exact places of windows, fins and folds are guessed.

- **UBC Aquatic Centre** ([Dezeen](https://www.dezeen.com/2018/02/11/aquatic-centre-swimming-pool-university-british-columbia-vancouver-mjma/), [SAB Magazine](https://sabmagazine.com/?p=15213)): the ridge, valley and slopes of the roof are measured. How low the white metal comes down along each side is guessed.
- **Walter C. Koerner Library** ([photos and drawings](https://tboake.com/koerner.html)): the map and the scan also give the outline of the canopy over the doors, the flat-fronted bay on the north end, and how wide the rounded stair tower on the south end is. Two photos on Wikimedia Commons ([from the lawn](https://commons.wikimedia.org/wiki/File:UBC_-_Walter_C._Koerner_Library.jpg), [the entrance front](https://commons.wikimedia.org/wiki/File:Koerner_Library_UBC.jpg)) show a thin roof reaching out past the glass, and the grey towers beside the middle bay rising to the roof. Guessed: how far the roof reaches out, what the north bay is clad in, whether the top floor is set back, the size of the white steel fan, how many fins there are and where, and the number of diamond windows.
- **Museum of Anthropology** ([photos](https://commons.wikimedia.org/wiki/Category:UBC_Museum_of_Anthropology_-_Building)): only the Great Hall. The scan gives the width and height of each row of beams, and the longest comes out at 55 m, [as published](https://montecristomagazine.com/magazine/volume-17/as-vancouvers-museum-of-anthropology-reopens-architecture-and-culture-strike-a-fine-balance). The number of rows and the places of the posts are guessed. You cannot see any of the works inside it.
- **Robert H. Lee Alumni Centre** ([Dezeen](https://www.dezeen.com/2016/09/01/robert-h-lee-alumni-centre-university-british-columbia-vancouver-kpmb-fritted-glass-rough-sawn-cedar/)): the fins are evenly spaced here and the height of each floor is guessed.
- **Ladner Clock Tower** (photos of [the top](https://commons.wikimedia.org/wiki/File:Ladner_Clock_Tower_UBC_2009_3.JPG) and of [the whole tower](https://commons.wikimedia.org/wiki/File:UBC_clock_tower2009a.jpg)): its height is the scan’s, 35.0 m, where UBC’s own record says 33.4 m. From a written description of those two photos, which show one side: a square concrete shaft with a flat top, a head slightly wider than the shaft, five open slots under the clock, and a strip of small yellow, blue and green panels up each edge. Guessed: every size below the top, the order and number of the panels, how far down they run, and that the other three sides look the same, each with a clock. Nothing is drawn behind the slots. The clock does not tell the time: it shows the time on your own device when campus loaded, and its hands never move.
- **Buchanan Tower** ([from Main Mall](https://commons.wikimedia.org/wiki/File:Buchanan_Building_and_Tower.jpg), [from the air](https://commons.wikimedia.org/wiki/File:Buchanan_Building_%26_Tower_%2832601565340%29.jpg)): the two wings, the taller spine between them and their heights are measured, and the 13 rows of windows are UBC’s count of floors, which may include a basement. The ribs up the long sides, the strip of paired windows between two bare piers at each end and the plain top follow notes taken from those two photos at screen size. Guessed: how many ribs there are, the size of every window, how wide the piers are and how far the windows stand back between them, that the short ends of the wings are bare, and the ground floor, which is drawn like the floors above.
- **Chan Centre for the Performing Arts** ([photo 1](https://commons.wikimedia.org/wiki/File:Chan_Centre_for_the_Performing_Arts_%287819066672%29.jpg), [photo 2](https://commons.wikimedia.org/wiki/File:Chan_Centre_for_the_Performing_Arts_@_UBC_%285648171025%29.jpg)): only the tall drum of the concert hall is by hand. Its edge is the tight line round the scanned high roof, which takes off the scan’s stair-steps and is up to 1.2 m wider than the scan on the north-west. Its height is the scan’s. The scan shows a drum 45 m by 47 m that is not an exact circle. From the photos: pale concrete below, silvery metal round the top quarter, a flat ring standing out at the top, a glass lobby at its foot and pale lower blocks. Guessed: how tall the metal band is, how far the ring stands out, every colour, that the glass lobby is the low curved piece on the west side, and that the other lower walls have no windows. The small blocks under the ring and the climbing plants on the concrete are left out. No written source was checked.
- **Chemistry Building** (no photo or written source was looked at): only the oldest block, on Main Mall. From the map and the scan: where the front stands, the entrance bay 13.9 m wide and 0.85 m forward, the main door in the middle of it, the flat roof, and the roof over the bay being half a metre higher. Guessed: four rows of windows and how far apart they are, the size of the doorway and its wooden door, the plinth, and the pale stone round the door and along the top. The later wings are still drawn from the scan, in the same stone.
- **War Memorial Gymnasium** ([photo 1](https://commons.wikimedia.org/wiki/File:War_Memorial_Gym_%28UBC-2009%29.jpg), [photo 2](https://commons.wikimedia.org/wiki/File:UBCWarMemorialGym.JPG)): measured, from the map and the scan: the hall, the lower wing on its south-west end, the sloping ends of the wing’s roof, the raised piece on the main roof and the dark roof colour. Read off the two photos, which show one long side and one end: the white walls, tall glass in bays over the top half of the long side, a row of small windows below it and the roof reaching out over it. Guessed: the sides the photos do not show, where the glass starts and stops, every size read off the photos, and the glass by the door at the south-east end of the wing. It has no outside stairs, no lettering and no inscription.
- **Beaty Biodiversity Centre** (photos [1](https://commons.wikimedia.org/wiki/File:Beaty_Biodiversity_Museum.jpg) and [2](https://commons.wikimedia.org/wiki/File:Beaty_Biodiversity_Museum_1.jpg)): only the long glass pavilion that stands by itself beside Main Mall. Its length (55 m), width (13 m), height (6.7 m) and the dark top of its roof are from the map and the scans. The tall dark glass, the row of slim concrete columns in front of it and the thin flat roof reaching out past them are in the photos. Guessed: that the map’s outline is the line of the glass, how far out the columns and the edge of the roof are (1.2 m and 1.8 m), that there are 12 columns a side and that the side the photos do not show has them too, and the size of the panes. Left out: the porch at the entrance end, the sign wall in front and everything inside. The taller block behind is still drawn from the scan, with one look for all of it.

They have no more detail than that on purpose, to keep the game fast.

**Irving K. Barber Learning Centre:** not modelled by hand. Its outline, roofs and heights are from UBC’s map and the height scan. One look covers the old stone library in the middle and another the newer wings, and which piece gets which is measured: the old library is the hall under the pitched roof and the lower front west of it, facing the clock tower. Everything east of the hall follows the wings, because the map draws that side as one even row of bays and the scan has the same four sloped pieces along it. The stone front has two tall floors of large windows, as in [this photo](https://commons.wikimedia.org/wiki/File:Irving_K_Barber_Learning_Centre_UBC.jpg). Guessed: how big and how many those windows are, the colour of the stone, and that the east side is glass like the wings, since we found no photo of it. The pointed window, the doorway and the steps in the middle of the front are not drawn yet.

**Roofs:** small ragged pieces of the scan are laid level at the height of their middle, so a few real small slopes may be flatter than they should be, for example on Life Sciences.

**Inside the Abdul Ladha Science Student Centre:** rooms 103, 104 and 105 are real first-floor meeting rooms, and [the Science Undergraduate Society lists](https://sus.ubc.ca/alssc/meeting-rooms/) the chairs, screens and whiteboards in them. The desks, printer and lift are real too ([SUS](https://sus.ubc.ca/alssc/about/)), and the look inside and out follows [the architect’s photos](https://jdarch.ca/project/abdul-ladha-science-student-centre/). Guessed: which corner each room is in, every size, where the furniture, printer, lift and stairs stand, the closed rooms at the back, the north and west sides, and the belt across the stairs. To correct any of it, change `inside-data.js`.

**Live weather:** each player's browser asks [Open-Meteo](https://open-meteo.com/) what the weather is at one fixed spot on campus (`PLACE` in `weather-logic.js`, the same spot the cars' sun uses), never where the player is. Open-Meteo sees the player's network address, as any site a browser opens does. The switch **Live weather** in Settings stops it.

- **Source and terms:** Open-Meteo needs no key and no account. Its [terms](https://open-meteo.com/en/terms) allow free use only when it is non-commercial, and give "private or non-profit websites or apps that do not have subscriptions or advertising" as an example. They ask for fewer than 10,000 calls a day, 5,000 an hour and 600 a minute, and say Open-Meteo may collect network addresses for technical reasons and deletes its logs after 90 days (read 2026-12-28). If the game ever gets adverts or a paid part, this needs their paid plan or another source.
- **Licence and credit:** the data are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Open-Meteo's [licence page](https://open-meteo.com/en/licence) asks for a link "next to any location Open-Meteo data are displayed", and gives "Weather data by Open-Meteo.com" as the wording. The game shows it with the reading in the **Weather** app on the phone (`CREDIT` in `weather-logic.js`). Keep it if you move the reading.
- **Polite:** one request at most every 15 minutes for each browser, counting earlier visits and tries that failed, none while the tab is hidden, the browser is offline or the switch is off, and it gives up after 8 seconds. The last answer is kept in the browser for an hour. After that, or when anything goes wrong, campus has a clear day and the game says nothing.
- **Checked on 2026-12-28:** the real service was asked once, with the exact address the game uses. The fields, their units and the shape of the answer are what `read()` expects, and it answers pages on other sites (CORS). That answer, overcast and 6.9 °C, is in `test/weather.test.mjs`. The address has to be allowed in the page’s security rules too (`WEATHER` in `server/site.mjs`), and a test compares the two. **Not checked:** a real answer while it rains, snows or is foggy. What those codes mean is written from memory of Open-Meteo’s [documentation](https://open-meteo.com/en/docs).
- **Guessed:** how hard each weather code rains or snows, how many drops there are, how fast they fall, how thick the fog gets, how grey the sky and the picture turn, how much the sun dims under each, how dark and shiny wet ground gets and how long it takes to dry, and which way rain leans in wind: the wind's speed is real, its direction is not asked for. None of it has been seen on a screen.
- **Left out:** walls, roofs, stairs and grass blades don’t get wet, only the ground. Rain falls through roofs and trees when you stand outside under them. Thunderstorms are rain with no lightning. Snow does not settle. Skipping the clock ahead keeps today’s weather. It starts on (`ON_AT_FIRST` in `weather.js`).
- Other features can read `game.weather`: `{ kind, cloud, rain, snow, fog, windKmh, tempC, at, live }`. `kind` is `clear`, `cloud`, `fog`, `rain` or `snow`, the four after it go from 0 to 1, `tempC` is `null` when unknown, and `live` is false when the weather is not known or is switched off.

**Seasons:** **Season** in Settings picks spring, summer, fall or winter. Each player has their own, and nothing is sent to friends.

- **Real:** where the trees stand, and which of four kinds each one is. UBC’s survey names the species, and `treeKind()` in `scripts/build-campus.mjs` sorts those names into big leafy, small ornamental, conifer and narrow leafy.
- **Not known to the game:** which trees are cherries. The campus file keeps the kind and drops the species. The small ornamental kind holds cherries and plums (_Prunus_) together with dogwood, magnolia, crab apple, hawthorn, some maples and more.
- **Guessed:** that 6 in 10 trees of the small ornamental kind flower in spring, which ones they are, and that 7 in 10 of those are pink and the rest white. That all but about 1 in 8 leafy trees turn in fall, and which of yellow, orange, red or brown each one goes. The dull brown of winter. Every colour. That petals and leaves only fall within about 30 to 60 m of such a tree.
- **Guessed:** when the seasons change. **Auto** goes by the month on the game’s Vancouver clock: spring from 1 March, summer from 1 June, fall from 1 September, winter from 1 December. Real blossom and real fall colour last a few weeks each, not three months. We have no sourced dates for campus, so there are none in the code.
- **Simplified:** conifers stay the same green all year. That kind also takes in _Larix_ and _Metasequoia_ from the survey’s names. Whether those should change was not checked. In winter leafy trees keep the shape of their leaves, because a bare crown would need a second model and a second picture of every kind. Far trees are flat pictures, so a tree far away takes its season’s colour on the trunk too.
- Nothing is said or changed at Nitobe Memorial Garden or near any Indigenous work. Trees there are coloured by the same rule as everywhere else.

To make the cherries real, give _Prunus_ a kind of its own in `treeKind()`, rebuild the campus file, and let only that kind flower in `blossoms()` in `seasons-logic.js`. To pin a season for everyone, change `START` there.

**Rides:** their speeds, like walking and running, are tuned for feel, not measured.

**Ball games:** the campus basketball courts are real, from OpenStreetMap, and the hoops on them are guessed. The hoop by the E and the volleyball court are made up, and so are the players on it. So are its two benches and its two floors, the gym mat and the sand: the real spot is lawn. While nobody plays, two of the players pepper and up to four sit (`relax` in `volley-team.js`). The rest are not drawn until a game starts. You play from when you step onto the court or pick up the ball until you walk away (`plays` in `volley-team.js`), and next to it you only watch. How one player on the beach blocks at the net and drops back from a set that is too far off it follows [AVP's guides to blocking](https://avp.com/news/blocking-in-beach-volleyball-101) and [pulling](https://avp.com/news/pulling-in-beach-volleyball-101), and the distances are guesses. The ground is cut away under it (`matCorners` in `volley-logic.js`), or it would come up through the court.

**The squirrel:** this one, and its home by the E, are made up. The trees it climbs are surveyed. [Eastern grey squirrels](https://bcinvasives.ca/invasives/eastern-grey-squirrel/) came to Vancouver through Stanley Park, and they can be [grey or black](https://spca.bc.ca/wp-content/uploads/best-practices-squirrels.pdf). Each player sees their own.

**Students on days off:** not real, on purpose. Holidays, breaks and weekends have the same everyday crowd as a day in term, so campus never looks empty (the owner’s choice, 2026-12-28). The real campus is much quieter then. Still real: UBC’s term dates and holidays (`term-dates.js`), what the bar at the top says about them, and that classes only change on days with classes. Guessed: how busy each hour is, class start times, and that weekdays in exams and in summer are a little quieter. Cars still thin out on days off, which is a guess too (`traffic` in `crowd-plan.js`).

**How many students are drawn:** at most 120 around you on Low, 200 on Medium and 300 on High, and 80 on every phone (`crowd` in `LEVELS`, `graphics-logic.js`). These numbers are guessed: nobody has measured what a student costs to draw. If the level drops while you play, the ones furthest off fade out over about a minute.

**Raccoons and coyotes at night:** after dark, outdoors, a raccoon or a coyote sometimes turns up 26 to 44 m from you. There are never more than two, never two coyotes, and one at a time on a phone. Each player sees their own. They never come at anyone: `test/night-animals.test.mjs` checks that no step brings one nearer to a player who is close. They stay out of every quiet place in `quiet.js`, and 6 m clear of its edge. The game shows no words about them. Night is `isNight()` in `night-animals-logic.js`: it follows day and night (`game.daylight`) when that is in the game, and otherwise the same sun as the car lights, on the game's clock. With **Real daylight** off, which is how the game starts, it is never night, so they never come.

- **Real, each from a page read on 2026-12-28:** Metro Vancouver says its regional parks are habitat and travel corridors for wildlife including coyotes, that coyotes are active all year, and that people should never feed coyotes or try to get close to wildlife ([Wildlife Safety](https://metrovancouver.org/services/regional-parks/wildlife-safety)). The forest at the edge of our map is one of those parks, Pacific Spirit. The Stanley Park Ecology Society says coyotes are well adapted to living in cities and naturally scared of people, and can become bold and aggressive if people feed them ([Co-Existing with Coyotes](https://stanleyparkecology.ca/ecology/co-existing-with-coyotes/)). The Province says raccoons are not normally aggressive and rarely injure people, but can be dangerous when threatened or cornered, and that nobody should put food out for them ([Managing raccoon pests](https://www2.gov.bc.ca/gov/content/environment/pesticides-pest-management/managing-pests/animals/raccoons)). So in the game a coyote keeps well away and leaves if you come at it, and nobody can feed, pet or catch either animal.
- **Not checked:** that coyotes and raccoons are seen on campus itself, and that they are about mostly at night. UBC's own pages on campus wildlife ([Coexisting with wildlife on campus](https://facilities.ubc.ca/?p=10717), [Coexisting with coyotes](https://srs.ubc.ca/?p=20678)) would not open for the tool we read pages with, so nothing here is taken from them. Read them, and correct this, before saying anything about campus wildlife to players.
- **Guessed:** how both animals look, their sizes and colours, how many there are and how often one comes, where they walk, every speed and distance, and how long one stays. Their speeds are set against the game's walking and running, which are much faster than real ones.
- **Left out on purpose:** a cornered animal only stands still and then goes from sight. Nothing in the game bites, chases or frightens.
- **Missing or wrong:** cars do not see them, and they may cross a road. They keep away from students and guards as they do from players, but students take no notice of them. They do not climb, and there are no pups, dens or sounds.

**The gulls:** the gull that takes your food is made up, and so is how it behaves. How long food has to be out, how long it circles first, and how long it stays away afterwards are tuned by guess, not taken from real gulls. We name no species. The five wraps and their places are made up too. A wrap or a coffee cup counts as food: that is `food` in `KINDS` in `items-logic.js`. Each player sees their own gull, and what it takes goes back to its place for everyone, the way a marker does when a guard takes it. It never comes indoors, on a ride or the 99, during a game, or within 12 m of the quiet areas round Indigenous works. The bird itself keeps out of those areas too, all the way from flying in to flying off (`clearWay` in `gulls-logic.js`). It does fly through buildings and trees. It stays away at night (`game.daylight`). Without day and night in the game, it comes at any hour: `asleep` in `gulls-logic.js` is the one place to change that.

**Which graphics level Auto starts on:** it goes by the name of the graphics chip (`suits` in `graphics-logic.js`). Which names get which level is guessed, not measured on real computers. An AMD card has a number after RX and starts on High. AMD graphics built into a processor, such as RX Vega 10, start on Medium.

**What students say:** made-up small talk. The building names, floors, distances, bus stops and dates in it come from the game’s data. Floor counts may include basements. Building years are left out because some are renovation dates. Students never name the buildings in `leaveAlone`.

**The phone:** it uses UBC’s blues, but its layout, signal, battery and hills are made up. It is not UBC’s app.

**Missing or wrong:**

- You can go inside one building, the Abdul Ladha Science Student Centre, and only its ground floor. The one way through a building is the bus road under Exchange Residence. Its place is real, its width and height are estimates.
- 33 buildings, mostly newer than the scans, are flat-topped blocks.
- Honouring Ancestors and Cycle of Life show only a name, because we found no picture of them. Eleven of the twelve Native Hosts signs are missing, because we could not tell which Nation is on which.
- We couldn’t find a photo of the True North Tower. Its appearance is our best estimate.
- Some building years are renovation dates.
- A few buildings, including the Gage towers, send no students out, because their doors cannot be reached on the mapped paths.
- Each player sees different students, and a bike you move only moves for you.
- HEIC photos open in Safari but not in most other browsers.

## The feedback form

**Suggestions** is at the top of the screen, on `B` and in the `Esc` menu once `FEEDBACK_FORM` in `public/lib.js` has a form's link. Without a link all three stay hidden. If the browser blocks the new tab, the game shows a link to press instead. The form takes any feedback, not only bugs. All but the last question are answered with a tap, because few people will type. The game fills in where you are standing, as the nearest building and its map position, and players can change it.

## The photo form

Add the form’s link to `PHOTO_FORM` in `public/lib.js` to show the photo button on the start screen and in the `Esc` menu. With no link, the button stays hidden. See [PHOTO-FORM.md](PHOTO-FORM.md) for the questions on the form.

## Rewind

Turn back the year, and every building that opened later sinks into the ground. The earliest year is 1911, when the oldest building in the data opened.

- **It is a rough draft, not how campus looked.** Past years draw today's models of the buildings that stood then. Buildings that have since been torn down are missing. Trees, roads, art, students and the 99 stay as they are now.
- The years come from UBC's building data, and some are renovation dates, so a building can turn up later than it really did. Buildings with no year in the data are always there: 3 of UBC's 432, and the houses and apartments around campus. So 1911 still has a modern neighbourhood beside it.
- A private lobby has one year, kept by whatever runs the lobby. It takes a year only from the host, and keeps it whole and between 1911 and now. Public lobbies have none.
- The year changes on New Year's Eve in Vancouver, for everyone.
- The Year box in the Photos app is separate, and only sorts photos.

## Add a campus

Add an entry to `campuses/sources.json` and put the same ID and names in `CAMPUSES` in `public/lib.js`. Then run `npm run build:campus -- <id>`. The builder expects UBC's field names (`BLDG_UID`, `NAME`, `OCCU_DATE`, `BLDG_HEIGHT` and so on), so another university needs a small field mapping first.

## Before you put the server online

The server only answers on this computer, on purpose. [HOSTING.md](HOSTING.md) says where to put it, what it costs, every setting, and what is still missing before strangers come in.

## Lobbies and safety

The server decides everything. The browser only asks, so a changed copy of the game cannot kick, unmute or hear more than it should.

- New people go to the busiest public lobby with fewer than 90 in it. The last 10 of the 100 places are for friends coming in by link.
- The lobby is at the end of an invite link, after `~`. Codes are signed, so nobody can guess one or make one up.
- If the host leaves, whoever has been there longest takes over. A host who is back within 5 minutes gets it back. If the host is still in the lobby on another line (a second window, or a connection that came back before the server dropped the old one), that line stays host. Whoever becomes host is no longer muted, because nobody can unmute themselves.
- When the server has `MAX_PLAYERS` connections it takes no more, and `/api/health` says `full`. Whoever is waiting asks that every 15 to 20 seconds, and not in a hidden tab. The order is not fair, on purpose: the server doesn't remember who is waiting, so the first to press Connect gets in. `test/queue.test.mjs` shows it.
- Someone the server has never seen gets a signed pass, kept in their browser. That is how a mute, a kick or a removal lasts.
- Muting is only for you. Blocking hides you both from each other.
- `test/lobbies.test.mjs` and `test/reports.test.mjs` show each rule at work.
- Only someone within 60 metres of the volleyball court can send the score, whose turn it is to serve, or change the teams. The rule is in `props.js`, so it holds in a lobby a player hosts too. Where you are is what your own browser says, so a changed copy of the game can still pretend to be at the court. `test/together.test.mjs` and `test/direct.test.mjs` show it.

When a player hosts, their browser decides everything instead. So friends trust the host, and the game trusts nobody:

- Only messages in `fair.js` get through, with every value checked. If you add a message or a field, add it there too, or friends will never see it.
- The code in the link is worked out from a key only the host has. Someone with the link can join, and cannot take the lobby over.
- You are a different stranger in every lobby, so a host cannot use what they learn to be you somewhere else.
- `test/direct.test.mjs` shows each rule at work.

Voice lines go straight between browsers, to the 6 people you would hear best, and carry nothing while your microphone is off. Without a relay nobody connects until they say yes, which `voice-logic.js` decides. You hear people up to 32 metres away. The numbers are explained at the top of `voice.js`.

