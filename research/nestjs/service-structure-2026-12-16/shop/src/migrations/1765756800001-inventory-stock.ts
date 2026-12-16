import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InventoryStock1765756800001 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE stock (
      sku text PRIMARY KEY,
      name text NOT NULL,
      on_hand int NOT NULL,
      unit_price_cents int NOT NULL CHECK (unit_price_cents >= 0)
    )`);
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE stock`);
  }
}
