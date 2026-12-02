import 'reflect-metadata';
import { Controller, Get, Inject, Injectable, Module, OnModuleInit, Param, Post, Scope } from '@nestjs/common';
import { ContextIdFactory, INQUIRER, ModuleRef, NestFactory, REQUEST } from '@nestjs/core';

const built: Record<string, number> = {};
const count = (name: string) => { built[name] = (built[name] ?? 0) + 1; };

// ---------- A: bubbling ----------
@Injectable({ scope: Scope.REQUEST }) class UnitOfWork { constructor() { count('UnitOfWork'); } }
@Injectable() class DocRepository { constructor(readonly uow: UnitOfWork) { count('DocRepository'); } }
@Injectable() class SubmitService { constructor(readonly repo: DocRepository) { count('SubmitService'); } }
@Controller('submit') class SubmitController {
  constructor(readonly svc: SubmitService) { count('SubmitController'); }
  @Post(':ref') submit(@Param('ref') ref: string) { return { ref }; }
}
@Injectable() class Bystander { constructor() { count('Bystander'); } }

// ---------- B: transient + INQUIRER ----------
let loggerSeq = 0;
@Injectable({ scope: Scope.TRANSIENT }) class OwnedLogger {
  readonly id = ++loggerSeq;
  readonly owner: string;
  constructor(@Inject(INQUIRER) parent: object) { this.owner = parent?.constructor?.name; }
}
@Injectable() class InvoiceService { constructor(readonly log: OwnedLogger) { count('InvoiceService'); } }
@Injectable() class PaymentService { constructor(readonly log: OwnedLogger) { count('PaymentService'); } }

// ---------- C: onModuleInit on a request-scoped provider ----------
let initCalls = 0;
@Injectable({ scope: Scope.REQUEST }) class ScopedWithInit implements OnModuleInit {
  constructor() { count('ScopedWithInit'); }
  onModuleInit() { initCalls++; }
}
@Controller('init') class InitController {
  constructor(readonly s: ScopedWithInit) {}
  @Get() get() { return { ok: true }; }
}

// ---------- D: request-scoped provider with REQUEST injected ----------
@Injectable({ scope: Scope.REQUEST }) class NeedsRequest { constructor(@Inject(REQUEST) readonly req: any) {} }

@Module({
  controllers: [SubmitController, InitController],
  providers: [UnitOfWork, DocRepository, SubmitService, Bystander, OwnedLogger, InvoiceService, PaymentService, ScopedWithInit, NeedsRequest],
})
class AppModule {}

async function main() {
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  await app.listen(0);
  const url = await app.getUrl();
  const before = { ...built };
  console.log(`constructed at startup: ${JSON.stringify(before)}`);
  for (const k of Object.keys(built)) built[k] = 0;

  await Promise.all([1, 2, 3, 4, 5].map(i => fetch(`${url}/submit/r${i}`, { method: 'POST' }).then(r => r.text())));
  console.log(`A: constructed during 5 concurrent POST /submit/:ref: ${JSON.stringify(built)}`);

  const inv = app.get(InvoiceService), pay = app.get(PaymentService);
  console.log(`B: InvoiceService logger id=${inv.log.id} owner=${inv.log.owner}; PaymentService logger id=${pay.log.id} owner=${pay.log.owner}; InvoiceService singleton: ${app.get(InvoiceService) === inv}`);

  for (const k of Object.keys(built)) built[k] = 0;
  for (let i = 0; i < 3; i++) await fetch(`${url}/init`).then(r => r.text());
  console.log(`C: ScopedWithInit constructed ${built.ScopedWithInit ?? 0} times for 3 requests; onModuleInit ran ${initCalls} times`);

  try { app.get(UnitOfWork); console.log('D: app.get(UnitOfWork) returned'); }
  catch (e: any) { console.log(`D: app.get(UnitOfWork) -> ${e.constructor.name}: ${e.message}`); }
  const moduleRef = app.get(ModuleRef);
  const ctxId = ContextIdFactory.create();
  const u1 = await moduleRef.resolve(UnitOfWork, ctxId);
  const u2 = await moduleRef.resolve(UnitOfWork, ctxId);
  console.log(`D: moduleRef.resolve(UnitOfWork, contextId) twice -> same instance: ${u1 === u2}, instance of UnitOfWork: ${u1 instanceof UnitOfWork}`);
  const nr = await moduleRef.resolve(NeedsRequest, ContextIdFactory.create());
  console.log(`D: NeedsRequest.req with a manual context id: ${nr.req}`);
  await app.close();
}
main();
