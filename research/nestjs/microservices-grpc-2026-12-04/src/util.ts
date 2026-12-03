import { LoggerService } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function ver(pkg: string): string {
  return JSON.parse(readFileSync(join('node_modules', pkg, 'package.json'), 'utf8')).version;
}
export function header(probe: string, pkgs: string[]) {
  console.log(`# probe ${probe} | node ${process.version} | ` + pkgs.map((p) => `${p} ${ver(p)}`).join(' | '));
}
export function section(name: string) { console.log(`\n## case: ${name}`); }
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Sends one request and prints "METHOD path -> status body". */
export async function call(base: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(base + path, {
    method,
    headers: body === undefined ? headers : { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  console.log(`${method} ${path} -> ${res.status} ${text}`);
  return { status: res.status, text };
}

/** A logger that prints only warn and error lines, prefixed, so outputs stay short. */
export class CaptureLogger implements LoggerService {
  log() {}
  debug() {}
  verbose() {}
  warn(message: unknown, ...rest: unknown[]) { console.log(`[logger.warn] ${String(message)} ${rest.map(String).join(' ')}`.trim()); }
  error(message: unknown, ...rest: unknown[]) { console.log(`[logger.error] ${String(message)} ${rest.filter((r) => typeof r === 'string').join(' ')}`.trim()); }
}

/** Runs a case; prints the error name and message instead of crashing. */
export async function tryCase(fn: () => Promise<void>) {
  try { await fn(); } catch (e: any) { console.log(`threw ${e?.constructor?.name}: ${String(e?.message).split('\n').slice(0, 6).join(' | ')}`); }
}
