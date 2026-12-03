#!/bin/sh
# YAML 1.2 core schema (1.3.5): on/yes/no/off/y stay strings.
echo "== bun $(bun --revision)"
rm -rf /tmp/y; mkdir -p /tmp/y; cd /tmp/y
printf 'on: push\nyes: 1\na: on\nb: yes\nc: no\nd: off\ne: y\nf: true\ng: True\nh: 0o17\ni: 017\nj: ~\n' > w.yaml
cat > p.ts <<'TS'
import w from "./w.yaml";
console.log("import:", JSON.stringify(w));
const B: any = (globalThis as any).Bun;
if (B.YAML) console.log("Bun.YAML.parse:", JSON.stringify(B.YAML.parse(await Bun.file("./w.yaml").text())));
else console.log("Bun.YAML: undefined");
TS
bun p.ts 2>&1
