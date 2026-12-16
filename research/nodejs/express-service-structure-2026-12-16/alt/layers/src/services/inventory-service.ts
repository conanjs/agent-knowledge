import { stockRepository } from '../repositories/stock-repository.ts';

export const inventoryService = {
  /** The stock rule: never below zero. */
  take(sku: string, qty: number): void {
    const product = stockRepository.find(sku);
    if (!product || qty > product.inStock) throw new Error('out of stock');
    stockRepository.setStock(sku, product.inStock - qty);
  },
};
