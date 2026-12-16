// A relative path that leaves the package: the exports map is never consulted.
import { getStock, setStock } from '../../inventory/src/internal/stock-repo.ts';
setStock('pen', getStock('pen') - 5);
console.log(`relative path into inventory's private file: pen in stock = ${getStock('pen')}`);
