import 'reflect-metadata';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { versions } from './common.js';

@Controller('greet') class GreetingController { @Get() get() { return { msg: 'hello' }; } }
@Module({ controllers: [GreetingController] }) class AppModule {}

async function main() {
  versions('@nestjs/core');
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const res = await fetch(`${await app.getUrl()}/greet`);
  console.log(res.status, await res.text());
  await app.close();
}
main();
