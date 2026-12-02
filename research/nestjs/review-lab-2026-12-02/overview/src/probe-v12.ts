// Re-checks the v11 -> v12 items that versions-and-migration.md marks "Yes" (lab), and NB-2, NB-10, NB-12, NB-13, NB-15, NB-16.
import 'reflect-metadata';
import {
  BadRequestException, Body, Controller, Get, Inject, Injectable, Module, OnModuleInit, Post, Query, Scope,
  StandardSchemaValidationPipe, ValidationPipe, INestApplication,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { IsInt, IsString } from 'class-validator';
import { z } from 'zod';

const coreVer = require('@nestjs/core/package.json').version;
const zodVer = require('zod/package.json').version;
console.log('node', process.version, 'core', coreVer, 'zod', zodVer, 'format', typeof module !== 'undefined' ? 'CommonJS' : 'ESM');

class OrderDto { @IsString() customer: string; @IsInt() qty: number; }
class PageQuery { @IsInt() page: number; }
const zOrder = z.object({ customer: z.string(), qty: z.number().int().positive() });

@Controller()
class C {
  @Post('dto') dto(@Body() b: OrderDto) { return { isInstance: b instanceof OrderDto, body: b }; }
  @Post('zod') zod(@Body({ schema: zOrder }) b: unknown) { return { body: b }; }
  @Get('page') page(@Query() q: PageQuery) { return { page: q.page, type: typeof q.page }; }
  @Get('weak') weak() { throw new BadRequestException('Password is too weak', { errorCode: 'WEAK_PASSWORD' }); }
  @Get('plain') plain() { throw new Error('secret detail'); }
}

const log: string[] = [];
const t0 = Date.now();
const mark = (s: string) => log.push(`${String(Date.now() - t0).padStart(4)} ms ${s}`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
@Injectable() class Pool implements OnModuleInit { async onModuleInit() { mark('Pool start'); await sleep(50); mark('Pool end'); } }
@Injectable() class Clock implements OnModuleInit { async onModuleInit() { mark('Clock start'); await sleep(50); mark('Clock end'); } }
@Injectable() class Repo implements OnModuleInit { constructor(readonly p: Pool) {} async onModuleInit() { mark('Repo start (depends on Pool)'); } }

let reqInstances = 0, reqInits = 0;
@Injectable({ scope: Scope.REQUEST }) class PerReq implements OnModuleInit {
  constructor() { reqInstances++; }
  onModuleInit() { reqInits++; }
  v() { return 'ok'; }
}
@Controller('rs') class RS { constructor(private readonly p: PerReq) {} @Get() get() { return this.p.v(); } }

@Controller('tok') class Tok { constructor(@Inject('TAX') private readonly tax: number) {} @Get() get() { return { tax: this.tax }; } }

@Module({
  controllers: [C, RS, Tok],
  providers: [Pool, Clock, Repo, PerReq, { provide: 'TAX', useValue: 0.1 }, { provide: 'TAX', useValue: 0.2 }],
})
class AppModule {}

async function run(name: string, setup: (app: INestApplication) => void, calls: Array<[string, string, unknown?]>) {
  const warnings: string[] = [];
  const app = await NestFactory.create(AppModule, {
    logger: { log() {}, error(m: unknown) { warnings.push('error: ' + String(m)); }, warn(m: unknown) { warnings.push('warn: ' + String(m)); }, debug() {}, verbose() {} },
  });
  setup(app);
  await app.listen(0);
  const url = await app.getUrl();
  console.log(`--- ${name}`);
  for (const [method, path, body] of calls) {
    const res = await fetch(url + path, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    console.log(method, path, res.status, await res.text());
  }
  await app.close();
  if (warnings.length) console.log('logger warnings/errors:', warnings.length, warnings.map((w) => w.slice(0, 80)).join(' | '));
}

async function main() {
  const good = { customer: 'c1', qty: 2, isAdmin: true };
  const bad = { customer: 7, qty: 0 };
  await run('no pipe', () => {}, [['POST', '/dto', bad], ['POST', '/dto', good], ['GET', '/tok'], ['GET', '/weak'], ['GET', '/plain']]);
  console.log('hook order (first app):'); for (const l of log) console.log('  ', l);
  await run('ValidationPipe whitelist+transform', (a) => a.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true })),
    [['POST', '/dto', good], ['GET', '/page?page=2']]);
  await run('ValidationPipe default errorFormat', (a) => a.useGlobalPipes(new ValidationPipe()), [['POST', '/dto', bad]]);
  await run("ValidationPipe errorFormat 'list'", (a) => a.useGlobalPipes(new ValidationPipe({ errorFormat: 'list' })), [['POST', '/dto', bad]]);
  await run("ValidationPipe errorFormat 'grouped'", (a) => a.useGlobalPipes(new ValidationPipe({ errorFormat: 'grouped' })), [['POST', '/dto', bad]]);
  await run('StandardSchemaValidationPipe + zod', (a) => a.useGlobalPipes(new StandardSchemaValidationPipe()), [['POST', '/zod', good], ['POST', '/zod', bad]]);
  reqInstances = 0; reqInits = 0;
  await run('request-scoped onModuleInit', () => {}, [['GET', '/rs'], ['GET', '/rs'], ['GET', '/rs']]);
  console.log('request-scoped instances', reqInstances, 'onModuleInit calls', reqInits);
}
main().catch((e) => { console.error('FAILED', e); process.exit(1); });
