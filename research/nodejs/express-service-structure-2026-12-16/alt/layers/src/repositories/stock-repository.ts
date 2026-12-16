import type { Product } from '../models/models.ts';

const products = new Map<string, Product>([['pen', { sku: 'pen', name: 'Pen', inStock: 2 }]]);
export const stockRepository = {
  find: (sku: string) => products.get(sku),
  setStock(sku: string, inStock: number) {
    products.get(sku)!.inStock = inStock; // storage: no rule here, by design of the layer
  },
};
