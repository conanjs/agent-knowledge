import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { parseSku } from '../../../kernel';
import { CreateOrderRequest } from './dto/create-order.request';
import { OrderResponse } from './dto/order.response';
import { OrdersService } from '../orders.service';

/** HTTP adapter of the orders area: request DTO in, use case, response DTO out. */
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() body: CreateOrderRequest): Promise<OrderResponse> {
    const order = await this.orders.place({ sku: parseSku(body.sku), qty: body.qty });
    return OrderResponse.from(order);
  }

  @Get()
  async list(): Promise<OrderResponse[]> {
    return (await this.orders.recent(50)).map(OrderResponse.from);
  }
}
