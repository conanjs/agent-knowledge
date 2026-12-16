// A subpath the package's exports map does not list.
import { setStock } from '@alt/inventory/src/internal/stock-repo.ts';
setStock('pen', -5);
