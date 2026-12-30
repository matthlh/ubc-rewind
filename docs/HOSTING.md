# Putting UBC Rewind online

The site is plain files on Vercel, at https://ubc-rewind.vercel.app. The game server is a separate program, on [a small Amazon computer](#the-server-on-amazon) at `3.143.59.75.sslip.io`.

There are two ways to play together, and both are set up. The one that introduces players to each other is at `rewind-meet.ubc-rewind.workers.dev`. The game tries the server first, and falls back to players hosting when it doesn't answer.

| | Players host | A server |
| --- | --- | --- |
| Costs | Nothing | From $6 a month, or up to 6 months free on [Amazon](#the-server-on-amazon) |
| Lobbies | Private, 10 people, by link | Public ones too, 100 people |
| Open | While the host has the game open | Always |
| Reports and removals | No. The host can mute and kick | Yes |
| Photos and notes | Each person sees their own | Shared |
| Network addresses (IP) | The host and each friend could find each other's | Only with voice and no relay |

## Players host their own lobbies

Someone presses **Host a lobby** and sends friends the link. The lobby runs in that person's browser, and everyone connects straight to them. The game says that they could find each other's network address before anyone connects.

Two browsers cannot find each other by themselves, so a small service in `meet/` introduces them. It passes on one message each way, then hangs up. It never sees the game, and saves nothing.

To put it on Cloudflare's free plan:

1. Make a free [Cloudflare](https://dash.cloudflare.com/sign-up) account. It does not need a card.
2. In this folder, run this. It opens a page to sign in, and may ask you to pick a name for your addresses. At the end it prints an address such as `https://rewind-meet.yourname.workers.dev`.

   ```bash
   npx wrangler deploy -c meet/wrangler.jsonc
   ```

3. On Vercel, open the project's **Settings**, then **Environment Variables**. Set `MEET_URL` to that address, starting with `wss://` instead of `https://`.
4. Under **Deployments**, redeploy the latest. **Host a lobby** is on the live site when it finishes.

To turn it off again, delete `MEET_URL` and redeploy.

If the live site moves to another address, change `SITES` in `meet/wrangler.jsonc` and deploy again. No other site can use the service.

The free plan allows [100,000 requests a day](https://developers.cloudflare.com/durable-objects/platform/pricing/). Joining takes a few, so that is thousands of joins. Past the limit, new people can't join until the next day, and everyone already playing carries on.

**Some networks block direct connections**, often at schools and offices. Then the game says so. A relay fixes most of those and hides network addresses as well: make a TURN key as under [Voice](#voice), then run `npx wrangler secret put CLOUDFLARE_TURN_KEY -c meet/wrangler.jsonc`, and the same for `CLOUDFLARE_TURN_TOKEN`. The whole game then goes through the relay, not only voice.

To try it on your own computer, run these in two windows, then put `dist/` on any local web server:

```bash
node meet/node.mjs
```

```bash
MEET_URL=ws://localhost:4174 node scripts/build-site.mjs
```

**Not tested:** two people on different home networks, and a full lobby of 10.

## The site on Vercel

The Vercel project `ubc-rewind` is linked to this repository. Every push to `main` publishes, and every pull request gets its own preview, which only the owner can open. `vercel.json` says how to build it: if a test fails, nothing is published. It also stops other sites from showing the game inside their own pages. The rest of the security rules are in the page itself, from `server/site.mjs`.

| Variable | What it does |
| --- | --- |
| `MEET_URL` | Set. Lets players host lobbies |
| `SERVER_URL` | Set. The game server's address, `wss://3.143.59.75.sslip.io` |
| `POSTHOG_KEY` | Not set yet. A [PostHog](https://posthog.com) project key, which starts with `phc_`. With it the site counts how it is used and which errors players hit. Without it nothing is counted. The key is public, since every browser sends it. Ours would be a US project: another region needs `HOST` changed in `public/walk/engine/usage-logic.js`. In the PostHog project's settings, switch on **Discard client IP data**, so network addresses are not kept |

After changing one, open **Deployments** and redeploy the latest.

Progress and notes are saved for each address, so players start fresh if the site ever moves.

The free Hobby plan is for personal projects that make no money. A first visit loads about 16 MB, or 10 MB on a phone or at the Low graphics level (added up from the built files, not measured on the live site).

**Why the game server is not on Vercel too:** its functions [stop after 5 minutes](https://vercel.com/docs/functions/limitations.md) on the free plan, which would drop everyone, and lobbies live in one program's memory.

## The server on Amazon

One small computer (EC2) that sets itself up, gets its own HTTPS address, and updates itself from `main` when nobody is playing. If people are always playing, it updates at 4 in the morning.

**What it costs.** [A new account](https://aws.amazon.com/free/free-tier-faqs/) gets $100 in credit, and up to $100 more for trying things. The free plan ends after 6 months, or when the credit runs out. Then Amazon closes the account unless you upgrade to paying, which is about $10 a month for this: $6 for the computer and [$3.60 for its address](https://aws.amazon.com/vpc/pricing/). This one was made on 27 December 2026, so its free plan ends in late June 2027. Accounts from before have no free offer left. Prices were checked on 27 December 2026.

**Is it big enough for 50 people?** Yes. On 27 December 2026, 50 fake players walked in one spot on it for 30 seconds. Nobody was dropped, and the delay went from 75 to 78 ms. The first [100 GB of data a month](https://aws.amazon.com/ec2/pricing/on-demand/) is free, which is about 180 hours of 50 people playing spread out, or 50 hours if they all stand together.

1. Make an [AWS account](https://aws.amazon.com/free/) and pick the free plan. Amazon picks the region. Ours is **US East (Ohio)**, and the free plan can't change it: Oregon, which is closer to Vancouver, needs a paid plan. Connecting took about 80 ms when it was set up.
2. Open **EC2**, then **Launch instance**. Name it `ubc-rewind`, and pick:
   - **Ubuntu Server 24.04 LTS**, which is not the one it starts on
   - Type **t3.micro**
   - A new key pair, or none. The **Connect** button works without one
   - Under network settings: allow **SSH**, **HTTPS** and **HTTP** from the internet
   - 16 GB of storage
3. Open **Advanced details**. In **User data** at the bottom, paste this:

   ```bash
   #!/bin/bash
   curl -fsSL https://raw.githubusercontent.com/matthlh/ubc-rewind/main/scripts/setup-server.sh |
     SITES="https://ubc-rewind.vercel.app" bash
   ```

4. Press **Launch instance**. Then, in **Elastic IPs**, allocate one and associate it with the computer, so its address never changes. If the setup had already begun, the server moves itself to the new address within ten minutes.
5. After about five minutes, open `https://` + the address + `.sslip.io/api/health`, such as `https://1.2.3.4.sslip.io/api/health`. It should say `"ok":true`.
6. On Vercel, set `SERVER_URL` to `wss://1.2.3.4.sslip.io` and redeploy.
7. In **Billing**, make a budget that emails you, so nothing is a surprise.

**Reading reports:** press **Connect** on the computer's page and run this to see the password for `/reports.html`:

```bash
sudo grep ADMIN_SECRET /opt/ubc-rewind/.env
```

**If it doesn't answer**, this shows what the setup did:

```bash
sudo tail -50 /var/log/cloud-init-output.log
```

`sslip.io` is a free service that turns an address into a name. Many people share it, so a certificate can be refused on a busy week. With your own domain, point it at the Elastic IP and put `SITE="play.example.com"` beside `SITES` in step 3.

**Voice** is on in private lobbies only. **Photos and notes** are off, until there is a way to check them.

**The server updates itself on Amazon.** On 28 December 2026 a new version reached `main` while nobody was playing, and the server was running it about six minutes later. Every pull request also runs the same script on the same version of Ubuntu, asks the server how it is, and updates it.

**Not tested:** real people from many networks at once, a full 100, and an update that has to wait for people to finish playing.

The rest of this page is about other places to run the server, and running it well.

## Other places for a server

**When the free months end, pick a DigitalOcean Droplet in San Francisco (SFO3).** $6 a month for 100 people at once. For 500, the $12 size, about $20 with the extra data. Add 20% for weekly backups.

The game is one small program that keeps lobbies in memory and saves to one file. It needs a machine that stays on, a disk that stays put, and cheap data. A small rented computer is all three. The catch is that you look after it: updates, and restarting it if something breaks.

If you would rather not, **Fly.io** does more of that for you, for about $22 and $70.

Prices are in US dollars before tax, from each company's own page on 26 December 2026. They assume the worst case, that many people walking about all day, every day: about 600 GB a month for 100 and 3,000 GB for 500. Real use will be far lower.

| | 100 people | 500 people | Worth knowing |
| --- | --- | --- | --- |
| [DigitalOcean Droplet](https://www.digitalocean.com/pricing/droplets) | **$6** (1 GB memory, 1,000 GB data) | **$20** (2 GB, 2,000 GB, then [$0.01 a GB](https://docs.digitalocean.com/platform/billing/bandwidth/)) | Going over costs little |
| [AWS Lightsail](https://aws.amazon.com/lightsail/pricing/), Oregon | $7 (1 GB, 2,000 GB) | $24 (4 GB, 4,000 GB) | Closest to Vancouver. Going over costs [about $0.09 a GB](https://aws.amazon.com/lightsail/faq/), so a busy month can hurt |
| [Hetzner](https://www.hetzner.com/cloud/regular-performance/), Oregon | $21 | $23 | US prices went up in 2026 |
| [Fly.io](https://fly.io/docs/about/pricing/) | $22 | $70 | Data is $0.02 a GB. Goes down for a moment when you update it |
| [Railway](https://docs.railway.com/pricing/plans) | about $47 | about $167 | Partly a guess, since it charges by how hard the server works |
| [Render](https://render.com/pricing) | $99 | $459 | Data is $0.15 a GB after the first 5 |
| [Oracle Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) | $0 | $0 | Often has no room, and takes back machines that look idle. Only for trying things |

Left out: Vercel, Netlify and GitHub Pages, which are not made for a program that stays running. Cloudflare Durable Objects could be cheap, but the whole server would have to be rewritten for it.

**Not tested:** 500 people. A run with 150 fake players in three lobbies used under a fifth of one core on a fast laptop, fake players included, and sent each player about 2.3 KB a second. A rented core is slower. Watch the graph in the control panel, and take the next size up if it stays over 70%.

First visits add data too, up to 16 MB each. A thousand new people is 16 GB.

## Setting one up by hand

You need a domain name, from any seller, usually $10 to $20 a year.

1. Make a Droplet: San Francisco 3, the Docker image from the Marketplace, Basic, $6, weekly backups on, and sign in with an SSH key.
2. At your domain seller, add an `A` record that points the name to the Droplet's address.
3. In the Droplet's firewall, let in only ports 22, 80 and 443 (TCP), and 443 (UDP).
4. On the Droplet:

   ```bash
   git clone https://github.com/matthlh/ubc-rewind.git && cd ubc-rewind && cp .env.example .env
   ```

5. Fill in `.env`. Set `SITE` to your domain and `ADMIN_SECRET` to a long random password.
6. Start it. The HTTPS certificate is made for you.

   ```bash
   docker compose up -d --build
   ```

To update, run `git pull`, then the same command again. Everyone drops off for a few seconds and comes back by themselves. Links to private lobbies keep working.

To see what it is saying, run `docker compose logs -f game`.

## Settings

| Setting | What it does | If left out |
| --- | --- | --- |
| `SITE` | Your domain. Only `compose.yaml` uses it | It will not start |
| `ADMIN_SECRET` | Opens `/reports.html`. At least 16 characters | Nobody can read reports over the web |
| `POSTS=off` | Stops people leaving photos and notes | They can, and it shows at once |
| `MAX_PLAYERS` | The most people at once | 600 |
| `MAX_PER_ADDRESS` | The most from one network. Everyone in a residence may share one | 200 |
| `ADDRESS_HEADER` | Where the program in front puts each visitor's address. `compose.yaml` sets it | The direct connection's address |
| `PORT`, `HOST` | Where it listens. `HOST=0.0.0.0` lets other computers in | 4173, this computer only |
| `DATA_DIR` | Where everything is saved | `data/` |
| `SITES` | Pages at other addresses that may use this server, with spaces between | Only its own pages |
| `VOICE=off` | No voice | Voice is on |
| `VOICE=friends` | Voice only in private lobbies | Voice is on |
| `CLOUDFLARE_TURN_KEY`, `CLOUDFLARE_TURN_TOKEN` | Voice through Cloudflare's relay | No relay |
| `TURN_URLS`, `TURN_SECRET` | Voice through your own relay, such as coturn | No relay |
| `STUN_URLS` | Helps direct voice find a way between home networks | Mostly works only on one network |
| `VOICE_DIRECT=1` | Tries a direct line first, even with a relay | With a relay, everything goes through it |

`VOICE` and `POSTS` don't mind capitals. If the server doesn't know the word, it turns that one off, and says so when it starts.

Get `ADDRESS_HEADER` right. If something sits in front of the server and this is missing, everyone looks like one person, so reports never add up and only 200 people fit. If nothing is in front and this is set, visitors can make up an address.

## Voice

Voice goes from browser to browser. The server never hears it, so it cannot be recorded or filtered.

**Without a relay, people can find out each other's network address (IP).** Anyone in the lobby could look it up, for everyone there who has said yes to hearing people. The server only connects people within 90 metres, but it goes by where each browser says it is, so don't count on that for privacy. The address shows roughly where someone lives and which company they use, and it can be used to attack their connection. The game says so and connects nobody until they say yes or turn their microphone on, but few people know what it means. Many networks also block direct lines, so voice would work for some people and not for others.

**So use a relay for strangers.** With one, people only ever see the relay's address. Until then, keep `VOICE=friends`.

[Cloudflare's relay](https://developers.cloudflare.com/realtime/turn/faq/) is the easiest. Its FAQ says the first 1,000 GB a month is free, then $0.05 a GB, though its [other page](https://developers.cloudflare.com/realtime/turn/) mentions only the price. Nothing is sent while nobody is talking. One person talking sends about 4.4 KB a second to each listener, so an hour of non-stop talking to six people is under 100 MB, and 1,000 GB is over 10,000 such hours. Make a TURN key in the Cloudflare dashboard, put both values in `.env`, and take out `VOICE=friends`.

**Before you add a relay, know that anyone can borrow it.** Every browser that plays needs a login for it, so a program can ask for one too, and each works for 12 hours. That would use up your free data, so look at the relay's use in the dashboard. Don't only make the logins shorter in `server/relay.mjs`: Cloudflare [cuts a connection](https://developers.cloudflare.com/realtime/turn/faq/) soon after its login ends, and the game asks for a login only once, so long visits would lose their voice or their lobby. It has to learn to ask again first.

## Reports

Open `/reports.html` on your site and type the admin secret. Each report shows who, why, and the last ten minutes of chat in that lobby, up to 30 lines. You can remove someone, let them back in, or call a report unfair, and then the people behind it stop counting.

The server also removes people from public lobbies by itself, for 15 minutes, then an hour, then a day. It takes 4 to 6 separate people within half an hour, more in a fuller lobby. People on the same network, in the same browser or from the same invite count as one, so a group of friends cannot gang up. The cost is that a crowd on one Wi-Fi counts as one too, so on campus Wi-Fi it may never happen by itself. Look at reports often.

Nobody has an account, so someone who is removed can come back with a new browser on a new network.

**What is saved:** reports for 90 days, with both names and the chat lines. Network addresses are scrambled first. Other chat is never saved to disk.

## Before strangers come in

1. A way to approve photos and notes before they show. Until then, keep `POSTS=off`.
2. A page that says what is saved and who to write to about a problem.
3. Someone who reads the reports.
4. Location data taken out of clips. Photos are cleaned in the browser, and again on the server.
5. A test restore from a backup. Everything worth keeping is in the `data` volume.
