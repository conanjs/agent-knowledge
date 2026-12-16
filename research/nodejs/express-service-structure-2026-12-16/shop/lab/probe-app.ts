import express from 'express';
import type { ErrorRequestHandler } from 'express';
import { problemHandler } from '../src/platform/http/http.ts';

// A small Express 5 app for the error-path runs. ERRORS = default | report | problem.
const app = express();
app.use(express.json({ limit: 1000 }));
app.get('/rejects', async () => {
  throw new Error('connect to db-primary failed for user shop_rw'); // a rejected promise in a handler
});
app.get('/floating', (_req, res) => {
  void (async () => {
    await new Promise((r) => setTimeout(r, 20));
    throw new Error('rejected after the handler returned');
  })(); // a promise nobody returned or awaited
  res.json({ ok: true });
});
app.post('/body', (req, res) => void res.json({ typeofBody: typeof req.body, sku: req.body.sku }));

const reportError: ErrorRequestHandler = (err, _req, res, _next) => {
  const { name, type, status, statusCode, limit, length, expose } = err;
  res.status(status ?? 500).json({ name, type, status, statusCode, limit, length, expose, message: err.message });
};
if (process.env.ERRORS === 'report') app.use(reportError);
if (process.env.ERRORS === 'problem') app.use(problemHandler(() => undefined, (err) => console.log(`logged: ${err}`)));

app.listen(Number(process.env.PORT), '127.0.0.1', () => console.log('probe listening'));
