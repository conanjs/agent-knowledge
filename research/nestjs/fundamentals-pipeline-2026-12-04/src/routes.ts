import 'reflect-metadata';
import { Controller, Get, Module, Param } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { call, CaptureLogger, header, section, tryCase } from './util';

@Controller('users')
class UsersController {
  @Get(':id') findOne(@Param('id') id: string) { return `findOne(id=${id})`; }
  @Get('me') findMe() { return 'findMe()'; }
}
@Controller('files')
class FilesController {
  @Get('*') any() { return 'wildcard'; }
}
@Module({ controllers: [UsersController, FilesController] }) class ShadowApp {}

@Controller('dup')
class DupA { @Get('x') a() { return 'A'; } }
@Controller('dup')
class DupB { @Get('x') b() { return 'B'; } }
@Module({ controllers: [DupA, DupB] }) class DupApp {}

@Controller('names')
class NamesController {
  @Get(':id') byId(@Param('id') id: string) { return `byId(${id})`; }
  @Get(':username') byName(@Param('username') u: string) { return `byName(${u})`; }
}
@Module({ controllers: [NamesController] }) class NamesApp {}

async function run(label: string, module: any, opts: any, fastify: boolean, paths: string[]) {
  section(label);
  await tryCase(async () => {
    const app = fastify
      ? await NestFactory.create(module, new FastifyAdapter(), { logger: new CaptureLogger(), abortOnError: false, ...opts })
      : await NestFactory.create(module, { logger: new CaptureLogger(), abortOnError: false, ...opts });
    try {
      await app.listen(0, '127.0.0.1');
      const base = await app.getUrl();
      for (const p of paths) await call(base, 'GET', p);
    } finally { await app.close(); }
  });
}

async function main() {
  header('routes', ['@nestjs/core', '@nestjs/platform-express', '@nestjs/platform-fastify', 'express', 'fastify']);
  const p = ['/users/me', '/users/42', '/files/a/b.txt'];
  await run('express, defaults', ShadowApp, {}, false, p);
  await run("express, routeResolutionStrategy: 'specificity'", ShadowApp, { routeResolutionStrategy: 'specificity' }, false, p);
  await run("express, routeConflictPolicy: { shadow: 'warn' }", ShadowApp, { routeConflictPolicy: { shadow: 'warn' } }, false, ['/users/me']);
  await run("express, routeConflictPolicy: { shadow: 'error' }", ShadowApp, { routeConflictPolicy: { shadow: 'error' } }, false, ['/users/me']);
  await run('express, duplicate routes, defaults', DupApp, {}, false, ['/dup/x']);
  await run("express, duplicate routes, routeConflictPolicy: { duplicate: 'error' }", DupApp, { routeConflictPolicy: { duplicate: 'error' } }, false, ['/dup/x']);
  await run('fastify, defaults', ShadowApp, {}, true, p);
  await run("fastify, routeConflictPolicy: { shadow: 'warn' }", ShadowApp, { routeConflictPolicy: { shadow: 'warn' } }, true, ['/users/me']);
  await run("fastify, :id and :username, routeConflictPolicy: { shadow: 'warn' }", NamesApp, { routeConflictPolicy: { shadow: 'warn' } }, true, ['/names/ann']);
  await run("express, :id and :username, routeConflictPolicy: { shadow: 'warn' }", NamesApp, { routeConflictPolicy: { shadow: 'warn' } }, false, ['/names/ann']);
  await run("fastify, duplicate routes, routeConflictPolicy: { duplicate: 'error' }", DupApp, { routeConflictPolicy: { duplicate: 'error' } }, true, ['/dup/x']);
}
main();
