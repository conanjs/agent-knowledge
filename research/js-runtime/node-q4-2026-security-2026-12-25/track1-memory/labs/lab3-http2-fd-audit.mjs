import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http2 from 'node:http2';

const tmpFile = path.join(os.tmpdir(), `h2-fd-audit-${process.pid}.bin`);
const fileData = Buffer.alloc(256 * 1024, 0x41);
fs.writeFileSync(tmpFile, fileData);

const serverLog = [];
const server = http2.createServer();
server.on('stream', (stream, headers) => {
  const reqPath = headers[':path'];
  if (reqPath === '/fd' || reqPath === '/fd-cancel') {
    const fd = fs.openSync(tmpFile, 'r');
    stream.on('close', () => {
      try { fs.closeSync(fd); } catch {}
    });
    stream.respondWithFD(fd, { ':status': 200 });
    serverLog.push({ route: reqPath, ownsFd: Boolean(stream.ownsFd) });
  } else if (reqPath === '/file') {
    stream.respondWithFile(tmpFile, { ':status': 200 });
    serverLog.push({ route: reqPath, ownsFd: Boolean(stream.ownsFd) });
  } else {
    stream.respond({ ':status': 404 });
    stream.end();
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const client = http2.connect(`http://127.0.0.1:${port}`);

function download(reqPath) {
  return new Promise((resolve, reject) => {
    const req = client.request({ ':path': reqPath });
    let bytes = 0;
    req.on('data', (chunk) => { bytes += chunk.length; });
    req.on('end', () => resolve({ route: reqPath, bytes }));
    req.on('error', reject);
    req.end();
  });
}

function cancelAfterHeaders(reqPath) {
  return new Promise((resolve) => {
    const req = client.request({ ':path': reqPath });
    req.on('response', () => {
      req.close(http2.constants.NGHTTP2_CANCEL);
      if (typeof global.gc === 'function') global.gc();
    });
    req.on('close', () => {
      if (typeof global.gc === 'function') global.gc();
      resolve({ route: reqPath, rstCode: req.rstCode });
    });
    req.on('error', () => {});
    req.end();
  });
}

const rFd = await download('/fd');
const rFile = await download('/file');

// Only run RST_STREAM + GC lifecycle verification when --test-cancel is passed (patched runtime verification)
let rCancel = null;
if (process.argv.includes('--test-cancel')) {
  const results = [];
  for (let i = 0; i < 20; i++) {
    results.push(await cancelAfterHeaders('/fd-cancel'));
  }
  await new Promise((r) => setTimeout(r, 50));
  rCancel = { iterations: results.length, rstCode: results[0].rstCode, survivedWithGc: true };
}

client.close();
server.close();
fs.rmSync(tmpFile, { force: true });

console.log(JSON.stringify({
  node: process.version,
  serverLog: serverLog.slice(0, 3),
  downloads: { fd: rFd, file: rFile },
  cancelVerification: rCancel,
}, null, 2));
