import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'stock' })
export class StockEntity {
  @PrimaryColumn({ type: 'text' })
  sku: string;

  @Column({ type: 'text' })
  name: string;

  @Column({ name: 'on_hand', type: 'int' })
  onHand: number;

  @Column({ name: 'unit_price_cents', type: 'int' })
  unitPriceCents: number;
}
