// check-spec.mjs <spec.md> [features-dir]: three checks a script can do on a spec
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
const [spec, featDir] = process.argv.slice(2);
const text = readFileSync(spec, "utf8");
const problems = [];
// 1. unresolved clarification markers
for (const m of text.matchAll(/\[NEEDS CLARIFICATION:[^\]]*\]/g)) problems.push(`marker left: ${m[0]}`);
// 2. every requirement ID has at least one acceptance scenario that names it
const ids = [...text.matchAll(/^- \*\*(FR-\d{3})\*\*/gm)].map((m) => m[1]);
const scenarios = text.split("\n").filter((l) => /\*\*Given\*\*/.test(l));
for (const id of ids) if (!scenarios.some((s) => s.includes(id))) problems.push(`${id}: no acceptance scenario`);
// 3. vague words in requirement and success-criterion lines
const vague = /\b(fast|quickly|instantly|user-friendly|friendly|intuitive|robust|scalable|secure|easy|efficient|appropriate)\b/i;
for (const l of text.split("\n").filter((l) => /\*\*(FR|SC)-\d{3}\*\*/.test(l))) {
  const v = l.match(vague); if (v) problems.push(`vague word "${v[1]}" in: ${l.trim().slice(0, 60)}…`);
}
// 4. (optional) every requirement ID is tagged on at least one test scenario
if (featDir && existsSync(featDir)) {
  const tags = readdirSync(featDir).filter((f) => f.endsWith(".feature"))
    .map((f) => readFileSync(join(featDir, f), "utf8")).join("\n");
  for (const id of ids) if (!tags.includes(`@${id}`)) problems.push(`${id}: no test tagged @${id}`);
}
console.log(problems.length ? problems.join("\n") : `OK: ${ids.length} requirements, all traced`);
process.exit(problems.length ? 1 : 0);
