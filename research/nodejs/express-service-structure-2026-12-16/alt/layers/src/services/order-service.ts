import { orderRepository } from '../repositories/order-repository.ts';
import { stockRepository } from '../repositories/stock-repository.ts';

export const orderService = {
  // Written by someone working on orders: "services may use repositories", so this type-checks,
  // passes any layer rule, and goes around inventory's stock rule.
  place(sku: string, qty: number) {
    const product = stockRepository.find(sku)!;
    stockRepository.setStock(sku, product.inStock - qty);
    return orderRepository.insert(sku, qty);
  },
};
