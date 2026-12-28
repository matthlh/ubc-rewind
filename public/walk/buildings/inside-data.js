// The buildings you can walk into, one table each. inside-logic.js turns a table into floors and walls, inside-build.js
// draws it, and inside.js does the seats, the camera and the glass. To fix a room, change it here and nowhere else.
//
// Everything is in metres in the building's own square plan. x runs along it and z across it, both from the corner `at`,
// and y is up from the ground floor. `east` is the way x runs. For the Abdul Ladha centre, x goes from the back to East Mall
// and z from the north side to the south side, so the plan reads like a map.
//
// What is real and what is guessed is in docs/BUILDING.md. Rooms 103, 104 and 105, what is in them, the glass, the cedar,
// the concrete tower and the sign by the door are real. Which corner each room is in, and every size, is a guess from photos.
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
    // Where you can walk. high is the ceiling, tiles is a white tiled ceiling, and lights are [x, z, wide, long].
    rooms: {
      study: {
        parts: [
          [9.1, 20.16, 0.2, 11.76],
          [6.86, 9.1, 0.2, 8.4],
          [19.05, 20.16, 11.76, 11.95],
        ],
        high: 3.3,
        lights: [
          [9.9, 5.4, 0.6, 0.6],
          [13.5, 5.6, 0.6, 0.6],
          [17.1, 5.4, 0.6, 0.6],
          [11.6, 3.2, 0.6, 0.6],
          [15.4, 3.2, 0.6, 0.6],
          [8.2, 2.2, 0.6, 0.6],
          [19.1, 2.2, 0.6, 0.6],
          [10.4, 10.4, 0.3, 1.2],
          [12.9, 10.4, 0.3, 1.2],
          [15.4, 10.4, 0.3, 1.2],
          [18.9, 10.4, 0.3, 1.2],
        ],
      },
      104: {
        parts: [[20.4, 26.04, 7.1, 11.95]],
        high: 2.75,
        tiles: true,
        lights: [
          [22, 9.6, 0.6, 0.6],
          [24.4, 9.6, 0.6, 0.6],
        ],
      },
      103: {
        parts: [[20.4, 26.04, 0.2, 3.5]],
        high: 2.75,
        tiles: true,
        lights: [
          [22, 1.85, 0.6, 0.6],
          [24.4, 1.85, 0.6, 0.6],
        ],
      },
      105: {
        parts: [[5.7, 8.86, 8.64, 13.1]],
        high: 2.75,
        tiles: true,
        lights: [[7.3, 10.9, 0.6, 1.2]],
      },
      lobby: {
        parts: [[20.4, 26.04, 3.74, 6.86]],
        high: 2.75,
        tiles: true,
        lights: [
          [22, 5.3, 0.6, 0.6],
          [24.4, 5.3, 0.6, 0.6],
        ],
      },
      porch: { parts: [[16.2, 18.81, 12, 13.06]], high: 2.45, tiles: true, lights: [[17.4, 12.53, 0.6, 0.3]] },
    },
    // Walls, as [x from, x to, z from, z to, colour]. Gaps in them come from the doors below. 'glass' ones are drawn in `glass`.
    walls: [
      [25.86, 26.1, -0.1, 12, 'glass'], // East Mall
      [19.05, 26.1, 11.76, 12, 'glass'], // the south side of 104
      [6.86, 26.1, -0.1, 0.2, 'green'],
      [20.16, 20.4, 0.2, 11.95, 'white'],
      [20.4, 26.04, 3.5, 3.74, 'white'],
      [20.4, 26.04, 6.86, 7.1, 'white'],
      [13.4, 19.05, 11.76, 12, 'white'],
      [18.81, 19.05, 12, 13.3, 'white'],
      [16.2, 18.81, 13.06, 13.3, 'white'],
      [8.86, 9.1, 8.4, 13.4, 'white'],
      [5.43, 8.86, 8.4, 8.64, 'white'],
      [5.43, 8.86, 13.1, 13.4, 'white'],
      [5.43, 5.7, 12.2, 13.4, 'white'],
      // Closed off: the back of the building, the tower with the lift, and a cupboard beside the door.
      [0, 6.86, -0.1, 8.4, 'white'],
      [0, 5.7, 8.4, 12.2, 'white'],
      [9.1, 13.4, 11.76, 14.35, 'grey'],
      [13.4, 16.2, 12, 13.8, 'white'],
      // The stairs up. They are roped off.
      [11.9, 18.1, 0.2, 1.9, 'stairs'],
      [18.18, 18.42, 0.2, 1.9, 'rope'],
      // Laminated timber posts, and a board between two of them.
      [17.72, 18.08, 8.8, 9.1, 'post'],
      [13.72, 14.08, 8.8, 9.1, 'post'],
      [9.72, 10.08, 8.8, 9.1, 'post'],
      [25.46, 25.86, 11.36, 11.76, 'post'],
      [14.7, 17.1, 8.83, 9.07, 'boards'],
    ],
    // The gaps in the walls: [x from, x to, z from, z to]. `hinge` is where the door hangs and `leaf` where its far edge is when
    // it stands open, as it does. `out` is the way out of the building, with a ramp to the ground outside. label is the number beside it, at `plate`: x, z and
    // which way it faces.
    doors: [
      {
        gap: [18.81, 19.05, 12, 13.06],
        hinge: [19.05, 13.1],
        leaf: [20.05, 13.22],
        out: 'x',
        main: true,
      },
      { gap: [25.86, 26.1, 4, 5.33], hinge: [26.1, 5.38], leaf: [27.36, 5.5], out: 'x' },
      { gap: [16.7, 18.2, 11.76, 12] },
      { gap: [20.16, 20.4, 5.5, 6.65], hinge: [20.4, 6.7], leaf: [21.5, 6.8] },
      {
        gap: [20.16, 20.4, 7.4, 8.5],
        hinge: [20.4, 7.3],
        leaf: [21.45, 7.16],
        label: '104',
        plate: [20.16, 8.78, 'w'],
      },
      { gap: [21.1, 22.2, 3.5, 3.74], hinge: [21, 3.5], leaf: [20.46, 2.5], label: '103', plate: [22.48, 3.74, 's'] },
      { gap: [8.86, 9.1, 9, 10.1], hinge: [8.86, 8.9], leaf: [7.8, 8.7], label: '105', plate: [9.1, 10.38, 'e'] },
    ],
    // Doors that stay shut: [x, z, which way they face, wide, kind].
    shut: [
      [6.86, 7.2, 'e', 1, 'door'],
      [6.86, 1.7, 'e', 1, 'door'],
      [11.6, 11.76, 'n', 1.2, 'lift'],
    ],
    // [what, x, z, which way it faces in degrees, extra]. 0 faces north, 90 west, 180 south and 270 east.
    furniture: [
      // 104: a long table with 8 chairs, a screen, a whiteboard and somewhere to plug in.
      ['long table', 23.2, 9.75, 0, 3.2],
      ['chair', 22.1, 8.82, 180],
      ['chair', 23.2, 8.84, 184],
      ['chair', 24.3, 8.82, 178],
      ['chair', 22.1, 10.68, 0],
      ['chair', 23.2, 10.7, 356],
      ['chair', 24.3, 10.68, 3],
      ['chair', 21.12, 9.75, 272],
      ['chair', 25.25, 9.7, 88],
      ['screen', 20.4, 9.9, 270],
      ['whiteboard', 23.6, 7.1, 180, 2.4],
      ['sockets', 22.0, 7.1, 180],
      // 103 has the same.
      ['long table', 23.4, 1.85, 0, 2.8],
      ['chair', 22.5, 0.98, 180],
      ['chair', 23.4, 0.96, 176],
      ['chair', 24.3, 0.98, 183],
      ['chair', 22.5, 2.72, 0],
      ['chair', 23.4, 2.74, 4],
      ['chair', 24.3, 2.72, 357],
      ['chair', 21.55, 1.6, 275],
      ['chair', 25.25, 1.85, 90],
      ['screen', 20.4, 1.3, 270],
      ['whiteboard', 23.9, 3.5, 0, 2],
      // 105: 5 chairs and a whiteboard.
      ['round table', 7.2, 11.2, 0],
      ['chair', 7.2, 10.25, 180],
      ['chair', 8.1, 10.95, 100],
      ['chair', 7.75, 12, 30],
      ['chair', 6.65, 12, 330],
      ['chair', 6.3, 10.95, 262],
      ['whiteboard', 5.7, 10.9, 270, 1.8],
      // The study space
      ['round table', 17.1, 5.4, 0],
      ['stacker', 17.1, 4.5, 180],
      ['stacker', 18, 5.4, 90],
      ['stacker', 17.1, 6.3, 0],
      ['stacker', 16.2, 5.4, 270],
      ['round table', 13.5, 5.6, 0],
      ['stacker', 12.86, 4.96, 225],
      ['stacker', 14.14, 4.96, 135],
      ['stacker', 14.14, 6.24, 45],
      ['stacker', 12.86, 6.24, 315],
      ['round table', 9.9, 5.4, 0],
      ['stacker', 9.9, 4.5, 176],
      ['stacker', 10.8, 5.4, 90],
      ['stacker', 9.9, 6.3, 5],
      ['stacker', 9, 5.4, 270],
      ['desk', 14.05, 11.44, 0],
      ['desk', 15.05, 11.44, 0],
      ['desk', 16.05, 11.44, 0],
      ['stacker', 14.05, 10.85, 180],
      ['stacker', 15.05, 10.83, 184],
      ['stacker', 16.05, 10.85, 177],
      ['desk', 7.18, 3, 90],
      ['desk', 7.18, 4, 90],
      ['desk', 7.18, 5, 90],
      ['stacker', 7.78, 3, 90],
      ['stacker', 7.8, 4, 94],
      ['stacker', 7.78, 5, 88],
      ['counter', 9.7, 0.5, 0, 3.8],
      ['stacker', 8.4, 1.15, 0],
      ['stacker', 9.27, 1.15, 3],
      ['stacker', 10.13, 1.15, 357],
      ['stacker', 11, 1.15, 0],
      ['armchair', 19.6, 1, 90],
      ['armchair', 19.6, 2.3, 90],
      ['printer', 19.8, 10.3, 90],
      ['bins', 19.85, 11.35, 90],
      ['exit', 20.16, 6.07, 90],
      ['exit', 17.45, 11.76, 0],
    ],
    // White tiles hung under the open ceiling: [x, z, wide, long].
    rafts: [
      [9.9, 5.4, 3, 3],
      [13.5, 5.6, 3, 3],
      [17.1, 5.4, 3, 3],
    ],
    // The timber beams under the ceiling: [x from, x to, z from, z to].
    beams: [
      [17.76, 18.04, 1.9, 11.76],
      [13.76, 14.04, 1.9, 11.76],
      [9.76, 10.04, 1.9, 11.76],
    ],
    stairs: { from: 18.1, to: 12.1, side: [0.2, 1.9], rise: 3.6 },
    // Two storeys of glass: across and up are where the bars go. Leaves room for a door below `head`, between door[0] and door[1].
    glass: [
      { face: 'e', at: 26.1, from: 0, to: 12, across: 9, high: 10.5, door: [4, 5.33], head: 2.33 },
      { face: 's', at: 12, from: 19.05, to: 26.1, across: 5, high: 10.5 },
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
      ['pane', 'n', -0.12, 3, 7.5, 4.2, 6.6],
      ['pane', 'w', -0.02, 3, 9, 5, 7.6],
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
    // Upstairs, seen through the glass and up the stairs. Nobody can go there yet.
    upstairs: [
      ['slab', 0.1, 25.86, 1.9, 11.86, 3.3, 3.6],
      ['slab', 0.1, 11.9, 0.1, 1.9, 3.3, 3.6],
      ['slab', 17, 25.86, 0.1, 1.9, 3.3, 3.6],
      ['white', 26, 26.04, 0.1, 11.95, 2.75, 3.3],
      ['white', 20.2, 26, 11.91, 11.95, 2.75, 3.3],
      ['white', 6.9, 7, 0.1, 11.9, 3.6, 10.4],
      ['white', 0.1, 26, 0, 0.1, 3.6, 10.4],
      ['white', 7, 19, 11.9, 12, 3.6, 10.4],
      ['slab', 7, 14, 0.1, 11.9, 6.9, 7.1],
      ...[17.9, 21.9, 25.6].flatMap(x =>
        [0.5, 4, 8, 11.5].map(z => ['timber', x - 0.12, x + 0.12, z - 0.15, z + 0.15, 3.6, 10.5]),
      ),
      ['blue', 22.6, 24.6, 9.6, 10.5, 3.6, 4],
      ['blue', 22.6, 24.6, 10.3, 10.5, 4, 4.4],
      ['blue', 22.6, 24.6, 6, 6.9, 3.6, 4],
      ['blue', 22.6, 24.6, 6, 6.2, 4, 4.4],
      ['blue', 19.6, 20.5, 1.4, 3.4, 3.6, 4],
      ['timber', 23.1, 24.1, 8, 8.6, 3.6, 3.98],
    ],
    // The plate by the door says the address, as the real one does: [text, x, z, faces, y, wide]
    signs: [['2055 EAST MALL', 19.07, 12.62, 'e', 2.72, 1.05]],
    lamp: [19.25, 12.62, 3.2],
    // The building's name hangs over the glass on East Mall: the middle of it, and how much room there is.
    name: { x: 26.1, z: 9, from: 5.5, to: 12 },
  },
}
