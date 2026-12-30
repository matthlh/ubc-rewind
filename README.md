# UBC Rewind

**Explore a 3D version of UBC Vancouver with your friends.** Play free in your browser, with nothing to install.

### [▶ Play now](https://ubc-rewind.vercel.app)

[![Six moments playing at once: flying up Main Mall, a goose in a crowd, a goose on a car roof, costumes on bikes and scooters, a raccoon shooting hoops, and a dance party](docs/pictures/hero.webp)](https://ubc-rewind.vercel.app)

## Get in the way

<table>
<tr>
<td width="50%"><img src="docs/pictures/push.webp" width="100%" alt="A goose pushes over a student who is looking at their phone"><br>Push people over</td>
<td width="50%"><img src="docs/pictures/bowl.webp" width="100%" alt="A goose on a bike rides through a group of students"><br>Ride through the crowd</td>
</tr>
<tr>
<td width="50%"><img src="docs/pictures/carry.webp" width="100%" alt="Students carry the engineers' E across the grass with a goose dancing on top"><br>Carry off the E</td>
<td width="50%"><img src="docs/pictures/chase.webp" width="100%" alt="A security guard walks a raccoon away"><br>Get caught drawing on things</td>
</tr>
</table>

![A goose flexing on top of the E, geese on longboards, push-ups outside Koerner Library, someone flat on the ground, a goose on a car roof, and a dance on Wreck Beach](docs/pictures/moments.webp)

## Hang out

<table>
<tr>
<td width="50%"><img src="docs/pictures/five.webp" width="100%" alt="An engineer and a goose high five"><br>High five anyone</td>
<td width="50%"><img src="docs/pictures/volley.webp" width="100%" alt="A volleyball rally on Main Mall"><br>Play volleyball</td>
</tr>
<tr>
<td width="50%"><img src="docs/pictures/marker.webp" width="100%" alt="A hand draws a red smiley on the paving"><br>Draw on campus</td>
<td width="50%"><img src="docs/pictures/bus.webp" width="100%" alt="The 99 B-Line pulls past someone waiting"><br>Catch the 99</td>
</tr>
</table>

![Shooting hoops, petting a squirrel, sitting in a row on Main Mall, the campus map on your phone, volleyball, and a dance party](docs/pictures/things-to-do.webp)

## Be a goose

<table>
<tr>
<td width="50%"><img src="docs/pictures/outfits.webp" width="100%" alt="One dancer changing through hats and costumes"><br>Dress up</td>
<td width="50%"><img src="docs/pictures/convoy.webp" width="100%" alt="A raccoon on a scooter, a goose on a longboard and a graduate on a bike ride down Main Mall"><br>Ride out together</td>
</tr>
</table>

## See the whole campus

![Main Mall from above, the clock tower, Koerner Library, University Boulevard, the Nest and the Chan Centre](docs/pictures/places.webp)

Explore over 900 buildings at real size, built from open maps and laser scans. [What is real and what is guessed](docs/BUILDING.md#what-is-real-and-what-is-guessed). Unofficial.

## Bring a friend

Everyone who presses Play lands on the same campus. To bring someone to where you're standing, press `Esc`, then **Private server**, then **Copy invite link**. For friends only, press **Start a private server** first.

**[Play now](https://ubc-rewind.vercel.app)** · [How to play](docs/MANUAL.md) · [How it’s built](docs/BUILDING.md) · [What’s next](docs/BACKLOG.md) · [What’s settled](docs/DECISIONS.md) · [Hosting](docs/HOSTING.md)

<details>
<summary>Not in the game yet</summary>

- You can only go inside one building so far, and only its ground floor.

</details>

<details>
<summary>Run it yourself</summary>

You need [Node 24](https://nodejs.org) or newer. Run this, then open http://localhost:4173:

```bash
npm install
npm start
```

It is plain JavaScript and [three.js](https://threejs.org), with no build step.

</details>

<details>
<summary>Licence and credits</summary>

The code is under the [MIT License](LICENSE): use it, change it and share it, as long as you keep the notice. The map data, textures and sky are not ours to license. They keep the terms listed under Credits.

Map data from [UBC Campus + Community Planning](https://github.com/UBCGeodata/ubc-geospatial-opendata), public domain (PDDL). 3D with three.js, trees grown with EZ-Tree. Textures and sky from [Poly Haven](https://polyhaven.com), CC0. Wall granite at the Irving K. Barber Learning Centre is from a [Daderot photo on Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Irving_K._Barber_Learning_Centre_-_University_of_British_Columbia_Vancouver_-_DSC09305.jpg), public domain (CC0).

Lamps, benches, stairs, hedges, crosswalks, paving, walking paths, sports fields, skybridges, the 99's route, roads east of Wesbrook Mall, Wreck Beach's trails, traffic lanes, car parks and some buildings © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL. `ubcv.street.json`, `ubcv.paths.json`, `ubcv.bus.json`, `ubcv.roads.json`, `ubcv.beach.json`, `ubcv.cars.json` and `ubcv.extras.json` are made from that data and stay under the same licence.

Ground and mountain heights contain information licensed under the Open Government Licence - Canada (Natural Resources Canada). Roof shapes and extra trees adapted from Nan Wang, [Historically changed 3D UBC buildings and landscapes](https://doi.org/10.5683/SP3/QBKO8S), Borealis, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Roof colours, and which trees are still standing, contain modified Copernicus Sentinel data (2024 to 2026).

Sizes and dates of outdoor art come from the [Belkin Art Gallery](https://belkin.ubc.ca/collections/) and [UBC Campus + Community Planning](https://planning.ubc.ca/news/6-pieces-public-art-21st-century). The history of the engineers' E comes from [UBC Magazine](https://magazine.alumni.ubc.ca/node/1460).

</details>
