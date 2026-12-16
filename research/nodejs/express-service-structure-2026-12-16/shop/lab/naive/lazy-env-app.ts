import express from 'express';

// The alternative to loading configuration at startup: read process.env where the value is used.
const app = express();
app.use(express.json());
app.get('/healthz', (_req, res) => void res.json({ ok: true }));
app.post('/orders', async (_req, res) => {
  const charge = await fetch(new URL('/v1/charges', process.env.PAYMENTS_PROVIDER_URL), { method: 'POST' });
  res.status(201).json({ charged: charge.ok });
});
app.listen(Number(process.env.HTTP_PORT), '127.0.0.1', () => console.log('lazy api listening'));
