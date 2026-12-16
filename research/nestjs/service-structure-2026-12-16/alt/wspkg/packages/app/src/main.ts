import * as inventory from '@wspkg/inventory';
import type { Sku } from '@wspkg/kernel';
import { placeOrder } from '@wspkg/orders';

// The composition root: the inventory package satisfies the port of the orders package by its shape.
console.log(placeOrder(inventory, 'pen' as Sku, 2), '| left:', inventory.onHand('pen' as Sku));
