import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const PG = (db: string) => `postgres://postgres:lab@${process.env.PGHOST ?? 'pg'}:5432/${db}`;

/** Prints the installed version of each package (read by path: some packages do not export package.json). */
export function versions(...names: string[]) {
  const v = names.map((n) => `${n}@${JSON.parse(readFileSync(join('node_modules', n, 'package.json'), 'utf8')).version}`);
  console.log(`# node ${process.version}; ${v.join(' ')}`);
}

export function show(label: string, value: unknown) {
  console.log(`${label} -> ${typeof value === 'string' ? value : JSON.stringify(value)}`);
}

export async function caseRun(name: string, fn: () => Promise<void>) {
  console.log(`\n## ${name}`);
  try { await fn(); } catch (e: any) { console.log(`THREW ${e?.constructor?.name}: ${String(e?.message ?? e).split('\n')[0]}`); }
}

/** One HTTP call: prints method, path, status and the body (cut to 300 characters). */
export async function call(base: string, method: string, path: string, init: RequestInit = {}, label = '') {
  const res = await fetch(base + path, { method, ...init });
  const body = (await res.text()).slice(0, 300);
  console.log(`${label ? label + ': ' : ''}${method} ${path} -> ${res.status} ${body}`);
  return res;
}
