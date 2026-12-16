import express from 'express';
import pg from 'pg';

// The alternative to createApp(deps): a module that builds everything while it is being imported.
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 2000 });
await pool.query('SELECT 1'); // a connection, opened by the import

export const app = express();
app.get('/healthz', (_req, res) => void res.json({ ok: true }));
export const server = app.listen(Number(process.env.PORT), '127.0.0.1'); // a port, taken by the import
export const close = async () => {
  server.close();
  await pool.end();
};
