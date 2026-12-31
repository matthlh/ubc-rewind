// Features that plug into the walk. Each lives in its own file and default-exports make(game), which returns any of:
//   key(code)        a key went down. Return true if you used it.
//   move(dt, input)  input is { f, s, run, jump }, f and s from -1 to 1. Return true to take over movement this frame.
//   camera(dt)       runs after the normal camera is placed. Change game.camera here.
//   update(dt, now)  runs every frame.
//   offer()          { text, d, act } for the E key and the on-screen prompt, or null. d is metres away.
//   where()          { x, z, yaw } to be drawn as the 99 on the maps, or null. Only bus.js has it.
//   way()            the way you are taking the player along, as [x, z, x, z, ...], drawn on the maps, or null. See also waypoint
//   hear(id, m)      another player sent game.others.send({ t: 'do', k: 'name', n: [up to 6 numbers], to: playerId }). m has k, n and to.
//
//   fresh()          you are in a lobby, maybe a new one. Forget what other players did. What is different here comes next.
//
// game has: THREE scene camera renderer canvas uniforms id campus world street land walls buildings me body state keys others
//   posters phone calm store project unproject toast el $ busy glide(dt) nearestBuilding(at, yaw) mods landmarks herds
//   tell(k, [numbers], to) tells everyone in your lobby that you did something, or one of them. They get it in hear(id, m)
//   resume()               gives the mouse back to looking around, once nothing is open over the walk
//   arrive(spot)           puts you somewhere: a building's id, or '@lng,lat,turn' as wayTo() in map-places.js writes it
//   setYear(year)          which buildings, photos and notes are up. Only rewind.js calls it, so a lobby keeps one year. state.year
//                          is the year now, state.latest today's
//   rewind                 set by rewind.js: control() makes the year slider for the Private server app. In a public lobby it is a
//                          button to a private one instead
//   timeShown              set by timebar.js: true while the bar at the top is on screen
//   indoors(x, z)          set by inside.js: the building you, or a spot, are inside of, or null. lid(x, z, y) is the ceiling's height
//                          over something at height y, which says which floor it is on
//   button(text, act)      a touch button, only shown on phones
//   talk()                 opens the chat box, as Enter does
//   card(title, ...nodes)  opens a dialog. With { title, corner: false } for the title it has no Close in the corner
//   crowd                  a Set of everyone who can be bumped or pushed:
//                          { body, name, get pos(), shove(vx, vz, power) }   (vx, vz in m/s; power 0 to 1)
//   apps                   (game.apps ??= []).push({ id, name, open(el) }) puts an app on the phone. open fills el, and may return
//                          a function to run when it closes. Optional: icon, the d of an SVG path on a 24 by 24 grid, and
//                          wide: true to open full screen. openApp(id) raises the phone on one, closePhone() puts it away
//   modes                  (game.modes ??= []).push({ id, name, about, start() }) lists a game on the boards and in the Games app.
//                          With playing() and stop() too, the Esc menu can quit it. While you play, the mouse can't reach
//                          buttons on screen, so give every way out a key as well. G is for quitting
//   hotkeys                game.hotkeys?.push([group, key, what it does]) adds a line to Keybinds in the Esc menu, for the mouse or for
//                          what a key does on a ride. The keys in bindings.js are there already, and are left out if pushed
//   codeOf(e) keyName(code)   which of the game's keys a press means, and what to call one, since players can change them.
//                          keyCap(code) in bindings.js draws one that stays right. See bindings.js
//   openMenu(id)           opens the Esc menu, on a page if you name one: 'people' ('invite' is the same page), 'wardrobe',
//                          'settings', or 'keys' for the Keybinds tab in Settings. closeMenu() closes it
//   report()               set by menu.js: opens the suggestions box
//   freeMouse()            lets go of the mouse without that opening the Esc menu. Nothing else may let go of it. mouseLetGo() says
//                          whether the player did it, on purpose. See screen/mouse.js
//   closesOn(code)         right after card(): the key that opened it closes it too
//   invite()               copies a link to this exact spot and your lobby. Resolves to false if the browser won't copy
//   wheel                  set by emotes.js: open, and close()
//   settings               game.settings?.push({ name, on(), set(on) }) adds a switch to the Esc menu and the Settings app.
//                          Give it an id if another feature has to find it, or to put it on the Graphics tab: see menu-logic.js.
//                          With choices() too, a list of [value, name], it is a list to pick from instead
//   guide                  set by guide.js: on, start() for a new player's first day, ready (whether it can start now) and label.
//                          newcomer is true from Start until that day is over or skipped, for questions that can wait.
//                          card is the one in the corner that quests share, and welcome() the one before a new player walks.
//                          target is where its card sends you, as { x, z }, or null, and sample the photo to add on the last errand
//   quests                 set by quests.js: on, start() and stop() for one goal at a time, and left, how many are not done yet
//   memories               photos and notes: list(), leave(fields, file), mine(m), takeDown(m)
//   clock                  set by crowd.js, and the same for everyone in a server, by the server's own clock. t is minutes on a
//                          Vancouver clock, ahead how many of them it is set ahead of the real time, or 0. minutes is t since
//                          midnight, day the day of the week, wave the class change that is on now. mine is true if you may set
//                          the time. set(minutes) sets it, in minutes since midnight of the day it is on, with more than 1440 for
//                          a later day and null for now. False if you may not. next() is the next class change as set() takes it.
//                          jumped is a Set of functions called with the new t when the time jumps. control() makes the slider.
//                          real is the real time, as t is, whatever hour the host set: what the 99 and the squirrel run on
//   mainMenu()             set by main-menu.js: leaves the server and goes back to the start screen. A host is asked first
//   toStart()              only the screen part of that: puts you on the E behind the start screen, whatever server you are on
//   begin()                set by carry.js: Start calls it to put you on the grass in front of the E, unless a link led somewhere
//   cheat                  set by dev.js, and empty without ?dev: speed, jump and time multiply yours, god means nothing knocks you over
//   ragdoll                null until shove.js sets it: ragdoll(body, { vx, vy, vz }, onUp). Makes a makePerson body fall over,
//                          then stand up where it landed; onUp(x, z) runs when it is standing again. Always call as game.ragdoll?.()
//   graphics               graphics.level is the numbers in use now: see LEVELS in graphics-logic.js. It can change while you play
//   daylight               set by daylight.js, from the real sun over campus at the time on game.clock: elevation (radians above the
//                          horizon), azimuth (radians clockwise from north), phase ('night', 'dawn', 'day', 'sunset' or 'dusk'),
//                          night (true once twilight is over), light (0 dark to 1 full day), glow (0 to 1, how red the low sun is)
//                          and real (false while Always bright is on in Settings: then it is always day). bright is the opposite
//                          of real. Always read as game.daylight?.night, and never keep a copy: the same object is filled in again as the sun moves
//   traffic                set by cars.js: cars is a list of { x, z, yaw, v, body: 3 points along it }
//   weather                set by weather.js: the real weather over campus now. kind is 'clear', 'cloud', 'fog', 'rain' or 'snow'.
//                          cloud, rain, snow and fog go from 0 to 1. windKmh, tempC (null if unknown), at (when it was fetched,
//                          in ms) and live, false when it is not known or switched off: then it is a clear day
//   others.ears            functions that hear every message from the server: others.ears.push(m => ...)
//   lobby                  set by lobby.js when there is a server: id (yours), room, open, host, locked, year, hushed, mutes, blocks,
//                          name(id), go(room), start() for a new private one (false if there is no room), and changed, a Set of
//                          functions to call
//   queue                  set by queue.js when there is a server: text, what to say while it is full, or '' when you are not waiting
//   region(at)             set by edge.js: the name of where you, or at, are when no building is near, or ''
//   waypoint               set by waypoint.js: set({ x, z, name }) shows you the way there, clear() stops, at is where to, or null
//   voice                  set by voice.js: talking(id), live (your microphone is on), listening, speak() to turn it on or off
//   award(id)              set by achievements.js. Something was achieved: an id from achievements-data.js. Safe to call every time it
//                          happens, and with ids that don't exist. Always call as game.award?.()
//   count(id, n, thing)    set by achievements.js. Adds n to something that adds up, and awards whatever that finishes. With a thing
//                          (a name or id), each different one counts once. Always call as game.count?.()
//   walls.tops             flat tops you can jump up onto, that stay where they are: see tops.js
//   perches                things you can stand on: functions (x, z) giving the height of the top there, or nothing. me.on is
//                          how far what you stand on is off the ground, and me.up how far your feet are
//   lumps                  things a ball bounces off, set by carry.js: { x, z, low, high, base, top }, round, low and high radius
//   hands                  set by items.js: item is what you hold or null, drop() puts it down, home() sends it back
//   struck(vx, vz, power)  set by shove.js: something hit you
//   cairn                  set by carry.js: the engineers' E, with x, z and turn. up is true while it is being carried
//   hoops                  set by hoops.js: what a thrown basketball needs from the nearest hoop
//   volley                 set by volley.js: the game on the volleyball court
//   drew(x, z)             set by security.js: someone drew on something here, and a guard may come
//   squirrel people crowdStats pen takeShove   for looking at things in the browser's console: __walk.game. No feature uses them
//   achievements progress  set by achievements.js: its page for the menu, and how far along each one is
//   mouse                  how fast the mouse turns you, 1 for normal
//   view                   how you see yourself: now is 'first', 'behind' or 'front', set(name) picks one and next() is what V does.
//                          me.third is true for both 'behind' and 'front'. me.front is true only while the camera is in front of you
//   fromBehind             (game.fromBehind ??= []).push(() => true while you can't be seen from the front). Until it is false again
//                          you are seen from behind. gazeOf(me) in view-logic.js is the way the camera looks, me.yaw the way you face
//   emote(name)            set by limbs.js: strike a pose
//   pair(kind)             set by pairs.js: hold a hand out for a high five, a dap or rock paper scissors. False if you can't
//   ride                   set by rides.js. kind: 'bike', 'scooter', 'board' or null, whatever you are riding now.
//                          mount(kind, yaw) puts a fresh one under you, standing still. False if you are falling or flying.
//                          leave() gets off normally, with no fall. leave(true) sends it away too
//   season                 set by seasons.js: name is 'spring', 'summer', 'fall' or 'winter', and auto is true while it follows
//                          the game's date. Each player has their own. Always read as game.season?.name
//
// Bodies come from makePerson(look) in people.js. Feet at the origin, facing -z, 1.8 m tall.
//   body.userData.dress(wear)      puts on a costume from costumes.js, as 'hat+outfit'. '' for their own clothes
//   body.userData.walk(speed, dt)  every frame     body.userData.bones  joints     body.userData.pose(name)  one of POSES
// me.act is the pose other players see you in.
export const POSES = [
  ...['', 'bike', 'scooter', 'board', 'sit', 'wave', 'push', 'talk', 'phone', 'dance', 'cheer', 'down'],
  ...['clap', 'point', 'shrug', 'bow', 'flex', 'jacks', 'pushups', 'lie', 'throw', 'catch', 'lift', 'pair', 'crouch'],
  ...['bump', 'set', 'spike', 'block', 'serve'], // volleyball
  'pet',
]

