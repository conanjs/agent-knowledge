import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { parseSku } from '../../../../kernel';
import { ListRecentOrders } from '../../application/list-recent-orders';
import { PlaceOrder } from '../../application/place-order';
import { CreateOrderRequest } from './create-order.request';
import { OrderResponse } from './order.response';

/** HTTP adapter of the orders area: request DTO in, use case, response DTO out. It does the presenter's job. */
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly placeOrder: PlaceOrder,
    private readonly listRecentOrders: ListRecentOrders,
  ) {}

  @Post()
  @HttpCode(201)
  async create(@Body() body: CreateOrderRequest): Promise<OrderResponse> {
    const order = await this.placeOrder.execute({ sku: parseSku(body.sku), qty: body.qty });
    return OrderResponse.from(order);
  }

  @Get()
  async list(): Promise<OrderResponse[]> {
    return (await this.listRecentOrders.execute(50)).map(OrderResponse.from);
  }
}
