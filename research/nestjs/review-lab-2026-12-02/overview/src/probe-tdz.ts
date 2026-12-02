import 'reflect-metadata';
import { Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

@Injectable() class AService { constructor(readonly b: BService) {} }
@Injectable() class BService { constructor(readonly a: AService) {} }
@Module({ providers: [AService, BService] }) class AppModule {}

async function main() {
  console.log('file loaded; creating app');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  await app.close();
}
main().catch((e) => console.log('caught:', e.message));
