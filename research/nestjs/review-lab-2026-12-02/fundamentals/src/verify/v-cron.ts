// Verify pass (2026-12-02): @Cron/@Interval/@Timeout on a provider that injects a request-scoped one.
import 'reflect-metadata';
import { Injectable, Module, Scope } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Cron, Interval, ScheduleModule, Timeout } from '@nestjs/schedule';

let runs = 0; let staticRuns = 0;
@Injectable({ scope: Scope.REQUEST }) class UnitOfWork {}
@Injectable()
class Jobs {
  constructor(private readonly uow: UnitOfWork) {}
  @Cron('* * * * * *') everySecond() { runs++; console.log('cron ran'); }
  @Interval(200) tick() { runs++; console.log('interval ran'); }
  @Timeout(100) once() { runs++; console.log('timeout ran'); }
}
@Injectable()
class StaticJobs {
  @Interval(200) tick() { staticRuns++; }
}
@Module({ imports: [ScheduleModule.forRoot()], providers: [UnitOfWork, Jobs, StaticJobs] })
class AppModule {}

(async () => {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['warn', 'error'] });
  await new Promise(r => setTimeout(r, 2500));
  console.log(`after 2.5 s: Jobs runs=${runs}, StaticJobs interval runs=${staticRuns}`);
  await app.close();
})();
