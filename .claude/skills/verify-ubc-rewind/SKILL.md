---
name: verify-ubc-rewind
description: Run the real UBC Rewind game in a browser and prove a change works the way a player would see it. Use after changing anything players can see or do, before saying it works.
---

# Verify UBC Rewind

Passing tests don't prove that a player can see or do something. Run the game, do what a player would, and keep the proof.

## Launch

From the root of the checkout you changed, start your own copy in the background, on a free port and with throwaway data in your scratch folder:

```bash
PORT=4187 DATA_DIR=<scratch folder>/verify-data node server/index.mjs
```

Run `npm install` first if there is no `node_modules`. The app's preview button runs the **main folder**, so from a worktree it shows the wrong code. Never use the live site or the real `data/` folder.

## Doctor

Before driving, and whenever something looks off:

- `curl -s localhost:4187/api/health` answers `{"ok":true,...}`.
- `lsof -a -p $(lsof -ti tcp:4187 -sTCP:LISTEN) -d cwd -Fn` prints the folder you changed.

## Drive

Open `http://localhost:4187/`. It is ready when `#go` says **Start walking**, often after 10 seconds or more. Untick **Show me around first** and press it.

Use real keys and clicks for the thing you are checking. `window.__walk` is for getting there and for reading what happened, not for doing the thing itself:

| To                          | Do                                                                             | It worked when                             |
| --------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------ |
| Walk                        | Hold `W` with `keydown`, a wait, then `keyup`. A single press barely moves you | `__walk.me.pos` changed                    |
| Get to a building           | `__walk.arrive(__walk.buildings.find(b => /Irving K/.test(b.name)).id)`        | `#place` names it                          |
| Use what is in front of you | Read `#prompt`, then press `E`                                                 | What the prompt promised happened          |
| Open the phone              | `I`, and again to put it away                                                  | `#phone` is `open`, then not               |
| Open the menu               | `Esc`, and again to close it                                                   | `#menu` is `open`, then not                |
| Be two players              | Open the address in a second tab and start there too                           | `#about` says **1 other here now** in both |

Every key is in `docs/MANUAL.md`. Cheats for reaching things quickly are there too, under Cheats.

For a change between players, check both tabs: the one who did it and the one who should see it. Rooms hosted by a player go through `public/walk/online/fair.js`, which this does not test, so check that by its own tests.

## Evidence

- A screenshot before and after, with the place name or the thing you changed in view.
- The value that shows it happened, such as a position or an open dialog.
- The browser's console, with no new errors. A feature that breaks while loading only logs `A feature did not load`, and the rest of the game carries on.

Save it in your scratch folder, not the repo. Say what you did not check, such as phones or sound.

## Gotchas

- A hidden browser tab may stop animating. If nothing moves, bring it to the front before calling it a bug.
- Frame rate in an automated browser is low and means nothing. Don't report it as a speed problem.
- The game clock follows Vancouver, so crowds, buses and light differ by time of day and by term.

## Clean up

Stop the server you started, by its own process, and close your tabs. Keep the evidence.
