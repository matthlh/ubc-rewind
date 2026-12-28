# Decisions

What we have settled, and why, so nobody has to ask twice. Newest first in each part. To change one, talk about it first, then edit it here in the same pull request.

Ideas that are not decisions yet are in [BACKLOG.md](BACKLOG.md).

## Still open

- **How a photo becomes a better building.** Nobody has tried it yet, so we don't know how long one takes. Try one building before promising players anything.
- **Where shared photos and their review live.** On the live site, a photo left in the game stays in that player's browser, and the photo form is the only way one reaches us. A record that everyone sees needs somewhere shared to keep photos, and someone to look at each one before it counts.
- **What happens to past years in 3D.** The photo record below only sorts photos by year. Whether the campus itself should ever change by year is not decided.

## What the game is

- **A photo record of campus for each year** (2026-12-28). For each year, Photos counts which well-known buildings have a photo taken that year, so people can come back later and see how campus changed. A photo counts for the year it was taken, not the year it was added. This is how looking back returns for now: it only sorts photos, the 3D campus stays as it is, and Rewind below stays paused.
- **Photo quests ask for the missing views of a few well-known buildings** (2026-12-28). A short list of public buildings, each with a few views we want. A building counts as photographed for a year once it has one photo of its outside from that year. No homes, and nowhere you would need permission to go. Indigenous works and places are left off the list until we know what is right to photograph there.
- **Photos and the model are counted apart** (2026-12-28). A photo arriving doesn't make a wall right. Each building says how its model was made, and that only changes once someone has rebuilt it from photos.
- **The main goal is that players' photos make the campus more real** (2026-12-27). People send photos of real places, and we use them to make those buildings look right. Most walls and windows are guesses today, and the first playtesters said the buildings look bad. It also gives people something to add and a reason to come back. Playing around with friends is still what makes it fun, so this adds to the social place below and doesn't replace it.
- **A social place first, with games on top** (2026-12-26). Judge a feature by whether it gives people a reason to show up together and come back.
- **Keep it quiet** (2026-12-26). There is already a lot to take in, and new players get lost when everything shows at once. Extras go in the `Esc` menu or the phone, not on the screen. No side features nobody asked for.
- **Suggestions and bugs share one button, always on screen** (2026-12-27). It is the one exception to keeping it quiet: a button at the top, a key and the `Esc` menu, so nobody has to look for it. It is called **Suggestions**, not Report a bug, because we want ideas as much as bugs, and one form already takes both.
- **You can change your look while campus loads** (2026-12-27). Loading takes a while, so there is something to do meanwhile. It is only **New look** and **Back**. Hats and outfits stay in the wardrobe, because you find those by playing.
- **No weapons, violence or references to killers** (2026-12-27). Pushing stays for now because it is funny, but will probably be toned down later.
- **Smaller buildings only need the right shape and colour** (2026-12-27). Save the detail for the ones people know.
- **Rewind is paused** (2026-12-26). Turning back the years is built but switched off with `REWIND` in `public/lib.js`, because the idea is not fully worked out. Keep the code and the name. Don't extend it or lead with it.
- **Vancouver campus only, for now** (2026-12-26). No Okanagan.
- **A campus you walk around together, built by its community** (2026-12-25). This came ahead of a queue for reviewing posts. That queue matters again before a big public launch.

## Volleyball

- **A block depends on timing** (2026-12-27). Well timed, it goes straight down. Badly timed, it bounces up, and off the side of the hands it can fly out. So it is worth hitting off the block, as in a real game.
- **On the beach one blocks and one stays back** (2026-12-27). The game used to send its players up late. Now whoever blocks is at the net before the set, and if you are at the net, your partner leaves it to you.
- **You pick who to set with a key, never by where you look** (2026-12-27). Looking somewhere used to choose the hitter, which made it impossible to set behind you. The keys are left, middle, right and pipe, and a second press of the same one changes the set. There is no C ball.
- **Beginner and Advanced** (2026-12-27). Beginner is what everyone starts with: one height of set, easy timing, and the game picks who you set. Advanced has the calls and asks for better timing. Each player chooses for themselves, so friends can mix.
- **You pick your position, and nobody rotates** (2026-12-27). Rotating was too much to follow. Each side always plays a 5-1 with the setter in the back row, so there are three hitters at the net and the pipe behind them. You pick on a small picture of the court, and a ring on the ground shows where to stand.
- **A click is an easy serve, and holding tosses the ball up to hit** (2026-12-27). This replaces the power meter. The easy one always goes in, so a beginner can start a rally. The jump serve wins more points and can miss. If you toss it up and do not hit it, you get another go, which is kinder than the real rule of one toss.

## How it is written

- **No made-up jokes or fake quotes** (2026-12-26), on signs, on boards or from students. Real r/UBC posts are funnier, and people wrote them to be read. They show in Reddit's own embed, so the author keeps the credit.
- **Indigenous works are accurate and respectful** (2026-12-26). No jokes on or about them, and every fact has a source. Nobody can draw or put things down near them. If we are not sure about something, leave it out and say so.
- **The README is a demo** (2026-12-27). It is the first thing other people see, so it is short and shows why to press Play. The full manual moved to [MANUAL.md](MANUAL.md). Technical notes go in [BUILDING.md](BUILDING.md).

## Where it runs

- **Only on Vercel, not on GitHub Pages too** (2026-12-27). One address is easier to share, and progress is saved for each address. The name stays UBC Rewind.
- **The site on Vercel, the game server on Amazon** (2026-12-27). Vercel stops connections after a few minutes and forgets what is in memory, so lobbies can't live there. If the server doesn't answer, players host lobbies themselves, as before. Steps are in [HOSTING.md](HOSTING.md).
- **On the public server, voice only in private lobbies** (2026-12-27). Without a relay, people in a voice chat can find each other's network address, which is not fair to ask of strangers.
- **Voice in public lobbies comes later, as a feature of its own** (2026-12-27). It stays private for now. It needs a relay first, so that strangers never see each other's address. See [Voice](HOSTING.md#voice).

## How the code is laid out

- **One folder for each subject in `public/walk/`** (2026-12-27), so a person or a Claude finds what they need without reading everything. A branch from before the move can run `node scripts/move-files.mjs` after merging `main`, to put its new files in place.
