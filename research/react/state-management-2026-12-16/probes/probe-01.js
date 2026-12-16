const http = require('node:http');
// The store module, as if `export const store = { cart: [] }` sat at the top of store.js.
const storeModule = 'data:text/javascript,export const store = { cart: [] };';
const server = http.createServer(async (req, res) => {
  const { store } = await import(storeModule); // one module instance per process
  const add = new URL(req.url, 'http://localhost').searchParams.get('add');
  if (add) store.cart.push(add); // a write on the server
  res.end(store.cart.join(','));
});
server.listen(0, '127.0.0.1', async () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  await (await fetch(`${base}/?user=A&add=book`)).text();
  const seenByB = await (await fetch(`${base}/?user=B`)).text();
  console.log(`user B sees cart=${seenByB}`);
  server.closeAllConnections();
  server.close();
});
