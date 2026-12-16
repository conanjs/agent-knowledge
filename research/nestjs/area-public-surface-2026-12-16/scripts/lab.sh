#!/usr/bin/env bash
# Entry point of the lab. Run from the lab folder in Git Bash:  bash scripts/lab.sh <part>
# Parts: install | option <a|b|c|d> | up | start | down | loaded | esm | review-b
# Option E (shop/e-packages, a pnpm workspace of its own): e-install | e | e-build | e-up | e-start | e-down | e-baseline
# The Docker objects it creates are named psurf-postgres (ports on 127.0.0.1 inside 56600-56649) and, for option E,
# pkge-postgres (ports on 127.0.0.1 inside 56650-56699).
set -euo pipefail
cd "$(dirname "$0")/.."
part=${1:?part}
out() { bash "scripts/run-$1.sh" "${@:3}" 2>&1 | bash scripts/clean.sh > "out/$2.txt"; echo "out/$2.txt: $(wc -l < "out/$2.txt") lines"; }
case "$part" in
install) # offline: needs the pnpm store to hold every package of pnpm-lock.yaml (drop --offline here the first time)
  { pnpm install --frozen-lockfile --offline 2>&1; echo "[exit $?]"; } | bash scripts/clean.sh | grep -v "^Progress" | sed -E "s#(store is at: ).*#\1<pnpm store>#" > out/install.txt; tail -8 out/install.txt ;;
option)
  case "${2:?a, b, c or d}" in a) f=a-barrel ;; b) f=b-explicit-list ;; c) f=c-naming-pattern ;; d) f=d-internal-folder ;; *) echo "unknown option" >&2; exit 2 ;; esac
  out option "$f" "$2" ;;
up)
  docker rm -f -v psurf-postgres >/dev/null 2>&1 || true
  docker run -d --name psurf-postgres -p 127.0.0.1:56600:5432 -e POSTGRES_PASSWORD=lab-only-password -e POSTGRES_DB=shop postgres:17 >/dev/null
  until [ "$(docker logs psurf-postgres 2>&1 | grep -c 'ready to accept connections')" -ge 2 ]; do sleep 1; done
  docker exec psurf-postgres psql -U postgres -d shop -tAc 'select version()' ;;
down) docker rm -f -v psurf-postgres ;;
start) out start start-and-unit-tests ;;
loaded) out loaded loaded-files ;;
esm) out esm esm-directory-import ;;
review-b) out review-b review-rerun-b-slips ;;
e-install) # the workspace of option E has its own lockfile; shop/node_modules must not exist while e, e-build and e-start run
  { (cd shop/e-packages && pnpm install --frozen-lockfile --offline) 2>&1; echo "[exit $?]"; } | bash scripts/clean.sh | grep -v "^Progress" | sed -E "s#(Content-addressable store is at: ).*#\1<pnpm store>#" > out/e-packages-install.txt; tail -8 out/e-packages-install.txt ;;
e) out packages e-packages ;;
e-build) out packages-build e-packages-build ;;
e-up)
  docker rm -f -v pkge-postgres >/dev/null 2>&1 || true
  docker run -d --name pkge-postgres -p 127.0.0.1:56650:5432 -e POSTGRES_PASSWORD=lab-only-password -e POSTGRES_DB=shop postgres:17 >/dev/null
  until [ "$(docker logs pkge-postgres 2>&1 | grep -c 'ready to accept connections')" -ge 2 ]; do sleep 1; done
  docker exec pkge-postgres psql -U postgres -d shop -tAc 'select version()' ;;
e-down) docker rm -f -v pkge-postgres ;;
e-start) out packages-start e-packages-start ;;
e-baseline) out packages-baseline e-packages-baseline ;;
*) echo "unknown part: $part" >&2; exit 2 ;;
esac
