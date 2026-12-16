import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Orders1765756800002 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE orders (
      id serial PRIMARY KEY,
      sku text NOT NULL REFERENCES stock (sku),
      qty int NOT NULL CHECK (qty > 0),
      total_cents int NOT NULL,
      payment_token text
    )`);
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE orders`);
  }
}
