// Several Nest applications in one process, each with enableShutdownHooks() (finding N8, nest-overview review).
// Creates N application contexts one after another and reports the first process 'warning' event.
import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

@Module({}) class AppModule {}

async function main() {
  const n = Number(process.argv[2] ?? 12);
  console.log(`${process.platform}-${process.arch} node ${process.version}; apps: ${n}; events.defaultMaxListeners: ${(await import('node:events')).default.defaultMaxListeners}`);
  let created = 0;
  const warnings: string[] = [];
  process.on('warning', (w) => warnings.push(`after app ${created}: ${w.name}: ${w.message}`));
  const apps = [];
  for (let i = 0; i < n; i++) {
    const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
    app.enableShutdownHooks();
    apps.push(app);
    created++;
    await new Promise((r) => setImmediate(r));
  }
  await new Promise((r) => setTimeout(r, 50));
  console.log(`SIGTERM listeners: ${process.listenerCount('SIGTERM')}; SIGINT listeners: ${process.listenerCount('SIGINT')}`);
  console.log(warnings.length ? warnings.join('\n') : 'no warning');
  for (const app of apps) await app.close();
  console.log(`after close(): SIGTERM listeners: ${process.listenerCount('SIGTERM')}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
