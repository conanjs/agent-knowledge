// Placed in lab/: the pool's manager passed where a Tx (a manager inside a transaction) is required.
import type { DataSource } from 'typeorm';
import type { InventoryService } from '../src/areas/inventory';
import { parseSku } from '../src/kernel';

export async function slip(dataSource: DataSource, inventory: InventoryService): Promise<void> {
  await inventory.take(dataSource.manager, parseSku('pen'), 7);
}
