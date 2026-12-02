import 'reflect-metadata';
import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

@Injectable() class GreetingService { greet() { return 'hello'; } }
@Controller('greet') class GreetingController {
  constructor(private readonly svc: GreetingService) {}
  @Get() get() { return { msg: this.svc.greet() }; }
}
@Module({ controllers: [GreetingController], providers: [GreetingService] }) class AppModule {}

async function main() {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const res = await fetch(`${await app.getUrl()}/greet`);
  console.log(res.status, await res.text());
  await app.close();
}
main();
