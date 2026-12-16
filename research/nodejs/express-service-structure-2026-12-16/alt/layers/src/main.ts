import { postOrder } from './handlers/order-handler.ts';
import { stockRepository } from './repositories/stock-repository.ts';
import { inventoryService } from './services/inventory-service.ts';

console.log(`start: pen in stock = ${stockRepository.find('pen')!.inStock}`);
try {
  inventoryService.take('pen', 5);
} catch (err) {
  console.log(`inventoryService.take(pen, 5): refused (${(err as Error).message}); pen in stock = ${stockRepository.find('pen')!.inStock}`);
}
const res = postOrder({ sku: 'pen', qty: 5 });
console.log(`POST /orders {pen, 5}: status ${res.status}; pen in stock = ${stockRepository.find('pen')!.inStock}`);
