// Build with agent-config's real renderer, but write only within this worktree.
// Usage: node research/judge-leftovers-2026-12-19/codex-items/build-local-agents.mjs <agent-config clone>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const config = path.resolve(process.argv[2]);
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../..');
const root = path.join(here, 'agent-build');
fs.mkdirSync(path.join(root, 'agents/sources'), { recursive: true });
fs.cpSync(path.join(config, 'adapters'), path.join(root, 'adapters'), { recursive: true });
const r = spawnSync(process.execPath, [path.join(config, 'agents/build/build-agents.mjs'), '--root', root, '--sources', path.join(repo, 'frameworks/knowledge/agents')], { stdio: 'inherit' });
if (r.status === 0) {
  const source = path.join(repo, 'frameworks/knowledge/agents/knowledge-judge');
  const header = fs.readFileSync(path.join(source, 'claude.yaml'), 'utf8');
  const description = JSON.parse(header.match(/^description: (".*")$/m)[1]);
  fs.writeFileSync(path.join(root, 'judge-agents.json'), JSON.stringify({ 'knowledge-judge': {
    description, prompt: fs.readFileSync(path.join(source, 'body.md'), 'utf8'),
    model: 'claude-opus-5-5', tools: ['Bash', 'Read', 'Write', 'Edit', 'Grep', 'Glob'],
  } }, null, 2) + '\n');
}
process.exit(r.status ?? 1);
