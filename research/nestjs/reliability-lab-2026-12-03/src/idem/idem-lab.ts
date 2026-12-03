import { Body, Controller, Get, Injectable, Module, type OnModuleInit, Param, Post } from '@nestjs/common';
import { IdempotencyEvents, Idempotent } from '@nestjs/idempotency';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { INSTANCE, sleep } from '../common';

/** Counts what IdempotencyEvents reports on this instance, by type and code. */
@Injectable()
export class IdemCounters implements OnModuleInit {
  readonly events: Record<string, number> = {};
  constructor(private readonly idempotencyEvents: IdempotencyEvents) {}

  onModuleInit() {
    this.idempotencyEvents.events$.subscribe((event) => {
      const name = event.type === 'rejected' ? `rejected:${event.code}` : event.type;
      this.events[name] = (this.events[name] ?? 0) + 1;
    });
  }
}

@Controller('idem')
export class PayController {
  constructor(
    private readonly dataSource: DataSource,
    private readonly counters: IdemCounters,
  ) {}

  /** The "charge": one row in lab_charges per handler run, then a pause that keeps the request in flight. */
  @Post('pay/:order')
  @Idempotent({ required: true })
  async pay(@Param('order') order: string, @Body() body: { method?: string }) {
    const chargeId = randomUUID();
    await this.dataSource.query('INSERT INTO lab_charges (charge_id, instance, order_id, method) VALUES ($1, $2, $3, $4)', [
      chargeId,
      INSTANCE,
      order,
      body?.method ?? null,
    ]);
    await sleep(Number(process.env.HANDLER_MS ?? 1000));
    return { chargeId, instance: INSTANCE, order, method: body?.method ?? null };
  }

  @Get('stats')
  stats() {
    return { instance: INSTANCE, events: this.counters.events };
  }
}

@Module({ controllers: [PayController], providers: [IdemCounters] })
export class IdemLabModule {}
