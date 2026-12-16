// Placed in lab/: bindPort() given an adapter class that lacks the port's method.
import { Injectable } from '@nestjs/common';
import { StockReserver } from '../src/areas/orders';
import { bindPort } from '../src/platform/di';

@Injectable()
class NotAStockReserver {
  reserve(): void {}
}

export const provider = bindPort(StockReserver, NotAStockReserver);
