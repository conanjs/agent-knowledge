// Placed in src/areas/orders/: another area imported through its index.ts.
import { InventoryService } from '../inventory';

export const usesInventoryFacade = InventoryService.name;
