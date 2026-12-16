import { PROMO_RATE } from '../promotions/promotions.ts';

export const BASE_PRICE = 100;
// Read while this module is being evaluated: needs promotions to have finished first.
export const SALE_PRICE = BASE_PRICE * (1 - PROMO_RATE);
