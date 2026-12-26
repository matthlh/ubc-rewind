# UBC Rewind

A UBC you can walk around in, with other people, that fills up with what the community leaves there. Photos and stories hang on the actual walls, right where they happened.

**[Walk around now](https://matthlh.github.io/ubc-rewind/)** (just you, no other players yet)

Idea by Bill. Unofficial, not affiliated with UBC.

## Run it

```bash
npm install
npm start
```

Then open http://localhost:4173. Needs Node 24 or newer. `npm test` runs the checks.

## What works now

**Walking**
- The whole Vancouver campus at real scale and elevation: laser-scanned hills, sea cliffs and roof shapes, 432 buildings, 44,524 trees, the real paths, lawns and doors, and the real North Shore mountains across the water
- The real lamps, benches, bike racks, bus stops, stairs, hedges, fences, crosswalks and paving stones, where OpenStreetMap has them
- `W A S D` to walk, `Shift` to run, `Space` to jump, `V` for third person. On a phone, left thumb walks and right thumb looks
- `M` opens the map. "Walk here" on any building drops you at its door

**Community**
- `F` leaves a photo or note exactly where you are looking. `E` looks closer at one
- Everyone online shares the same campus. `T` to talk
- "Invite here" copies a link that opens on the spot where you are standing
- Traces: walks people took earlier replay as faint figures. No name is saved with them

**Map** (`/map.html`)
- Photo map, then and now, clips from inside, and pins for places that are gone

## How it fits together

| Path | What it does |
| --- | --- |
| `public/walk/main.js` | The walk: light, controls, year, forms, every frame |
| `public/walk/land.js` | Ground heights, what covers the ground, the sea and the mountains |
| `public/walk/campus.js` | Buildings, doors, and what you bump into |
| `public/walk/facade.js` | Wall materials and windows. `NAMED` sets how a specific building looks |
| `public/walk/street.js` | Lamps, benches, stairs, hedges, shrubs, road paint and building signs |
| `public/walk/sunlight.js` | One shadow picture of the whole campus, for everything too far for sharp shadows |
| `public/walk/trees.js`, `people.js`, `posters.js` | Trees and grass, other people and traces, what people left |
| `public/map.*`, `lib.js`, `upload.js` | The map, its geometry, and photo clean-up shared by both |
| `server.mjs` | Serves the pages, checks uploads, stores memories, and passes positions between people |
| `campuses/sources.json` | One entry per campus: where its map data lives, and date corrections |
| `scripts/build-campus.mjs` | Turns that data into `public/campuses/*.json` (map) and `*.world.json` (walk) |
| `scripts/build-street.mjs` | Turns OpenStreetMap into `public/campuses/ubcv.street.json` |
| `scripts/*scan*` | Turn laser scans into ground, roofs and trees. See [README-scans.md](scripts/README-scans.md) |
| `data/` | Uploaded files and the SQLite database. Not in git. Back this up |

## Add a campus

Add an entry to `campuses/sources.json`, then run `npm run build:campus -- <id>`. The builder expects UBC's field names (`BLDG_UID`, `NAME`, `OCCU_DATE`, `BLDG_HEIGHT` and so on), so another university needs a small field mapping first.

## Before you share it

The server only answers on this computer, on purpose. Posts go live immediately, so before anyone else can reach it, it needs:

1. A review queue, so nothing shows until someone approves it
2. A report button and a takedown contact
3. Sign-in or rate limits against spam
4. A way to mute or remove people from chat
5. Location data removed from clips (photos are already cleaned in the browser)
6. Hosting with storage that is backed up

## Known limits

- Ground, roof shapes, footprints, doors and paths are real. Most tree positions are too, but the forest around campus is partly filled in. About 50 looks in `NAMED` are matched by eye to photos, some covering a whole residence. Every other building's walls and windows are guesses from its age and use. Fix one by adding it to `NAMED` in `facade.js`.
- 33 buildings, mostly newer than the scans, are still flat-topped blocks.
- Lamps and benches are only where someone has mapped them, so some areas look bare. Their design, the shrubs inside each bed and the building signs are guesses.
- Overhangs, canopies and ramps are missing, because a scan from above cannot see them. You cannot go inside yet.
- Building years are UBC's recorded dates, and some are renovation dates. Four are corrected in `campuses/sources.json` (Museum of Anthropology, Henry Angus, Koerner Library, Koerner University Centre). Others are probably wrong too.
- Okanagan has buildings only, so walking there is flat and bare. UBC does not publish its paths, trees or lawns in the same place, and heights there are estimated from floor counts.
- HEIC photos open in Safari but not in most other browsers.

## Paused

- Rewind: turn back the year and campus un-builds itself, back to 1911. It is built but hidden while the idea gets worked out. Set `REWIND` to `true` in `public/lib.js` to bring it back.

## Next ideas

**Get people adding**
- Photo quests: "Nobody has shown the inside of Buchanan Tower"
- Faculty or residence leaderboards for places filled
- QR stickers on buildings that open that building's page
- Class reunions: a link that opens campus in your grad year

**Make it feel real**
- Stand here: overlay an old photo on your phone camera to line up the same shot
- Voice memories, played as you walk past
- Room-by-room indoor tours stitched from clips
- 3D scans of rooms from a phone video

**Make it matter**
- Import photos from UBC Library's archives, where the licence allows
- "This date is wrong" button, so alumni fix the timeline
- First-year mode: the tour a friend would give you, not the brochure
- Time capsules that unlock at graduation

## Credits

Map data from [UBC Campus + Community Planning](https://github.com/UBCGeodata/ubc-geospatial-opendata), public domain (PDDL). Map drawn with MapLibre GL JS. 3D with three.js, trees grown with EZ-Tree. Textures and sky from [Poly Haven](https://polyhaven.com), CC0.

Lamps, benches, stairs, hedges, crosswalks and paving © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL. `ubcv.street.json` is made from that data and stays under the same licence.

Ground and mountain heights contain information licensed under the Open Government Licence - Canada (Natural Resources Canada). Roof shapes and extra trees adapted from Nan Wang, [Historically changed 3D UBC buildings and landscapes](https://doi.org/10.5683/SP3/QBKO8S), Borealis, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
