/** Stock-keeping unit: the product code every business area uses. */
export type Sku = string & { readonly __brand: 'Sku' };

export function parseSku(raw: string): Sku {
  if (!/^[a-z0-9-]{1,32}$/.test(raw)) throw new TypeError(`not a SKU: ${JSON.stringify(raw)}`);
  return raw as Sku;
}
