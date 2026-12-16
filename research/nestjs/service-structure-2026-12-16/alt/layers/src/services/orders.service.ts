import { Injectable } from '@nestjs/common';
import { CreateOrderDto } from '../dto/create-order.dto';
import { Order } from '../entities/order.entity';
import { OrdersRepository } from '../repositories/orders.repository';
import { StockRepository } from '../repositories/stock.repository';

@Injectable()
export class OrdersService {
  constructor(
    private readonly orders: OrdersRepository,
    private readonly stock: StockRepository, // every provider of the one module is injectable everywhere
  ) {}

  place(dto: CreateOrderDto): Order {
    const row = this.stock.find(dto.sku)!;
    row.onHand -= dto.qty; // written here, past InventoryService.take and its rule
    this.stock.save(row);
    return this.orders.insert({ sku: dto.sku, qty: dto.qty, totalCents: row.unitPriceCents * dto.qty });
  }
}
