export type Sku = string & { readonly __sku: true };
export const sku = (s: string) => s as Sku;
