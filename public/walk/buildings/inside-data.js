// The buildings you can walk into, one table each. inside-logic.js turns a table into floors and walls, inside-build.js
// draws it, and inside.js does the seats, the camera and the glass. To fix a room, change it here and nowhere else.
//
// Everything is in metres in the building's own square plan. x runs along it and z across it, both from the corner `at`,
// and y is up from the ground floor. `east` is the way x runs. For the Abdul Ladha centre, x goes from the back to East Mall
// and z from the north side to the south side, so the plan reads like a map.
//
// Heights are from the ground floor too. A room with a `base` is upstairs, on a floor at that height.
//
// What is real and what is guessed is in docs/BUILDING.md. The lounge, the counter, the mezzanine and the stairs follow two
// photos taken inside. Rooms 103, 104 and 105 and what is in them are real, but no photo shows where they are. Every size is
// a guess from photos.
const UP = 3.6, // the floor of the mezzanine
  ROOF = 7.3, // the timber ceiling
  UNDER = 3.3, // how high walls go that stand under the mezzanine
  DOMES = [2.6, 6.4, 10.4, 14.4, 18.4, 22.4],
  across = x => [2.2, 4.7, 7.9, 10.4].map(z => [x, z])
export const INSIDES = {
  // Abdul Ladha Science Student Centre, 2055 East Mall
  VBL10163: {
    at: [68.63, -64.03],
    east: [0.8816, -0.472],
    floor: 86.22,
    // The outline of the ground floor, as rectangles: [x from, x to, z from, z to].
    outline: [
      [0, 26.1, -0.1, 12],
      [0, 5.43, 12, 12.2],
      [13.4, 19.05, 12, 13.3],
      [13.4, 16.1, 13.3, 13.8],
      [9.1, 13.4, 12, 14.35],
      [5.43, 9.1, 12, 13.4],
    ],
    // Where you can walk. high is the ceiling, tiles is a white tiled ceiling, lights are [x, z, wide, long], and domes are
    // round lamps that hang from the timber: [x, z].
    rooms: {
      lounge: {
        parts: [
          [9.6, 26.04, 0.2, 11.76],
          [19.05, 26.04, 11.76, 11.95],
        ],
        high: ROOF,
        lights: [],
        domes: DOMES.slice(2).flatMap(across),
      },
      stairs: { parts: [[4.2, 9.6, 0.2, 1.9]], high: ROOF, lights: [], bare: true },
      // Behind the counter, and the way to the back beside it.
      counter: {
        parts: [
          [0.2, 9.6, 2.1, 3.6],
          [7, 9.6, 5, 11.76],
          [7, 8.86, 11.76, 13.1],
        ],
        high: 3,
        tiles: true,
        lights: [
          [1.6, 2.85, 0.6, 0.6],
          [4.6, 2.85, 0.6, 0.6],
          [7.9, 2.85, 0.6, 0.6],
          [8, 6.4, 0.6, 0.6],
          [8, 9.2, 0.6, 0.6],
          [8, 11.8, 0.6, 0.6],
        ],
      },
      mezzanine: {
        base: UP,
        parts: [
          [0.2, 9.5, 1.9, 11.76],
          [0.2, 4.2, 0.2, 1.9],
          [0.2, 5.7, 11.76, 12],
          [5.7, 8.86, 11.76, 13.1],
        ],
        high: ROOF,
        lights: [],
        domes: DOMES.slice(0, 2).flatMap(across),
      },
      103: {
        parts: [[0.2, 3.4, 3.85, 9]],
        high: 2.75,
        tiles: true,
        lights: [
          [1.8, 5.3, 0.6, 0.6],
          [1.8, 7.7, 0.6, 0.6],
        ],
      },
      104: {
        parts: [[3.6, 6.8, 3.85, 9]],
        high: 2.75,
        tiles: true,
        lights: [
          [5.2, 5.3, 0.6, 0.6],
          [5.2, 7.7, 0.6, 0.6],
        ],
      },
      105: { parts: [[2.6, 6.8, 9.2, 11.9]], high: 2.75, tiles: true, lights: [[4.6, 10.5, 1.2, 0.6]] },
      porch: { parts: [[16.2, 18.81, 12, 13.06]], high: 2.9, tiles: true, lights: [[17.2, 12.53, 0.6, 0.3]] },
    },
    // Walls, as [x from, x to, z from, z to, look, y from, y to]. With no heights they go all the way up. Gaps in them come
    // from the doors below. 'glass' ones are drawn in `glass`, and a 'rail' stops you however high you jump.
    walls: [
      [25.86, 26.1, -0.1, 12, 'glass'], // East Mall
      [19.05, 26.1, 11.76, 12, 'glass'], // and round the corner
      [0, 26.1, -0.1, 0.2, 'white'],
      [0, 0.2, 0.2, 12.2, 'white'],
      [0.2, 5.7, 12, 12.2, 'white'],
      [5.43, 5.7, 12.2, 13.4, 'white'],
      [5.7, 8.86, 13.1, 13.4, 'white'],
      [8.86, 9.1, 11.76, 13.4, 'white'],
      // The concrete tower, and the lift in it.
      [9.1, 9.6, 11.76, 14.35, 'white'],
      [9.6, 15, 11.3, 12, 'concrete'],
      [9.6, 13.4, 12, 14.35, 'white'],
      // The way in on the south side.
      [15, 19.05, 11.76, 12, 'white'],
      [18, 19.05, 11.56, 11.76, 'panel', 0, 2.8],
      [13.4, 16.2, 12, 13.8, 'white'],
      [18.81, 19.05, 12, 13.3, 'white'],
      [16.2, 18.81, 13.06, 13.3, 'white'],
      // Under the mezzanine: closed off by the stairs, the way to the back, the rooms, and the wall behind the counter.
      [0.2, 4.2, 0.2, 2.1, 'white', 0, UNDER],
      [4.2, 6.6, 1.9, 2.1, 'white', 0, UNDER],
      [6.6, 9.6, 1.95, 2.05, 'cage', 0, UNDER],
      [0.2, 7, 3.6, 3.85, 'white', 0, UNDER],
      [3.4, 3.6, 3.85, 9, 'white', 0, UNDER],
      [0.2, 6.8, 9, 9.2, 'white', 0, UNDER],
      [6.8, 7, 3.85, 12, 'white', 0, UNDER],
      [0.2, 2.6, 9.2, 12, 'white', 0, UNDER],
      [2.6, 6.8, 11.9, 12, 'white', 0, UNDER],
      [5.7, 7, 12, 13.1, 'white', 0, UNDER],
      [7, 9.6, 3.6, 5, 'white', 0, UNDER],
      [7, 9.68, 5, 5.5, 'panel', 0, 2.42],
      // The glass railing upstairs, and the one down the side of the stairs.
      [9.5, 9.6, 1.9, 11.76, 'rail', UP, UP + 1.1],
      [4.2, 9.5, 1.92, 2, 'rail', UP, UP + 1.1],
      [9.6, 10.2, 1.92, 2, 'rail', 0, 1.05],
      // Laminated timber posts.
      ...[5.9, 9.9, 13.9, 17.9, 21.9].map(x => [x - 0.15, x + 0.15, 0.2, 0.48, 'post']),
      [1.75, 2.05, 0.2, 0.48, 'post', UP, ROOF],
      [25.5, 25.85, 0.2, 0.5, 'post'],
      [25.5, 25.85, 3.55, 3.85, 'post'],
      [25.5, 25.85, 7.95, 8.25, 'post'],
      [25.5, 25.85, 11.4, 11.75, 'post'],
      [22.1, 22.45, 11.45, 11.75, 'post'],
      [19.06, 19.4, 11.42, 11.75, 'post'],
      [8.55, 8.85, 11.45, 11.75, 'post'],
      [7, 7.25, 11.8, 12.05, 'post', 0, UNDER],
      [5.75, 6.05, 11.45, 11.75, 'post', UP, ROOF],
      [2, 2.3, 11.68, 11.98, 'post', UP, ROOF],
    ],
    // The gaps in the walls: [x from, x to, z from, z to], and `head` is how high one is if it is not a door's height. `hinge`
    // is where the door hangs and `leaf` where its far edge is when it stands open, as it does. `out` is the way out of the
    // building, with a ramp to the ground outside. label is the number beside it, at `plate`: x, z and which way it faces.
    doors: [
      {
        gap: [18.81, 19.05, 12, 13.06],
        hinge: [19.05, 13.1],
        leaf: [20.05, 13.22],
        out: 'x',
        main: true,
      },
      { gap: [25.86, 26.1, 4, 5.33], hinge: [26.1, 5.38], leaf: [27.36, 5.5], out: 'x' },
      { gap: [16.2, 18, 11.76, 12], head: 2.8 },
      {
        gap: [5.4, 6.5, 3.6, 3.85],
        hinge: [6.6, 3.85],
        leaf: [6.72, 4.85],
        label: '104',
        plate: [5.12, 3.6, 'n'],
      },
      { gap: [2, 3.1, 3.6, 3.85], hinge: [3.2, 3.85], leaf: [3.32, 4.85], label: '103', plate: [1.72, 3.6, 'n'] },
      { gap: [6.8, 7, 10.7, 11.65], hinge: [6.8, 10.6], leaf: [5.85, 10.48], label: '105', plate: [7, 10.42, 'e'] },
    ],
    // Doors that stay shut: [x, z, which way they face, wide, kind].
    shut: [
      [0.2, 2.85, 'e', 1, 'door'],
      [14.1, 11.3, 'n', 1.2, 'lift'],
    ],
    // Windows in the solid walls, seen from inside: [which way the wall faces, where it is, from, to, y from, y to, how many
    // panes across, how thick the wall is].
    windows: [
      ['s', 0.2, 7.6, 8.5, 5.1, 6.7, 1, 0.3],
      ['s', 0.2, 3.5, 4.4, 5.1, 6.7, 1, 0.3],
      ['s', 0.2, 0.6, 1.5, 5.1, 6.7, 1, 0.3],
      ['s', 0.2, 12.2, 13.1, 1, 2.4, 1, 0.3],
      ['e', 0.2, 2.5, 8.5, 4.7, 6.2, 5, 0.2],
      ['n', 13.1, 5.9, 8.7, 4.4, 7.1, 2, 0.3],
      ['n', 12, 0.5, 5.3, 4.4, 7.1, 3, 0.2],
      ['n', 13.1, 7.3, 8.7, 1.1, 2.5, 1, 0.3],
      ['n', 11.76, 15.1, 19, 4.5, 7.2, 2, 0.24],
    ],
    // [what, x, z, which way it faces in degrees, extra, the floor it stands on]. 0 faces north, 90 west, 180 south, 270 east.
    furniture: [
      // 104: a long table with 8 chairs, a screen, a whiteboard and somewhere to plug in.
      ...[5.2, 1.8].flatMap(x => [
        ['long table', x, 6.5, 90, 2.8],
        ['chair', x - 0.93, 5.6, 270],
        ['chair', x - 0.91, 6.5, 274],
        ['chair', x - 0.93, 7.4, 268],
        ['chair', x + 0.93, 5.6, 90],
        ['chair', x + 0.95, 6.5, 86],
        ['chair', x + 0.93, 7.4, 93],
        ['chair', x, 4.65, 182],
        ['chair', x - 0.05, 8.35, 358],
        ['screen', x, 9, 0],
        ['whiteboard', x - 1.6, 6.5, 270, 2.2],
      ]),
      ['sockets', 6.8, 6.8, 90],
      // 105: 5 chairs and a whiteboard.
      ['round table', 4.4, 10.5, 0],
      ['chair', 4.4, 9.62, 180],
      ['chair', 5.3, 10.25, 100],
      ['chair', 4.95, 11.3, 30],
      ['chair', 3.85, 11.3, 330],
      ['chair', 3.5, 10.25, 262],
      ['whiteboard', 2.6, 10.5, 270, 1.8],
      // The counter, with stools, and what stands behind it.
      ['bar', 9.2, 7.6, 270, 5.2],
      ['stool', 9.95, 6.1, 90],
      ['stool', 9.97, 7.2, 94],
      ['stool', 9.95, 8.5, 88],
      ['stool', 9.95, 9.6, 90],
      ['kitchen', 7.3, 7.6, 270, 5.2],
      ['bin', 9.95, 4.72, 270],
      ['exit', 9.6, 4.1, 270],
      // By the tall windows: sofas and armchairs round low tables.
      ['sofa', 25.05, 2.1, 90, 2.3],
      ['low table', 23.7, 2.1, 90, 1.5],
      ['armchair', 23.7, 0.75, 180],
      ['armchair', 22.3, 1.6, 270],
      ['armchair', 22.3, 2.6, 270],
      ['sofa', 23.2, 6.6, 0, 1.7],
      ['sofa', 21.1, 6.9, 0, 1.7],
      ['sofa', 18.9, 4.9, 270, 2.3],
      ['sofa', 20.7, 2.9, 180, 1.7],
      ['low table', 21.1, 4.9, 90, 1.5],
      ['round table', 24.7, 7.9, 0],
      ['plum chair', 24.7, 7.05, 184],
      ['navy chair', 24.75, 8.8, 3],
      ['armchair', 23.5, 8.75, 180],
      ['armchair', 22.4, 8.75, 180],
      ['armchair', 21.4, 8.75, 180],
      ['low table', 22.3, 10.1, 0, 1.9],
      ['armchair', 24.4, 10.9, 90],
      ['sofa', 22.6, 11.2, 0, 1.7],
      ['armchair', 20, 9.7, 270],
      ['armchair', 20, 10.7, 270],
      ['low screen', 25.1, 10.3, 90],
      ['striped bench', 18.5, 11.25, 0],
      // Between them and the mezzanine: tables to work at.
      ['wide table', 15.9, 3.5, 0],
      ['wide table', 15.6, 6.3, 0],
      ['plum chair', 16.2, 5.2, 200],
      ['navy chair', 16.7, 6.7, 70],
      ['navy chair', 17, 5.6, 110],
      ['plum chair', 14.9, 3, 300],
      ['low table', 18.6, 1.4, 90, 0.8],
      ['plum chair', 19.6, 0.8, 200],
      ['plum chair', 20.4, 0.85, 175],
      ['wide table', 12.3, 9.6, 0],
      ['navy chair', 13.35, 9.4, 95],
      ['navy chair', 12.9, 8.7, 150],
      ['navy chair', 12.1, 8.5, 186],
      ['navy chair', 11.3, 9.2, 285],
      ['navy chair', 12.2, 10.65, 5],
      ['sofa', 12.4, 0.95, 180, 1.7],
      ['sofa', 15.6, 0.9, 180, 2.3],
      ['bin', 17.1, 0.6, 180],
      ['bin', 13.55, 0.6, 180],
      ['wheeled bins', 15.6, 11.35, 0],
      ['bin', 15.05, 10.9, 0],
      // Upstairs.
      ['round table', 8.1, 10, 0, , UP],
      ['navy chair', 8.15, 10.95, 8, , UP],
      ['navy chair', 7.2, 9.9, 275, , UP],
      ['plum chair', 8.1, 9.1, 176, , UP],
      ['round table', 6.6, 4.4, 0, , UP],
      ['navy chair', 6.6, 5.35, 2, , UP],
      ['navy chair', 7.5, 4.3, 95, , UP],
      ['plum chair', 5.65, 4.4, 268, , UP],
      ['round table', 4, 8, 0, , UP],
      ['navy chair', 4.9, 8, 90, , UP],
      ['navy chair', 4, 7.1, 183, , UP],
      ['plum chair', 3.1, 8.1, 272, , UP],
      ['black armchair', 8.85, 6.9, 90, , UP],
      ['black armchair', 8.85, 6, 90, , UP],
      ['black armchair', 0.8, 1, 270, , UP],
    ],
    // Boxes that are only for looking at: [colour, x from, x to, z from, z to, y from, y to].
    trim: [
      // The edge of the mezzanine, with a rail on top of its glass.
      ['white', 9.42, 9.62, 1.9, 5, 2.95, UP],
      ['white', 9.42, 9.62, 5, 11.3, 3.3, UP],
      ['white', 9.42, 9.62, 10.5, 11.3, 2.95, 3.3],
      ['steel', 9.52, 9.58, 1.9, 11.3, UP + 1.06, UP + 1.1],
      // The end of the wall beside the stairs, where the glass starts.
      ['white', 6.58, 6.61, 1.9, 2.1, 0, 3],
      // Brown wood round three screens over the counter, and down the side of it.
      ['panel', 8.9, 9.68, 5, 10.5, 2.42, 3.38],
      ...[6.35, 7.95, 9.55].flatMap(z => [
        ['black', 9.68, 9.7, z - 0.66, z + 0.66, 2.5, 3.29],
        ['screen', 9.7, 9.705, z - 0.62, z + 0.62, 2.54, 3.25],
      ]),
      ...[6.2, 7.3, 8.4, 9.5].flatMap(z => [
        ['steel', 8.3, 8.31, z - 0.005, z + 0.005, 2.2, 3],
        ['lamp', 8.28, 8.33, z - 0.025, z + 0.025, 2.02, 2.2, 0.8],
      ]),
      // The timber over the way in, and the white wall on it.
      ['timber', 15, 19.06, 11.5, 11.78, 2.8, 3.35],
      ['white', 15, 19.06, 11.55, 11.78, 3.35, 4.4],
      ['tiles', 18.08, 18.98, 11.545, 11.56, 1.25, 1.95],
      ['white', 13.4, 19.05, 12, 13.3, 3.3, 3.35],
      // A board with a green edge by the door.
      ['green', 16.5, 17.4, 13.03, 13.06, 1.15, 1.95],
      ['black', 16.56, 17.34, 13.02, 13.03, 1.21, 1.89],
      // Screens and speakers on the posts.
      ['black', 25.38, 25.44, 0.15, 1.35, 2.35, 3.05],
      ['screen', 25.375, 25.38, 0.19, 1.31, 2.39, 3.01],
      ['black', 25.38, 25.44, 10.5, 11.7, 2.35, 3.05],
      ['screen', 25.375, 25.38, 10.54, 11.66, 2.39, 3.01],
      ['black', 25.28, 25.5, 3.6, 3.8, 2.4, 2.95],
      ['black', 25.28, 25.5, 8, 8.2, 2.4, 2.95],
      // A long black case hung across the lounge.
      ['black', 23.8, 23.98, 2.6, 8.2, 6.2, 6.42],
    ],
    // The wall of blue tiles: [which way it faces, where, from, to, y from, y to].
    blue: ['e', 7.005, 5.5, 10.4, 0.9, 3],
    // The board with paper shapes on it: [x from, x to, y from, y to] on the north wall.
    pinboard: [15.1, 16.4, 1.5, 3.2],
    // The fire bell on the same wall: x, y and how wide it is from its middle.
    bell: [14.6, 3.6, 0.13],
    // The timber ceiling: x from, x to, z from, z to. It has a beam at each of these x, and one along each side.
    timber: [0.2, 26, 0.2, 11.76],
    beams: Array.from({ length: 19 }, (_, i) => 0.9 + i * 1.4),
    // The concrete tower is cast in bands, with a joint at each of these heights.
    bands: [0, 1.45, 2.85, 4.25, 5.65, ROOF],
    // The round duct under the timber: x from, x to, z, how high its middle is and how wide.
    duct: { from: 0.6, to: 21.5, z: 6.3, y: 6.45, r: 0.3 },
    // The stairs climb from `from` to `to`. The floor upstairs is open beside them as far as `edge`.
    stairs: { from: 10.2, to: 4.2, side: [0.2, 1.9], rise: UP, edge: 9.6 },
    // Two storeys of glass: across and up are where the bars go. Leaves room for a door below `head`, between door[0] and door[1].
    glass: [
      { face: 'e', at: 26.1, from: 0, to: 12, across: 3, high: 10.5, door: [4, 5.33], head: 2.33 },
      { face: 's', at: 12, from: 19.05, to: 26.1, across: 2, high: 10.5 },
    ],
    // Heights of the bars across the glass.
    bars: [0.05, 1.05, 2.33, 3.25, 3.65, 4.7, 5.75, 6.8, 7.85, 8.9, 9.7, 10.5],
    // The outside: flat pieces, as [made of, which way it faces, where, from, to, y from, y to].
    skin: [
      ['cedar', 's', 13.3, 16.1, 19.05, -1, 7.6],
      ['cedar', 'e', 19.05, 13.06, 13.3, -1, 2.4],
      ['cedar', 'e', 19.05, 12, 13.3, 2.4, 7.6],
      ['cedar', 's', 13.8, 13.4, 16.1, -1, 7.6],
      ['cedar', 'e', 16.1, 13.3, 13.8, -1, 7.6],
      ['cedar', 's', 13.4, 5.43, 9.1, -1, 7.6],
      ['cedar', 'w', 5.43, 12.2, 13.4, -1, 7.6],
      ['metal', 's', 12.2, 0, 5.43, -1, 10.5],
      ['metal', 's', 12, 5.43, 9.1, 7.6, 10.5],
      ['metal', 's', 12, 13.4, 19.05, 7.6, 10.5],
      ['metal', 'w', 0, -0.1, 12.2, -1, 10.5],
      ['metal', 'n', -0.1, 0, 26.1, -1, 10.5],
      ['pane', 'e', 19.07, 12.45, 12.85, 3.5, 7],
      ['pane', 's', 13.82, 14.4, 14.9, 3.5, 7],
      ['pane', 's', 13.42, 7, 7.5, 3.5, 7],
      ['pane', 's', 12.02, 13.6, 18.9, 9.4, 10.4],
      ['pane', 's', 12.02, 5.6, 9, 9.4, 10.4],
      ['pane', 's', 12.22, 0.3, 5.2, 9.4, 10.4],
      ['pane', 's', 12.22, 1.6, 3.6, 1.95, 4.2],
      ['pane', 'n', -0.12, 0.4, 25.7, 9.4, 10.4],
      ['pane', 'n', -0.12, 20.6, 25.4, 4.2, 6.6],
      // These match the windows you see from inside.
      ['pane', 'n', -0.12, 7.6, 8.5, 5.1, 6.7],
      ['pane', 'n', -0.12, 3.5, 4.4, 5.1, 6.7],
      ['pane', 'n', -0.12, 0.6, 1.5, 5.1, 6.7],
      ['pane', 'n', -0.12, 12.2, 13.1, 1, 2.4],
      ['pane', 's', 12.22, 0.5, 5.3, 4.4, 7.1],
      ['pane', 'w', -0.02, 2.5, 8.5, 4.7, 6.2],
      ['trim', 'e', 26.13, 0, 12, 3.25, 3.65],
      ['trim', 's', 12.03, 19.05, 26.1, 3.25, 3.65],
    ],
    // Whole blocks: [made of, x from, x to, z from, z to, y from, y to].
    blocks: [
      ['concrete', 9.1, 13.4, 12, 14.35, -1, 12.9],
      ['trim', 13.4, 19.15, 12, 13.4, 7.6, 7.72],
      ['trim', 13.4, 16.2, 13.4, 13.9, 7.6, 7.72],
      ['trim', 5.33, 9.1, 12, 13.5, 7.6, 7.72],
      ['roof', -1.3, 27.7, -1.5, 13.4, 10.95, 11.2],
      ['deck', -1.2, 27.6, -1.4, 13.3, 10.89, 10.95],
      ...[1.9, 5.9, 9.9, 13.9, 17.9, 21.9, 25.7].map(x => ['timber', x - 0.1, x + 0.1, -1.2, 13.1, 10.5, 10.89]),
      ...[0.5, 4, 8, 11.5].map(z => ['timber', 0, 27.4, z - 0.1, z + 0.1, 10.56, 10.89]),
      ['door', 18.98, 19.08, 11.98, 13.12, 2.33, 2.43],
      ['door', 26, 26.2, 3.94, 5.39, 2.3, 2.42],
    ],
    // The plate by the door says the address, as the real one does: [text, x, z, faces, y, wide]
    signs: [['2055 EAST MALL', 19.07, 12.62, 'e', 2.72, 1.05]],
    lamp: [19.25, 12.62, 3.2],
    // The building's name hangs over the glass on East Mall: the middle of it, and how much room there is.
    name: { x: 26.1, z: 9, from: 5.5, to: 12 },
  },
}
