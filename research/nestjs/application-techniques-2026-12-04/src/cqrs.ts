import 'reflect-metadata';
import { Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  AggregateRoot, Command, CommandBus, CommandHandler, CqrsModule, EventPublisher, EventsHandler, ICommandHandler,
  IEventHandler, IQueryHandler, ofType, Query, QueryBus, QueryHandler, Saga, UnhandledExceptionBus,
} from '@nestjs/cqrs';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { CaptureLogger, header, section, sleep, tryCase } from './util';

const log: string[] = [];
class OrderPlacedEvent { constructor(readonly orderId: string) {} }
class PaymentFailedEvent { constructor(readonly orderId: string) {} }
class Order extends AggregateRoot {
  constructor(readonly id: string) { super(); }
  place() { this.apply(new OrderPlacedEvent(this.id)); }
}
class PlaceOrderCommand extends Command<{ orderId: string }> { constructor(readonly orderId: string) { super(); } }
class SendReceiptCommand { constructor(readonly orderId: string) {} }
class UnhandledCommand { }
class GetOrderQuery extends Query<{ id: string; status: string }> { constructor(readonly id: string) { super(); } }

@CommandHandler(PlaceOrderCommand)
class PlaceOrderHandler implements ICommandHandler<PlaceOrderCommand> {
  constructor(private readonly publisher: EventPublisher) {}
  async execute(cmd: PlaceOrderCommand) {
    const order = this.publisher.mergeObjectContext(new Order(cmd.orderId));
    order.place();
    log.push(`command handler: applied, before commit (uncommitted=${order.getUncommittedEvents().length})`);
    const r = order.commit();
    log.push(`command handler: commit() returned ${JSON.stringify(r)} (isArray=${Array.isArray(r)}); uncommitted=${order.getUncommittedEvents().length}`);
    return { orderId: cmd.orderId };
  }
}
@CommandHandler(SendReceiptCommand)
class SendReceiptHandler implements ICommandHandler<SendReceiptCommand> {
  async execute(cmd: SendReceiptCommand) { log.push(`saga-dispatched command: SendReceipt(${cmd.orderId})`); }
}
@QueryHandler(GetOrderQuery)
class GetOrderHandler implements IQueryHandler<GetOrderQuery> {
  async execute(q: GetOrderQuery) { return { id: q.id, status: 'placed' }; }
}
@EventsHandler(OrderPlacedEvent)
class OrderPlacedHandler implements IEventHandler<OrderPlacedEvent> {
  async handle(e: OrderPlacedEvent) { log.push(`event handler: OrderPlaced(${e.orderId}) start`); await sleep(50); log.push(`event handler: OrderPlaced(${e.orderId}) end`); }
}
@EventsHandler(PaymentFailedEvent)
class FailingHandler implements IEventHandler<PaymentFailedEvent> {
  handle(e: PaymentFailedEvent) { throw new Error(`handler failed for ${e.orderId}`); }
}
@Injectable()
class OrderSagas {
  @Saga() placed = (events$: Observable<any>) => events$.pipe(ofType(OrderPlacedEvent), map((e) => new SendReceiptCommand(e.orderId)));
}
@Module({
  imports: [CqrsModule.forRoot()],
  providers: [PlaceOrderHandler, SendReceiptHandler, GetOrderHandler, OrderPlacedHandler, FailingHandler, OrderSagas],
})
class AppModule {}

async function main() {
  header('cqrs', ['@nestjs/cqrs']);
  const app = await NestFactory.createApplicationContext(AppModule, { logger: new CaptureLogger() });
  await app.init();
  const commandBus = app.get(CommandBus), queryBus = app.get(QueryBus);
  app.get(UnhandledExceptionBus).subscribe((info) => log.push(`UnhandledExceptionBus: ${info.exception.message} (event ${(info.cause as object).constructor.name})`));
  section('execute(PlaceOrderCommand): handler result, events, saga');
  const result = await commandBus.execute(new PlaceOrderCommand('o-1'));
  log.push(`execute() resolved with ${JSON.stringify(result)}`);
  await sleep(100);
  for (const l of log) console.log(l);
  section('queryBus.execute(GetOrderQuery)');
  console.log(JSON.stringify(await queryBus.execute(new GetOrderQuery('o-1'))));
  section('a command without a handler');
  await tryCase(async () => { await commandBus.execute(new UnhandledCommand()); });
  section('an event handler throws');
  log.length = 0;
  await tryCase(async () => { const { EventBus } = await import('@nestjs/cqrs'); app.get(EventBus).publish(new PaymentFailedEvent('o-2')); console.log('publish() returned without throwing'); });
  await sleep(50);
  for (const l of log) console.log(l);
  await app.close();
}
main();
