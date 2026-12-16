// Placed in src/areas/orders/ with v8-cycle-b.ts: two files of one area that import each other.
import { b } from './v8-cycle-b';

export const a = 'a';
export const seenFromA = b;
