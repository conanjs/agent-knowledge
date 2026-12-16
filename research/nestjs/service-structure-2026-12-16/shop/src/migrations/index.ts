import { InventoryStock1765756800001 } from './1765756800001-inventory-stock';
import { Orders1765756800002 } from './1765756800002-orders';
import { Outbox1765756800003 } from './1765756800003-outbox';
import { InventorySales1765756800004 } from './1765756800004-inventory-sales';

/** The one ordered history of the one database. A new migration is added at the end of this list. */
export const migrations = [InventoryStock1765756800001, Orders1765756800002, Outbox1765756800003, InventorySales1765756800004];
