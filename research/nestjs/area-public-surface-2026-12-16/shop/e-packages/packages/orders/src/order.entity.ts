import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** The order as the orders area stores it. It never leaves the area: the edges use the DTOs in dto/. */
@Entity({ name: 'orders' })
export class OrderEntity {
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
