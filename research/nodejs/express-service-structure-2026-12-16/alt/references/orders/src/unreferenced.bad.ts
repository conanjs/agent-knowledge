// orders' tsconfig.json does not list inventory under "references".
import { take } from '../../inventory/src/inventory.ts';
export const shortcut = take;
