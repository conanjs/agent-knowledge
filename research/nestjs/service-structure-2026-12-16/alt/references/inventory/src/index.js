"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.take = take;
const store_1 = require("./store");
function take(sku, qty) {
    const left = (store_1.stock.get(sku) ?? 0) - qty;
    if (left < 0)
        throw new Error('out of stock');
    store_1.stock.set(sku, left);
}
