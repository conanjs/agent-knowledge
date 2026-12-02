// Which termination requests run Nest's shutdown hooks? (finding N8, nest-overview review)
// Child mode: `node dist/probe-shutdown-signals.js child <log-file> [SIGNALS]` starts an HTTP app, calls
// enableShutdownHooks() (with the comma-separated SIGNALS if given, else Nest's default list), and appends
// every hook to <log-file>, because a terminated process cannot be relied on to flush stdout.
// Parent mode: `node dist/probe-shutdown-signals.js parent` forks a child per case and sends it
// subprocess.kill(signal). Console events (Ctrl+C, Ctrl+Break) are sent by send-console-ctrl.ps1 on Windows.
import 'reflect-metadata';
import { appendFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { BeforeApplicationShutdown, Controller, Get, Injectable, Module, OnApplicationShutdown, OnModuleDestroy } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

const [mode, logFile, signalList] = process.argv.slice(2);
const note = (s: string) => appendFileSync(logFile, `${s}\n`);

@Injectable()
class Hooks implements OnModuleDestroy, BeforeApplicationShutdown, OnApplicationShutdown {
  onModuleDestroy() { note('onModuleDestroy'); }
  beforeApplicationShutdown(signal?: string) { note(`beforeApplicationShutdown(${signal})`); }
  onApplicationShutdown(signal?: string) { note(`onApplicationShutdown(${signal})`); }
}
@Controller() class Ping { @Get() ping() { return 'ok'; } }
@Module({ controllers: [Ping], providers: [Hooks] }) class AppModule {}

async function child() {
  const signals = signalList ? signalList.split(',') : [];
  const write = process.stderr.write.bind(process.stderr);
  process.stderr.write = ((chunk: string | Uint8Array, ...rest: any[]) => { note(`stderr: ${String(chunk).trim().split('\n')[0]}`); return write(chunk, ...rest); }) as typeof process.stderr.write;
  const before = new Set(process.eventNames().map(String));
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
  try {
    app.enableShutdownHooks(signals, { useProcessExit: process.env.USE_PROCESS_EXIT === '1' });
  } catch (e) {
    note(`enableShutdownHooks threw: ${(e as Error).message}`);
  }
  await app.listen(0, '127.0.0.1');
  const added = process.eventNames().map(String).filter((n) => !before.has(n) && n.startsWith('SIG'));
  note(`ready pid=${process.pid} ${process.platform}-${process.arch} node ${process.version} listening on: ${added.join(',')}`);
  process.on('exit', (code) => note(`exit event code=${code}`));
  setInterval(() => {}, 1000); // keep running until terminated
}

async function parent() {
  const cases: { name: string; signals?: string; kill: NodeJS.Signals }[] = [
    { name: 'subprocess.kill(SIGTERM), default list', kill: 'SIGTERM' },
    { name: 'subprocess.kill(SIGINT), default list', kill: 'SIGINT' },
  ];
  console.log(`parent ${process.platform}-${process.arch} node ${process.version}`);
  for (const c of cases) {
    const file = join(tmpdir(), `nest-signal-${process.pid}-${cases.indexOf(c)}.log`);
    if (existsSync(file)) rmSync(file);
    const kid = spawn(process.execPath, [__filename, 'child', file, ...(c.signals ? [c.signals] : [])], { stdio: 'ignore' });
    for (let i = 0; i < 100 && !(existsSync(file) && readFileSync(file, 'utf8').includes('ready')); i++) await new Promise((r) => setTimeout(r, 100));
    const exited = new Promise<string>((r) => kid.on('exit', (code, sig) => r(`code=${code} signal=${sig}`)));
    kid.kill(c.kill);
    const how = await exited;
    await new Promise((r) => setTimeout(r, 300));
    const log = readFileSync(file, 'utf8').trim().split('\n');
    console.log(`case: ${c.name}\n  child exit: ${how}\n  child log: ${log.join(' | ')}`);
    rmSync(file);
  }
}

if (mode === 'child') child().catch((e) => { note(`error ${e}`); process.exit(1); });
else parent().catch((e) => { console.error(e); process.exit(1); });
