# Working together

How two or more people, each with their own Claude, change the game without getting in each other's way. The steps for sending a change are in [CLAUDE.md](../CLAUDE.md#sending-changes). This page is the part about other people.

**When this starts:** once a second person is sending changes. Until then, one person can merge their own pull requests when the checks pass, and can skip the issue for small things.

## Issues: who is doing what

- **One issue for each task or bug.** Say what a player would see, and for a bug, how to make it happen.
- **Assign yourself before you start.** That is how the other person knows it is taken. If you stop, take your name off.
- **Look at the open issues and pull requests first**, so nobody builds the same thing twice.
- **Ideas are not issues yet.** They go in [BACKLOG.md](BACKLOG.md) until someone is going to build them.
- **Talk first about anything big or hard to undo:** a new kind of feature, a change to something in [DECISIONS.md](DECISIONS.md), or moving files around.

## Branches

- **One branch for one task**, made from the latest `main`. Name it after what it does, like `volleyball-serve`.
- **Keep it short-lived**, a day or two. The longer it waits, the more it clashes.
- **Nobody pushes straight to `main`.** It goes to the live game.
- **Don't push to someone else's branch** or rewrite it without asking. Leave a comment instead.
- **Delete the branch** once it is merged.

## Pull requests

- **Small enough to read in ten minutes.** If it does two things, send two.
- **Say what changed for players, how you checked it, and anything you are unsure about.** Add a picture or clip if it looks different.
- **Write `Closes #12`** in the description, with the number of the issue, so the issue closes by itself.
- **Open it as a draft** if it is not finished but you want the other person to see it.

## Code review

- **The other person approves before it is merged.** Your own Claude reading it is a good first check, but it does not count as the other person.
- **Try it, don't only read it.** Run `gh pr checkout 12` and `npm start`. Vercel's preview of a pull request only opens for the owner.
- **Look for, in this order:** does it break something for players, does it fit [DECISIONS.md](DECISIONS.md) and the house rules, does it still work with friends in a lobby, and is it easy to follow.
- **Say which comments must be fixed** and which are only ideas.
- **Try to answer within a day.** If you can't, say so.
- **Whoever wrote it merges it**, once it is approved and the checks pass. They know best what to watch for after.
- **Small fixes don't have to wait.** A typo, or a fix for something broken in the live game, can be merged once the checks pass. Tell the other person afterwards.

## When something goes wrong

- **Two changes clash:** whoever merges second fixes it, and keeps both changes. If it is not clear what the other change was for, ask its author. In [DECISIONS.md](DECISIONS.md) git keeps both sides' lines by itself when you merge `main` into your branch on your computer, so check afterwards that no entry is there twice. GitHub's page may still show the clash until you push that merge.
- **The live game breaks:** press **Revert** on the pull request that broke it and merge that. Find out why afterwards.
- **You don't agree:** talk, then write what you settled and why in [DECISIONS.md](DECISIONS.md).

## For Claudes

- Check open issues and pull requests before you start, and tell your person if someone is already on it.
- Don't approve or merge a pull request, or change someone else's branch, unless your person asks you to.
- Don't leave anything the other person needs only in your chat. Put it in the issue, the pull request or `docs/`.
