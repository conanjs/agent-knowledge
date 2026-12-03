import 'reflect-metadata';
import { Controller, Get, Inject, Injectable, Module, Post, Res } from '@nestjs/common';
import { APP_INTERCEPTOR, NestFactory } from '@nestjs/core';
import { CACHE_MANAGER, Cache, CacheInterceptor, CacheKey, CacheModule, CacheTTL } from '@nestjs/cache-manager';
import KeyvPostgres from '@keyv/postgres';
import { Keyv } from 'keyv';
import { caseRun, PG, show, versions } from './common.js';

let calls = 0;
@Controller('items')
class ItemsController {
  @Get() list() { return { n: ++calls }; }
  @Post() create() { return { n: ++calls }; }
  @Post('keyed') @CacheKey('keyed') keyed() { return { n: ++calls }; }
  @Get('long') @CacheTTL(2000) long() { return { n: ++calls }; }
  @Get('raw') raw(@Res() res: any) { res.json({ n: ++calls }); }
}

@Module({
  imports: [CacheModule.register({ ttl: 300 })],
  controllers: [ItemsController],
  providers: [{ provide: APP_INTERCEPTOR, useClass: CacheInterceptor }],
})
class HttpModule {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
class Money { constructor(public amount: number) {} }

function storeModule(useKeyvPg: boolean) {
  @Injectable() class Holder { constructor(@Inject(CACHE_MANAGER) readonly cache: Cache) {} }
  @Module({
    imports: [useKeyvPg
      ? CacheModule.registerAsync({ useFactory: () => ({ stores: [new Keyv({ store: new KeyvPostgres({ uri: PG('lab'), table: 'e2_cache' }) })] }) })
      : CacheModule.register()],
    providers: [Holder],
  }) class M {}
  return { M, Holder };
}

async function main() {
  versions('@nestjs/core', '@nestjs/cache-manager', 'cache-manager', 'keyv', '@keyv/postgres');
  await caseRun('1. CacheInterceptor bound globally, module ttl 300 ms', async () => {
    const app = await NestFactory.create(HttpModule, { logger: false });
    await app.listen(0);
    const url = await app.getUrl();
    const one = async (method: string, path: string) => { const r = await fetch(url + path, { method }); return `${method} ${path} ${r.status} ${await r.text()}`; };
    console.log(await one('GET', '/items'));
    console.log(await one('GET', '/items'));
    console.log(await one('GET', '/items?page=2'));
    await sleep(400);
    console.log('after 400 ms:', await one('GET', '/items'));
    console.log(await one('POST', '/items'));
    console.log(await one('POST', '/items'));
    console.log(await one('POST', '/items/keyed'));
    console.log(await one('POST', '/items/keyed'));
    console.log(await one('GET', '/items/long'));
    await sleep(400);
    console.log('after 400 ms (@CacheTTL(2000)):', await one('GET', '/items/long'));
    console.log(await one('GET', '/items/raw'));
    console.log(await one('GET', '/items/raw'));
    await app.close();
  });
  await caseRun('2. CACHE_MANAGER, default in-memory store', async () => {
    const { M, Holder } = storeModule(false);
    const a = await NestFactory.createApplicationContext(M, { logger: false });
    const b = await NestFactory.createApplicationContext(M, { logger: false });
    const ca = a.get(Holder).cache, cb = b.get(Holder).cache;
    show('get(missing)', String(await ca.get('missing')));
    const obj = { tags: ['a'], at: new Date('2026-12-04T00:00:00Z'), price: new Money(5) };
    await ca.set('obj', obj);
    obj.tags.push('changed-after-set');
    const got: any = await ca.get('obj');
    show('same reference returned', got === obj);
    show('tags after mutating the original', got.tags);
    show('at is a Date, price is a Money', [got.at instanceof Date, got.price instanceof Money]);
    await ca.set('ttl', 'v', 200); await sleep(300);
    show('set with ttl 200 ms, read after 300 ms', String(await ca.get('ttl')));
    await ca.set('shared', 'from-a');
    show('second application reads key set by the first', String(await cb.get('shared')));
    await a.close(); await b.close();
  });
  await caseRun('3. CACHE_MANAGER with a Keyv PostgreSQL store (@keyv/postgres)', async () => {
    const { M, Holder } = storeModule(true);
    const a = await NestFactory.createApplicationContext(M, { logger: false });
    const b = await NestFactory.createApplicationContext(M, { logger: false });
    const ca = a.get(Holder).cache, cb = b.get(Holder).cache;
    await ca.clear();
    const obj = { tags: ['a'], at: new Date('2026-12-04T00:00:00Z'), price: new Money(5) };
    await ca.set('obj', obj);
    const got: any = await ca.get('obj');
    show('same reference returned', got === obj);
    show('value read back', got);
    show('at is a Date, price is a Money', [got.at instanceof Date, got.price instanceof Money]);
    await ca.set('shared', 'from-a');
    show('second application reads key set by the first', String(await cb.get('shared')));
    await a.close(); await b.close();
  });
}
main();
