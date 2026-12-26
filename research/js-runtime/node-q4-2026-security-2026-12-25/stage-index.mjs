// Stages knowledge/index.md with only the js-runtime row change (the ai-agents row stays at HEAD).
import { execSync } from 'node:child_process';
import fs from 'node:fs';

const head = execSync('git show HEAD:knowledge/index.md', { maxBuffer: 1e8 }).toString().split('\n');
const key = '| [ai-agents/]';
const headRow = head.find((l) => l.startsWith(key));
const out = fs
  .readFileSync('knowledge/index.md', 'utf8')
  .split('\n')
  .map((l) => (l.startsWith(key) ? headRow : l))
  .join('\n');
fs.writeFileSync('.tmp-index.md', out);
const sha = execSync('git hash-object -w .tmp-index.md').toString().trim();
execSync(`git update-index --cacheinfo 100644,${sha},knowledge/index.md`);
fs.unlinkSync('.tmp-index.md');
console.log('staged knowledge/index.md as', sha);
