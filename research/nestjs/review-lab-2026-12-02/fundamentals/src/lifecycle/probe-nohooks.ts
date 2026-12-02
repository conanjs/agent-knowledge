import 'reflect-metadata';
import { Injectable, Module, OnApplicationShutdown, OnModuleDestroy } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { fork } from 'node:child_process';

@Injectable() class Pool implements OnModuleDestroy, OnApplicationShutdown {
  onModuleDestroy() { console.log('Pool.onModuleDestroy'); }
  onApplicationShutdown(s?: string) { console.log(`Pool.onApplicationShutdown(${s})`); }
}
@Module({ providers: [Pool] }) class AppModule {}

async function main() {
  if (process.argv[2] === 'child') {
    const app = await NestFactory.create(AppModule, { logger: false });
    await app.listen(0);
    process.on('exit', c => console.log(`exit listener ran, code=${c}`));
    console.log('child: no enableShutdownHooks(), sending SIGTERM to self');
    process.kill(process.pid, 'SIGTERM');
    return;
  }
  const child = fork(__filename, ['child']);
  child.on('exit', (code, signal) => console.log(`parent sees exit code=${code} signal=${signal}`));
}
main();
