// Child process for E5: starts one program in-process and prints which packages it loaded.
// Each root module is required only in its own branch, so the list shows what that program pulls in.
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { labVars } from './common';

async function main(): Promise<void> {
  const which = process.argv[2];
  let close: () => Promise<void>;
  if (which === 'api') {
    const { ApiModule } = await import('../src/api.module.js');
    const { setUpApi } = await import('../src/api.setup.js');
    const app = await NestFactory.create<NestExpressApplication>(ApiModule.forRoot(labVars), { logger: false });
    setUpApi(app);
    await app.init();
    close = () => app.close();
  } else {
    const { WorkerModule } = await import('../src/worker.module.js');
    const ctx = await NestFactory.createApplicationContext(WorkerModule.forRoot(labVars), { logger: false });
    console.log(`worker: providers of HTTP in the container: HttpAdapterHost.httpAdapter = ${String((ctx.get(HttpAdapterHost, { strict: false }) as { httpAdapter?: unknown }).httpAdapter)}`);
    close = () => ctx.close();
  }
  const loaded = new Set<string>();
  for (const file of Object.keys(require.cache)) {
    const m = /node_modules[\\/](?:\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/])?((?:@[^\\/]+[\\/])?[^\\/]+)[\\/]/.exec(file);
    if (m) loaded.add(m[1].replace('\\', '/'));
  }
  const watch = ['express', 'body-parser', '@nestjs/websockets', 'ws', 'class-validator', 'ioredis', 'pg', 'typeorm'];
  console.log(`${which}: ${loaded.size} packages loaded; ` + watch.map((name) => `${name}=${loaded.has(name) ? 'yes' : 'no'}`).join(' '));
  const t0 = Date.now();
  await close();
  console.log(`${which}: close() resolved after ${Date.now() - t0} ms; the process then exits by itself (no process.exit() call)`);
}
import { HttpAdapterHost } from '@nestjs/core';
void main();
