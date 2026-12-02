import 'reflect-metadata';
import { Controller, Get, Injectable, Module, Param, Post, Scope } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Mutex } from 'async-mutex';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

@Injectable()
class CounterService {
  count = 0;
  private mutex = new Mutex();
  incrementSync() { this.count += 1; }
  async incrementUnsafe() {
    const current = this.count;
    await sleep(1);
    this.count = current + 1;
  }
  async incrementLocked() {
    await this.mutex.runExclusive(async () => {
      const current = this.count;
      await sleep(1);
      this.count = current + 1;
    });
  }
}

@Injectable()
class UserFieldService {
  private currentUser = '';
  async viaField(user: string) {
    this.currentUser = user;
    await sleep(Math.floor(Math.random() * 6)); // 0-5 ms
    return this.currentUser;
  }
  async viaLocal(user: string) {
    const currentUser = user;
    await sleep(Math.floor(Math.random() * 6));
    return currentUser;
  }
}

let reqServiceCount = 0;
let reqControllerCount = 0;
@Injectable({ scope: Scope.REQUEST })
class RequestUserService {
  private currentUser = '';
  constructor() { reqServiceCount++; }
  async viaField(user: string) {
    this.currentUser = user;
    await sleep(Math.floor(Math.random() * 6));
    return this.currentUser;
  }
}

@Controller()
class CounterController {
  constructor(private readonly c: CounterService, private readonly u: UserFieldService) {}
  @Post('reset') reset() { this.c.count = 0; return {}; }
  @Get('count') get() { return { count: this.c.count }; }
  @Post('sync') sync() { this.c.incrementSync(); return {}; }
  @Post('unsafe') async unsafe() { await this.c.incrementUnsafe(); return {}; }
  @Post('locked') async locked() { await this.c.incrementLocked(); return {}; }
  @Get('field/:user') async field(@Param('user') user: string) { return { user: await this.u.viaField(user) }; }
  @Get('local/:user') async local(@Param('user') user: string) { return { user: await this.u.viaLocal(user) }; }
}

@Controller('scoped')
class ScopedController {
  constructor(private readonly r: RequestUserService) { reqControllerCount++; }
  @Get(':user') async field(@Param('user') user: string) { return { user: await this.r.viaField(user) }; }
}

@Module({ controllers: [CounterController, ScopedController], providers: [CounterService, UserFieldService, RequestUserService] })
class AppModule {}

async function main() {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
  for (const path of ['sync', 'unsafe', 'locked']) {
    for (let run = 1; run <= 3; run++) {
      await fetch(`${base}/reset`, { method: 'POST' });
      await Promise.all(Array.from({ length: 100 }, () => fetch(`${base}/${path}`, { method: 'POST' }).then((r) => r.text())));
      const { count } = await (await fetch(`${base}/count`)).json() as { count: number };
      console.log(`counter ${path} run ${run}: expected 100, observed ${count}`);
    }
  }
  for (const path of ['field', 'local', 'scoped']) {
    for (let run = 1; run <= 3; run++) {
      reqServiceCount = 0; reqControllerCount = 0;
      const results = await Promise.all(Array.from({ length: 200 }, async (_, i) => {
        const res = await fetch(`${base}/${path}/user${i}`);
        const body = await res.json() as { user: string };
        return body.user === `user${i}`;
      }));
      const wrong = results.filter((ok) => !ok).length;
      const extra = path === 'scoped' ? `; controllers constructed ${reqControllerCount}, services constructed ${reqServiceCount}` : '';
      console.log(`per-request ${path} run ${run}: 200 requests, wrong ${wrong}${extra}`);
    }
  }
  await app.close();
}
main();
