#!/bin/sh
# For each pinned package version: publish time, and later stable versions published before 2026-12-02.
cd /tmp
for spec in "$@"; do
  name=${spec%@*}; ver=${spec##*@}
  npm view "$name" time --json 2>/dev/null > /tmp/t.json
  node -e '
    const j = JSON.parse(require("fs").readFileSync("/tmp/t.json","utf8"));
    const v = process.argv[1];
    const later = Object.entries(j)
      .filter(([k, d]) => !["created","modified"].includes(k) && !k.includes("-") && j[v] && d > j[v] && d < "2026-12-02")
      .map(([k]) => k);
    console.log(process.argv[2] + " " + (j[v] || "MISSING") + " later-before-2026-12-02: " + (later.join(",") || "none"));
  ' "$ver" "$spec"
done
