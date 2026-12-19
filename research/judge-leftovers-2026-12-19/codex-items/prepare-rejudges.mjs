// Restore missing, git-ignored saved pages from an existing clone, never refetch them.
// Usage: node research/judge-leftovers-2026-12-19/codex-items/prepare-rejudges.mjs <existing clone>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const existing = path.resolve(process.argv[2]);
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../..');
let missing = 0;
for (const name of ['r-nextjs-2', 'r-react-2']) {
  const rel = `research/judge-leftovers-2026-12-19/rejudge-claude/${name}/verdicts/round-1.input`;
  const input = path.join(repo, rel);
  const sources = JSON.parse(fs.readFileSync(path.join(input, 'sources.json'), 'utf8'));
  let present = 0;
  for (const e of sources) {
    if (!e.cache) { console.error(`missing cache mapping: ${e.url}`); missing++; continue; }
    const dest = path.join(input, e.cache);
    if (!fs.existsSync(dest)) {
      const candidates = [path.join(existing, rel, e.cache)];
      if (e.saved_in) for (const base of [repo, existing]) candidates.push(path.join(base, e.saved_in, e.cache));
      const from = candidates.find((f) => fs.existsSync(f));
      if (from) { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(from, dest); }
    }
    if (fs.existsSync(dest)) present++;
    else { console.error(`missing saved page: ${name}/${e.cache} (${e.url})`); missing++; }
  }
  console.log(`${name}: ${present}/${sources.length} saved pages present`);
}
process.exit(missing ? 1 : 0);
