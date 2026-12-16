// Placed in lab/: three ways to reach what an area keeps private.
import { InventoryService } from '../src/areas/inventory';
import { canTake } from '../src/areas/inventory'; // not exported from the area's index.ts
import { Secret } from '../src/platform/config';

declare const inventory: InventoryService;
export const a = inventory.store; // a TypeScript `private` member
export const b = inventory['store']; // the same member through bracket access
export const c = new Secret('x').value; // a JavaScript #private field has no outside name at all
export const d = canTake;
