// Placed in src/queries/order-summaries/: the read model imports a business area.
import { InventoryService } from '../../areas/inventory';

export const queryKnowsInventory = InventoryService.name;
