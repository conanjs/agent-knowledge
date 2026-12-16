import { type Server, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface FakeProviderOptions {
  /** Amounts above this are declined with HTTP 402. */
  declineOver?: number;
  /** Milliseconds to wait before answering. */
  delayMs?: number;
  /** Create the charge for the first request, then close the connection without answering. */
  loseFirstResponse?: boolean;
}

/** A stand-in for the payment provider: an HTTP server that speaks the provider's JSON. */
export class FakeProvider {
  calls = 0;
  readonly charges: { id: string; amount: number; key: string | undefined }[] = [];
  readonly authorizationHeaders: string[] = [];
  private server: Server;
  private lost = false;

  constructor(private readonly options: FakeProviderOptions = {}) {}

  async listen(port: number): Promise<string> {
    this.server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        this.calls += 1;
        this.authorizationHeaders.push(String(req.headers.authorization));
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { amount_minor: number };
        const key = req.headers['idempotency-key'] as string | undefined;
        const answer = (): void => {
          if (this.options.declineOver !== undefined && body.amount_minor > this.options.declineOver) {
            res.writeHead(402, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ error: { type: 'card_declined', decline_code: 'insufficient_funds', message: 'Your card has insufficient funds.' } }));
            return;
          }
          let charge = key ? this.charges.find((c) => c.key === key) : undefined;
          if (!charge) {
            charge = { id: `ch_${this.charges.length + 1}`, amount: body.amount_minor, key };
            this.charges.push(charge);
          }
          if (this.options.loseFirstResponse && !this.lost) {
            this.lost = true;
            res.socket?.destroy(); // the charge exists, the caller never learns it
            return;
          }
          res.writeHead(201, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ charge_id: charge.id, status: 'succeeded' }));
        };
        if (this.options.delayMs) setTimeout(answer, this.options.delayMs);
        else answer();
      });
    });
    await new Promise<void>((resolve) => this.server.listen(port, '127.0.0.1', resolve));
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  async close(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }
}
