import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** The orders table as TypeORM maps it. Not the domain's Order: order.mapper.ts converts between the two. */
@Entity({ name: 'orders' })
export class OrderRow {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'text' })
  sku: string;

  @Column({ type: 'int' })
  qty: number;

  @Column({ name: 'total_cents', type: 'int' })
  totalCents: number;

  @Column({ name: 'payment_token', type: 'text', nullable: true })
  paymentToken: string | null;
}
