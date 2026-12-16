import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { inTransaction } from '../../platform/database';
import { orderPlacedMessage } from './internal/dto/order-placed.message';
import { ProcessedEventEntity, UnitsSoldEntity } from './internal/sales.entity';

/**
 * Inbound adapter for the worker: counts the units sold per product.
 * Idempotent: the event id is recorded in the same transaction as the
 * effect, so a second delivery of the same event changes nothing.
 */
@Injectable()
export class OrderPlacedHandler {
  constructor(private readonly dataSource: DataSource) {}

  async handle(raw: unknown): Promise<{ applied: boolean }> {
    const message = orderPlacedMessage.parse(raw);
    return inTransaction(this.dataSource, async (tx) => {
      const first = await tx
        .createQueryBuilder()
        .insert()
        .into(ProcessedEventEntity)
        .values({ eventId: message.eventId })
        .orIgnore()
        .returning('event_id')
        .execute();
      if (first.raw.length === 0) return { applied: false };
      await addUnits(tx, message.data.sku, message.data.qty);
      return { applied: true };
    });
  }

  /** The naive variant the lab compares against: no record of what was processed. */
  async handleNaively(raw: unknown): Promise<void> {
    const message = orderPlacedMessage.parse(raw);
    await addUnits(this.dataSource.manager, message.data.sku, message.data.qty);
  }
}

async function addUnits(manager: DataSource['manager'], sku: string, qty: number): Promise<void> {
  await manager.query(
    `INSERT INTO units_sold (sku, units) VALUES ($1, $2)
     ON CONFLICT (sku) DO UPDATE SET units = units_sold.units + EXCLUDED.units`,
    [sku, qty],
  );
}
