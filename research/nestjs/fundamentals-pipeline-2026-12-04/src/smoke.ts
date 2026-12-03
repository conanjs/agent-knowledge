import 'reflect-metadata';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
@Controller('greet') class C { @Get() get() { return { msg: 'hello' }; } }
@Module({ controllers: [C] }) class M {}
async function main() {
  const app = await NestFactory.create(M, { logger: false });
  await app.listen(0);
  const res = await fetch(`${await app.getUrl()}/greet`);
  console.log('node', process.version, 'nest', require('@nestjs/core/package.json').version, res.status, await res.text());
  await app.close();
}
main();
