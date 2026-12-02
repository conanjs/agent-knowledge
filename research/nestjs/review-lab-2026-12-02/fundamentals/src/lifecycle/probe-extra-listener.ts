import 'reflect-metadata';
import { Injectable, Module, OnApplicationShutdown } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { fork } from 'node:child_process';

@Injectable() class Pool implements OnApplicationShutdown {
  onApplicationShutdown(s?: string) { console.log(`child: Pool.onApplicationShutdown(${s})`); }
}
@Module({ providers: [Pool] }) class AppModule {}

async function main() {
  if (process.argv[2] === 'child') {
    process.on('SIGTERM', () => console.log('child: another library\'s SIGTERM listener ran'));
    setInterval(() => {}, 1000); // something else keeps the event loop alive (a timer, a pool, a socket)
    const app = await NestFactory.create(AppModule, { logger: false });
    app.enableShutdownHooks();
    await app.listen(0);
    process.send!('sending SIGTERM');
    process.kill(process.pid, 'SIGTERM');
    return;
  }
  const child = fork(__filename, ['child']);
  let exited = false;
  child.on('exit', (code, signal) => { exited = true; console.log(`parent: child exit code=${code} signal=${signal}`); });
  child.on('message', () => setTimeout(() => { if (!exited) { console.log('parent: child still running 3 s after SIGTERM; killing it'); child.kill('SIGKILL'); } }, 3000));
}
main();
