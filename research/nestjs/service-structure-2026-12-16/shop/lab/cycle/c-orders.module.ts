import { Inject, Injectable, Module, forwardRef } from '@nestjs/common';
import { InventoryFwdModule, InventoryFwdService } from './d-inventory.module';

@Injectable()
export class OrdersFwdService {
  constructor(@Inject(forwardRef(() => InventoryFwdService)) readonly inventory: InventoryFwdService) {}
}

@Module({ imports: [forwardRef(() => InventoryFwdModule)], providers: [OrdersFwdService], exports: [OrdersFwdService] })
export class OrdersFwdModule {}
