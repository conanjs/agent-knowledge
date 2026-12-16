import { inStock } from './inventory/inventory.ts';
import { place } from './orders/orders.ts';
import { placeRush } from './orders/rush-order.ts';

console.log(`start: pen in stock = ${inStock('pen')}`);
try {
  place('pen', 5);
} catch (err) {
  console.log(`place(pen, 5): refused (${(err as Error).message}); pen in stock = ${inStock('pen')}`);
}
placeRush('pen', 5);
console.log(`placeRush(pen, 5): accepted; pen in stock = ${inStock('pen')}`);
