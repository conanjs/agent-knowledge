import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';

function derLen(len) {
  if (len < 0x80) return Buffer.from([len]);
  if (len < 0x100) return Buffer.from([0x81, len]);
  return Buffer.from([0x82, (len >> 8) & 0xff, len & 0xff]);
}
function derSeq(...items) {
  const body = Buffer.concat(items);
  return Buffer.concat([Buffer.from([0x30]), derLen(body.length), body]);
}
function derSet(...items) {
  const body = Buffer.concat(items);
  return Buffer.concat([Buffer.from([0x31]), derLen(body.length), body]);
}
function derInt(buf) {
  if (buf[0] & 0x80) buf = Buffer.concat([Buffer.from([0x00]), buf]);
  return Buffer.concat([Buffer.from([0x02]), derLen(buf.length), buf]);
}
function derOid(oid) {
  const parts = oid.split('.').map(Number);
  const out = [parts[0] * 40 + parts[1]];
  for (let i = 2; i < parts.length; i++) {
    let v = parts[i];
    const bytes = [v & 0x7f];
    while (v >= 0x80) {
      v >>= 7;
      bytes.unshift((v & 0x7f) | 0x80);
    }
    out.push(...bytes);
  }
  const b = Buffer.from(out);
  return Buffer.concat([Buffer.from([0x06]), derLen(b.length), b]);
}
function derUtf8(str) {
  const b = Buffer.from(str, 'utf8');
  return Buffer.concat([Buffer.from([0x0c]), derLen(b.length), b]);
}
function derUtcTime(str) {
  const b = Buffer.from(str, 'ascii');
  return Buffer.concat([Buffer.from([0x17]), derLen(b.length), b]);
}
function derBitString(buf) {
  const b = Buffer.concat([Buffer.from([0x00]), buf]);
  return Buffer.concat([Buffer.from([0x03]), derLen(b.length), b]);
}
function makeSelfSignedCert() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const spki = publicKey.export({ type: 'spki', format: 'der' });
  const algId = derSeq(derOid('1.2.840.113549.1.1.11'), Buffer.from([0x05, 0x00]));
  const name = derSeq(derSet(derSeq(derOid('2.5.4.3'), derUtf8('localhost'))));
  const validity = derSeq(derUtcTime('260101000000Z'), derUtcTime('280101000000Z'));
  const tbs = derSeq(
    Buffer.from([0xa0, 0x03, 0x02, 0x01, 0x02]),
    derInt(crypto.randomBytes(8)),
    algId,
    name,
    validity,
    name,
    spki,
  );
  const sig = crypto.sign('sha256', tbs, privateKey);
  const certDer = derSeq(tbs, algId, derBitString(sig));
  const pem = `-----BEGIN CERTIFICATE-----\n${certDer.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;
  return { cert: pem, key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
}

const binBuf = fs.readFileSync(process.execPath);
const hasReentrantGuard = binBuf.includes(Buffer.from('HPE_REENTRANT_EXECUTE'));

const { cert, key } = makeSelfSignedCert();

async function runCase(label, createServer, requestFn, serverOpts, clientOpts, mode) {
  const nativeWrites = [];
  const server = createServer(serverOpts, (req, res) => {
    const handle = res.socket._handle;
    if (handle && !handle._wrapped) {
      handle._wrapped = true;
      for (const fn of ['writeBuffer', 'writeUtf8String', 'writeLatin1String', 'writeAsciiString', 'writev']) {
        if (typeof handle[fn] === 'function') {
          const orig = handle[fn].bind(handle);
          handle[fn] = function (reqWrap, data, ...rest) {
            let totalBytes = 0;
            if (fn === 'writev' && Array.isArray(data)) {
              // writev chunks array alternates [chunk, encoding, ...] when allBuffers=false, or [buf, ...]
              for (const item of data) {
                if (Buffer.isBuffer(item) || item instanceof Uint8Array) totalBytes += item.byteLength;
                else if (typeof item === 'string' && !['utf8', 'latin1', 'ascii', 'binary', 'hex', 'base64'].includes(item)) totalBytes += Buffer.byteLength(item);
              }
            } else if (typeof data === 'string') {
              totalBytes = Buffer.byteLength(data);
            } else if (data?.byteLength != null) {
              totalBytes = data.byteLength;
            }
            nativeWrites.push({ phase: res._phase, method: fn, totalBytes });
            return orig(reqWrap, data, ...rest);
          };
        }
      }
    }

    if (mode === 'content-length-strict') {
      res.strictContentLength = true;
      res.setHeader('content-length', '2');
    } else if (mode === 'content-length-default') {
      res.setHeader('content-length', '2');
    } else if (mode === 'no-content-204') {
      res.statusCode = 204;
    }
    res._phase = 'flushHeaders';
    res.flushHeaders();
    if (mode === 'double-flush') {
      res._phase = 'flushHeaders-second';
      res.flushHeaders();
    }

    req.on('data', () => {});
    req.on('end', () => {
      res._phase = 'end';
      res.end(mode === 'double-flush' ? '' : 'ok');
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  const bodySent = 'chunk-1|chunk-2';
  const resp = await new Promise((resolve, reject) => {
    const req = requestFn({
      hostname: '127.0.0.1',
      port,
      method: 'POST',
      path: '/',
      headers: { 'content-length': Buffer.byteLength(bodySent) },
      ...clientOpts,
    }, (res) => {
      let data = '';
      res.on('data', (d) => { data += d; });
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    req.write('chunk-1|');
    setTimeout(() => req.end('chunk-2'), 10);
  });

  server.close();
  return { label, mode, resp, nativeWrites };
}

const results = [
  await runCase('https', https.createServer, https.request, { cert, key }, { rejectUnauthorized: false }, 'chunked-default'),
  await runCase('https', https.createServer, https.request, { cert, key }, { rejectUnauthorized: false }, 'no-content-204'),
  await runCase('https', https.createServer, https.request, { cert, key }, { rejectUnauthorized: false }, 'double-flush'),
  await runCase('http', http.createServer, http.request, {}, {}, 'no-content-204'),
];

console.log(JSON.stringify({
  node: process.version,
  hasHpeReentrantExecuteGuardInBinary: hasReentrantGuard,
  results,
}, null, 2));
