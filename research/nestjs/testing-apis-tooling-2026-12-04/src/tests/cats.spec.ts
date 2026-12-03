// Runs unchanged under Jest (compiled JS in dist/) and Vitest (dist/ JS, or src/ TS directly) with globals on.
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { CapturingLogger, Test } from '@nestjs/testing';
import { CatsController, CatsModule, CatsService } from '../cats.js';

declare const describe: any, it: any, expect: any, afterAll: any;

describe('NestJS testing utilities', () => {
  it('A: real module, controller resolved by constructor type', async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [CatsController], providers: [CatsService] }).compile();
    const controller = moduleRef.get(CatsController);
    expect(await controller.findAll()).toEqual({ data: ['Tom'] });
  });

  it('B: overrideProvider().useValue() replaces the service', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [CatsModule] })
      .overrideProvider(CatsService).useValue({ findAll: async () => ['fake'] }).compile();
    expect(await moduleRef.get(CatsController).findAll()).toEqual({ data: ['fake'] });
  });

  it('C: useMocker() supplies the missing dependency', async () => {
    const seen: unknown[] = [];
    const moduleRef = await Test.createTestingModule({ controllers: [CatsController] })
      .useMocker((token) => { seen.push(typeof token === 'function' ? token.name : token); return { findAll: async () => ['mocked'] }; })
      .compile();
    expect(seen).toEqual(['CatsService']);
    expect(await moduleRef.get(CatsController).findAll()).toEqual({ data: ['mocked'] });
  });

  it('D: a missing provider fails compile() with the resolution error', async () => {
    await expect(Test.createTestingModule({ controllers: [CatsController] }).compile())
      .rejects.toThrow(/can't resolve dependencies of the CatsController \(\?\)/);
  });

  it('E: CapturingLogger records the service warning', async () => {
    const logger = new CapturingLogger();
    const moduleRef = await Test.createTestingModule({ providers: [CatsService] }).setLogger(logger).compile();
    await moduleRef.get(CatsService).findAll();
    const entry = logger.assertLogged({ level: 'warn', context: 'CatsService', message: /retrying/ });
    console.log('E captured:', JSON.stringify({ level: entry.level, context: entry.context, message: entry.message }));
    logger.assertNotLogged({ level: 'error' });
    expect(() => logger.assertNotLogged({ level: 'warn' })).toThrow();
  });

  let app: INestApplication;
  it('F: e2e with supertest on createNestApplication()', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [CatsModule] })
      .overrideProvider(CatsService).useValue({ findAll: async () => ['e2e'] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    await request(app.getHttpServer()).get('/cats').expect(200).expect({ data: ['e2e'] });
    await request(app.getHttpServer()).get('/dogs').expect(404);
  });
  afterAll(async () => { await app?.close(); });
});
