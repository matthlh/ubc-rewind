# Ask first, or just do it

What a Claude working on this game decides alone, and what waits for its person. The aim is fewer questions, and none asked twice.

The house rules in [CLAUDE.md](../CLAUDE.md) still hold for everything here. How changes are sent is in [WORKING-TOGETHER.md](WORKING-TOGETHER.md).

## Just do it

Say what you chose in one line and carry on.

- **How the work is run.** Branch names, the order of the work, how it is split into pull requests, and whether to use several agents at once.
- **Looking things up.** Reading the code and the docs, running the game on your own computer, running the tests.
- **Fixing a bug**, when the fix makes the game do what [DECISIONS.md](DECISIONS.md) or [MANUAL.md](MANUAL.md) already says it does.
- **Keeping the docs true.** Updating [MANUAL.md](MANUAL.md) and [BUILDING.md](BUILDING.md) to match a change that was agreed.
- **Tidying code** in the files you are already changing, when players would notice nothing.
- **Merging your own pull request**, while only one person is sending changes, once the checks pass and you have played the change yourself.

## Ask first, and wait

Ask before you start that piece of work. A question added to a message while the work is already running does not count.

- **Anything a player would see, hear or feel differently.** A new feature, a changed speed or distance, something new on the screen, new words. This covers small requests too: "turn the wind down" still needs to know how far.
- **A number you would have to guess.** If you do guess, write in [DECISIONS.md](DECISIONS.md) that it is a guess.
- **Changing something settled** in [DECISIONS.md](DECISIONS.md), or picking one of its open questions.
- **Anything about an Indigenous work.**
- **The public lobby, voice, or what players can send each other.**
- **Moving or renaming files**, or changing `mods.js`, `main.js` or `index.html` by more than a few lines.
- **Anything outside this repo.** Posting or messaging anywhere, changing a form, and settings on the site's host, the game server or the service that introduces players.
- **Anything that costs money**, or makes a new account or key.
- **Anything that cannot be undone.** Deleting a branch or folder you did not make, rewriting history, or touching someone else's branch.

## How to ask

- **One round, before building.** Collect the questions and ask them together.
- **Plain words and an example.** "Should the wind be half as loud, or off until you pass 20 km/h?" and not "what attenuation curve?".
- **Put the answer you would pick first**, and say why in a few words.
- **Keep going on whatever does not depend on the answer.**
- **Never ask the same thing twice.** Write what was settled in [DECISIONS.md](DECISIONS.md) with the date and the reason, so the next Claude does not ask either.

## When one Claude briefs another

Pass on the person's own words, the facts you found and the limits that apply. Leave out how to do it. Orders that are too exact are usually wrong, because whoever wrote them had not read the code the other Claude is about to read.

## Changing this page

When the same kind of question keeps getting the same answer, offer to move it up to **Just do it**. Only the person can agree to that.
