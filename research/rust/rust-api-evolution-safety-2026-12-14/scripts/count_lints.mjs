// Reads `cargo clippy --message-format=json` from stdin and prints one line per
// (file, lint) with the number of distinct spans, then the total per file.
// Warnings reported for both the lib and the lib-test target are counted once.
import { createInterface } from "node:readline";
const seen = new Set();
const counts = new Map();
for await (const line of createInterface({ input: process.stdin })) {
  if (!line.startsWith("{")) continue;
  const m = JSON.parse(line);
  if (m.reason !== "compiler-message" || !m.message.code) continue;
  const span = m.message.spans.find((s) => s.is_primary) ?? m.message.spans[0];
  if (!span) continue;
  const file = span.file_name.replaceAll("\\", "/");
  const key = `${m.message.code.code}|${file}|${span.line_start}|${span.column_start}`;
  if (seen.has(key)) continue;
  seen.add(key);
  const k = `${file}\t${m.message.code.code}`;
  counts.set(k, (counts.get(k) ?? 0) + 1);
}
const totals = new Map();
for (const [k, n] of [...counts].sort()) {
  console.log(`${n}\t${k}`);
  const file = k.split("\t")[0];
  totals.set(file, (totals.get(file) ?? 0) + n);
}
for (const [file, n] of totals) console.log(`total\t${file}\t${n}`);
