// Meant to be private to inventory. Nothing in TypeScript or Node.js says so.
const stock = new Map<string, number>([['pen', 2]]);
export const getStock = (sku: string) => stock.get(sku) ?? 0;
export const setStock = (sku: string, n: number) => void stock.set(sku, n);
