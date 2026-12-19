// pnpm 12.21.0: `pnpm install` of a project whose only dependency has a postinstall script that allowBuilds does not list.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const proj = '/tmp/proj';
fs.mkdirSync(proj, { recursive: true });
fs.writeFileSync(path.join(proj, 'package.json'), JSON.stringify({ name: 'proj', version: '1.0.0', private: true,
  dependencies: { 'kb-build-fixture': 'file:/opt/kb/fixtures/kb-build-fixture-1.0.0.tgz' } }));
console.log(`pnpm ${spawnSync('pnpm', ['--version'], { encoding: 'utf8' }).stdout.trim()}, node ${process.version}`);
const r = spawnSync('pnpm', ['install'], { cwd: proj, encoding: 'utf8' });
console.log(r.stdout + r.stderr);
const pkg = path.join(proj, 'node_modules/kb-build-fixture');
let loaded;
try { loaded = require(pkg); } catch (e) { loaded = `not loaded (${e.code})`; }
const ran = fs.existsSync(pkg) && fs.existsSync(path.join(fs.realpathSync(pkg), 'postinstall-ran'));
console.log(`result: exit ${r.status}, ERR_PNPM_IGNORED_BUILDS ${/ERR_PNPM_IGNORED_BUILDS/.test(r.stdout + r.stderr) ? 'printed' : 'not printed'}; require: ${loaded}; postinstall ran: ${ran}`);
