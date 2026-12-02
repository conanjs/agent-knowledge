import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const PG = { host: process.env.PGHOST ?? '127.0.0.1', port: Number(process.env.PGPORT ?? 5432), user: 'postgres', password: 'lab', database: 'lab_sync' };
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function versions(): string {
  const v = (p: string) => JSON.parse(readFileSync(join('node_modules', p, 'package.json'), 'utf8')).version;
  return [
    `node ${process.version}`,
    `core ${v('@nestjs/core')}`,
    `schedule ${v('@nestjs/schedule')}`,
    `typeorm ${v('typeorm')}`,
    `pg ${v('pg')}`,
    `nestjs-cls ${v('nestjs-cls')}`,
    `transactional ${v('@nestjs-cls/transactional')}`,
    `adapter-typeorm ${v('@nestjs-cls/transactional-adapter-typeorm')}`,
    `cron ${v('cron')}`,
  ].join(' ');
}
