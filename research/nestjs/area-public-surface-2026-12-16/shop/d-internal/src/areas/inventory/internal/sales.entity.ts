import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'units_sold' })
export class UnitsSoldEntity {
  @PrimaryColumn({ type: 'text' })
  sku: string;

  @Column({ type: 'int' })
  units: number;
}

@Entity({ name: 'processed_events' })
export class ProcessedEventEntity {
  @PrimaryColumn({ name: 'event_id', type: 'text' })
  eventId: string;

  @Column({ name: 'processed_at', type: 'timestamptz', default: () => 'now()' })
  processedAt: Date;
}
