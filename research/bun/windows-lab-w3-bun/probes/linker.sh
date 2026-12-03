#!/bin/sh
# Linker default by configVersion. Usage: linker.sh [path-to-old-bun.lock]
# Prints the root node_modules listing and the lockfile header for each case.
echo "== bun $(bun --revision)"
layout() { printf 'root node_modules: '; ls -A node_modules 2>/dev/null | tr '\n' ' '; echo; }
cfg() { printf 'bun.lock: '; grep -o '"lockfileVersion": [0-9]*\|"configVersion": [0-9]*' bun.lock | tr '\n' ' '; echo; }
mkws() { rm -rf "$1"; mkdir -p "$1/packages/app"; cd "$1"
  echo '{ "name": "ws-root", "private": true, "workspaces": ["packages/*"] }' > package.json
  echo '{ "name": "app", "version": "1.0.0", "dependencies": { "chalk": "^4.1.2" } }' > packages/app/package.json; }
echo "-- A: fresh monorepo, no lockfile, plain bun install"
mkws /tmp/wsA; bun install 2>&1 | grep -i "installed\|error"; layout; cfg
cp bun.lock /tmp/fresh-ws.lock
echo "-- B: fresh single package, no lockfile"
rm -rf /tmp/sp; mkdir -p /tmp/sp; cd /tmp/sp
echo '{ "name": "sp", "version": "1.0.0", "dependencies": { "chalk": "^4.1.2" } }' > package.json
bun install 2>&1 | grep -i "installed\|error"; layout; cfg
echo "-- C: monorepo, own lockfile kept, node_modules deleted, plain bun install"
cd /tmp/wsA; rm -rf node_modules packages/app/node_modules; bun install 2>&1 | grep -i "installed\|checked\|error"; layout; cfg
echo "-- D: monorepo, configVersion edited to 0 (if present) / field removed"
mkws /tmp/wsD; cp /tmp/fresh-ws.lock bun.lock
if grep -q configVersion bun.lock; then sed -i 's/"configVersion": 1/"configVersion": 0/' bun.lock; echo "(edited configVersion to 0)"; else echo "(lockfile has no configVersion field)"; fi
bun install 2>&1 | grep -i "installed\|checked\|error"; layout; cfg
echo "-- E: monorepo, configVersion field removed"
mkws /tmp/wsE; grep -v '"configVersion"' /tmp/fresh-ws.lock > bun.lock
bun install 2>&1 | grep -i "installed\|checked\|error"; layout; cfg
if [ -n "$1" ] && [ -f "$1" ]; then
  echo "-- F: monorepo with the lockfile written by another Bun ($1)"
  mkws /tmp/wsF; cp "$1" bun.lock; cfg
  bun install 2>&1 | grep -i "installed\|checked\|error"; layout; cfg
fi
echo "-- G: --linker flag accepted?"
mkws /tmp/wsG; bun install --linker hoisted 2>&1 | grep -i "installed\|error\|unknown"; layout
echo "-- H: BUN_INSTALL_GLOBAL_STORE=1 bun install --linker isolated"
mkws /tmp/wsH; BUN_INSTALL_GLOBAL_STORE=1 bun install --linker isolated 2>&1 | grep -i "installed\|error"; ls -l node_modules/.bun | grep chalk
echo "-- help: install flags"
bun install --help 2>&1 | grep -E -- "--linker|--minimum-release-age|--concurrent-scripts" | sed 's/  */ /g'
