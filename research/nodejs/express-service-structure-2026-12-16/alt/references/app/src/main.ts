import { take } from '../../inventory/src/inventory.ts';
import { sku } from '../../kernel/src/kernel.ts';
import { place } from '../../orders/src/orders.ts';

console.log(place({ take }, sku('pen'), 1));
