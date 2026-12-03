#!/bin/sh
# Follow-ups: comment vs --environment, DOM state across tests and files, missing package.
echo "== bun $(bun --revision)"
cd /tmp/dom 2>/dev/null || { echo "no /tmp/dom"; exit 1; }
run() { echo "-- $*"; "$@" > /tmp/o.txt 2>&1; rc=$?; { echo "-- $*"; cat /tmp/o.txt; echo "exit=$rc"; } >> /out/dom2-full.txt; grep -E "^[a-z0-9/]+\.test\.ts:|typeof|env:|body:|\(pass\)|\(fail\)|error|warn|Cannot|note:" /tmp/o.txt; echo "exit=$rc"; }
run bun test --environment=jsdom ./vh.test.ts
run bun test --environment=node ./vh.test.ts
mkdir -p st
cat > st/a.test.ts <<'TS'
// @vitest-environment happy-dom
import { test } from "bun:test";
test("a1 sets body", () => { document.body.innerHTML = "<p>from a1</p>"; (globalThis as any).fromA = 1; });
test("a2 reads body", () => { console.log("body: a2 sees", JSON.stringify(document.body.innerHTML)); });
TS
cat > st/b.test.ts <<'TS'
// @vitest-environment happy-dom
import { test } from "bun:test";
test("b1 reads body", () => { console.log("body: b1 sees", JSON.stringify(document.body.innerHTML), "| fromA:", (globalThis as any).fromA); });
TS
run bun test ./st/a.test.ts ./st/b.test.ts
run bun test --isolate ./st/a.test.ts ./st/b.test.ts
echo "## missing packages (a folder with an empty node_modules, no network)"
rm -rf /tmp/nodom; mkdir -p /tmp/nodom/node_modules; cd /tmp/nodom; echo '{ "name": "nodom" }' > package.json; cp /tmp/dom/plain.test.ts /tmp/dom/vj.test.ts .
run bun test --environment=jsdom ./plain.test.ts
run bun test ./vj.test.ts
