import { inStock, take } from '@alt/inventory';
import { sku } from '@alt/kernel';
import { place } from '@alt/orders';

console.log(place({ take }, sku('pen'), 1), `pen in stock = ${inStock(sku('pen'))}`);
