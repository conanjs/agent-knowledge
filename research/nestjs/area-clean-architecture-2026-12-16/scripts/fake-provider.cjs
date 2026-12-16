// A stand-in for the payment provider, as plain JavaScript so that the start probe needs no build of test/.
// The same answers as shop/test/fakes/fake-provider.ts: 201 with a charge id, or 402 above the limit.
// Usage: node fake-provider.cjs <port> <decline amounts over>
const { createServer } = require('node:http');
const [port, declineOver] = process.argv.slice(2).map(Number);
let charges = 0;
createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (body.amount_minor > declineOver) {
      res.writeHead(402, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { type: 'card_declined', decline_code: 'insufficient_funds', message: 'Your card has insufficient funds.' } }));
      return;
    }
    charges += 1;
    res.writeHead(201, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ charge_id: `ch_${charges}`, status: 'succeeded' }));
  });
}).listen(port, '127.0.0.1');
