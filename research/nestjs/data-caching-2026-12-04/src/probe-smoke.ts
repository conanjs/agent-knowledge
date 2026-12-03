import 'reflect-metadata';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Client } from 'pg';
import { PG, versions } from './common.js';

@Controller('greet') class GreetingController { @Get() get() { return { msg: 'hello' }; } }
@Module({ controllers: [GreetingController] }) class AppModule {}

async function main() {
  versions('@nestjs/core');
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const res = await fetch(`${await app.getUrl()}/greet`);
  console.log(res.status, await res.text());
  await app.close();
  const c = new Client({ connectionString: PG('lab') });
  await c.connect();
  console.log((await c.query('select version()')).rows[0].version);
  await c.end();
}
main();
