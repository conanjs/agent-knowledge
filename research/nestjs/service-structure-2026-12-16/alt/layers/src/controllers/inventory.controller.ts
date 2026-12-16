import { Controller, Get, Param } from '@nestjs/common';
import { Stock } from '../entities/stock.entity';
import { StockRepository } from '../repositories/stock.repository';

@Controller('stock')
export class InventoryController {
  constructor(private readonly stock: StockRepository) {}

  @Get(':sku')
  get(@Param('sku') sku: string): Stock | undefined {
    return this.stock.find(sku);
  }
}
