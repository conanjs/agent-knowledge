// Does a listener registered inside als.run() during a request see the store when the socket's 'close' fires?
const http = require('node:http');
const { AsyncLocalStorage, AsyncResource } = require('node:async_hooks');
const als = new AsyncLocalStorage();
const server = http.createServer((req, res) => {
  als.run({ requestId: 'req-1' }, () => {
    req.socket.once('close', () => {
      console.log('socket close listener registered in run():', als.getStore()?.requestId);
      server.close();
    });
    req.socket.once('close', AsyncResource.bind(() => console.log('socket close listener, AsyncResource.bind:', als.getStore()?.requestId)));
    res.setHeader('Connection', 'close');
    res.end('ok');
  });
});
server.listen(0, '127.0.0.1', async () => {
  const { port } = server.address();
  await fetch(`http://127.0.0.1:${port}/`).then((r) => r.text());
});
