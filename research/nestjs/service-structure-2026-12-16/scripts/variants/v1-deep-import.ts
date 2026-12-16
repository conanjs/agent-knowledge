// Placed in src/areas/orders/: a value import of another area's private file.
import { InventoryStore } from '../inventory/inventory.store';

export const reachedIntoInventory = InventoryStore.name;
