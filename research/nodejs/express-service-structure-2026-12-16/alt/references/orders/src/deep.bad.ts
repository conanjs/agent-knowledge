// With inventory listed under "references": a deep import of its private file.
import { setStock } from '../../inventory/src/internal/stock-repo.ts';
export const overwrite = setStock;
