import type { Cents, OrderId, Sku } from '../kernel/kernel.ts';

/** The business type. It is never parsed from a request and never serialised to a response. */
export type Order = { id: OrderId; sku: Sku; qty: number; totalCents: Cents; paymentToken: string };
export type PlaceInput = { sku: Sku; qty: number; unitCents: Cents };
