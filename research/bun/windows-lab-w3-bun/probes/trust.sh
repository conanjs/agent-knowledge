#!/bin/sh
# Default trust only for npm packages (1.3.5) and the root ignoreScripts list (1.3.2).
echo "== bun $(bun --revision)"
mkdep() { mkdir -p "deps/$1"; printf '{ "name": "%s", "version": "1.0.0", "scripts": { "postinstall": "echo %s-ran > $INIT_CWD/%s-ran.txt" } }\n' "$1" "$1" "$1" > "deps/$1/package.json"; }
ran() { printf 'ran: '; ls *-ran.txt 2>/dev/null | tr '\n' ' '; echo; }
echo "-- T1: file: packages 'hooked' and 'esbuild' (esbuild is on the default list), no trustedDependencies"
rm -rf /tmp/t1; mkdir -p /tmp/t1; cd /tmp/t1; mkdep hooked; mkdep esbuild
echo '{ "name": "t1", "dependencies": { "hooked": "file:./deps/hooked", "esbuild": "file:./deps/esbuild" } }' > package.json
bun install 2>&1 | grep -i "installed\|blocked\|error"; ran
bun pm untrusted 2>&1 | grep -v "^$" | head -8
echo "-- T2: trustedDependencies [hooked] plus ignoreScripts [hooked]"
rm -rf /tmp/t2; mkdir -p /tmp/t2; cd /tmp/t2; mkdep hooked
echo '{ "name": "t2", "dependencies": { "hooked": "file:./deps/hooked" }, "trustedDependencies": ["hooked"], "ignoreScripts": ["hooked"] }' > package.json
bun install 2>&1 | grep -i "installed\|blocked\|error"; ran
echo "-- T3: trustedDependencies [hooked] only (control)"
rm -rf /tmp/t3; mkdir -p /tmp/t3; cd /tmp/t3; mkdep hooked
echo '{ "name": "t3", "dependencies": { "hooked": "file:./deps/hooked" }, "trustedDependencies": ["hooked"] }' > package.json
bun install 2>&1 | grep -i "installed\|blocked\|error"; ran
echo "-- default-trusted list size"
cd /tmp; bun pm default-trusted 2>&1 | head -1
