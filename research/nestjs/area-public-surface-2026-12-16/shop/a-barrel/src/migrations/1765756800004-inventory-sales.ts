import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InventorySales1765756800004 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE units_sold (sku text PRIMARY KEY, units int NOT NULL)`);
    await q.query(`CREATE TABLE processed_events (event_id text PRIMARY KEY, processed_at timestamptz NOT NULL DEFAULT now())`);
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE processed_events`);
    await q.query(`DROP TABLE units_sold`);
  }
}
