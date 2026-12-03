// What happens to a field-based (request-scoped) unit of work used from a @Cron job.
import 'reflect-metadata';
import { Injectable, Module, Scope } from '@nestjs/common';
import { ContextIdFactory, ModuleRef, NestFactory } from '@nestjs/core';
import { Cron, ScheduleModule } from '@nestjs/schedule';
import { sleep, versions } from './common.js';

let built = 0; const runs = { injected: 0, resolved: 0 };

@Injectable({ scope: Scope.REQUEST })
class UnitOfWork { constructor() { built++; } id = built; }

@Injectable()
class JobWithInjectedUow {
  constructor(private readonly uow: UnitOfWork) {}
  @Cron('* * * * * *', { name: 'injected' }) tick() { runs.injected++; }
}

@Injectable()
class JobWithResolvedUow {
  constructor(private readonly moduleRef: ModuleRef) {}
  @Cron('* * * * * *', { name: 'resolved' }) async tick() {
    const uow = await this.moduleRef.resolve(UnitOfWork, ContextIdFactory.create());
    runs.resolved++; void uow;
  }
}

@Module({ imports: [ScheduleModule.forRoot()], providers: [UnitOfWork, JobWithInjectedUow, JobWithResolvedUow] })
class AppModule {}

async function main() {
  console.log(versions());
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  await sleep(3200);
  await app.close();
  console.log(`after ~3 s: runs of the job that injects the request-scoped unit of work = ${runs.injected}; runs of the job that resolves it with a context id = ${runs.resolved}; UnitOfWork instances built = ${built}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
