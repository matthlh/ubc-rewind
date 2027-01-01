# UBC Rewind

A 3D copy of UBC's Vancouver campus that people walk around together in a browser. Plain JavaScript and three.js, with no framework and no build step while you work. Live at https://ubc-rewind.vercel.app

More than one person works on this, each with their own Claude. Claudes don't share chats or memory, so this repo is the only thing they all know.

## Read first

- [docs/DECISIONS.md](docs/DECISIONS.md): what is settled and what is still open. Read it before suggesting or building a feature.
- [docs/ASK-FIRST.md](docs/ASK-FIRST.md): what a Claude decides alone, and what waits for its person.
- [docs/BUILDING.md](docs/BUILDING.md): what each file does, and what on campus is real or guessed.
- [docs/BACKLOG.md](docs/BACKLOG.md): ideas, sorted by how sure we are.
- [docs/HOSTING.md](docs/HOSTING.md): where the site and the game server live.
- [docs/WORKING-TOGETHER.md](docs/WORKING-TOGETHER.md): issues, branches, pull requests and code review, for when more than one person is sending changes.
- The top of `public/walk/mods.js`: everything a feature can plug into.

## Commands

Needs Node 24 or newer.

| Command               | What it does                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------ |
| `npm install`         | Once, after cloning                                                                                    |
| `npm start`           | Runs the game with its server at http://localhost:4173                                                 |
| `PORT=4181 npm start` | Runs this folder's copy on a spare port. A worktree needs it: the app's previews serve the main folder |
| `npm test`            | All the tests                                                                                          |
| `npm run format`      | Tidies the code. GitHub checks it on the pull request                                                  |

## House rules

- Don't invent jokes, quotes or facts. Signs and boards use real r/UBC posts.
- Indigenous works get no jokes, and every fact needs a source. When you add one, add it to `public/walk/art/quiet.js` too.
- Keep the screen quiet. Extras go in the `Esc` menu or the phone.
- Rewind works in a private lobby, where the host sets the year, and for a player by themselves. The public lobby stays in the current year.
- Say what is real and what is guessed in `docs/BUILDING.md`.
- The README is a demo for people who have never seen the game: keep it short. How to play goes in `docs/MANUAL.md`, technical notes in the rest of `docs/`.

## Code

- A new feature is its own file, in the folder of `public/walk/` it belongs to, that exports `make(game)`, added to the list in `mods.js`.
- If you add a message between players, or a field to one, add it to `public/walk/online/fair.js` too. Otherwise friends in a lobby hosted by a player never get it.
- Rules that can be tested without drawing anything go in their own `-logic.js` file, with tests in `test/`.
- Change `docs/MANUAL.md` when players would notice, and `docs/BUILDING.md` when files or facts change.

## Sending changes

**A push to `main` on GitHub goes to the live game.** Vercel runs the tests first, and publishes nothing if one fails.

1. Get the latest `main` from GitHub before you start, and again before you send.
2. Work on a branch for one task, and keep it small.
3. Run `npm test`, and tidy the files you changed. GitHub runs them on the pull request too.
4. Open a pull request. Say what changed for players and link the issue if there is one.

`public/walk/mods.js`, `public/walk/main.js` and `public/index.html` change most often, so that is where two people's work clashes. Keep edits there small, and never drop someone else's change to fix a conflict.

Commit messages are one plain sentence about what changed. No AI credit lines in commits or pull requests.

## Keeping this up to date

When someone makes a decision about the game in a chat, offer to write it in `docs/DECISIONS.md` with the date and the reason. If it stays in the chat, the other person's Claude will never know.

This repo is public. Never put private plans, personal details, passwords or keys in it.
