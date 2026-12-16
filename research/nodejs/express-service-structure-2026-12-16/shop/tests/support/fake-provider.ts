import { createServer } from 'node:http';
import type { Server } from 'node:http';

/**
 * A stand-in for the payment provider, speaking the provider's own JSON. It counts calls and
 * charges, declines amounts above `limit`, and answers a repeated Idempotency-Key with the first charge.
 */
export function fakeProvider(opts: { limit?: number } = {}) {
  const state = { calls: 0, charges: 0, delayMs: 0, loseNextResponse: false, lastKey: undefined as string | undefined };
  const byKey = new Map<string, string>();
  const server: Server = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      state.calls++;
      const key = req.headers['idempotency-key'] as string | undefined;
      state.lastKey = key;
      const { amount_minor } = JSON.parse(raw);
      const reply = (status: number, body: unknown) =>
        setTimeout(() => {
          res.writeHead(status, { 'content-type': 'application/json' });
          res.end(JSON.stringify(body));
        }, state.delayMs);
      if (amount_minor > (opts.limit ?? 1000)) return reply(402, { error: { code: 'card_declined' } });
      let chargeId = key ? byKey.get(key) : undefined;
      if (!chargeId) {
        state.charges++;
        chargeId = `ch_${state.charges}`;
        if (key) byKey.set(key, chargeId);
      }
      if (state.loseNextResponse) {
        state.loseNextResponse = false; // the charge exists; the answer is an error
        return reply(503, { error: { code: 'upstream_timeout' } });
      }
      reply(200, { charge_id: chargeId, amount_minor, status: 'succeeded' });
    });
  });
  return {
    state,
    listen: (port: number) => new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve)),
    close: () => new Promise<void>((resolve) => (server.closeAllConnections(), server.close(() => resolve()))),
  };
}
