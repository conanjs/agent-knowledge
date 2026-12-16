import express from 'express';

// The alternative to a DTO per direction: the request body becomes the business object, and the
// business object is the response.
type Order = { id: number; sku: string; qty: number; totalCents: number; paymentToken: string };

export function boundApp() {
  const saved: Order[] = [];
  const app = express();
  app.use(express.json());
  app.post('/orders', (req, res) => {
    const order: Order = { id: saved.length + 1, totalCents: req.body.qty * 150, paymentToken: 'tok_live_9f2c', ...req.body };
    saved.push(order);
    res.status(201).json(order);
  });
  return { app, saved };
}
