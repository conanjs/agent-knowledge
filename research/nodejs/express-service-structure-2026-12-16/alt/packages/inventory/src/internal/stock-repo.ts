const stock = new Map<string, number>([['pen', 2]]);
export const getStock = (s: string) => stock.get(s) ?? 0;
export const setStock = (s: string, n: number) => void stock.set(s, n);
