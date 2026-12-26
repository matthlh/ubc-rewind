# UBC Rewind

A UBC you can walk around in, at real scale, with real hills and real buildings. Ride a bike down Main Mall, get caught in the class-change crowd, push a friend over, and leave a photo on the wall where it happened.

**[Walk around now](https://matthlh.github.io/ubc-rewind/)** in your browser. Nothing to install. The live version is single player for now.

![Riding a bike down Main Mall as students walk past](docs/main-mall.jpg)

| ![The Engineers' Cairn on Main Mall](docs/engineers-e.jpg) | ![University Boulevard from the air](docs/university-boulevard.jpg) |
| --- | --- |
| The engineers' E, on Main Mall | University Boulevard |

Idea by Bill. Unofficial, not affiliated with UBC.

## Run it yourself

You need Node 24 or newer.

```bash
npm install
npm start
```

Then open http://localhost:4173. `npm test` runs the checks.

## What you can do

- **Explore.** Laser-scanned ground, 488 buildings, 49,868 trees, sports fields, skybridges, fountains, outdoor art, the sea cliffs, and the North Shore mountains across the water.
- **Ride.** Bikes, shared scooters and longboards stand at the real bike racks. Hit something hard and you fall off.
- **Push people over.** They tumble, get up and complain. Other players can push you too, unless you switch that off in the top corner.
- **Meet students.** They walk between real doors on real paths. The timetable runs on Vancouver time, so the paths flood after class at 2:50 and clear about 15 minutes later. Weekends, exams and holidays are quieter.
- **Find 85 funny spots.** Signs, reviews and small scenes at real places, 11 of them things you can play with. The jokes are original, not quotes from real people.
- **Leave something.** Pin a photo or a note to the exact spot you are looking at.
- **Walk together.** When you run the server, everyone on it shares one campus and can chat.

## Controls

| Key | Does |
| --- | --- |
| `W A S D`, mouse | Walk and look. `Shift` runs, `Space` jumps |
| `E` | Use what is in front of you: ride, read, play, look closer |
| `G` / `X` | Push / flop |
| `1` `2` `3` `4` | Wave, dance, cheer, sit |
| `Q` | Bike bell. While riding, `S` brakes and `E` gets off |
| `N` | Skip to the next class change. Again to come back to now |
| `L` | Funny spots you have found, and the nearest one you have not |
| `F` / `T` | Leave a photo or note / talk to people nearby |
| `V` / `M` | Third person / map |

On a phone, your left thumb walks, your right thumb looks, and the rest are buttons.

## Developer tools

Press `` ` `` to open the panel, or add `?dev` to the address. You can fly (`B`, with `C` to go down), go up to 30 times faster, jump higher, slow time, be impossible to knock over, clone yourself (`K`), fill the place with strangers, knock everyone over, jump to any building or coordinates, skip to a class change, and time a frame.

Start with settings already on: `?dev&fly&speed=5&clones=20`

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
| `public/walk/main.js` | The walk: loading, light, controls, every frame |
| `public/walk/mods.js` | The list of features, and what each one can plug into. Start here to add your own |
| `public/walk/land.js`, `trees.js` | Ground, sea, mountains, trees and grass |
| `public/walk/campus.js`, `facade.js`, `roof.js` | Buildings, walls and windows, roofs, and what you bump into |
| `public/walk/street.js`, `fields.js`, `landmarks.js` | Lamps and benches, sports fields, outdoor art and other landmarks |
| `public/walk/people.js`, `limbs*.js` | Other players, bodies, walking and gestures |
| `public/walk/shove.js` | Pushing and falling over |
| `public/walk/rides*.js` | Bikes, scooters and longboards |
| `public/walk/crowd*.js` | Students, the timetable and what they say |
| `public/walk/spots.js`, `gags.js` | Funny spots, and the ones you can play with. The words are in `public/campuses/ubcv.spots.json` |
| `public/walk/dev.js` | Developer tools |
| `public/map.*`, `lib.js`, `upload.js`, `api.js` | The map, photo clean-up, and saving with or without a server |
| `server.mjs` | Pages, uploads, saved posts, and passing positions between players |
| `scripts/` | Turns open data into `public/campuses/`. See [README-scans.md](scripts/README-scans.md) |
| `data/` | Uploads and the database. Not in git. Back this up |

To add a feature, make a file in `public/walk/` that exports `make(game)`, then add it to the list in `mods.js`.

To add a real quote to a spot, use `quote`, `by` and `url` in `ubcv.spots.json`, and link to where it was said.

## What is real and what is guessed

**Real, from open data:** ground heights, building footprints and most roof shapes, paths, doors, field positions, most tree positions, where landmarks stand.

**Guessed:** most walls and windows, going by age and use. About 50 looks in `NAMED` in `facade.js` were matched by eye to photos. Also guessed: lamp and bench designs, shrubs, building signs, class start times, and how many students are about.

**Simplified:** outdoor art is a plain stand-in, not a copy. Indigenous poles and posts are plain cedar with the right name and place, because their carving is not ours to imitate. Those places have no jokes.

**Missing or wrong:**

- You cannot go inside buildings yet.
- 33 buildings, mostly newer than the scans, are flat-topped blocks.
- Some outdoor art is not there, because we could not find its size or shape.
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

## Credits

Map data from [UBC Campus + Community Planning](https://github.com/UBCGeodata/ubc-geospatial-opendata), public domain (PDDL). Map drawn with MapLibre GL JS. 3D with three.js, trees grown with EZ-Tree. Textures and sky from [Poly Haven](https://polyhaven.com), CC0.

Lamps, benches, stairs, hedges, crosswalks, paving, walking paths, sports fields, skybridges and some buildings © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL. `ubcv.street.json`, `ubcv.paths.json` and `ubcv.extras.json` are made from that data and stay under the same licence.

Ground and mountain heights contain information licensed under the Open Government Licence - Canada (Natural Resources Canada). Roof shapes and extra trees adapted from Nan Wang, [Historically changed 3D UBC buildings and landscapes](https://doi.org/10.5683/SP3/QBKO8S), Borealis, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Roof colours, and which trees are still standing, contain modified Copernicus Sentinel data (2024 to 2026).

Sizes and dates of outdoor art come from the [Belkin Art Gallery](https://belkin.ubc.ca/collections/) and [UBC Campus + Community Planning](https://planning.ubc.ca/news/6-pieces-public-art-21st-century). The history of the engineers' E comes from [UBC Magazine](https://magazine.alumni.ubc.ca/node/1460).
