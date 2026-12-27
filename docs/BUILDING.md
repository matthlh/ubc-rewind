# How UBC Rewind is built

To play, read the [game manual](../README.md). This page is for anyone who wants to change the game.

## Live site and server

Every push to `main` runs the tests, builds plain files with `scripts/build-pages.mjs`, and publishes them to GitHub Pages.

| | Live site | `npm start` |
| --- | --- | --- |
| Other players and chat | No | Yes |
| What you leave | Saved in your own browser | Saved in `data/` for everyone on the server |
| Everything else | Yes | Yes |

## How it fits together

| Path | What it does |
| --- | --- |
| `public/walk/main.js` | The walk: loading everything in order, then every frame |
| `public/walk/you.js`, `controls.js`, `panels.js` | Moving and the camera, keys and thumbs, and every card that opens over the walk |
| `public/walk/mods.js` | The list of features, and what each one can plug into. Start here to add your own |
| `public/walk/land.js`, `trees.js`, `grass.js`, `sky.js` | Ground, sea, mountains, trees, grass and sky |
| `public/walk/sunlight.js`, `sharpness.js`, `herd.js` | What keeps it fast: shadows, how many pixels to draw, and many copies of one shape |
| `public/walk/maths.js`, `mask.js` | Small sums, and asking whether a spot is on a lawn |
| `public/walk/campus.js`, `facade.js`, `roof.js` | Buildings, walls and windows, roofs, and what you bump into |
| `public/walk/street.js`, `fields.js` | Lamps and benches, and sports fields |
| `public/walk/landmarks*.js`, `art-card.js` | Outdoor art and other landmarks. `landmarks-data.js` lists each one with its maker, facts, source and what is estimated |
| `public/walk/people.js`, `limbs*.js` | Other players, bodies, walking and gestures |
| `public/walk/shove.js` | Pushing and falling over |
| `public/walk/emotes.js`, `share.js` | The emote wheel, and telling other players what you did |
| `public/walk/items*.js`, `marker*.js` | Things to pick up and throw, and drawing on walls and the ground |
| `public/walk/carry*.js`, `security.js` | The E: starting on it, carrying it, painting it. Guards on their rounds |
| `public/walk/quiet.js` | Where nobody can draw or put anything: near Indigenous works. Add every new work here too |
| `public/walk/rides*.js` | Bikes, scooters and longboards |
| `public/walk/bus.js`, `bus-logic.js` | The 99: how it drives, riding it and racing it |
| `public/walk/crowd*.js` | Students, the timetable and what they say |
| `public/walk/spots.js`, `toys.js` | Boards for r/UBC posts, and things you can play with. The list is `public/campuses/ubcv.spots.json` |
| `public/walk/dev.js` | Developer tools |
| `public/map.*`, `lib.js`, `upload.js`, `api.js` | The map, photo clean-up, and saving with or without a server |
| `server.mjs`, `live.mjs` | Pages, uploads and saved posts, and passing positions between players |
| `props.mjs` | What a group of players shares: what was picked up, drawings, and where the E is. Checks every change |
| `site.mjs` | What the server and the live-site builder must agree on |
| `public/campuses/<id>.map.json` | A lighter copy of the campus, just for the map |
| `test/helpers/` | Reads the campus files and starts a server for tests |
| `scripts/` | Turns open data into `public/campuses/`. See [README-scans.md](../scripts/README-scans.md) |
| `data/` | Uploads and the database. Not in git. Back this up |

To add a feature, make a file in `public/walk/` that exports `make(game)`, then add it to the list in `mods.js`.

To pin a Reddit post for everyone, add its address to `posts` for that place in `ubcv.spots.json`. The game shows it through Reddit’s own embed, so the author keeps the credit, and a deleted post disappears here too.

Run `npm test` before you push, and `npm run format` to tidy the code.

## What is real and what is guessed

**Real, from open data:** ground heights, building footprints and most roof shapes, paths, roads, doors, the 99’s route and stops, field positions, most tree positions, where landmarks stand.

**Guessed:** the bus’s look, its speed and how long it waits, most walls and windows, going by age and use. About 50 looks in `NAMED` in `facade.js` were matched by eye to photos. Also guessed: lamp and bench designs, shrubs, building signs, class start times, and how many students are about.

**Simplified:** outdoor art. Shapes and sizes follow the makers, museums and galleries linked on each card, but they are models, not copies. Works by Indigenous artists show who and what each figure is, in plain carved shapes, and leave out painted and engraved designs we could not follow closely. Nobody from these Nations has checked them yet. If one is wrong or should not be here, take it out.

**Missing or wrong:**

- You cannot go inside buildings yet. The one way through is the bus road under Exchange Residence. Its place is real, its width and height are estimates.
- 33 buildings, mostly newer than the scans, are flat-topped blocks.
- Honouring Ancestors and Cycle of Life show only a name, because we found no picture of them. Eleven of the twelve Native Hosts signs are missing, because we could not tell which Nation is on which.
- We found no photo of the True North Tower, so how it looks is a guess.
- Some building years are renovation dates.
- A few buildings, including the Gage towers, send no students out, because their doors cannot be reached on the mapped paths.
- Each player sees different students, and a bike you move only moves for you.
- The Okanagan campus has buildings only, on flat ground.
- HEIC photos open in Safari but not in most other browsers.

## Paused

Rewind: turn back the year and campus un-builds itself, back to 1911. It is built but hidden. Set `REWIND` to `true` in `public/lib.js` to see it.

## Add a campus

Add an entry to `campuses/sources.json`, then run `npm run build:campus -- <id>`. The builder expects UBC's field names (`BLDG_UID`, `NAME`, `OCCU_DATE`, `BLDG_HEIGHT` and so on), so another university needs a small field mapping first.

## Before you put the server online

The server only answers on this computer, on purpose. Posts go live immediately, so before strangers can reach it, it needs:

1. A review queue, so nothing shows until someone approves it
2. A report button and a takedown contact
3. Sign-in or rate limits against spam
4. A way to mute or remove people from chat
5. Location data removed from clips (photos are already cleaned in the browser)
6. Hosting with storage that is backed up

