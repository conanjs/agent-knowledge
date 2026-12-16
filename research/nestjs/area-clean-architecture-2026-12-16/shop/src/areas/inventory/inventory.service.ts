import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { type Cents, DomainError, type Sku, cents } from '../../kernel';
import type { Tx } from '../../platform/database';
import { InventoryStore } from './internal/inventory.store';
import { canTake } from './internal/stock-rules';

export interface Product {
  readonly sku: Sku;
  readonly name: string;
  readonly onHand: number;
}

/** The inventory area's facade: what other code may call. */
@Injectable()
export class InventoryService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly store: InventoryStore,
  ) {}

  /** Takes stock inside the caller's transaction, or refuses. */
  async take(tx: Tx, sku: Sku, qty: number): Promise<{ unitPriceCents: Cents }> {
    const row = await this.store.findForUpdate(tx, sku);
    if (!row) throw new DomainError('not_found', 'unknown_sku', `no product ${sku}`);
    if (!canTake(row.onHand, qty)) {
      throw new DomainError('conflict', 'out_of_stock', `only ${row.onHand} of ${sku} in stock`);
    }
    await this.store.decrement(tx, sku, qty);
    return { unitPriceCents: cents(row.unitPriceCents) };
  }

  /** Reads one product: one statement per call. */
  async product(sku: Sku): Promise<Product | null> {
    const row = await this.store.find(this.dataSource.manager, sku);
    return row ? { sku, name: row.name, onHand: row.onHand } : null;
  }
}
