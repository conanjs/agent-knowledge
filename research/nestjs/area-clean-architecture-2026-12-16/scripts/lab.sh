#!/usr/bin/env bash
# Entry point of the lab. Run from the lab folder in Git Bash:  bash scripts/lab.sh <part>
# Parts: install | up | start | down | rings | boundary | inner | cost | mixed | wiring
# The one Docker object it creates is the container clean-postgres (127.0.0.1:56700), from the image postgres:17.
set -euo pipefail
cd "$(dirname "$0")/.."
part=${1:?part}
out() { bash "scripts/run-$1.sh" 2>&1 | bash scripts/clean.sh > "out/$2.txt"; echo "out/$2.txt: $(wc -l < "out/$2.txt") lines"; }
case "$part" in
install) # offline: needs the pnpm store to hold every package of pnpm-lock.yaml
  { pnpm install --frozen-lockfile --offline 2>&1; echo "[exit $?]"; } | bash scripts/clean.sh | grep -v "^Progress" | sed -E "s#(store is at: ).*#\1<pnpm store>#" > out/install.txt; tail -8 out/install.txt ;;
up)
  docker rm -f -v clean-postgres >/dev/null 2>&1 || true
  docker run -d --name clean-postgres -p 127.0.0.1:56700:5432 -e POSTGRES_PASSWORD=lab-only-password -e POSTGRES_DB=shop postgres:17 >/dev/null
  until [ "$(docker logs clean-postgres 2>&1 | grep -c 'ready to accept connections')" -ge 2 ]; do sleep 1; done
  docker exec clean-postgres psql -U postgres -d shop -tAc 'select version()' ;;
down) docker rm -f -v clean-postgres ;;
start) out start p1-build-tests-start ;;             # P1 and P4; needs "up"
rings) out rings p2-ring-rules ;;                    # P2
boundary) out boundary p3-area-boundary ;;           # P3
inner) out inner p5-inner-rings-imports ;;           # P5
cost) out cost p6-cost ;;                            # P6
mixed) out mixed p7-mixed-service ;;                 # P7
wiring) out wiring p8-wiring ;;                      # P8: what the compiler checks of the useFactory wiring
*) echo "unknown part: $part" >&2; exit 2 ;;
esac
