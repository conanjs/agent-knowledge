// Shared helpers of the scenario scripts: run a command, capture what it printed, write out/<name>.txt.
// Every absolute path of this machine is replaced by <lab> (the lab folder) before anything is written.
import { fork, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const LAB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const SHOP = join(LAB, 'shop');
export const PG_URL = 'postgres://postgres:lab@127.0.0.1:56500/shop';
export const REDIS_URL = 'redis://127.0.0.1:56501';
// Host ports of the lab, all on 127.0.0.1 inside 56500-56549 (56500 PostgreSQL, 56501 Redis).
export const PORT = { api: 56510, provider: 56511, api2: 56512, probe: 56513, moduleApp: 56514, lazy: 56515 };

export const BIN = {
  tsc: [join(SHOP, 'node_modules/typescript/bin/tsc')], // TypeScript 7.0.2
  eslint: [join(LAB, 'node_modules/eslint/bin/eslint.js')],
  depcruise: [join(LAB, 'node_modules/dependency-cruiser/bin/dependency-cruiser.mjs')],
};

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const labForms = [pathToFileURL(LAB).href, LAB, LAB.replaceAll('\\', '/'), LAB.replaceAll('\\', '\\\\')];
export function sanitize(text) {
  let out = String(text).replace(/\r\n/g, '\n').replace(/\u001b\[[0-9;]*m/g, '');
  for (const form of labForms) out = out.replace(new RegExp(escapeRe(form), 'gi'), '<lab>');
  out = out.replace(/<lab>[^\s'"`)]*/g, (m) => m.replaceAll('\\', '/')); // one path style in the output
  out = out.replace(/[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s'"`)]+/g, '<home>');
  return out;
}

/** A report writes out/<name>.txt; everything goes through sanitize(). */
export function report(name, title) {
  const lines = [`# ${title}`, `# Written by scripts/${name}.mjs; one run. Paths of the machine are shown as <lab>.`, ''];
  const log = (text = '') => {
    const clean = sanitize(text).replace(/\n+$/, '');
    lines.push(clean);
    console.log(clean);
  };
  return {
    log,
    h(text) {
      log(`\n== ${text}`);
    },
    /** Runs `node <args>` (or a tool from BIN) and logs "$ label", the output and "[exit n]". */
    run(label, argv, opts = {}) {
      log(`$ ${label}`);
      const r = spawnSync(process.execPath, argv, {
        cwd: opts.cwd ?? LAB,
        env: opts.env ? { ...baseEnv(), ...opts.env } : baseEnv(),
        encoding: 'utf8',
        timeout: opts.timeout ?? 120_000,
      });
      let text = (r.stdout ?? '') + (r.stderr ?? '');
      if (opts.filter) text = opts.filter(sanitize(text));
      if (opts.max) text = clip(sanitize(text), opts.max);
      if (text.trim()) log(text);
      log(`[exit ${r.status ?? `signal ${r.signal}`}]`);
      return { code: r.status, text: sanitize(text) };
    },
    /** Runs a shell command line (pnpm, docker). */
    sh(commandLine, opts = {}) {
      log(`$ ${opts.label ?? commandLine}`);
      const r = spawnSync(commandLine, { cwd: opts.cwd ?? LAB, shell: true, encoding: 'utf8', env: { ...baseEnv(), ...opts.env } });
      // pnpm draws its errors in a box and wraps long paths: undo the wrapping before the paths are replaced
      let text = sanitize(((r.stdout ?? '') + (r.stderr ?? '')).replace(/\r?\n\s*[│|] /g, ''));
      if (opts.filter) text = opts.filter(text);
      if (opts.max) text = clip(text, opts.max);
      if (text.trim()) log(text);
      log(`[exit ${r.status}]`);
      return { code: r.status, text };
    },
    done() {
      mkdirSync(join(LAB, 'out'), { recursive: true });
      writeFileSync(join(LAB, 'out', `${name}.txt`), lines.join('\n').replace(/\n{3,}/g, '\n\n') + '\n');
    },
  };
}

const clip = (text, max) => {
  const all = text.split('\n');
  return all.length <= max ? text : [...all.slice(0, max), `... (${all.length - max} more lines)`].join('\n');
};

/** The environment given to child processes: only what a program needs to start, nothing of the user. */
export function baseEnv() {
  const keep = ['PATH', 'Path', 'SystemRoot', 'TEMP', 'TMP', 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'ComSpec', 'PATHEXT'];
  return Object.fromEntries(keep.filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]]));
}

/** Starts a long-running node program with an IPC channel; collects its output lines. */
export function start(script, env = {}, args = []) {
  const child = fork(script, args, { cwd: SHOP, env: { ...baseEnv(), ...env }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  const output = [];
  const onData = (d) => output.push(...sanitize(d.toString()).split('\n').filter(Boolean));
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  const exited = new Promise((res) => child.on('exit', (code, signal) => res(code ?? signal)));
  return {
    child,
    output,
    exited,
    async waitFor(text, ms = 10_000) {
      const until = Date.now() + ms;
      while (Date.now() < until) {
        if (output.some((l) => l.includes(text))) return true;
        if (child.exitCode !== null) return false;
        await sleep(20);
      }
      return false;
    },
    /** Graceful stop: the IPC message the programs treat like SIGTERM (see README, Windows). */
    async stop() {
      if (child.exitCode === null && child.connected) child.send('shutdown');
      return exited;
    },
  };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function http(method, url, body, headers = {}) {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? headers : { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: res.status, type: res.headers.get('content-type') ?? '', text: sanitize(await res.text()) };
}

export { spawn, spawnSync };
