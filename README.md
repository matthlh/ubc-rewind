# UBC Rewind

**Walk around the real UBC campus with your friends, in a browser.** Free, nothing to install.

### [Play now](https://matthlh.github.io/ubc-rewind/)

![Riding a bike down Main Mall as students walk past](docs/main-mall.jpg)

UBC Rewind is a 3D copy of UBC’s Vancouver campus at its real size. You are a student loose on it. Get around, get in the way, and pin up what happened. It works on computers, phones and tablets.

## Try this first

1. **Climb down from the E** and pick up a ball. Throw it at someone.
2. **Grab a bike** and race down Main Mall.
3. **Take the 99** to the bus loop.
4. **Walk to Wreck Beach**, down the real trails.
5. **Bring a friend.** Press `Esc`, then **Friends** and **Host a lobby**, and send them the link.

`W` `A` `S` `D` walks, the mouse looks, `E` uses things, and `Esc` has the rest. [How to play](docs/MANUAL.md) has every key.

![The Engineers' Cairn on Main Mall](docs/engineers-e.jpg)

## What’s in it

| Feature | What you get |
| --- | --- |
| **The whole campus** | More than 900 buildings, Wesbrook Village, UBC Farm, Wreck Beach and the streets next to campus |
| **A campus that keeps time** | Students and cars follow the real time in Vancouver. Paths fill up when classes let out |
| **Ways around** | Walk, ride a bike, scooter or longboard, or take the 99 |
| **A phone** | A map you can search, photos people left, and games |
| **Things to mess with** | Balls to throw, markers to draw with, people to push over, and the engineers’ E to carry off |
| **Hats, costumes and achievements** | 10 hats, 7 outfits and more than 30 achievements |
| **Art and landmarks** | More than 40 have a card that says what they are and where the facts come from |
| **Campus stories** | Boards with real r/UBC posts, and photos, clips and notes you leave yourself |
| **Friends** | Lobbies, chat, and voice you only hear up close. [How to play together](docs/MANUAL.md#play-with-friends) |

![University Boulevard from above, with the mountains behind](docs/university-boulevard.jpg)

## Is it real?

Buildings, ground, paths and trees come from open maps and laser scans. Walls and windows are mostly educated guesses. [What is real and what is guessed](docs/BUILDING.md#what-is-real-and-what-is-guessed) has the details. It is unofficial.

## Not in the game yet

- You can only go inside one building so far, and only its ground floor.
- It is always daytime, and the weather never changes.

## Run it yourself

You need [Node 24](https://nodejs.org) or newer. Run this, then open http://localhost:4173:

```bash
npm install
npm start
```

It is plain JavaScript and [three.js](https://threejs.org), with no build step.

## Help build it

Anyone can. Start with these:

- [How it’s built](docs/BUILDING.md), with a map of every file
- [What’s coming next](docs/BACKLOG.md)
- [What is settled, and why](docs/DECISIONS.md)
- [Putting it online](docs/HOSTING.md)

## Licence

The code is under the [MIT License](LICENSE): use it, change it and share it, as long as you keep the notice. The map data, textures and sky are not ours to license. They keep the terms listed under Credits.

## Credits

Map data from [UBC Campus + Community Planning](https://github.com/UBCGeodata/ubc-geospatial-opendata), public domain (PDDL). 3D with three.js, trees grown with EZ-Tree. Textures and sky from [Poly Haven](https://polyhaven.com), CC0.

Lamps, benches, stairs, hedges, crosswalks, paving, walking paths, sports fields, skybridges, the 99's route, roads east of Wesbrook Mall, Wreck Beach's trails, traffic lanes, car parks and some buildings © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL. `ubcv.street.json`, `ubcv.paths.json`, `ubcv.bus.json`, `ubcv.roads.json`, `ubcv.beach.json`, `ubcv.cars.json` and `ubcv.extras.json` are made from that data and stay under the same licence.

Ground and mountain heights contain information licensed under the Open Government Licence - Canada (Natural Resources Canada). Roof shapes and extra trees adapted from Nan Wang, [Historically changed 3D UBC buildings and landscapes](https://doi.org/10.5683/SP3/QBKO8S), Borealis, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Roof colours, and which trees are still standing, contain modified Copernicus Sentinel data (2024 to 2026).

Sizes and dates of outdoor art come from the [Belkin Art Gallery](https://belkin.ubc.ca/collections/) and [UBC Campus + Community Planning](https://planning.ubc.ca/news/6-pieces-public-art-21st-century). The history of the engineers' E comes from [UBC Magazine](https://magazine.alumni.ubc.ca/node/1460).
