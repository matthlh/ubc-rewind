#!/usr/bin/env bash
# Brings the game server up to date with GitHub. setup-server.sh runs it every ten minutes.
# A restart drops everyone for a few seconds, so it waits until nobody is playing, or for 4 in the morning.
set -euo pipefail

# All in one function, so bash has read the whole file before git replaces it.
main() {
  cd "$(dirname "$0")/.."

  # A free sslip.io address has the computer's own address in it, which can change.
  site=$(sed -n 's/^SITE=//p' .env)
  if [[ $site =~ ^[0-9.]+\.sslip\.io$ ]]; then
    now=$(curl -fsS --max-time 10 https://checkip.amazonaws.com || true)
    if [[ $now =~ ^[0-9.]+$ && $site != "$now.sslip.io" ]]; then
      sed -i "s/^SITE=.*/SITE=$now.sslip.io/" .env
      docker compose up -d
      echo "Moved from $site to $now.sslip.io"
    fi
  fi

  git fetch -q origin
  # Only what goes into the server, so a change to the docs never drops anyone.
  if git diff --quiet HEAD '@{upstream}' -- . ':!docs' ':!test' ':!meet' ':!.github' ':!*.md'; then return; fi
  people=$(docker compose exec -T game wget -qO- http://127.0.0.1:4173/api/health | sed -n 's/.*"people":\([0-9]*\).*/\1/p' || true)
  # No answer means nothing is running, so there is nobody to wait for.
  if [ "${people:-0}" -gt 0 ] && [ "$(TZ=America/Vancouver date +%H)" != 04 ]; then
    echo "A new version is waiting for $people to finish playing"
    return
  fi
  git merge -q --ff-only '@{upstream}'
  docker compose up -d --build
  docker image prune -f >/dev/null
  echo "Now running $(git rev-parse --short HEAD)"
}
main "$@"
