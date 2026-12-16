import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryService } from './inventory.service';
import { InventoryStore } from './inventory.store';
import { ProcessedEventEntity, UnitsSoldEntity } from './sales.entity';
import { OrderPlacedHandler } from './sales.handler';
import { StockEntity } from './stock.entity';

@Module({
  imports: [TypeOrmModule.forFeature([StockEntity, UnitsSoldEntity, ProcessedEventEntity])],
  providers: [InventoryService, InventoryStore, OrderPlacedHandler],
  exports: [InventoryService, OrderPlacedHandler],
})
export class InventoryModule {}
