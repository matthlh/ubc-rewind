#!/usr/bin/env bash
# Turns a new Ubuntu 24.04 computer into the game server, and keeps it up to date. Run it as root.
# On Amazon, paste the lines from docs/HOSTING.md into "User data" and it runs by itself.
#
# Settings, all optional: SITE is the server's own address, SITES the pages that may use it.
set -euo pipefail

REPO=${REPO:-https://github.com/matthlh/ubc-rewind.git}
BRANCH=${BRANCH:-main}
HOME_DIR=${HOME_DIR:-/opt/ubc-rewind}
SITES=${SITES:-https://matthlh.github.io https://ubc-rewind.vercel.app}

# User data runs with no home folder set.
export HOME=${HOME:-/root} DEBIAN_FRONTEND=noninteractive
command -v git >/dev/null || { apt-get update && apt-get install -y git; }
docker compose version >/dev/null 2>&1 || { apt-get update && apt-get install -y docker.io docker-compose-v2; }

[ -d "$HOME_DIR/.git" ] || git clone --branch "$BRANCH" "$REPO" "$HOME_DIR"
cd "$HOME_DIR"

# Running this again keeps the settings that are there.
if [ ! -f .env ]; then
  # With no domain, sslip.io gives one: 1.2.3.4.sslip.io always points to 1.2.3.4.
  site=${SITE:-$(curl -fsS --retry 5 https://checkip.amazonaws.com).sslip.io}
  (
    umask 077
    cat > .env <<ENV
SITE=$site
SITES=$SITES
ADMIN_SECRET=$(openssl rand -hex 24)
MAX_PLAYERS=100
POSTS=off
VOICE=friends
STUN_URLS=stun:stun.cloudflare.com:3478
ENV
  )
fi

if [ -d /run/systemd/system ]; then
  cat > /etc/systemd/system/rewind-update.service <<UNIT
[Unit]
Description=Update UBC Rewind when nobody is playing
After=docker.service network-online.target
[Service]
Type=oneshot
ExecStart=$HOME_DIR/scripts/update-server.sh
UNIT
  cat > /etc/systemd/system/rewind-update.timer <<UNIT
[Unit]
Description=Look for a new UBC Rewind every ten minutes
[Timer]
OnBootSec=2min
OnUnitActiveSec=10min
[Install]
WantedBy=timers.target
UNIT
  systemctl daemon-reload
fi

# Starting has failed once because a port was busy for a moment, so it gets a few tries.
for try in 1 2 3 4 5; do
  if docker compose up -d --build; then break; fi
  [ "$try" -lt 5 ] || exit 1
  sleep 5
done
[ ! -d /run/systemd/system ] || systemctl enable --now rewind-update.timer
echo "UBC Rewind is starting at https://$(sed -n 's/^SITE=//p' .env)"
