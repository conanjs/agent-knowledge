// node:test lab driver: runs every case against one Node.js binary and writes one
// text file per case to out/<label>/. Correctness only: nothing here is timed.
//
//   node run-lab.mjs <node-binary> <label> [--work <dir>] [--only case1,case2]
//
// The driver itself can run on any Node.js >= 18; the binary under test is the
// first argument. Shell checks use cmd.exe, pwsh and Git Bash on Windows and
// /bin/sh elsewhere.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, appendFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const LAB = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const NODE = path.resolve(args[0]);
const LABEL = args[1];
const opt = (name) => { const i = args.indexOf(name); return i === -1 ? undefined : args[i + 1]; };
const WORK = path.resolve(opt('--work') ?? path.join(LAB, 'work', LABEL));
const ONLY = opt('--only')?.split(',');
const OUT = path.join(LAB, 'out', LABEL);
const WIN = process.platform === 'win32';
const GIT_BASH = 'D:\\win11-software\\Git\\bin\\bash.exe';
const REPORTER = '--test-reporter=./lines-reporter.mjs';
mkdirSync(OUT, { recursive: true });

// ---------- output helpers ----------
function variants(p, label) {
  const fwd = p.replaceAll('\\', '/');
  const pairs = [[p, label], [fwd, label], [pathToFileURL(p).href, `file:///${label}`]];
  if (WIN) {
    pairs.push([p.replaceAll('\\', '\\\\'), label]);
    pairs.push([fwd.replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`), label]);
  }
  return pairs;
}
const REPLACEMENTS = [
  ...variants(WORK, '<WORK>'),
  ...variants(LAB, '<LAB>'),
  ...variants(NODE, '<node>'),
  ...variants(os.homedir(), '%USERPROFILE%'),
].sort((a, b) => b[0].length - a[0].length);
function clean(text) {
  let t = String(text ?? '');
  for (const [from, to] of REPLACEMENTS) {
    t = t.split(from).join(to);
    if (WIN) t = t.split(from.charAt(0).toLowerCase() + from.slice(1)).join(to);
  }
  return t
    .replace(/\(\d+(\.\d+)?ms\)/g, '(<ms>)')
    .replace(/duration_ms"?:? [\d.]+/g, (m) => m.replace(/[\d.]+$/, '<ms>'))
    .replace(/\(node:\d+\)/g, '(node:<pid>)')
    .replace(/time="[\d.]+"/g, 'time="<s>"')
    .replace(/timestamp="[^"]+"/g, 'timestamp="<t>"')
    .replace(/hostname="[^"]+"/g, 'hostname="<host>"');
}
let current = null;
function out(line = '') { appendFileSync(current, clean(line) + '\n'); }
function block(title, text) {
  out(`--- ${title}`);
  const body = clean(text).replace(/\s+$/, '');
  if (body) appendFileSync(current, body + '\n');
}

// ---------- running ----------
function baseEnv(extra = {}) {
  const env = { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', ...extra };
  delete env.NODE_OPTIONS; delete env.NODE_TEST_CONTEXT; delete env.NODE_V8_COVERAGE;
  return env;
}
function node(cwd, argv, { env = {}, note } = {}) {
  const r = spawnSync(NODE, argv, { cwd, env: baseEnv(env), encoding: 'utf8', timeout: 60_000 });
  out('');
  out(`$ node ${argv.map((a) => (/[\s*?"']/.test(a) ? `'${a}'` : a)).join(' ')}${note ? `    # ${note}` : ''}`);
  out(`exit: ${r.status}${r.signal ? ` signal ${r.signal}` : ''}${r.error ? ` error ${r.error.code}` : ''}`);
  block('stdout', r.stdout);
  block('stderr', r.stderr);
  return r;
}
function shell(kind, cwd, commandLine) {
  let r;
  if (kind === 'cmd') r = spawnSync('cmd.exe', ['/d', '/s', '/c', `"${commandLine}"`], { cwd, env: baseEnv(), encoding: 'utf8', windowsVerbatimArguments: true, timeout: 60_000 });
  else if (kind === 'pwsh') r = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', commandLine], { cwd, env: baseEnv(), encoding: 'utf8', timeout: 60_000 });
  else if (kind === 'bash') r = spawnSync(GIT_BASH, ['-c', commandLine], { cwd, env: baseEnv(), encoding: 'utf8', timeout: 60_000 });
  else r = spawnSync('/bin/sh', ['-c', commandLine], { cwd, env: baseEnv(), encoding: 'utf8', timeout: 60_000 });
  out('');
  out(`[${kind}] ${commandLine}`);
  out(`exit: ${r.status}${r.error ? ` error ${r.error.code}` : ''}`);
  block('stdout', r.stdout);
  block('stderr', r.stderr);
  return r;
}
function prepare(name) {
  const dir = path.join(WORK, name);
  rmSync(dir, { recursive: true, force: true });
  cpSync(path.join(LAB, 'fixtures', name), dir, { recursive: true });
  cpSync(path.join(LAB, 'reporters', 'lines.mjs'), path.join(dir, 'lines-reporter.mjs'));
  return dir;
}
function readLog(file) { return existsSync(file) ? readFileSync(file, 'utf8') : '(no log file)'; }
function freshLog(dir, name) { const f = path.join(dir, name); rmSync(f, { force: true }); return f; }
function crCount(file) { return existsSync(file) ? (readFileSync(file, 'latin1').match(/\r/g) ?? []).length : null; }
function toCRLF(file) { writeFileSync(file, readFileSync(file, 'utf8').replace(/\r?\n/g, '\r\n')); }
function toLF(file) { writeFileSync(file, readFileSync(file, 'utf8').replace(/\r\n/g, '\n')); }
function pidMap(text) {
  const ids = new Map();
  return text.replace(/pid=(\d+)/g, (_, p) => { if (!ids.has(p)) ids.set(p, `P${ids.size + 1}`); return `pid=${ids.get(p)}`; });
}
const isolationFlags = ['--test-isolation=none', '--experimental-test-isolation=none'];

// ---------- cases ----------
const cases = {
  basics() {
    const dir = prepare('basics');
    const log = freshLog(dir, 'hooks.log');
    node(dir, ['--test', REPORTER, 'hooks.test.mjs'], { env: { LAB_LOG: log } });
    block('hook order (hooks.log)', readLog(log));
  },

  only() {
    const dir = prepare('only');
    node(dir, ['--test', REPORTER, 'skip-todo.test.mjs']);
    node(dir, ['--test', REPORTER, 'only.test.mjs'], { note: 'no --test-only' });
    node(dir, ['--test', '--test-only', REPORTER, 'only.test.mjs']);
    node(dir, [REPORTER, 'only.test.mjs'], { note: 'file run directly, no --test' });
    for (const f of isolationFlags) node(dir, ['--test', f, REPORTER, 'only.test.mjs']);
    node(dir, ['--test', REPORTER, 'xfail-option.test.mjs']);
    node(dir, ['--test', REPORTER, 'xfail-method.test.mjs']);
  },

  concurrency() {
    const dir = prepare('concurrency');
    node(dir, ['--test', REPORTER, 'subtests.test.mjs']);
    node(dir, ['--test', REPORTER, 'deadlock.test.mjs']);
    const files = path.join(dir, 'files');
    cpSync(path.join(LAB, 'reporters', 'lines.mjs'), path.join(files, 'lines-reporter.mjs'));
    const marker = path.join(files, 'marker.txt');
    for (const extra of [['--test-concurrency=1'], ['--test-concurrency=2'], [], ...isolationFlags.map((f) => [f])]) {
      rmSync(marker, { force: true });
      node(files, ['--test', ...extra, REPORTER], { env: { LAB_MARKER: marker } });
    }
  },

  isolation() {
    const dir = prepare('isolation');
    for (const extra of [[], ['--test-isolation=process'], ...isolationFlags.map((f) => [f])]) {
      const log = freshLog(dir, 'iso.log');
      node(dir, ['--test', ...extra, REPORTER], { env: { LAB_LOG: log } });
      block('iso.log (pids renamed P1, P2 in order of appearance)', pidMap(readLog(log)));
    }
  },

  mocking() {
    const dir = prepare('mocking');
    const log = freshLog(dir, 'mock.log');
    node(dir, ['--test', REPORTER, 'mock.test.mjs'], { env: { LAB_LOG: log } });
    block('mock.log', readLog(log));
  },

  mockmodule() {
    const dir = prepare('mockmodule');
    for (const extra of [[], ['--experimental-test-module-mocks']]) {
      const log = freshLog(dir, 'module.log');
      node(dir, ['--test', ...extra, REPORTER, 'module.test.mjs'], { env: { LAB_LOG: log } });
      block('module.log', readLog(log));
    }
  },

  snapshots() {
    const dir = prepare('snapshots');
    const snap = path.join(dir, 'snap.test.mjs.snapshot');
    const fileSnap = path.join(dir, 'snap-file.json');
    const run = (note, extra = [], env = {}) => node(dir, ['--test', ...extra, REPORTER, 'snap.test.mjs'], { note, env });
    run('1: no snapshot file yet');
    run('2: write snapshots', ['--test-update-snapshots']);
    out(`files now: ${readdirSync(dir).sort().join(', ')}`);
    out(`CR characters: ${path.basename(snap)}=${crCount(snap)} snap-file.json=${crCount(fileSnap)}`);
    block('snap.test.mjs.snapshot', existsSync(snap) ? readFileSync(snap, 'utf8') : '(missing)');
    block('snap-file.json', existsSync(fileSnap) ? readFileSync(fileSnap, 'utf8') : '(missing)');
    run('3: unchanged values');
    run('4: one value changed', [], { SNAP_VARIANT: 'changed' });
    if (existsSync(snap)) {
      toCRLF(snap);
      out(`converted ${path.basename(snap)} to CRLF: CR characters=${crCount(snap)}`);
      run('5: .snapshot file has CRLF line endings');
      run('6: rewrite snapshots while the file has CRLF', ['--test-update-snapshots']);
      out(`after rewrite: CR characters in ${path.basename(snap)}=${crCount(snap)}`);
      toLF(snap);
    }
    if (existsSync(fileSnap)) {
      toCRLF(fileSnap);
      out(`converted snap-file.json to CRLF: CR characters=${crCount(fileSnap)}`);
      run('7: fileSnapshot file has CRLF line endings');
    }
    // where snapshot files land when the runner starts from the parent folder
    const parentRun = path.join(WORK, 'snapshots-parent');
    rmSync(parentRun, { recursive: true, force: true });
    mkdirSync(path.join(parentRun, 'suite'), { recursive: true });
    cpSync(path.join(LAB, 'fixtures', 'snapshots', 'snap.test.mjs'), path.join(parentRun, 'suite', 'snap.test.mjs'));
    cpSync(path.join(LAB, 'reporters', 'lines.mjs'), path.join(parentRun, 'lines-reporter.mjs'));
    node(parentRun, ['--test', '--test-update-snapshots', REPORTER, 'suite/snap.test.mjs'], { note: 'cwd is the parent folder' });
    const list = (d, pre = '') => readdirSync(d).flatMap((f) => (statSync(path.join(d, f)).isDirectory() ? list(path.join(d, f), `${pre}${f}/`) : [`${pre}${f}`]));
    out(`files under the parent folder: ${list(parentRun).sort().join(', ')}`);
  },

  coverage() {
    const dir = prepare('coverage');
    node(dir, ['--test', '--experimental-test-coverage', '--test-reporter=spec']);
    node(dir, ['--test', '--experimental-test-coverage', '--test-reporter=spec', '--test-coverage-lines=100']);
    node(dir, ['--test', '--experimental-test-coverage', '--test-reporter=spec', '--test-coverage-lines=60', '--test-coverage-branches=60', '--test-coverage-functions=60']);
    node(dir, ['--test', '--test-reporter=spec', '--test-coverage-lines=100'], { note: 'threshold without --experimental-test-coverage' });
    const lcov = path.join(dir, 'lcov.info');
    node(dir, ['--test', '--experimental-test-coverage', '--test-reporter=lcov', '--test-reporter-destination=lcov.info']);
    block('lcov.info', existsSync(lcov) ? readFileSync(lcov, 'utf8') : '(missing)');
    for (const g of ['--test-coverage-exclude=src/**', '--test-coverage-exclude=src\\**', '--test-coverage-include=src/**', '--test-coverage-include=src\\**', '--test-coverage-include=**/src/*.mjs']) {
      node(dir, ['--test', '--experimental-test-coverage', REPORTER, g]);
    }
  },

  reporters() {
    const dir = prepare('reporters');
    node(dir, ['--test', 'rep.test.mjs'], { note: 'default reporter, stdout is a pipe' });
    for (const r of ['spec', 'tap', 'dot', 'junit']) node(dir, ['--test', `--test-reporter=${r}`, 'rep.test.mjs']);
    node(dir, ['--test', '--test-reporter=dot', '--test-reporter-destination=stdout', '--test-reporter=junit', '--test-reporter-destination=junit.xml', 'rep.test.mjs']);
    out(`junit.xml written: ${existsSync(path.join(dir, 'junit.xml'))}`);
    node(dir, ['--test', '--test-reporter=dot', '--test-reporter=tap', '--test-reporter-destination=stdout', 'rep.test.mjs'], { note: 'two reporters, one destination' });
    const abs = path.join(dir, 'lines-reporter.mjs');
    node(dir, ['--test', '--test-reporter=./lines-reporter.mjs', 'rep.test.mjs'], { note: 'custom reporter, relative path' });
    node(dir, ['--test', `--test-reporter=${abs}`, 'rep.test.mjs'], { note: 'custom reporter, absolute native path' });
    node(dir, ['--test', `--test-reporter=${pathToFileURL(abs).href}`, 'rep.test.mjs'], { note: 'custom reporter, file URL' });
  },

  discovery() {
    const dir = prepare('discovery');
    // Created here because the repository ignores node_modules/ folders.
    mkdirSync(path.join(dir, 'node_modules', 'pkg'), { recursive: true });
    writeFileSync(path.join(dir, 'node_modules', 'pkg', 'k.test.mjs'), "import { test } from 'node:test';\ntest('node_modules/pkg/k.test.mjs', () => {});\n");
    node(dir, ['--test', REPORTER], { note: 'default patterns' });
    node(dir, ['--test', '--no-experimental-strip-types', REPORTER], { note: 'default patterns without type stripping (Node 22 flag name)' });
    node(dir, ['--test', '--no-strip-types', REPORTER], { note: 'default patterns without type stripping (Node 24+ flag name)' });
    for (const p of ['node_modules/**/*.test.mjs', 'missing.test.mjs', '**/*.spec.mjs', 'sub/**/*.spec.mjs', 'sub\\**\\*.spec.mjs', 'sub', 'sub/', './sub/m.test.mjs', '.\\sub\\m.test.mjs', path.join(dir, 'a.test.mjs'), path.join(dir, 'a.test.mjs').replaceAll('\\', '/')]) {
      node(dir, ['--test', REPORTER, p], { note: 'argument passed without a shell' });
    }
    const n = WIN ? `"${NODE}"` : 'node';
    if (WIN) {
      shell('cmd', dir, `${n} --test ${REPORTER} **/*.spec.mjs`);
      shell('cmd', dir, `${n} --test ${REPORTER} "**/*.spec.mjs"`);
      shell('cmd', dir, `${n} --test ${REPORTER} '**/*.spec.mjs'`);
      shell('pwsh', dir, `& '${NODE}' --test ${REPORTER} **/*.spec.mjs`);
      shell('pwsh', dir, `& '${NODE}' --test ${REPORTER} '**/*.spec.mjs'`);
      const bashNode = NODE.replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`).replaceAll('\\', '/');
      shell('bash', dir, `'${bashNode}' --test ${REPORTER} **/*.spec.mjs`);
      shell('bash', dir, `'${bashNode}' --test ${REPORTER} '**/*.spec.mjs'`);
      shell('bash', dir, `shopt -s globstar; '${bashNode}' --test ${REPORTER} **/*.spec.mjs`);
    } else {
      shell('sh', dir, `${n} --test ${REPORTER} **/*.spec.mjs`);
      shell('sh', dir, `${n} --test ${REPORTER} "**/*.spec.mjs"`);
      shell('sh', dir, `${n} --test ${REPORTER} '**/*.spec.mjs'`);
    }
  },

  npmscript() {
    // The same glob in package.json scripts, run by the npm bundled with the binary under test.
    // npm runs scripts through its script-shell: cmd.exe on Windows, sh elsewhere.
    const dir = prepare('npmscript');
    const nodeDir = path.dirname(NODE);
    const npmCli = [path.join(nodeDir, 'node_modules', 'npm', 'bin', 'npm-cli.js'), path.join(nodeDir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js')].find((p) => existsSync(p));
    if (!npmCli) { out('npm not found next to the binary under test'); return; }
    const pathKey = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
    const env = { [pathKey]: nodeDir + path.delimiter + process.env[pathKey], npm_config_update_notifier: 'false', npm_config_fund: 'false' };
    for (const script of ['node-version', 'unquoted', 'double-quoted', 'single-quoted']) {
      node(dir, [npmCli, 'run', script], { env, note: `npm run ${script}` });
    }
  },

  async watch() {
    const dir = prepare('watch');
    const argv = ['--test', '--watch', REPORTER];
    out('');
    out(`$ node ${argv.join(' ')}    # watch mode; the driver edits math.mjs after the first run, then other.test.mjs, then stops the process`);
    const child = spawn(NODE, argv, { cwd: dir, env: baseEnv(), stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (c) => { stdout += c; });
    child.stderr.setEncoding('utf8').on('data', (c) => { stderr += c; });
    const waitFor = async (pred, label) => {
      for (let i = 0; i < 300; i++) { if (pred()) return true; await new Promise((r) => setTimeout(r, 100)); }
      stdout += `[driver] gave up waiting for: ${label}\n`;
      return false;
    };
    const count = (re) => (stdout.match(re) ?? []).length;
    await waitFor(() => count(/pass math\.test/g) >= 1 && count(/pass other\.test/g) >= 1, 'first run');
    await new Promise((r) => setTimeout(r, 1500));
    stdout += '[driver] appended a comment to math.mjs\n';
    appendFileSync(path.join(dir, 'math.mjs'), '// edited\n');
    await waitFor(() => count(/pass math\.test/g) >= 2, 'rerun after math.mjs edit');
    await new Promise((r) => setTimeout(r, 1500));
    stdout += '[driver] appended a comment to other.test.mjs\n';
    appendFileSync(path.join(dir, 'other.test.mjs'), '// edited\n');
    await waitFor(() => count(/pass other\.test/g) >= 2, 'rerun after other.test.mjs edit');
    await new Promise((r) => setTimeout(r, 1500));
    child.kill();
    const code = await new Promise((r) => child.on('close', (c, s) => r(`${c}${s ? ` signal ${s}` : ''}`)));
    out(`exit: ${code} (stopped by the driver)`);
    block('stdout', stdout);
    block('stderr', stderr);
    out(`summary: math.test passes=${count(/pass math\.test/g)} other.test passes=${count(/pass other\.test/g)}`);
    node(dir, ['--test', '--watch', '--test-randomize', REPORTER], { note: 'watch plus randomize' });
  },

  runapi() {
    const dir = prepare('runapi');
    const variantsList = [
      { files: ['passes.test.mjs', 'fails.test.mjs'] },
      { files: ['passes.test.mjs', 'fails.test.mjs'], isolation: 'none' },
      { files: ['passes.test.mjs'], testNamePatterns: ['second'] },
      { files: ['passes.test.mjs'], coverage: true, lineCoverage: 100 },
      { files: ['passes.test.mjs'], coverage: true, lineCoverage: 50 },
      { globPatterns: ['*.test.mjs'] },
      { files: ['passes.test.mjs'], globPatterns: ['*.test.mjs'] },
    ];
    for (const v of variantsList) node(dir, ['run-api.mjs', JSON.stringify(v)]);
    node(dir, ['--test', '--experimental-test-coverage', '--test-reporter=spec', '--test-coverage-lines=100', 'passes.test.mjs'], { note: 'the CLI on the same file, for comparison' });
  },

  flags() {
    const dir = prepare('flags');
    const single = [
      '--test-isolation=none', '--experimental-test-isolation=none', '--test-randomize', '--test-random-seed=42',
      '--experimental-test-tag-filter=db', '--test-forbid-only', '--experimental-test-module-mocks',
      '--experimental-test-snapshots', '--test-update-snapshots', '--test-force-exit', '--test-shard=1/2',
      '--test-skip-pattern=suite', '--test-name-pattern=trivial 1', '--test-timeout=1000',
    ];
    for (const f of single) node(dir, ['--test', f, REPORTER, 'trivial.test.mjs']);
    node(dir, ['--test', '--test-random-seed=42', REPORTER, 'trivial.test.mjs'], { note: 'same seed again' });
    node(dir, ['--test', '--test-random-seed=7', REPORTER, 'trivial.test.mjs'], { note: 'another seed' });
    node(dir, ['--test', REPORTER, 'tags.test.mjs'], { note: 'no tag filter' });
    node(dir, ['--test', '--experimental-test-tag-filter=db', REPORTER, 'tags.test.mjs']);
    node(dir, ['--test', '--experimental-test-tag-filter=fast', REPORTER, 'tags.test.mjs']);
    node(dir, ['--test', '--experimental-test-tag-filter=db', '--experimental-test-tag-filter=integration', REPORTER, 'tags.test.mjs']);
    node(dir, ['--test', '--test-forbid-only', REPORTER, 'only.test.mjs']);
    const log = freshLog(dir, 'setup.log');
    node(dir, ['--test', '--test-global-setup=./setup.mjs', REPORTER, 'logs.test.mjs'], { env: { LAB_LOG: log } });
    block('setup.log (pids renamed)', pidMap(readLog(log)));
    const marker = path.join(dir, 'flaky.marker');
    const state = path.join(dir, 'rerun-state.json');
    const runLog = freshLog(dir, 'rerun-bodies.log');
    rmSync(marker, { force: true }); rmSync(state, { force: true });
    node(dir, ['--test', '--test-rerun-failures=rerun-state.json', REPORTER, 'flaky.test.mjs'], { env: { LAB_MARKER: marker, LAB_LOG: runLog }, note: 'rerun state, first run' });
    node(dir, ['--test', '--test-rerun-failures=rerun-state.json', REPORTER, 'flaky.test.mjs'], { env: { LAB_MARKER: marker, LAB_LOG: runLog }, note: 'rerun state, second run' });
    block('rerun-state.json', readLog(state));
    block('rerun-bodies.log (which test bodies ran, both runs)', readLog(runLog));
  },

  forbidonly() {
    // --test-forbid-only and run({ forbidOnly }) (both documented from v26.14.0).
    const dir = prepare('forbidonly');
    node(dir, ['--test', '--test-forbid-only', REPORTER, 'clean.test.mjs'], { note: 'no only anywhere' });
    for (const f of ['test-only.test.mjs', 'describe-only.test.mjs', 'run-only.test.mjs', 'todo-only.test.mjs', 'skipped-only.test.mjs']) {
      node(dir, ['--test', '--test-forbid-only', REPORTER, f]);
    }
    node(dir, ['--test', '--test-forbid-only', '--test-only', REPORTER, 'test-only.test.mjs'], { note: 'with --test-only' });
    for (const f of isolationFlags) node(dir, ['--test', '--test-forbid-only', f, REPORTER, 'test-only.test.mjs']);
    node(dir, ['--test', '--test-forbid-only', '--test-name-pattern=plain', REPORTER, 'test-only.test.mjs'], { note: 'the name filter leaves out the only test' });
    node(dir, ['--test-forbid-only', REPORTER, 'test-only.test.mjs'], { note: 'file run directly, no --test' });
    for (const v of [
      { files: ['test-only.test.mjs'] },
      { files: ['test-only.test.mjs'], forbidOnly: true },
      { files: ['clean.test.mjs'], forbidOnly: true },
      { files: ['test-only.test.mjs'], forbidOnly: true, isolation: 'none' },
    ]) node(dir, ['run-forbid.mjs', JSON.stringify(v)]);
  },
};

// ---------- main ----------
const ver = spawnSync(NODE, ['-p', 'process.version + " " + process.platform + " " + process.arch'], { encoding: 'utf8' }).stdout.trim();
const header = [
  `node:test lab, case output`,
  `node under test: ${ver}`,
  `os: ${os.type()} ${os.release()} ${os.arch()}`,
  `run at (UTC): ${new Date().toISOString().slice(0, 16)}`,
];
for (const [name, fn] of Object.entries(cases)) {
  if (ONLY && !ONLY.includes(name)) continue;
  current = path.join(OUT, `${name}.txt`);
  writeFileSync(current, header.join('\n') + `\ncase: ${name}\n`);
  process.stdout.write(`${LABEL} ${name} ... `);
  await fn();
  process.stdout.write('done\n');
}
