process.env.ORDERS_MAX_QTY = '5'; // line 1: "set it before anything else runs"
import { allowed, config } from './global-config.ts'; // an import is evaluated before line 1

console.log(`config.maxQty = ${config.maxQty}; is an order of 1 allowed? ${allowed(1)}`);
