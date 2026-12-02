// Verify pass (2026-12-02): INQUIRER value, app.get() on a request-scoped provider, ModuleRef.resolve() and REQUEST.
import 'reflect-metadata';
import { Inject, Injectable, Module, Scope } from '@nestjs/common';
import { ContextIdFactory, INQUIRER, ModuleRef, NestFactory, REQUEST } from '@nestjs/core';

@Injectable({ scope: Scope.TRANSIENT })
class OwnedLogger {
  constructor(@Inject(INQUIRER) public readonly parent: any) {}
}
@Injectable()
class InvoiceService {
  constructor(public readonly log: OwnedLogger) {}
}
@Injectable({ scope: Scope.REQUEST })
class NeedsRequest {
  constructor(@Inject(REQUEST) public readonly req: any) {}
}
@Module({ providers: [OwnedLogger, InvoiceService, NeedsRequest] })
class AppModule {}

async function main() {
  const mode = process.argv[2] ?? 'inquirer';
  if (mode === 'inquirer') {
    const app = await NestFactory.create(AppModule, { logger: false });
    const inv = app.get(InvoiceService);
    const p = inv.log.parent;
    console.log(`typeof=${typeof p} isClass=${p === InvoiceService} sameAsAppGet=${p === inv} instanceof=${p instanceof InvoiceService} ctorName=${p?.constructor?.name} ownKeys=${JSON.stringify(Object.keys(p))} appGetKeys=${JSON.stringify(Object.keys(inv))}`);
    const ref = app.get(ModuleRef);
    const ctx = ContextIdFactory.create();
    const a = await ref.resolve(NeedsRequest, ctx);
    console.log(`resolve manual ctx: req=${a.req}`);
    const ctx2 = ContextIdFactory.create();
    ref.registerRequestByContextId({ marker: 'my-req' }, ctx2);
    const b = await ref.resolve(NeedsRequest, ctx2);
    console.log(`resolve after registerRequestByContextId: req=${JSON.stringify(b.req)}`);
    await app.close();
    return;
  }
  // mode 'appget-default' or 'appget-noabort'
  const app = await NestFactory.create(AppModule, mode === 'appget-noabort' ? { abortOnError: false } : {});
  process.on('exit', c => console.log(`exit event, code=${c}`));
  try {
    app.get(NeedsRequest);
    console.log('app.get returned');
  } catch (e: any) {
    console.log(`caught ${e?.constructor?.name}`);
  }
  console.log('after try/catch');
  await app.close();
}
main();
