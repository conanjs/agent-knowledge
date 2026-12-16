import { Module } from '@nestjs/common';
import { InventoryController } from './controllers/inventory.controller';
import { OrdersController } from './controllers/orders.controller';
import { OrdersRepository } from './repositories/orders.repository';
import { StockRepository } from './repositories/stock.repository';
import { InventoryService } from './services/inventory.service';
import { OrdersService } from './services/orders.service';

// Folders by technical layer: one module holds every controller and provider.
@Module({
  controllers: [OrdersController, InventoryController],
  providers: [OrdersService, InventoryService, OrdersRepository, StockRepository],
})
export class AppModule {}
