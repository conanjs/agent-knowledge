import http from 'node:http';
import zlib from 'node:zlib';

const hasBlockSwitchConst = 'BROTLI_DECODER_ERROR_FORMAT_BLOCK_SWITCH' in zlib.constants;
console.log(JSON.stringify({
  node: process.version,
  brotliBlockSwitchConstant: zlib.constants.BROTLI_DECODER_ERROR_FORMAT_BLOCK_SWITCH ?? null,
  patchedForCve2026111497: hasBlockSwitchConst,
}));

// 1. Verify built-in fetch() (undici) Brotli decompression reachability
const payload = JSON.stringify({ ok: true, encoding: 'br', note: 'valid brotli payload' });
const compressed = zlib.brotliCompressSync(Buffer.from(payload));

const seenAcceptEncoding = [];
const server = http.createServer((req, res) => {
  seenAcceptEncoding.push({
    path: req.url,
    acceptEncoding: req.headers['accept-encoding'] ?? null,
  });
  res.writeHead(200, {
    'content-type': 'application/json',
    'content-encoding': 'br',
    'content-length': compressed.length,
  });
  res.end(compressed);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();

try {
  // Default fetch() over http:// sends "gzip, deflate", yet still decompresses Content-Encoding: br
  const r1 = await fetch(`http://127.0.0.1:${port}/default`);
  const j1 = await r1.json();

  // Even explicit Accept-Encoding: identity still decompresses Content-Encoding: br if server sends it
  const r2 = await fetch(`http://127.0.0.1:${port}/identity`, {
    headers: { 'accept-encoding': 'identity' },
  });
  const j2 = await r2.json();

  console.log('fetch-reachability:', JSON.stringify({
    requests: seenAcceptEncoding,
    defaultDecoded: j1,
    identityDecoded: j2,
  }));
} finally {
  server.close();
}

// 2. Verify benign malformed Brotli stream error behavior (async error event, not sync throw)
const benignInvalid = Buffer.from([0x00, 0xff]);
const dec = zlib.createBrotliDecompress();
let syncThrew = false;
const asyncErr = new Promise((resolve) => {
  dec.on('error', (err) => resolve({ code: err.code, errno: err.errno, message: err.message }));
});
try {
  dec.write(benignInvalid);
  dec.end();
} catch (err) {
  syncThrew = true;
}
const errInfo = await asyncErr;
console.log('benign-invalid-brotli:', JSON.stringify({ syncThrew, errInfo }));
