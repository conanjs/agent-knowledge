import { Injectable, Module } from '@nestjs/common';
import { OrdersCycleModule, OrdersCycleService } from './a-orders.module';

@Injectable()
export class InventoryCycleService {
  constructor(readonly orders: OrdersCycleService) {}
}

@Module({ imports: [OrdersCycleModule], providers: [InventoryCycleService], exports: [InventoryCycleService] })
export class InventoryCycleModule {}
