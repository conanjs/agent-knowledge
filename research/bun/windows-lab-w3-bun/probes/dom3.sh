#!/bin/sh
# Comment placement rules and options, as the docs at the canary's commit describe them.
echo "== bun $(bun --revision)"
cd /tmp/dom || exit 1
run() { echo "-- $*"; "$@" > /tmp/o.txt 2>&1; rc=$?; { echo "-- $*"; cat /tmp/o.txt; echo "exit=$rc"; } >> /out/dom3-full.txt; grep -E "typeof|env:|\(pass\)|\(fail\)|error|warn|Cannot|note:" /tmp/o.txt; echo "exit=$rc"; }
BODY=$(sed -n '2,$p' plain.test.ts)
mkf() { f=$1; shift; { printf '%b\n' "$@"; echo 'import { test, expect } from "bun:test";'; echo "$BODY"; } > "$f"; }
mkf jline.test.ts "// @jest-environment jsdom"
{ echo 'import { test, expect } from "bun:test";'; echo '/** @jest-environment jsdom */'; echo "$BODY"; } > jlate.test.ts
mkf vnode.test.ts "// @vitest-environment node"
mkf vedge.test.ts "// @vitest-environment edge-runtime"
mkf vopt.test.ts "/**\n * @vitest-environment jsdom\n * @vitest-environment-options { \"url\": \"https://example.com/\" }\n */"
head -5 vopt.test.ts
run bun test ./jline.test.ts
run bun test ./jlate.test.ts
run bun test ./vedge.test.ts
run bun test ./vopt.test.ts
printf '[test]\nenvironment = "happy-dom"\n' > bunfig.toml; echo "## bunfig.toml: environment = happy-dom"
run bun test ./vnode.test.ts
run bun test ./jline.test.ts
rm -f bunfig.toml
