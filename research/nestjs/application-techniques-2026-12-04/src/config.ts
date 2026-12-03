// Usage: node dist/config.js <case>; the environment is set by run-lab.sh (docker run -e ...).
import 'reflect-metadata';
import { writeFileSync } from 'node:fs';
import { Injectable, Module } from '@nestjs/common';
import { ConfigModule, ConfigService, registerAs } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import { header, section, tryCase } from './util';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  DB_URL: z.string().url(),
});
const database = registerAs('database', () => ({ host: process.env.DB_HOST ?? 'localhost', port: Number(process.env.DB_PORT ?? 5432) }));

@Injectable() class Reader { constructor(readonly config: ConfigService) {} }

async function start(options: Parameters<typeof ConfigModule.forRoot>[0]) {
  @Module({ imports: [ConfigModule.forRoot(options)], providers: [Reader] }) class App {}
  const app = await NestFactory.createApplicationContext(App, { logger: false, abortOnError: false });
  const c = app.get(Reader).config;
  return { app, c };
}
const show = (c: ConfigService, key: string) => { const v = c.get(key); console.log(`get('${key}') = ${JSON.stringify(v)} (${typeof v})`); };

async function main() {
  const which = process.argv[2];
  header(`config ${which}`, ['@nestjs/config', 'zod']);
  console.log(`process.env: PORT=${process.env.PORT} DB_URL=${process.env.DB_URL} NODE_ENV=${process.env.NODE_ENV} EXTRA=${process.env.EXTRA}`);
  if (which === 'valid') {
    section('Zod validationSchema, valid environment');
    await tryCase(async () => {
      const { app, c } = await start({ ignoreEnvFile: true, validationSchema: schema });
      for (const k of ['PORT', 'NODE_ENV', 'DB_URL', 'EXTRA']) show(c, k);
      console.log(`process.env.PORT after validation = ${JSON.stringify(process.env.PORT)} (${typeof process.env.PORT})`);
      await app.close();
    });
  }
  if (which === 'invalid') {
    section('Zod validationSchema, PORT=abc and DB_URL missing');
    await tryCase(async () => { const { app } = await start({ ignoreEnvFile: true, validationSchema: schema }); console.log('started (unexpected)'); await app.close(); });
  }
  if (which === 'namespaces') {
    section('registerAs namespace, getOrThrow');
    await tryCase(async () => {
      const { app, c } = await start({ ignoreEnvFile: true, load: [database] });
      show(c, 'database.host'); show(c, 'database.port'); show(c, 'database');
      try { c.getOrThrow('MISSING_KEY'); } catch (e: any) { console.log(`getOrThrow('MISSING_KEY') threw ${e.constructor.name}: ${e.message}`); }
      await app.close();
    });
  }
  if (which === 'envfile') {
    section('.env file and process.env both set PORT; the file also sets FILE_ONLY');
    writeFileSync('/tmp/lab.env', 'PORT=1111\nFILE_ONLY=from-file\nDB_URL=http://file.example\n');
    await tryCase(async () => {
      const { app, c } = await start({ envFilePath: '/tmp/lab.env' });
      show(c, 'PORT'); show(c, 'FILE_ONLY');
      console.log(`process.env.FILE_ONLY after forRoot = ${JSON.stringify(process.env.FILE_ONLY)}`);
      await app.close();
    });
  }
}
main();
