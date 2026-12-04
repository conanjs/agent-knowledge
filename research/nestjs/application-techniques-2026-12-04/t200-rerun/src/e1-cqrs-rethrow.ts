// T-200 L7 case E1: a CQRS event handler that throws, with and without CqrsModule.forRoot({ rethrowUnhandled: true }).
// Usage: node dist/e1-cqrs-rethrow.js <mode>
//   control          rethrowUnhandled not set (the original lab's setup), process listeners installed
//   sync-observe     rethrowUnhandled: true, the handler throws synchronously, process listeners installed
//   async-observe    rethrowUnhandled: true, the handler is async and rejects, process listeners installed
//   sync-default     rethrowUnhandled: true, sync throw, NO process listeners (what a default Node.js process does)
//   async-default    rethrowUnhandled: true, async rejection, NO process listeners
// Each step prints one line at once (not buffered), so the output shows how far the process got.
import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  AggregateRoot, CommandBus, CommandHandler, CqrsModule, EventBus, EventPublisher, EventsHandler, ICommandHandler,
  IEventHandler, UnhandledExceptionBus,
} from '@nestjs/cqrs';
import { CaptureLogger, header, section, sleep } from './util';

const mode = process.argv[2] ?? 'control';
const MODES = ['control', 'sync-observe', 'async-observe', 'sync-default', 'async-default'];
if (!MODES.includes(mode)) { console.log(`unknown mode ${mode}`); process.exit(2); }
const rethrow = mode !== 'control';
const asyncHandler = mode.startsWith('async');
const observe = !mode.endsWith('-default');

let seq = 0;
const say = (s: string) => console.log(`[${++seq}] ${s}`);

if (observe) {
  process.on('uncaughtException', (e, origin) =>
    say(`process 'uncaughtException' (origin=${origin}): ${e?.constructor?.name}: ${e?.message} | stack: ${String(e?.stack).split('\n').slice(1, 3).map((l) => l.trim()).join(' / ')}`));
  process.on('unhandledRejection', (r: any) => say(`process 'unhandledRejection': ${r?.constructor?.name}: ${r?.message}`));
}

class PaymentFailedEvent { constructor(readonly paymentId: string) {} }
class Payment extends AggregateRoot {
  constructor(readonly id: string) { super(); }
  fail() { this.apply(new PaymentFailedEvent(this.id)); }
}
class FailPaymentCommand { constructor(readonly paymentId: string) {} }

@CommandHandler(FailPaymentCommand)
class FailPaymentHandler implements ICommandHandler<FailPaymentCommand> {
  constructor(private readonly publisher: EventPublisher) {}
  async execute(cmd: FailPaymentCommand) {
    const p = this.publisher.mergeObjectContext(new Payment(cmd.paymentId));
    p.fail();
    say(`command handler ${cmd.paymentId}: before commit()`);
    p.commit();
    say(`command handler ${cmd.paymentId}: commit() returned`);
    return { paymentId: cmd.paymentId, status: 'failed-recorded' };
  }
}

let failingCalls = 0, healthyCalls = 0;
@EventsHandler(PaymentFailedEvent)
class FailingHandler implements IEventHandler<PaymentFailedEvent> {
  handle(e: PaymentFailedEvent): any {
    failingCalls++;
    say(`FailingHandler call #${failingCalls} for ${e.paymentId} (${asyncHandler ? 'async, rejects after 10 ms' : 'sync throw'})`);
    if (asyncHandler) return sleep(10).then(() => { throw new Error(`handler failed for ${e.paymentId}`); });
    throw new Error(`handler failed for ${e.paymentId}`);
  }
}
@EventsHandler(PaymentFailedEvent)
class HealthyHandler implements IEventHandler<PaymentFailedEvent> {
  handle(e: PaymentFailedEvent) { healthyCalls++; say(`HealthyHandler call #${healthyCalls} for ${e.paymentId}`); }
}

@Module({
  imports: [rethrow ? CqrsModule.forRoot({ rethrowUnhandled: true }) : CqrsModule.forRoot()],
  providers: [FailPaymentHandler, FailingHandler, HealthyHandler],
})
class AppModule {}

async function main() {
  header('e1-cqrs-rethrow', ['@nestjs/cqrs', '@nestjs/core', 'rxjs']);
  console.log(`# mode ${mode} | rethrowUnhandled ${rethrow ? 'true' : 'not set'} | handler ${asyncHandler ? 'async' : 'sync'} | process listeners ${observe ? 'installed' : 'none'}`);
  const app = await NestFactory.createApplicationContext(AppModule, { logger: new CaptureLogger() });
  await app.init();
  const commandBus = app.get(CommandBus);
  app.get(UnhandledExceptionBus).subscribe((info) =>
    say(`UnhandledExceptionBus: ${(info.exception as Error).message} (cause ${(info.cause as object).constructor.name})`));

  section('1. commandBus.execute(FailPaymentCommand p-1): the aggregate commits PaymentFailedEvent');
  try {
    const r = await commandBus.execute(new FailPaymentCommand('p-1'));
    say(`execute() resolved with ${JSON.stringify(r)}`);
  } catch (e: any) {
    say(`execute() rejected: ${e?.constructor?.name}: ${e?.message}`);
  }
  await sleep(200);
  say(`after 200 ms: process alive; FailingHandler calls ${failingCalls}, HealthyHandler calls ${healthyCalls}`);

  section('2. a second command p-2, same event type: which handlers still receive it?');
  try {
    const r = await commandBus.execute(new FailPaymentCommand('p-2'));
    say(`execute() resolved with ${JSON.stringify(r)}`);
  } catch (e: any) {
    say(`execute() rejected: ${e?.constructor?.name}: ${e?.message}`);
  }
  await sleep(200);
  say(`after 200 ms: FailingHandler calls ${failingCalls}, HealthyHandler calls ${healthyCalls}`);

  section('3. eventBus.publish(PaymentFailedEvent p-3) directly');
  try { app.get(EventBus).publish(new PaymentFailedEvent('p-3')); say('publish() returned without throwing'); }
  catch (e: any) { say(`publish() threw: ${e?.constructor?.name}: ${e?.message}`); }
  await sleep(200);
  say(`after 200 ms: FailingHandler calls ${failingCalls}, HealthyHandler calls ${healthyCalls}`);

  await app.close();
  say('app.close() done; end of main()');
}
main();
