// Error surface of node-postgres and TypeORM when lock_timeout fires. Usage: node driver.mjs <version>
import 'reflect-metadata';
import pg from 'pg';
import typeorm from 'typeorm';
import { readFileSync } from 'node:fs';
import { PORTS } from './lib.mjs';

const ver = (m) => JSON.parse(readFileSync(new URL(`./node_modules/${m}/package.json`, import.meta.url), 'utf8')).version;
const { DataSource, QueryFailedError } = typeorm;
const v = process.argv[2];
const port = PORTS[v];
const cfg = { host: '127.0.0.1', port, user: 'postgres', database: 'postgres' };
const LOCK = `SELECT pg_advisory_xact_lock(80259, hashtext('ABC1'))`;
console.log(`### driver [PostgreSQL ${v}] pg ${ver('pg')}, typeorm ${ver('typeorm')}`);

const holder = new pg.Client(cfg);
await holder.connect();
await holder.query('BEGIN');
await holder.query(LOCK);

const c = new pg.Client(cfg);
await c.connect();
await c.query('BEGIN');
await c.query(`SET LOCAL lock_timeout = '1s'`);
let t0 = Date.now();
try { await c.query(LOCK); console.log('pg: lock resolved (unexpected)'); } catch (e) {
  console.log(`pg: rejected after ${Date.now() - t0} ms with ${e.constructor.name} code=${e.code} message="${e.message}"`);
}
try { await c.query('SELECT 1'); } catch (e) { console.log(`pg: next query rejected with ${e.constructor.name} code=${e.code} message="${e.message}"`); }
const r = await c.query('COMMIT');
console.log(`pg: COMMIT on the failed transaction returned command tag ${r.command}`);
await c.end();

const ds = new DataSource({ type: 'postgres', host: cfg.host, port, username: 'postgres', database: 'postgres' });
await ds.initialize();
const qr = ds.createQueryRunner();
await qr.connect();
await qr.startTransaction();
await qr.query(`SET LOCAL lock_timeout = '1s'`);
t0 = Date.now();
try { await qr.query(LOCK); } catch (e) {
  console.log(`typeorm: rejected after ${Date.now() - t0} ms with ${e.constructor.name} instanceof QueryFailedError=${e instanceof QueryFailedError} driverError=${e.driverError?.constructor?.name} driverError.code=${e.driverError?.code} e.code=${e.code}`);
}
try { await qr.query('SELECT 1'); } catch (e) { console.log(`typeorm: next query rejected with ${e.constructor.name} driverError.code=${e.driverError?.code}`); }
await qr.rollbackTransaction();
await qr.release();
await ds.destroy();
await holder.query('ROLLBACK');
await holder.end();
