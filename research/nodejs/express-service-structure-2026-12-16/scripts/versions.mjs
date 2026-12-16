// Records what the lab ran on: Node.js, pnpm, every direct dependency as the lockfile resolved it, the two servers.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LAB, report, spawnSync } from './lib.mjs';

const r = report('versions', 'Versions the lab ran on (2026-12-16, Windows 11 x64)');
r.log(`node ${process.version}`);
r.sh('pnpm --version');
r.h('direct dependencies of every package of the lab, as resolved in pnpm-lock.yaml');
const list = JSON.parse(spawnSync('pnpm list -r --depth=0 --json', { cwd: LAB, shell: true, encoding: 'utf8', maxBuffer: 1 << 26 }).stdout);
for (const project of list) {
  const deps = Object.entries({ ...project.dependencies, ...project.devDependencies }).filter(([, d]) => !String(d.version).startsWith('link:'));
  if (deps.length === 0) continue;
  r.log(`${project.name}: ${deps.map(([name, d]) => `${name} ${d.version}`).sort().join(', ')}`);
}
const lock = readFileSync(join(LAB, 'pnpm-lock.yaml'), 'utf8');
// the file holds two YAML documents: pnpm itself (from "packageManager"), then the workspace
const packages = lock.slice(lock.lastIndexOf('\npackages:'), lock.lastIndexOf('\nsnapshots:')).match(/^  \S.*:$/gm) ?? [];
r.log(`\npnpm-lock.yaml: ${packages.length} packages in all (the "packages:" section of its second document; the first document pins pnpm itself)`);
r.h('servers (Docker containers xsvc-postgres and xsvc-redis)');
r.sh('docker exec xsvc-postgres psql -U postgres -At -c "select version()"');
r.sh('docker exec xsvc-redis redis-cli INFO server', { filter: (t) => t.split('\n').filter((l) => l.startsWith('redis_version')).join('\n') });
r.sh('docker image inspect --format "{{index .RepoTags 0}} {{index .RepoDigests 0}}" postgres:17 redis:8');
r.done();
