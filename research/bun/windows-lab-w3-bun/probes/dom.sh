#!/bin/sh
# Canary DOM test environments: [test] environment, --environment, @vitest-environment / @jest-environment comments.
echo "== bun $(bun --revision)"
echo "-- help lines"
bun test --help 2>&1 | grep -E -- "--environment|--globals" | sed 's/  */ /g'
rm -rf /tmp/dom; mkdir -p /tmp/dom; cd /tmp/dom
echo '{ "name": "dom", "private": true }' > package.json
echo "-- bun add -d happy-dom jsdom"
bun add -d happy-dom jsdom 2>&1 | grep -v "^$" | tail -6
echo "versions: happy-dom $(bun -p 'require("happy-dom/package.json").version') jsdom $(bun -p 'require("jsdom/package.json").version')"
grep -c '"' bun.lock >/dev/null; printf 'packages in bun.lock: '; bun -p 'Object.keys(Bun.JSONC ? Bun.JSONC.parse(require("fs").readFileSync("bun.lock","utf8")).packages : {}).length' 2>/dev/null
BODY='import { test, expect } from "bun:test";
test("dom", () => {
  console.log("typeof document:", typeof document);
  if (typeof document === "undefined") return;
  document.body.innerHTML = "<button>x</button>";
  let clicks = 0;
  const b = document.querySelector("button")!;
  b.addEventListener("click", () => clicks++);
  b.click();
  const ua = navigator.userAgent;
  console.log("env:", ua.includes("HappyDOM") ? "happy-dom" : ua.includes("jsdom") ? "jsdom" : ua, "| clicks:", clicks, "| href:", location.href, "| window === globalThis:", (globalThis as any).window === globalThis);
  expect(clicks).toBe(1);
});'
mk() { f=$1; shift; { for l in "$@"; do echo "$l"; done; echo "$BODY"; } > "$f"; }
run() { echo "-- $*"; "$@" > /tmp/o.txt 2>&1; rc=$?; { echo "-- $*"; cat /tmp/o.txt; echo "exit=$rc"; } >> /out/dom-full.txt; grep -E "typeof|env:|(pass)|(fail)| pass$| fail$|error|warn|Cannot|note:" /tmp/o.txt; echo "exit=$rc"; }
mk plain.test.ts
mk vh.test.ts "// @vitest-environment happy-dom"
mk vj.test.ts "// @vitest-environment jsdom"
mk jj.test.ts "/** @jest-environment jsdom */"
mk jh.test.ts "/** @jest-environment happy-dom */"
mk late.test.ts "const x = 1;" "// @vitest-environment happy-dom"
mkdir -p two; mk two/a.test.ts "// @vitest-environment happy-dom"; mk two/b.test.ts
rm -f bunfig.toml
run bun test ./plain.test.ts
run bun test --environment=happy-dom ./plain.test.ts
run bun test --environment=jsdom ./plain.test.ts
run bun test --environment happy-dom ./plain.test.ts
run bun test ./vh.test.ts
run bun test ./vj.test.ts
run bun test ./jj.test.ts
run bun test ./jh.test.ts
run bun test ./late.test.ts
run bun test --environment=bogus ./plain.test.ts
echo "-- two files, a has @vitest-environment happy-dom, b has none (default, one process)"
bun test ./two/a.test.ts ./two/b.test.ts 2>&1 | grep -E "^two|typeof|env:|(pass)|(fail)"
echo "-- same with --isolate"
bun test --isolate ./two/a.test.ts ./two/b.test.ts 2>&1 | grep -E "^two|typeof|env:|(pass)|(fail)"
printf '[test]\nenvironment = "happy-dom"\n' > bunfig.toml; echo "## bunfig.toml: environment = happy-dom"
run bun test ./plain.test.ts
run bun test --environment=jsdom ./plain.test.ts
run bun test --environment=node ./plain.test.ts
run bun test ./vj.test.ts
printf '[test]\nenvironment = "jsdom"\n' > bunfig.toml; echo "## bunfig.toml: environment = jsdom"
run bun test ./plain.test.ts
run bun test ./vh.test.ts
printf '[test]\nenvironment = "node"\n' > bunfig.toml; echo "## bunfig.toml: environment = node"
run bun test ./plain.test.ts
printf '[test]\nenvironment = "bogus"\n' > bunfig.toml; echo "## bunfig.toml: environment = bogus"
run bun test ./plain.test.ts
rm -f bunfig.toml
