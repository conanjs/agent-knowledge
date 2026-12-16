import { Injectable, Module } from '@nestjs/common';
import { InventoryCycleModule, InventoryCycleService } from './b-inventory.module';

@Injectable()
export class OrdersCycleService {
  constructor(readonly inventory: InventoryCycleService) {}
}

@Module({ imports: [InventoryCycleModule], providers: [OrdersCycleService], exports: [OrdersCycleService] })
export class OrdersCycleModule {}
