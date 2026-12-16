import { Controller, Get } from '@nestjs/common';
import { type OrderSummary, OrderSummariesQuery } from './order-summaries.query';

@Controller('order-summaries')
export class OrderSummariesController {
  constructor(private readonly query: OrderSummariesQuery) {}

  @Get()
  recent(): Promise<OrderSummary[]> {
    return this.query.recent(50);
  }
}
