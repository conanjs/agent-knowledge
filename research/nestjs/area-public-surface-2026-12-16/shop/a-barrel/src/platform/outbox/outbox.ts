import { Injectable } from '@nestjs/common';
import type { Tx } from '../database';
import { OutboxEntity } from './outbox.entity';

/** Writes an event as a row in the caller's transaction: it is stored if and only if the business change is. */
@Injectable()
export class Outbox {
  async add(tx: Tx, type: string, data: object): Promise<void> {
    await tx.getRepository(OutboxEntity).insert({ type, data, sentAt: null });
  }
}