// Which keys are taken, and by what, is KEYS in bindings.js. A new one goes there, and then it can be changed like the rest.
// Click is throw or draw, and Esc the menu.
// With ?dev in the address, the ` key opens the developer tools, which use B to fly and K to spawn a clone.
import achievements from './play/achievements.js'
import artCard from './art/art-card.js'
import board from './play/board.js'
import dev from './screen/dev.js'
import lost from './engine/lost.js'
import share from './online/share.js'
import limbs from './people/limbs.js'
import minimap from './screen/minimap.js'
import waypoint from './screen/waypoint.js'
import phone from './screen/phone.js'
import timetable from './screen/phone-timetable.js'
import emotes from './people/emotes.js'
import crouch from './people/crouch.js'
import jump from './people/jump.js'
import items from './play/items.js'
import hoops from './play/hoops.js'
import squirrel from './play/squirrel.js'
import nightAnimals from './play/night-animals.js'
import gulls from './play/gulls.js'
import flashlight from './play/flashlight.js'
import volley from './play/volley.js'
import marker from './play/marker.js'
import security from './play/security.js'
import carry from './play/carry.js'
import shove from './people/shove.js'
import rides from './travel/rides.js'
import spots from './play/spots.js'
import crowd from './crowd/crowd.js'
import plaza from './art/plaza.js'
import pairs from './people/pairs.js'
import timebar from './crowd/timebar.js'
import bus from './travel/bus.js'
import edge from './ground/edge.js'
import weather from './ground/weather.js'
import seasons from './ground/seasons.js'
import cars from './travel/cars.js'
import daylight from './ground/daylight.js'
import lobby from './online/lobby.js'
import queue from './online/queue.js'
import voice from './online/voice.js'
import faces from './people/faces.js'
import rewind from './online/rewind.js'
import sharedClock from './online/clock.js'
import peopleList from './online/people-list.js'
import chatButton from './screen/chat-button.js'
import turnKeys from './screen/turn-keys.js'
import wardrobe from './people/wardrobe.js'
import guide from './screen/guide.js'
import quests from './play/quests.js'
import edgeArrow from './screen/edge-arrow.js'
import startView from './screen/start-view.js'
import mainMenu from './screen/main-menu.js'
import menu from './screen/menu.js'
import inside from './buildings/inside.js'
import steps from './buildings/steps.js'
import doors from './buildings/doors.js'
import tape from './buildings/tape.js'
import usage from './engine/usage.js'
// achievements goes first, so the others can call award. lobby, voice, rewind and peopleList use the ones before.
// shove goes last: it bends the joints of people who are falling, after everyone else has moved theirs.
export const MODS = [
  share,
  dev,
  lost,
  achievements,
  crouch,
  jump,
  limbs,
  emotes,
  bus,
  rides,
  spots,
  artCard,
  plaza,
  crowd,
  pairs,
  timebar,
  edge,
  weather,
  seasons,
  cars,
  daylight,
  lobby,
  queue,
  voice,
  faces,
  rewind,
  sharedClock,
  peopleList,
  chatButton,
  turnKeys,
  wardrobe,
  items,
  hoops,
  volley,
  squirrel,
  nightAnimals,
  gulls,
  flashlight,
  marker,
  security,
  carry,
  board,
  phone,
  timetable,
  minimap,
  waypoint,
  guide,
  quests, // after guide, whose card it shares
  edgeArrow,
  inside,
  steps,
  doors,
  tape,
  startView,
  mainMenu,
  menu,
  usage, // after lobby, which it reads
  shove,
]
