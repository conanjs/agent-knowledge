// The alternative to passing each area its section: one object, filled while this module loads.
export const config = { maxQty: Number(process.env.ORDERS_MAX_QTY) };
export const allowed = (qty: number): boolean => qty <= config.maxQty;
