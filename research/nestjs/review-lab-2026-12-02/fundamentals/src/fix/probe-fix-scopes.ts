// Fix-pass probe (2026-12-02): what INQUIRER injects, and app.get() on a request-scoped provider
// with the default abortOnError (true) inside try/catch.
import 'reflect-metadata';
import { Inject, Injectable, Module, Scope } from '@nestjs/common';
import { INQUIRER, NestFactory } from '@nestjs/core';

@Injectable({ scope: Scope.TRANSIENT })
class OwnedLogger {
  constructor(@Inject(INQUIRER) public readonly parent: object) {}
}

@Injectable()
class InvoiceService {
  constructor(public readonly log: OwnedLogger) {}
}

@Injectable({ scope: Scope.REQUEST })
class UnitOfWork {}

@Module({ providers: [OwnedLogger, InvoiceService, UnitOfWork] })
class AppModule {}

async function main() {
  const mode = process.argv[2] ?? 'inquirer';
  const app = await NestFactory.create(AppModule, { logger: false });
  if (mode === 'inquirer') {
    const inv = app.get(InvoiceService);
    const p: any = inv.log.parent;
    console.log(
      `INQUIRER: typeof=${typeof p}; === InvoiceService class: ${p === InvoiceService}; ` +
        `=== the InvoiceService instance: ${p === inv}; instanceof InvoiceService: ${p instanceof InvoiceService}; ` +
        `constructor.name=${p?.constructor?.name}`,
    );
  } else {
    try {
      app.get(UnitOfWork);
      console.log('app.get returned');
    } catch (e: any) {
      console.log(`caught: ${e?.constructor?.name}`);
    }
    console.log('after try/catch');
  }
  await app.close();
}
main();
