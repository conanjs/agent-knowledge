import { Inject, Injectable, Module, forwardRef } from '@nestjs/common';
import { OrdersFwdModule, OrdersFwdService } from './c-orders.module';

@Injectable()
export class InventoryFwdService {
  constructor(@Inject(forwardRef(() => OrdersFwdService)) readonly orders: OrdersFwdService) {}
}

@Module({ imports: [forwardRef(() => OrdersFwdModule)], providers: [InventoryFwdService], exports: [InventoryFwdService] })
export class InventoryFwdModule {}
