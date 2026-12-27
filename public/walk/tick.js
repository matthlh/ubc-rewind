// A clock for whoever hosts a lobby. A page nobody is looking at has its own clocks slowed to one tick a second, which would
// make everyone in the lobby jump about. A worker's clock keeps going.
setInterval(() => postMessage(0), 100)
