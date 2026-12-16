const http = require('node:http');

const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    const ok = req.headers['authorization'] === 'Bearer t0k3n';
    const { prompt } = JSON.parse(body);
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    res.write(`id: 1\nevent: token\ndata: ${ok ? 'auth-ok' : 'auth-missing'}\n\n`);
    res.write(`id: 2\nevent: token\ndata: echo:${prompt}\n\n`);
    res.end();
  });
});

server.listen(0, '127.0.0.1', async () => {
  const { port } = server.address();
  const res = await fetch(`http://127.0.0.1:${port}/stream`, {
    method: 'POST',
    headers: { Authorization: 'Bearer t0k3n', 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: 'hi' }),
  });
  let text = '';
  for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) text += chunk;
  const data = text.split('\n').filter((l) => l.startsWith('data: ')).map((l) => l.slice(6));
  console.log(res.headers.get('content-type'), data.join(','));
  server.close();
  server.closeAllConnections(); // drop fetch's idle keep-alive socket so the process exits at once
});
